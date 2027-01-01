---
last-reviewed: 2026-12-31
shelf-life-days: 30
---
# Übergabe des Cloud-Strangs (Branch `claude/cloud-spiel`)

Neuestes Paket oben. Basis ist `leitung/gemeinsam`, zusammengeführt wird am Mac. Die Cloud hat keine Grafikkarte:
Bildrate, Aussehen, Bewegung und Spielgefühl gelten hier immer als **nicht geprüft**. Entscheidungen und offene
Punkte stehen im Ledger ([_INDEX](_INDEX.md), D880–D919 und D1100–D1149, A ab A-80, G ab G-200), nicht hier.

## Stand am 24.12.2026: Pause

Flo will ein ruhigeres Tempo. Paket 52 ist das letzte, danach ruht der Strang. Liegen bleibt:

1. Paket 50 am Mac prüfen, dann übernehmen; KTX2 entscheiden (A-89).
2. Paket 52: Lösung 1 oder 2 wählen und einbauen (gehört in `src/kampf/`).
3. Schalterfreigaben und offene Fragen A-81 bis A-85 sowie G-200 bis G-209, dazu die M1-Listen der Pakete unten.
4. Funde vom M1 zu `?bewohner=1` abarbeiten, sobald welche kommen.

## Paket Texte zu D1802 — Sätze, die den Flussvater noch heilen lassen, 31.12.2026

Stand 31.12.2026, geprüft gegen `leitung/story-sprache` nach der Zusammenführung mit `a4847922`. **Nichts davon ist eingesetzt.** Es gehört in denselben Schritt wie die neue Regel im Code (D1774: Regenten kann man nur erlösen; Umsetzung im Windows-Chat unter D1802). Jeder alte Satz kommt in seiner Datei genau einmal vor. Alle neuen Sätze halten die Längengrenzen ein.

### 1. Ersetzen

**1. `content/auftraege/was-im-stau-liegt.json`**, questsprache.text
- Alt: Wenn Sie den Flussvater dort stellen oder mit den drei Proben reinigen, müsste der Zulauf wieder richtig laufen.
- Neu: Der Flussvater steckt dort drin und wird nicht mehr gesund. Wenn Sie ihn erlösen, müsste der Zulauf wieder richtig laufen.

**2. `content/auftraege/der-kern-im-stau.json`**, questsprache.text
- Alt: Wenn Sie ihn direkt reinigen, lassen Sie’s drin. Sonst bringen Sie’s mir ganz, dann gieß ich’s in Harz.
- Neu: Wenn Sie ihn erlöst haben, bringen Sie’s mir ganz, dann gieß ich’s in Harz.

**3. `content/gespraeche/werkstor.json`**, questsprache › nach-wehr-weg, Fassung 1
- Alt: Der läuft verkehrt, solang der Flussvater davorliegt. Stellen Sie ihn am Wehr. Wenn Sie ihn reinigen wollen, holen Sie vorher die drei Proben.
- Neu: Der läuft verkehrt, solang der Flussvater im Wehr steckt. Gesund wird der nicht mehr. Gehen Sie hin und erlösen Sie ihn.

**4. `content/strecken/weg-nach-brannburg/heimkehr.json`**, flussvater.text
- Alt: Dort liegt der Flussvater. Sie können sich ihm stellen oder ihn mit drei Reinkulturen reinigen.
- Neu: Dort steckt der Flussvater im mittleren Feld. Gesund wird er nicht mehr, Sie können ihn nur noch erlösen.

**5. `content/strecken/weg-nach-brannburg/heimkehr.json`**, wehrBereit.text
- Alt: Dort können Sie den Flussvater direkt reinigen oder sich ihm stellen.
- Neu: Erlösen Sie dort zuerst den Flussvater. Danach setzen Sie die Reinkulturen ein, damit die Tiere im Tal gesund werden.

**6. `content/orte/torfhuette-stecherin/kapitelwege.json`**, nordhangSuche.text
- Alt: Reinigen Sie die noch fehlenden Myzelmolche vor der Heilung des Flussvaters.
- Neu: Reinigen Sie die noch fehlenden Myzelmolche, bevor Sie am Stauwehr die Reinkulturen einsetzen.

**7. `content/orte/torfhuette-stecherin/kapitelwege.json`**, heilung.wahl.text (Brutmutter, gleiche Regel)
- Alt: Dort können Sie die Brutmutter mit den Reinkulturen reinigen oder sich ihr stellen. Nach einem Sieg lassen sich die Reinkulturen auch später einsetzen.
- Neu: Dort stellen Sie sich der Brutmutter. Gesund wird sie nicht mehr, Sie können sie nur noch erlösen. Danach setzen Sie die Reinkulturen ein, auch später noch.

### 2. Beschriftungen im Code

| Datei | Stelle | Alt | Neu |
|---|---|---|---|
| `src/spiel/auftraege.ts` | zielText, Ziel „regent“ | den Regenten stellen oder reinigen | den Regenten erlösen |
| `src/spiel/auftraege.ts` | zielText, erledigt | Regent besiegt | Regent erlöst |
| `src/ui/regentenEingabe.ts` | Knopf `reinigen` | Mit Reinkulturen reinigen | entfällt |
| `src/main.tsx` | Knopf in der Regentenkarte (Zeile 2832) | Mit Reinkulturen reinigen | entfällt |

### 3. Nur noch für alte Spielstände

Diese Sätze erscheinen nur, wenn jemand den Flussvater direkt gereinigt hat (`"direkt": true`). Nach der neuen Regel kommt niemand mehr neu dorthin.

| Datei | Stelle | Satz |
|---|---|---|
| `content/gespraeche/werkstor.json` | questsprache › nach-wehr-weg, Antwort | „Ich hab ihn gereinigt. Er lebt.“ |
| `content/gespraeche/pegelwartin.json` | questsprache › s4-klinge, Fassung 0 | Ja. Und jetzt lebt er noch. Wenn das wiederkommt wie bei unserem Kalb? |
| `content/gespraeche/schmiedin.json` | nach-kern-da und nach-kern-fertig, Antwort | „Ich habe es ihm gelassen.“ |
| `content/gespraeche/schmiedin.json` | nach-kern-gelassen | Dann hat er es noch. Na ja, herausschneiden hätte ich es auch nicht mögen. |
| `content/gespraeche/schmiedin.json` | questsprache › nach-kern-gelassen | Gut. Beim Rausschneiden wär der Draht hin gewesen. |
| `content/strecken/weg-nach-brannburg/heimkehr.json` | flussvaterAnsprache | Wählen Sie am Stauwehr „Flussvater ansprechen“, um sein Protokoll zu lesen. |
| `src/main.tsx` | Knopf (Zeile 2811) | Flussvater ansprechen |
| `src/spiel/auftraege.ts` | zielText, erledigt | Regent gereinigt |

**Zu entscheiden:** Was wird aus Spielständen, in denen er schon gereinigt ist? Empfehlung: beim Laden den Siegschlüssel `regent:flussvater` nachtragen. Dann gilt er als erlöst, das Tal bleibt geheilt, und alle Sätze in Teil 3 können samt ihren Bedingungen weg. Dafür spricht auch das neue Modell: Nach D1781 stirbt der Flussvater im Bild auch dann, wenn er gereinigt wurde. „Er lebt“ wäre also falsch. Ohne Umstellung müssen die Sätze bleiben, weil die Gespräche sonst für diese Stände ins Leere laufen.

Achtung beim Umstellen: `direktGereinigt` in `src/spiel/auftraege.ts` hängt am fehlenden Siegschlüssel, und der schaltet beim Auftrag der Schmiedin um, ob man ihr das Glas gibt.

### 4. Tests, die den alten Wortlaut oder den alten Weg verlangen

- Wortlaut: `tests/oental-wegtext.test.ts` (Zeilen 187, 310, 320 bis 322), `tests/fahlmoos-kapitelweg.test.ts` (160), `tests/wandergespraeche.test.ts` (321 bis 329), `tests/geschichte.test.ts` (561), `tests/werkstor-heimkehr.test.ts` (75).
- Handlung `reinigen` am Regenten: `regentenEingabe`, `regentenfortschritt`, `regentenprotokoll`, `oental-probenstand`, `wehr-rastabbruch`, `talwandel-reise-einbau`, `geschichte`, `rueckkehrgespraeche`.
- Auch `src/spiel/oekonomie.ts` (Zeilen 442 bis 446) rechnet Spielweisen mit `regent: 'heilen'`, und `tools/durchspielen.ts` spielt den direkten Weg durch.

### 5. Schon erledigt

Die Pegelwartin sagt nicht mehr „Heilen Sie ihn bloß nicht“, sondern „Der wird nicht mehr gesund.“ Fragt man nach, erklärt sie die Regel: „Bei den kleinen Tieren hilft das. Aber der Flussvater hat zu viel davon in sich.“

### 6. Nachtrag: Kolbinger, Eizählerin und drei Meldungen

Nummern laufen aus Teil 1 weiter. Auch diese Sätze sind noch nicht eingesetzt.

**8. `content/gespraeche/kolbinger.json`**, questsprache › nach-dachs-feuer, Fassung 1
- Alt: Das Speisewasser, das Winterhaar und die Stammkarte, die würd ich mitnehmen. Vielleicht geht’s dann auch ohne Gewalt.
- Neu: Das Speisewasser, das Winterhaar und die Stammkarte heben Sie auf. Wenn er tot ist, werden die anderen Tiere damit wieder gesund.

**9. `content/gespraeche/kolbinger.json`**, nach-dachs-feuer, Fassung 1 (Grundfassung, gleicher Fehler)
- Alt: Und wenn es anders geht als mit Gewalt, dann, na ja. Das sehen Sie dann schon.
- Neu: Gesund wird der nicht mehr, gell? Dann machen Sie es wenigstens schnell.

**10. `content/auftraege/feuer-aus.json`**, text (gleicher Fehler)
- Alt: Und wenn es anders geht als mit Gewalt, dann, na ja. Das sehen Sie dann schon.
- Neu: Gesund wird der nicht mehr, gell? Dann machen Sie es wenigstens schnell.

**11. `content/gespraeche/eizaehlerin.json`**, s4, erste Antwort
- Alt: „Die Brutmutter ist doch wieder gesund.“
- Neu: „Die Jungen sind doch jetzt gesund.“

Zu 8: `tests/geschichte.test.ts` (Zeile 98, `probenhinweis`) verlangt den alten Satz wörtlich und muss mit. Der Dachs in diesem Gespräch ist der Werksleib, also der Regent im Kesselhaus. Er ist nicht der gestrichene Nebenboss Grabdachs und bleibt.

Zu 11: `s4-gesund` („Die schon. Aber am Abend war es hier einmal so laut …“) passt unverändert als Erwiderung.

| Nr. | Meldung im Spiel | Platzhalter | Neu |
|---|---|---|---|
| 12 | Ein Tier erlöst | Das Tier ist erlöst. | Das Tier ist erlöst. Der Pilz ist mit ihm gestorben. |
| 12 | Mehrere Tiere erlöst, falls gebraucht | – | {anzahl} Tiere sind erlöst. Der Pilz ist mit ihnen gestorben. |
| 13 | Zusatz hinter dem Tiernamen in der Liste | erlöst | erlöst (bleibt, die Meldung davor erklärt das Wort) |
| 14 | Fund am Quelltopf | Sie nehmen den Gleiter mit. | Im Geweih hängt ein Gleiter. Springen Sie damit von einer hohen Kante, dann öffnet er sich von selbst und trägt Sie. |

Zu 14: Der Satz stimmt nur, wenn der Gleiter ab dem Fund funktioniert. Heute gibt ihn `gleiterFrei` in `src/spieler/gleiten.ts` erst nach dem ersten Regenten frei, unabhängig vom Fund. `src/ui/MenueBeutel.tsx` (Zeile 66) sagt im Beutel noch „Öffnet sich nach dem ersten Regentenabschluss bei einem tiefen Fall.“ Wird der Fund zur Freigabe, dort: „Öffnet sich von selbst, wenn Sie tief fallen. Springen klappt ihn wieder zusammen.“

## Paket 52 — Parade nachgerechnet (D1111), 24.12.2026

**Commit:** Betreff „D1111“. Nur Bot, neues Werkzeug und Test; **im Spiel ändert sich nichts.**
**Ergebnis:** Die Parade lohnt sich, sobald der Gegner 0,7 statt 0,45 s offen steht. Klinge, 400 Kämpfe je Zelle, Nachbiss mit 0,4 s (Fassung A), Dauer und erlittener Schaden des aufmerksamen Spielers; bei der Parade für 0 / 20 / 40 % falsch gelesene Linie:

| | Rolle | Einstecken | Parade heute (0,45 s) | **Lösung 1: 0,7 s** | Lösung 2: 0,45 s und 30 Haltung |
|---|---|---|---|---|---|
| ein Wolf, Dauer | 13,5 s | 2,8 s | 11,3 / 9,7 / 7,6 s | **4,9 / 5,2 / 5,2 s** | 5,6 / 5,7 / 5,5 s |
| ein Wolf, Schaden | 13 | 15 | 22 / 26 / 23 | **4 / 8 / 12** | 5 / 9 / 12 |
| zwei Wölfe, Dauer | 26,4 s | 6,3 s (41 % Siege) | 10,2 / 10,5 / 9,9 s | **9,2 / 9,2 / 9,2 s** | 7,4 / 7,5 / 7,9 s |
| zwei Wölfe, Schaden | 20 | 76 | 12 / 21 / 27 | **8 / 16 / 24** | 9 / 14 / 20 |
| ein Wolf mit Speer, Schaden | 12 | 27 | 73 / 74 / 66 | **9 / 15 / 22** | 17 / 28 / 33 |

**Fassung A gegen heute:** Zwei Wölfe werden für alle leichter: Rollend gewinnt der Müde 76 statt 59 %, der Anfänger 93 statt 78 %. Gegen einen Wolf wird aber auch das Einstecken billiger, 15 statt 63 Schaden. Der Anfänger profitiert von Lösung 1 kaum (25 statt 29 Schaden), der Müde gar nicht: Er drückt später, als das Zeichen kommt.
**Empfehlung:** Lösung 1. Ein einziger Wert, wirkt bei Klinge und Speer und auch gegen Menschen. Beides zusammen (0,7 s und 25 Haltung) wäre gegen den Wolf noch stärker, mit 4,0 s und 2 Schaden.
**Einbau, Vorschlag für den Mac:** Feld `paradeOffen?: number` in `KampfWerte`, in der Paraderegel `a.werte.wache?.haken ?? a.werte.paradeOffen ?? PARADE_BETAEUBT`, gesetzt nur mit `?zeichen=1`. Wachwolf (2,5 s) bleibt, Regenten vorher mit `tools/regentsim.ts` rechnen.
**Feste Körper (`?kampfbild=1`):** kein Ausgleich nötig. Die 86 statt 95 % kommen vom alten Bot, der nach der Parade immer den schweren Schlag wollte. Derselbe Bot mit 0,7 s: Wegelagerer 100 %, Speerfrau 100 %, Axtmann 99 %, mit und ohne feste Körper. Ohne Lösung 1 bleibt mit dem Speer ein Rest von bis zu 3 Punkten.
**Geprüft:** `make check` grün, fünf neue Tests in `tests/parade.test.ts`; die alten Bänder in `tests/kampfbot.test.ts` gelten unverändert.
**Nicht geprüft:** Spielgefühl und ob echte Spieler so reagieren. Reaktionszeiten, Verzug und der Anfänger sind Annahmen. Der rollende Bot spielt vorsichtig, seine Dauer ist eher zu lang.
**Berührte fremde Dateien:** keine in `src/`.
**Am M1 zu prüfen:** nach dem Einbau `?zeichen=1`, zehn Kämpfe gegen den Wolf: Reicht die Zeit nach der Parade für einen Hieb, ohne dass der Wolf zu lange dasteht?
**Bewusst nicht gemacht:** Einbau ins Spiel (Auftrag war ein Vorschlag, `src/kampf` gehört dem Mac). Gegen drei Wölfe schlägt Parieren schon heute das Rollen, anders als in D173 gewollt; das ist nur vermerkt.

## Paket 51 — Zwei Textlücken nach dem Sieg über den Flussvater (D1110), 24.12.2026

**Commit:** Betreff „D1109 und D1110“. Stationstexte ohne Schalter sichtbar, der Wart nur mit `?bewohner=1`.
**Was sich ändert:** Pegelwartin und Zähler reden an ihrer ersten Station anders, wenn der Flussvater schon tot oder gereinigt ist, und das Heft zeigt die gehörte Fassung. Der Wart sagt nicht mehr, der Vorarbeiter sei im Lager, wenn das Lager geschlagen ist.
**Geprüft:** `make check` grün, zwei neue Tests in `tests/wandergespraeche.test.ts`: jede Station in jeder Weltlage, alte Heftvermerke bleiben lesbar.
**Nicht geprüft:** ob der Ton trifft (das entscheidet Flo).
**Berührte fremde Dateien:** `src/bewohner/bedingungen.ts`, `src/bewohner/benutzeBewohner.ts`, `src/bewohner/pruefung.ts` (Bedingung `lager`).
**Am M1 zu prüfen:** nichts Eigenes.
**Bewusst nicht gemacht:** nichts bewusst ausgelassen.

## Paket 50 — Speicherbedarf gemessen und gesenkt (D1109), 24.12.2026

**Commit:** Betreff „D1109 und D1110“. Zahlen, Ranglisten und die Rechnung zu KTX2 stehen im [Bericht](SPEICHERBEDARF.md).
**Was sich ändert:** Nach dem Hochladen bleibt kein entpacktes Bild aus GLB-Dateien und keine gerechnete Mip-Kette im Arbeitsspeicher, gleiche Bilder liegen nur einmal auf der Karte, und das volle Geländenetz, das niemand zeichnet, entsteht nicht mehr. **Ohne Schalter wirksam**, `?bildspeicher=0` stellt den alten Zustand zum Vergleich her (das Geländenetz nicht). Hinter `?ortsfreigabe=1`, Vorgabe aus: Bauwerke, von denen man weit weg ist, gehen von der Grafikkarte.
**Zahlen (Container, nur im Vergleich gültig):** Felsmulde, Seitenprozess Spitze 2198 → 1637 MiB, Dauer 2176 → 1029 MiB; beide Prozesse zusammen, Spitze 4543 → 3318 MiB. Œntal 1498 → 1327, 1435 → 1040, 2809 → 2358 MiB. Mit `ortsfreigabe`: Brannburg nach einem Besuch der Mulde 2094 → 1025 MiB Grafikspeicher.
**Geprüft:** `make check` grün; 14 neue Tests, darunter Kontextverlust, geteilte Bilder und Bauwerke, die gehen und wiederkommen. Im Browser mit Softwarebild: Kontext verloren und wiederhergestellt, nach etwa einer Minute steht dasselbe Bild; Editor und Stube zeigen die Figur vollständig.
**Nachtrag Rückkehr mit `?ortsfreigabe=1`:** Mulde, Brannburg und zurück belegt 1944, 1017 und 1996 MiB Grafikspeicher, nach der Rückkehr sind alle Modelle wieder da. Beim Neuladen steigt die Spitze beider Prozesse auf 3763 MiB (erster Besuch 3392). Der Schalter spart also unterwegs, nicht in der Spitze.
**Nicht geprüft:** Speicher und Ruckler am M1, das Aussehen, Safari und Firefox.
**Berührte fremde Dateien:** `src/scenes/RegionsSzene.tsx` (Import, Vorladen mit Freigabe, drei Zeilen in `Bauwerke`), `src/scenes/{Bachplatz,Stuecksachen,Gelenktier,Marionette}.tsx`, `src/world/` {`bodenmaterial`, `eztexturen`, `felsoberflaeche`, `grashorst`, `hofbau`, `hofstrauch`, `latsche`, `laubkarten`, `props`, `szenenprops`, `terrain`, `wiesenbereich`}`.ts`, überall wenige Zeilen.
**Regel für neue Modelle:** Wer einen eigenen `GLTFLoader` anlegt, hüllt ihn in `mitFreigabe(…)`. `src/scenes/nahfigur.ts` gibt seine Bilder schon selbst frei; die zwei Lader für Waffen in `RegionsSzene.tsx` sind unverändert.
**Am M1 zu prüfen:** (1) Aktivitätsanzeige, je einmal mit und ohne `&bildspeicher=0`: `?stueck=1`, zehn Minuten in der Mulde; Seiten- und Grafikprozess als Spitze und nach dem Laden notieren. (2) Dieselbe Strecke auf Bilder über 0,1 s vergleichen, auch das Gespräch mit der Magd. (3) `?ortsfreigabe=1`: Brannburg, Mulde, zurück, wieder zur Mulde. Ruckelt es beim zweiten Ankommen, erscheint etwas schwarz oder zu spät? (4) Editor und Stube öffnen: Blitzt die Figur schwarz auf?
**Bewusst nicht gemacht:** KTX2 (nur gerechnet, A-89). Geometrie bleibt im Arbeitsspeicher, weil Klone, Strahlen und Kontextverlust sie brauchen. Renderziele gehören dem Strang renderer. Die Häuserkacheln im Aschefeld liegen dreifach im Speicher, der Umbau ist im Bericht beschrieben.

## Paket 49 — Gespräche der neun Wanderfiguren (D1108), 23.12.2026

**Commit:** Betreff „D1108“. Sichtbar nur mit `?bewohner=1`, die drei im Aschefeld zusätzlich mit `?aschefeld=1`. Im Stück bleiben sie beim bisherigen Fenster.
**Was sich ändert:** Pegelwartin, Zähler, Bote, Dammgeher, Eizählerin, Prüfer, Aschesammlerin, Fuhrmann und Revisor führen an jeder ihrer Stationen ein Gespräch und erkennen den Spieler beim zweiten Mal. Vergeben wird nichts. Der Wirt hat eine Antwort mehr.
**Geprüft:** `make check` grün. Test über alle 34 Stationen in jeder erreichbaren Weltlage: Jeder Weg endet, kein Knoten ist tot, und jeder Satz aus dem Heft wird auch gesagt. Im Browser mit Softwarebild 22 der 34 Stationen je zweimal angesprochen, keine Seitenfehler, das Gedächtnis steht im Spielstand; ohne Schalter öffnet das alte Fenster. Ein unabhängiger KI-Leser nannte 25 Punkte, alle sind eingearbeitet, einige mit anderem Wortlaut.
**Nicht geprüft:** ob der Ton trifft (das entscheidet Flo), Kamera und Blick beim Gespräch, Aussehen des Fensters.
**Berührte fremde Dateien:** `src/bewohner/benutzeBewohner.ts` (neuer Eingang `wanderer`: Name, Gespräch und Platz einer Figur ohne Bewohnerdatei), `src/bewohner/pruefung.ts` (`pruefeWanderfigur`).
**Am M1 zu prüfen:** (1) `?bewohner=1`, neues Spiel, die Pegelwartin an der Terrasse ansprechen: Stimmt der Abstand der Kamera, schaut sie her? Weggehen, noch einmal ansprechen: anderer Text. (2) Den Zähler am Hof am Stau ebenso. (3) `?bewohner=1&aschefeld=1&region=aschefeld`: den Fuhrmann an der Kapelle ansprechen. (4) Ohne `bewohner`: Es kommt das alte Fenster.
**Bewusst nicht gemacht:** Die Stationstexte sind unverändert; sie reden vom lebenden Flussvater, wenn man ihn vor dem Fundstück am Wehr besiegt. Die Figuren laufen nicht umher, sie stehen an ihrer Station wie bisher.

## Paket 48 — Schon erreichte Ziele, Bemerkungen gegengelesen, zwei Balancewerte (D1105 bis D1107), 23.12.2026

**Commit:** Betreff „D1104 bis D1107“. Gespräche und Bemerkungen nur mit `?bewohner=1`, der Wehrschlag nur mit `?regenten=1`. **Ohne eigenen Schalter:** der Griff im Rudel, er wirkt überall, wo gereinigt wird.
**Was sich ändert:** (1) Wer Molche, Murmeltier, Sporenhähne oder Keiler schon vor der Bitte erledigt hat, sagt das und bekommt gleich den Lohn. (2) 15 der 26 Bemerkungen sind neu geschrieben: Einige stimmten kurz nach dem Auftrag noch nicht, viele waren gleich gebaut. (3) Kämpft noch ein zweites Tier, verlängert der Rest einer Betäubung den Griff nicht mehr. (4) Der Flussvater sagt den Wehrschlag 1,1 statt 0,85 s vorher an.
**Geprüft:** `make check` grün. Jeder Auftrag mit Gespräch, Ziel offen und schon erreicht, auf allen Wegen: Lohn genau dann, wenn das Ziel erreicht ist. Balance mit Bots, Zahlen in D1107. Der Fingerabdruck in `tests/kampfprotokoll.test.ts` ist wegen der geänderten Griffregel neu gesetzt; Treffer, Siege und Reinigungen sind dieselben.
**Nicht geprüft:** Spielgefühl beider Kampfwerte; ob der Ton trifft (das entscheidet Flo).
**Berührte fremde Dateien:** `src/kampf/echtzeit.ts` (`setzeReinigenAn`, `griffdauer`), `src/bewohner/bedingungen.ts`, `src/bewohner/benutzeBewohner.ts`, `src/bewohner/pruefung.ts` (je die neue Bedingung).
**Am M1 zu prüfen:** (1) `?kampf=wolf`: einen Wolf betäuben, sofort reinigen, während der zweite kommt. Der Griff endet nach 1,2 s. Reicht das zum Ausweichen? (2) `?regenten=1`: den Flussvater stellen. Ist der Wehrschlag jetzt zu sehen, bevor er trifft, und passt die Bewegung zu den 1,1 s?
**Bewusst nicht gemacht:** Der Satz des Warts nennt den Vorarbeiter auch dann, wenn dessen Lager gerade leer ist; dafür gibt es keine Bedingung.

## Paket 47 — Browserdurchgang zu allen drei Enden (D1104), 23.12.2026

**Commit:** Betreff „D1104“. Nur ein Werkzeug, am Spiel ändert sich nichts.
**Was sich ändert:** `tools/mess/endendurchgang.ts` spielt im Browser vom neuen Spiel bis zu jedem Ende und bricht mit Bild ab, wenn etwas nicht geht.
**Geprüft:** alle drei Enden erreicht, Abspann durchgeklickt, keine Seitenfehler, Spielstand danach unverändert. Beim ersten und zweiten Ende standen genau „Zurückdrehen“ und „Übernehmen“ offen.
**Nicht geprüft:** Fußwege, Kämpfe und Kartenwechsel (übersprungen), das Steigrohr als Endort, Aussehen, Bildrate.
**Berührte fremde Dateien:** keine.
**Am M1 zu prüfen:** nichts Eigenes. Wer das Werkzeug dort laufen lässt: erst bauen, Aufruf im Dateikopf.
**Bewusst nicht gemacht:** kein Teil von `make check`, es braucht einen Bau und einen Browser und läuft ohne Grafikkarte mehrere Minuten je Ende.

## Paket 46 — Rückkehrgespräche, Gesamtlauf mit Gesprächen, Bemerkungen (D1103, D1105), 23.12.2026

**Commit:** Betreff „D1103“. Sichtbar nur mit `?bewohner=1`, das Aschefeld zusätzlich mit `?aschefeld=1`.
**Was sich ändert:** Wer mit erreichtem Ziel zu einem der 16 Auftraggeber geht (alle außer der Magd), spricht mit ihm, bekommt dort den Lohn und kann den nächsten Auftrag annehmen. 40 Aufträge, 183 Gesprächsstellen. Zwei Auftragstexte sind berichtigt (`eine-fuer-den-hof`, `einmal-laeuten`). Elf Bewohner sagen im Vorbeigehen etwas (26 Sätze), damit tun es alle 17.
**Geprüft:** `make check` grün. Jeder Weg durch jedes Gespräch in jeder Lage der Ziele endet, zahlt genau einmal und nimmt nur Offenes an. Der simulierte Gesamtlauf führt die Gespräche mit; am Ende sind dieselben Aufträge erledigt wie ohne. Ein unabhängiger KI-Leser nannte 46 Punkte, die meisten sind eingearbeitet.
Im Browser mit Softwarebild beim Wirt: annehmen, Fundstück lesen, abholen, Folgeauftrag annehmen.
**Nicht geprüft:** ob der Ton trifft (das entscheidet Flo), Aussehen des Gesprächsfensters. Der Browserdurchgang bis zu den Enden folgt in Paket 47.
**Berührte fremde Dateien:** keine.
**Am M1 zu prüfen:** (1) `?bewohner=1`, beim Wirt „Was der Tresen weiß“ annehmen, am Absetzbecken das Fundstück lesen, zurück zum Wirt: Gespräch, zwei Belohnungen, Folgeauftrag. (2) Dasselbe, aber mitten im Gespräch weggehen: Der Lohn steht danach im Ortsfenster.
**Bewusst nicht gemacht:** Vom Leser nicht übernommen: Radiergummi des Küsters bleibt, das Hinken des Warts bleibt. Wer Tiere schon vor der Bitte gereinigt hat: siehe Paket 48.

## Paket 45 — Gespräche und Tage für die übrigen neun Auftraggeber (D1102), 23.12.2026

**Commit:** Betreff „D1102“. Sichtbar nur mit `?bewohner=1`, die vier im Aschefeld zusätzlich mit `?aschefeld=1`.
**Was sich ändert:** Frau am Werkstor, Hinterauer, Loferer, Schreiberin, Stille, Kolbinger, Pförtnerin, Estner und Küster führen je ein Gespräch, das zu ihrem ersten Auftrag führt oder abgelehnt werden kann, und gehen tagsüber zwischen zwei oder drei Plätzen. Die Schreiberin stand 21 cm in einem Hindernis und ist um 1,5 m versetzt.
**Geprüft:** `make check` grün. Jeder Gesprächsverlauf endet, jede Zusage nimmt den richtigen Auftrag an. Jedes Wegstück in beide Richtungen auf den Kollisionen von Œntal, Fahlmoos und Aschefeld, mit Gegenprobe (alte Stelle der Schreiberin: 4 von 18 Stücken gemeldet). Ein unabhängiger KI-Leser fand 25 Stellen, alle sind eingearbeitet.
**Nicht geprüft:** Aussehen, Gangbild, ob der Ton trifft (das entscheidet Flo).
**Berührte fremde Dateien:** `tools/mess/wegsuche.ts` (eine Zeile, kennt jetzt das Aschefeld).
**Am M1 zu prüfen:** (1) `?bewohner=1&region=fahlmoos`, die Stille vom Kranichrain ansprechen: Sie redet nicht, alles steht als Beschreibung. Liest sich das im Fenster? (2) `?bewohner=1&aschefeld=1&region=aschefeld`, Kolbinger am Gleisfeld bis zur Zusage. (3) Loferer am Graben beim Gehen über das weiche Gelände.
**Bewusst nicht gemacht:** Bemerkungen der neun und Gespräche nach dem Auftrag, steht in G-209.

## Paket 44 — Sammelpatch eingebaut, neue Basis eingezogen (D1101), 23.12.2026

**Commit:** Betreff „D1101“ und die Zusammenführung mit `leitung/gemeinsam` (Stand 1c8b619).
**Was sich ändert:** Alles, was bisher als Patch lag, steht jetzt im Code, weiter hinter seinen Schaltern, Vorgabe aus. Die Patchdatei ist gelöscht. **Hinweise auf den Patch in den Paketen unten sind Geschichte**, die Prüfschritte dort gelten ohne ihn.
**Geprüft:** `make check` grün, 271 von 271 Testbefehlen, 5 von 5 Toren. Zusammengeführt nach den Vorgaben des Hauptchats: beide Knöpfe, Bündel vor Kleintier, Kraut zuletzt; `flieht` in den Abhängigkeiten; erst Margeriten, dann `gibKampfsicht`.
**Nicht geprüft:** Aussehen, Spielgefühl, Bildrate.
**Berührte fremde Dateien** (nur Zeilen aus dem Patch): `src/kampf/Kampfplatz.tsx`, `src/kampf/echtzeit.ts`, `src/kampf/freieaktionen.ts`, `src/scenes/RegionsSzene.tsx`, `src/bewohner/`, `src/data/schema.ts`.
**Am M1 zu prüfen:** die Listen der Pakete 30 bis 34 und 39, dazu einmal mit allen Schaltern zusammen: `?bewohner=1&techniken=1&flasche=1&fundwaffen=1&buendel=1&kleintiere=1&verhaertete=1&regenten=1&kleidung=1&tausch=1&funde=1`.
**Bewusst nicht gemacht:** keine Schalter umgelegt, das entscheidet Flo.

## Paket 43 — Tagesabläufe im Dorf (D1100), 23.12.2026

**Commit:** Betreff „D1100: Tagesabläufe“. Sichtbar nur mit `?bewohner=1`.
**Was sich ändert:** Alte, Bursche, Förster, Schmiedin, Wirt, Tremmel und Wart haben einen Tag mit gerechneten Fußwegen. Die Marke „Abholen“ folgt auf der Karte dem Geber.
**Geprüft:** 7 von 7 Tests in `tests/bewohner-alltag.test.ts`, darunter jedes Wegstück in beide Richtungen auf den Kollisionen der Welt; `make check` grün. Im Browser mit Softwarebild standen Magd, Wart und Wirt zur gesetzten Uhrzeit an der gerechneten Stelle, keine Konsolenfehler. Die Marke auf der Karte ist nur im Test geprüft.
**Nicht geprüft:** Aussehen, Gangbild am Hang, Laufzeit. Jeder mit Tageslauf legt zwei Eimer an, sie bleiben unsichtbar, solange er kein Wasser trägt.
**Berührte fremde Dateien:** keine. Umbauten an Häusern können einen Weg versperren, dann meldet es der Test und `npx tsx tools/bewohnerwege.ts <id>` rechnet neu.
**Am M1 zu prüfen:** (1) `?bewohner=1`, um 6:15 Uhr beim Wart am Bruch warten: Er geht seine Runde und kommt nach rund vier Minuten wieder. (2) Kurz vor 18 Uhr bei der Alten am Zaun stehen und ihr zum Wirt folgen. (3) Kreuzen Wege Zäune oder Stufen, die in den Kollisionen fehlen? (4) Der Wirt vor 5 Uhr am Bach hinter dem Saal: Hocken und Eimer.
**Bewusst nicht gemacht:** Schlaf im Haus und der Förster abends beim Wirt (Gründe im Ledger).

## Paket 42 — Befunde des zweiten Gegenlesers (D918, D919), 23.12.2026

**Commit:** Betreff „D918: Zweites Gegenlesen“. Wirkt sofort, nur Text.
**Was sich ändert:** 19 Punkte in Aufträgen, Wegen, Gesprächen und Gegenständen. Die wichtigsten: Der Wirtschaftsweg im Fahlmoos biegt scharf rechts ab, der Hinweis sagte „geradeaus“; zur Kirche geht es hinauf; „Ein schwieriger Nachbar“ nennt wieder den Hangwald, „Eine für den Hof“ wieder das Reinigen. Vier Gesprächszeilen passten nicht zu jedem Verlauf. Beim Wart geht es zum Stollen hinauf, das stand schon in der Sprachprobe falsch.
**Geprüft:** `make check` grün. Ein unabhängiger KI-Leser hat Richtungen und Höhen aus den Weltdaten nachgerechnet.
**Nicht geprüft:** der Weg über den Nordhang zu Fuß. **Berührte fremde Dateien:** keine.
**Am M1 zu prüfen:** wie Paket 40, dazu der Weg von der Kirche am Nordhang zum Nordrand nach dem Hinweis im Heft.
**Bewusst nicht gemacht:** nichts bewusst ausgelassen.

## Paket 41 — Beschreibungen der Gegenstände (D918), 23.12.2026

**Commit:** Betreff „D918: Gegenstände“. Wirkt sofort, nur Text; Werte und IDs sind gleich.
**Was sich ändert:** 29 von 56 Beschreibungen im Beutel ohne Sinnspruch am Ende, dazu „ß“ statt „ss“ in sichtbaren Texten. Beim Wirt und bei der Alten gilt das Gespräch jetzt auch in der ersten Stunde eines neuen Spiels.
**Geprüft:** `make check` grün. **Nicht geprüft:** Umbruch im Beutel.
**Berührte fremde Dateien:** keine.
**Am M1 zu prüfen:** nichts Eigenes.
**Bewusst nicht gemacht:** Beschreibungen, die schon passten; der Hinweis des Warts auf die Axt (G-208, erst wenn `?fundwaffen=1` Vorgabe ist).

## Paket 40 — Eine Anrede im ganzen Spiel (D918, A-87), 23.12.2026

> **Überholt seit D1807 (31.12.2026):** Das Spiel duzt. „Sie“ bleibt nur bei sechs Figuren.

**Commit:** Betreff „D918: Anrede“. Wirkt sofort, kein Schalter, nur Text.
**Was sich ändert:** Weghinweise, Regententexte, Menü und Meldungen sprechen den Spieler mit „Sie“ an; vorher gab es „ihr“, „du“ und „Sie“ nebeneinander. Weghinweise nennen Ufer, Hang, Gräben und Gabel statt mehrerer Himmelsrichtungen hintereinander.
**Geprüft:** `make check` grün. Die Tests der Weghinweise verlangen weiter jede Station; nur der Wortlaut ist angepasst.
**Nicht geprüft:** ob ein Mensch mit den neuen Wegen gut hinfindet; Zeilenumbruch der längeren Sätze im Heft.
**Berührte fremde Dateien:** `src/main.tsx` (nur Meldungstexte), `tools/mess/wehrkampf.mjs`, `tools/mess/endwirt-abnahme.mjs` (suchen die geänderten Meldungen).
**Am M1 zu prüfen:**
1. Im Fahlmoos am Südrand ankommen und nur nach dem Hinweis im Heft zum Torfstadel und zu Hinterauer gehen: Stimmen Straße, Gabel und Filzenrand mit dem überein, was man sieht?
**Bewusst nicht gemacht:** die Magd und das Stück (Mac); Beschreibungen der Gegenstände, dort steht keine Anrede.

## Paket 39 — Sieben Gespräche, die zu Aufträgen führen (D919), 23.12.2026

**Commit:** Betreff „D919“. Ohne den Patch ändert sich im Spiel nichts; mit ihm nur unter `?bewohner=1`.
**Was sich ändert:** `content/gespraeche/` hat jetzt Wirt, Schmiedin, Tremmel, die Alte, Bursche, Förster und Wart. Der Patch verknüpft sie und führt am Bewohner das Feld `fenster` ein: Das Gespräch kommt einmal, solange der Auftrag offen ist, sonst öffnet das Ortsfenster. Im Stück gilt immer das Ortsfenster. Wirt und Schmiedin reden in ihrer Stube (`drinnen`), die anderen draußen. Tremmel und Wart bekommen dafür eine Datei in `content/bewohner/`.
**Geprüft:** Ein Test geht jeden möglichen Gesprächsverlauf durch: Jeder endet, jede Zusage nimmt genau den richtigen Auftrag an, jede Figur lässt sich auch ablehnen. Im Browser mit Patch beim Wirt durchgespielt: Zusage steht im Spielstand, beim zweiten Ansprechen kommt das Ortsfenster, keine Fehlermeldung. Dabei fiel auf, dass sein Gespräch erst ab 7:12 Uhr galt, ein neues Spiel aber um 6:15 Uhr beginnt; behoben und im Test. `make check` grün, mit und ohne Patch.
**Nicht geprüft:** Aussehen, Kamera und Tempo der Gespräche; ob sie sich gut lesen, wenn Zeile für Zeile weitergeklickt wird.
**Berührte fremde Dateien (nur im Patch):** `src/bewohner/gespraech.ts`, `src/bewohner/benutzeBewohner.ts`, `src/bewohner/pruefung.ts`, `src/data/schema.ts`, `src/main.tsx` (eine Bedingung an der Stube), `content/bewohner/`, `tests/stueck.test.ts`.
**Am M1 zu prüfen (nach dem Einspielen, `?bewohner=1`):**
1. Neues Spiel, bei Tag zum Wirt, „Ansprechen“: Es kommt das Gespräch mit der Jacke. „Ich gehe hin.“ wählen, im Heft steht „Was der Tresen weiß“.
2. Den Wirt noch einmal ansprechen: Es kommt das gewohnte Ortsfenster mit Aufträgen.
3. Bei Tremmel mitten im Gespräch mit Esc weggehen und neu ansprechen: Der Auftrag „Was am Zaun frisst“ steht im Ortsfenster.
4. Mit `?stueck=1` den Wirt ansprechen: wie bisher, kein neues Gespräch.
**Bewusst nicht gemacht:** Tagesabläufe für die sieben (brauchen Wege, die am Mac im Spiel angesehen werden müssen); die Magd (Mac).

## Paket 38 — Texte im freigegebenen Ton (D918), 23.12.2026

**Commit:** Betreff „D918“ (zwei Commits). Wirkt sofort, kein Schalter: Flo hat den Ton am 23.12.2026 freigegeben (A-80).
**Was sich ändert:** Rund 90 Dateien in `content/`: Fundstücke, Orte bei Tag und Abend, Wanderfiguren, 37 von 41 Aufträgen, die zwölf Bilder der Enden. IDs, Ziele, Codes und Hinweise sind gleich. Texte der Wanderfiguren dürfen 400 statt 240 Zeichen haben.
**Geprüft:** `make check` grün. Ein unabhängiger KI-Leser fand in Orten, Fundstücken, Wanderfiguren und Enden 20 Punkte, darunter verlorene Weghinweise und Kühe, die es im Spiel nicht gibt; alle eingearbeitet oder bewusst anders gelöst. Kein Mensch hat alle Texte gelesen.
**Nicht geprüft:** ob längere Texte im Ortsfenster gut aussehen.
**Berührte fremde Dateien:** keine. Fünf Wegtext-Tests erwarten jetzt Landmarken statt Himmelsrichtungen; geprüft wird weiter jeder Wegpunkt.
**Am M1 zu prüfen:**
1. Wanderfigur ansprechen (Zähler, Hof am Stau) und einen Auftrag beim Wirt öffnen: Passt der Text ins Fenster?
**Bewusst nicht gemacht:** Texte der Magd und das Stück (Mac); Weghinweise und Regententexte (Paket 40); Fundtexte, die schon passten.

## Paket 37 — Langer Atem (D917), 23.12.2026

**Commit:** Betreff „D917“. Wirkt ohne Patch, hinter `?techniken=1`.
**Was sich ändert:** Die Technik Langer Atem lässt sich an der Rast lernen. Klettern, Schwimmen und Waten zehren dann ein Viertel weniger. Mit Patch wirken damit neun von elf Techniken.
**Geprüft:** `make check` grün, hier 261 Testbefehle, in der Kopie mit Patch 263, je 5 Tore. In Chromium mit Softwaregrafik im Absetzbecken geschwommen: 0,91 Punkte Ausdauer je Bild ohne, 0,68 mit der Technik, keine Konsolenfehler. Gesamtlauf mit neun Techniken ohne Verstoß.
**Nicht geprüft:** Klettern im Browser, Spielgefühl.
**Berührte fremde Dateien:** keine. Die Szene liest den Zustand der Ausdauer schon heute.
**Am M1 zu prüfen:**
1. Mit `?techniken=1` Langer Atem lernen und eine hohe Klippe hinaufsteigen: Kommt man jetzt in einem Zug oben an?
**Bewusst nicht gemacht:** Leiser Tritt, Tiere reagieren in der Welt nicht auf Nähe (G-206); Funde in Fahlmoos und Aschefeld, das Material reicht dort schon.

## Paket 36 — Flurkarte und Pegelbuch (D916), 23.12.2026

**Commit:** Betreff „D916“. Wirkt ohne Patch, hinter `?funde=1`.
**Was sich ändert:** Am zugemauerten Stollenmund liegt die Flurkarte, an der Pegellatte das Pegelbuch. Wer sie hat, sieht auf der Karte im Feldbuch den alten Almweg mit dem Kreuz am Lawinenstrich und die Wasserstände unter der Flutlinie.
**Geprüft:** `make check` grün, hier 261 Testbefehle, in der Kopie mit Patch 263, je 5 Tore. In Chromium mit Softwaregrafik: beide Blätter nachgereicht, Almweg, Kreuz und Wasserfläche auf der Karte zu sehen, Hinweis „Eingezeichnet auf der Karte.“ im Beutel, keine Konsolenfehler.
**Nicht geprüft:** ob man den Almweg im Spiel nach der Karte findet.
**Berührte fremde Dateien:** keine.
**Am M1 zu prüfen:**
1. Mit `?funde=1` die Texte am Stollenmund (47.73038, 12.0781) und an der Pegellatte (47.73872, 12.09362) lesen, dann Escape und Karte: Sind Weg und Wasserlinie gut zu lesen?
2. Dem Almweg nach der Karte bis zum Oberstollen folgen.
**Bewusst nicht gemacht:** Wartungsblatt K7, es zeigt etwas in der Kampfanzeige am Wolf; Fundtexte nennen die Blätter nicht (A-80).

## Paket 35 — Funde bei den Fundstücken (D915), 23.12.2026

**Commit:** Betreff „D915“. Wirkt ohne Patch, hinter `?funde=1`.
**Was sich ändert:** An 22 Fundstücken im Œntal nimmt man nach dem Lesen etwas mit: Span, Federstahl, Setzlinge, Reinproben, fünf Eichsiegel, das Lieferbuch der Esse und den Harz-Zettel. Ein Eichsiegel zählt 5 Läuterung für die Marke.
**Geprüft:** `make check` grün, hier 260 Testbefehle, in der Kopie mit Patch 262, je 5 Tore. Gesamtlauf mit 24 Läufen je Spielweise ohne Verstoß. In Chromium mit Softwaregrafik: Ein alter Stand bekam zwei Funde nach, am Hoftor lag der Federstahl nach dem Weglegen des Textes im Beutel, keine Konsolenfehler.
**Nicht geprüft:** Spielgefühl. Man sieht das Stück am Fundort nicht, nur die Meldung danach.
**Berührte fremde Dateien:** keine.
**Am M1 zu prüfen:**
1. Mit `?funde=1&tausch=1&flasche=1` starten, zum Hoftor am Fahrweg (47.7328, 12.08381) gehen, den Text lesen und weglegen: „Mitgenommen: Federstahl ×2“.
2. Einen alten Spielstand laden: Funde zu schon gelesenen Texten kommen in einer Meldung nach.
**Bewusst nicht gemacht:** neue oder geänderte Texte (A-80); Fahlmoos und Aschefeld, dort fehlt die Rechnung; Einzelstücke ohne Wirkung (G-208).

## Paket 34 — Nachsetzen, Wechsel im Fluss, Zweite Beigabe (D914), 23.12.2026

**Commit:** Betreff „D914“. Wirkt erst mit `docs/patches/cloud-einbau.patch`, dann hinter `?techniken=1` (Kräuter zusätzlich `?flasche=1`).
**Was sich ändert:** Drei weitere Techniken lassen sich an der Rast lernen und tun etwas, damit acht von elf. Nach einer Parade trifft der erste leichte Schlag die Haltung doppelt. Die Waffe lässt sich auch in der Erholung wechseln. In die Flasche passen zwei Kräuter.
**Geprüft:** `make check` grün, hier 259 Testbefehle, in der Kopie mit Patch 261, je 5 Tore. Bot mit 200 Kämpfen je Zelle, Zahlen im Ledger unter D914. Gesamtlauf mit acht Techniken ohne Verstoß. In Chromium mit Softwaregrafik: Zwei Kräuter gehen in die Flasche, das dritte wird abgelehnt, keine Konsolenfehler.
**Nicht geprüft:** Bewegung und Spielgefühl. Nachsetzen und Waffenwechsel nur im Rechenkern, nicht im Browser.
**Berührte fremde Dateien (nur im Patch):** `src/kampf/echtzeit.ts` (`Kampftechnik`, `ruesteAus`, Parade, Haltungsschaden), `src/kampf/Kampfplatz.tsx` (eine Zeile).
**Am M1 zu prüfen:**
1. Patch einspielen, mit `?techniken=1&flasche=1` starten, an der Rast Nachsetzen, Wechsel im Fluss und Zweite Beigabe lernen.
2. Einen Schlag parieren und sofort leicht zuschlagen: Merkt man, dass der Gegner früher wankt?
3. Schwer mit der Axt schlagen und im Ausklang mit Tab wechseln: Springt die Bewegung? Die Szene wählt den Ablauf nach der geführten Waffe.
4. Im Beutel zwei verschiedene Kräuter in die volle Flasche geben, das dritte muss abgelehnt werden.
**Bewusst nicht gemacht:** Linie lesen, Leiser Tritt und Langer Atem (G-206), sie greifen in die Szene ein.

## Paket 33 — Gesamtlauf mit allen neuen Systemen (D913), 23.12.2026

**Commit:** Betreff „D913“. Wirkt ohne Patch, der Patch bleibt unverändert.
**Was sich ändert:** Der Gesamtlauf prüft jetzt auch Kräuter, Dauersude, Techniken, Kleidung, Bündel und Fundwaffen gemeinsam. Dabei gefunden und behoben: Die Schmiedin verkaufte die einmalige Chitinweste beliebig oft (betrifft `?kleidung=1` mit `?tausch=1`).
**Geprüft:** `make check` grün, hier 259 Testbefehle, in der Kopie mit Patch 260, je 5 Tore. Gegenprobe: Ohne die Behebung schlägt der Lauf an.
**Nicht geprüft:** im Browser. Der Lauf rechnet ohne Wege und mit gewürfeltem Kampfausgang.
**Berührte fremde Dateien:** keine.
**Am M1 zu prüfen:** nichts.
**Bewusst nicht gemacht:** Überschuss an Einsicht (G-206 Punkt 5), weil sechs Techniken noch fehlen.

## Paket 32 — Fundwaffen (D912), 23.12.2026

**Commit:** Betreff „D912“. Voll wirksam erst mit `docs/patches/cloud-einbau.patch`.
**Was sich ändert** (nur `?fundwaffen=1`, Vorgabe aus): Man beginnt mit der Klinge. Die Axt liegt am Bruch, die Saufeder gibt der Förster nach „Bis zur Kante“. Die Schmiedin bietet nur an, was man hat.
**Geprüft:** `make check` grün, hier 259 Testbefehle, in der Kopie mit Patch 260, je 5 Tore. Fußweg vom Wart zur Axt im Test gerechnet. In Chromium mit Softwaregrafik: Axt mitgenommen und im Spielstand, Saufeder nachgereicht; im Kampf am Bruchweg wechselt Tab ohne Axt nichts, mit Axt schon. Keine Konsolenfehler.
**Nicht geprüft:** die Schmiedin im Browser, das Aussehen der Figur mit nur einer Waffe, Gamepad, Spielgefühl.
**Berührte fremde Dateien, nur im Patch:** `src/kampf/freieaktionen.ts` (nächste Waffe, die man besitzt), `src/kampf/Kampfplatz.tsx` (Wechsel), `src/scenes/RegionsSzene.tsx` (nicht Gefundenes hängt nicht am Körper).
**Am M1 zu prüfen** (`?fundwaffen=1`, mit Patch):
1. Neu beginnen: Hängt nur die Klinge am Körper, und bleibt sie mit Tab und 2/3 in der Hand?
2. Beim Wart am Bruch nach der Axt suchen: Findet man sie ohne Modell, und fehlt sie in den ersten Kämpfen?
**Bewusst nicht gemacht:** Axt-Modell an der Fundstelle (Szene), Hinweis des Warts (Sprachwahl offen), übrige einmalige Stücke (G-208).

## Paket 31 — Bündel beim Tod (D911), 23.12.2026

**Commit:** Betreff „D911“. Wirkt ohne Patch; der Patch ist nur an die neuen Zeilen in `src/main.tsx` angepasst.
**Was sich ändert** (nur `?buendel=1`, Vorgabe aus): Wer fällt, lässt Chitinspan und Federstahl liegen und kann sie mit F wieder aufheben. Beim zweiten Tod trägt sie ein Tier in der Nähe, nach drei Rasten liegen sie wieder da. Neues Feld `buendel` im Spielstand, alte Stände laden unverändert.
**Geprüft:** `make check` grün, hier 250 Testbefehle, in der Kopie mit Patch 251, je 5 Tore. In Chromium mit Softwaregrafik: am Bruchweg erschlagen worden, sieben Span bleiben dort, der Sud bleibt im Beutel, Aufwachen im Saal mit Hinweis; an den Ort zurückgesetzt und aufgehoben. Keine Konsolenfehler.
**Nicht geprüft:** der Träger im Browser (nur im Test), Tod in einer anderen Region als der Zuflucht, Gamepad, Spielgefühl.
**Berührte fremde Dateien:** keine. In drei Einbautests kam eine Attrappe für den neuen Haken dazu, keine Prüfung hat sich geändert.
**Am M1 zu prüfen** (`?buendel=1`):
1. Mit Chitinspan im Beutel am Bruchweg verlieren und zurückgehen: Findet man das Bündel ohne Modell?
2. Vorher noch einmal fallen, dann ein Tier in der Nähe töten: Ist klar, warum das Bündel zurückkommt?
**Bewusst nicht gemacht:** Modell und Zeichen am Träger (G-207), Marke auf der Karte (die Karte zeigt keine Ziele, D399).

## Paket 30 — Ruhige Hand und Zweiter Griff (D910), 23.12.2026

**Commit:** Betreff „D910“.
**Für den Mac:** wie Paket 25, derselbe Patch. Ohne ihn lassen sich beide Techniken mit `?techniken=1` lernen, tun aber nichts.
**Was sich ändert** (nur `?techniken=1`, Vorgabe aus): Ruhige Hand behält nach einem Treffer im Griff 90 statt 50 % des Fortschritts, Zweiter Griff schaltet den Verfall ab.
**Geprüft:** `make check` grün, hier 249 Testbefehle, in der Kopie mit Patch 250, je 5 Tore. Bot mit 300 Kämpfen je Zelle, Zahlen in D910. In Chromium mit Softwaregrafik und Patch: Der Kampf gegen den Wolf rechnet mit den gelernten Werten, ohne Techniken mit den bisherigen.
**Nicht geprüft:** ein ganzer Reinigungskampf im Browser, Spielgefühl.
**Berührte fremde Datei, nur im Patch:** `src/kampf/Kampfplatz.tsx` (eine Zeile beim Aufbau der Marke).
**Am M1 zu prüfen** (nach dem Patch): Zweiter Griff lernen und zwei Tiere reinigen. Merkt man, dass der Fortschritt stehen bleibt?
**Bewusst nicht gemacht:** Preis der Ruhigen Hand senken (D402 ist bestätigt, erst Spielzahlen abwarten).

**Eingebaut am 23.12.2026 (D948):** Der Sammelpatch aus Paket 23 bis 29 ist drin, die Patchdatei ist gelöscht. Hinweise auf `cloud-einbau.patch` unten sind Geschichte.

## Paket 29 — Einsicht und drei Techniken (D909), 23.12.2026

**Commit:** Betreff „D909“.
**Was sich ändert** (nur `?techniken=1`, Vorgabe aus): An jeder Zuflucht steht unter „Lernen“, was man für Einsicht lernen kann. Fährte zeigt unter der Witterung das Revier und die nächste Grenze.
**Für den Mac:** derselbe Patch wie in Paket 25. Erst mit ihm erscheinen der Strich des Wundblicks und der Pfeil zur Pflanze. Sammlerblick braucht zusätzlich `?flasche=1`. Neues Feld `gelernt` im Spielstand, alte Stände laden unverändert.
**Geprüft:** `make check` grün, hier 249 Testbefehle, in der Kopie mit Patch 250, je 5 Tore. In Chromium mit Softwaregrafik und Patch: Wundblick und Fährte im Saal gelernt, Einsicht abgezogen, Eintrag im Spielstand; Fährte und Pflanze mit Pfeil im Gelände; Wundstrich beim Wolf sichtbar, beim Wegelagerer nicht. Keine Konsolenfehler.
**Nicht geprüft:** Farbwechsel des Strichs unter 35 % im Browser, ob der Pfeil beim Drehen der Kamera stimmt (gleiche Rechnung wie beim Tierpfeil), Lesbarkeit auf dem Zielgerät, Gamepad, Spielgefühl.
**Berührte fremde Dateien, nur im Patch:** `src/scenes/RegionsSzene.tsx` (Blickrichtung in `Naehe`), `src/kampf/Kampfplatz.tsx` (ein Feld: Mensch oder Tier).
**Am M1 zu prüfen** (nach dem Patch, `?techniken=1&flasche=1`):
1. Zwei verborgene Orte finden, im Saal Fährte und Sammlerblick lernen: Ist die zweite Zeile unter der Witterung lesbar oder zu viel?
2. Wundblick lernen und einen Wolf anvisieren (L): Hilft der Strich beim Reinigen?
**Bewusst nicht gemacht:** Linie lesen (zeigt heute schon jedem alles) und die sieben übrigen, siehe G-206. Text des Sammlerblicks sagt „gebraut“, gemeint ist „gepflückt oder im Beutel“; Texte ruhen bis A-80.

## Paket 28 — Dauersude (D908), 23.12.2026

**Commit:** Betreff „D908“.
**Für den Mac:** wie Paket 25, derselbe Patch. **Bis zum Einspielen ändert sich im Spiel nichts.**
**Was sich mit dem Patch ändert** (nur `?flasche=1`, Vorgabe aus): Bei der Alten stehen unter „Tausch“ Marksud (Leben +5) und Bittersud (Ausdauer +5). Je drei Wurzeln und ein Teil eines Verhärteten oder Regenten.
Zwölf Stellen mit Meisterwurz und Enzian im Œntal, jede einmal. Neues Feld `gebraut` im Spielstand, alte Stände laden unverändert.
**Geprüft:** `make check` grün, hier 248 Testbefehle, in der Kopie mit Patch 249, je 5 Tore. In Chromium mit Softwaregrafik und Patch: beide Sude bei der Alten gekocht, Wurzeln weg, Eintrag im Spielstand; danach kostet ein Treffer des Flussvaters für 32 nur noch 30 % statt 32 %. Keine Konsolenfehler.
Bot mit 300 Kämpfen je Zelle, Zahlen in D908.
**Nicht geprüft:** mehr Ausdauer im Browser (nur im Test), Pflücken von Meisterwurz und Enzian im Browser, ob die Wege nach oben Spaß machen, Gamepad, Spielgefühl.
**Berührte fremde Dateien, nur im Patch:** `src/kampf/echtzeit.ts` (gebrochener Block behält den Höchstwert der Ausdauer), `src/kampf/Kampfplatz.tsx` (volles Leben). Im Branch: `src/spieler/ausdauer.ts` (Höchstwert je Figur, Vorgabe 100), `src/ui/Spielerwerte.tsx` (Balken).
**Am M1 zu prüfen** (nach dem Patch, `?flasche=1&verhaertete=1`):
1. Einen Verhärteten töten oder reinigen, drei Meisterwurz holen, bei der Alten kochen: Versteht man, warum der Sud vorher nicht ging?
2. Zu einer Enzianstelle hinaufgehen: Kommt man ohne Klettern hin?
**Bewusst nicht gemacht:** Techniken und Einsicht (G-206), Kochen an der Feuerstelle (erst eine Stelle, damit man sie findet), sichtbare Pflanzen (G-203), neue Texte (A-80).

## Paket 27 — Kräuter für die Sudflasche (D907), 23.12.2026

**Commit:** Betreff „D907“.
**Für den Mac:** wie Paket 25, derselbe Patch. **Bis zum Einspielen ändert sich im Spiel nichts.**
**Was sich mit dem Patch ändert** (nur `?flasche=1`, Vorgabe aus): An 30 Stellen steht „Schafgarbe pflücken“ und Ähnliches. Im Beutel kommt ein Kraut in die volle Flasche, es wirkt nach jedem Schluck bis zur nächsten Rast.
Fichtenspitzen: Ausdauer 15 % schneller. Baldrian: im Griff kein Mehrschaden. Schafgarbe: jeder Schluck heilt 10 % nach, auch im Kampf. Neue Felder `gepflueckt` und `flasche.beigabe` im Spielstand, alte Stände laden unverändert.
**Geprüft:** `make check` grün, hier 247 Testbefehle, in der Kopie mit Patch 248, je 5 Tore. In Chromium mit Softwaregrafik und Patch: Schafgarbe gepflückt, in die Flasche gegeben, getrunken, Leben steigt danach weiter, auch im Kampf gegen den Flussvater. Keine Konsolenfehler.
**Nicht geprüft:** Fichtenspitzen und Baldrian im Browser, die anderen 29 Stellen im Bild, Gamepad, Spielgefühl.
**Berührte fremde Dateien, nur im Patch:** `src/kampf/echtzeit.ts` (Nachheilung im Trinken), `src/kampf/Kampfplatz.tsx`, `src/scenes/RegionsSzene.tsx` (je eine Eigenschaft).
**Am M1 zu prüfen** (nach dem Patch, `?flasche=1`):
1. Vom Spielstart die nächste Schafgarbe suchen: Findet man sie ohne sichtbare Pflanze überhaupt?
2. Fichtenspitzen in die Flasche, trinken, dann klettern oder kämpfen: Merkt man die schnellere Ausdauer?
**Bewusst nicht gemacht:** sichtbare Pflanzen an den Stellen (Modell und Szene, Mac, G-203), Birkenporling (hat im Echtzeitkampf nichts zu verkürzen), Aschefeld (steht noch hinter seinem Schalter).

## Paket 26 — Kleidung tragen (D906), 23.12.2026

**Commit:** Betreff „D906“.
**Für den Mac:** wie Paket 25, derselbe Patch. **Bis zum Einspielen ändert sich im Spiel nichts.**
**Was sich mit dem Patch ändert** (nur `?kleidung=1`, Vorgabe aus): Im Beutel steht bei der Chitinweste „Anziehen“. Getragen kostet jeder Treffer 15 % weniger Leben, die Ausdauer erholt sich 10 % langsamer.
Mit `?tausch=1` dazu tauscht die Schmiedin sie gegen 20 Chitinspäne und 2 Federstahl. Neues Feld `kleidung` im Spielstand, alte Stände laden unverändert.
**Geprüft:** `make check` grün, hier 246 Testbefehle, in der Kopie mit Patch 247, je 5 Tore. In Chromium mit Softwaregrafik und Patch: angezogen, im Spielstand, ein Treffer des Flussvaters für 32 kostet 27.
Bot mit 200 Kämpfen je Zelle, Zahlen in D906.
**Nicht geprüft:** Tausch der Weste im Browser, Gamepad im Beutel, Aussehen, Spielgefühl.
**Berührte fremde Dateien, nur im Patch:** `src/kampf/Kampfplatz.tsx` und `src/scenes/RegionsSzene.tsx` (je eine Eigenschaft). Im Branch: `src/ui/MenueBeutel.tsx`, `src/ui/Menue.tsx` (ein Knopf), `src/spieler/ausdauer.ts` (ein Faktor, Vorgabe 1).
**Am M1 zu prüfen** (nach dem Patch, `?kleidung=1&tausch=1`):
1. Weste bei der Schmiedin tauschen, anziehen, gegen einen Wolf kämpfen: Merkt man die trägere Ausdauer?
2. Ausziehen und denselben Wolf noch einmal: Ist der Unterschied der Rede wert?
**Bewusst nicht gemacht:** sichtbare Kleidung (Modell, Mac), Beigaben der Sudflasche (die Kräuter wachsen noch nirgends, G-203).

## Paket 25 — Regenten in Echtzeit (D905), 23.12.2026

**Commit:** Betreff „D905“.
**Für den Mac:** `git apply docs/patches/cloud-einbau.patch`, danach `make check`, dann die Patchdatei und ihre Zeile im Index löschen. Der Patch enthält D898, D903, D904 und D905.
**Bis zum Einspielen ändert sich im Spiel nichts.**
**Was sich mit dem Patch ändert** (nur `?regenten=1`, Vorgabe aus): „Stellen“ beginnt am Regentenort den Echtzeitkampf statt des Rundenkampfs. Drei Phasen, eigene Schläge je Regent, Ansage als Bogen am Boden.
Rot blinkend heißt: nicht blocken, sondern rollen. Tierteam und „Regentenkampf vorbereiten“ entfallen dort. Wer weggeht, bricht ab; wer fällt, wacht in der Zuflucht auf. Reinigen mit den drei Reinkulturen geht wie bisher am Ort.
**Geprüft:** `make check` grün, hier 245 Testbefehle, in der Kopie mit Patch 246, je 5 Tore.
Bot mit 200 Kämpfen je Zelle, Zahlen in D905, kein Kampf ohne Ende. In Chromium mit Softwaregrafik und Patch am Flussvater: Ansage und Treffer mit den echten Werten;
beide Phasenwechsel, Sieg, Siegtext und Eintrag im Spielstand mit einer Fassung, die nur 60 statt 900 Leben hat; Rückzug, zweites Stellen und Aufwachen im Saal nach einer
Niederlage, ebenfalls mit für die Probe geänderten Werten. Kein Fehler in der Konsole.
**Nicht geprüft:** ein ganzer Kampf mit echten Werten im Browser, Brutmutter und Werksleib im Browser, Gamepad, Aussehen, Bildrate, Spielgefühl.
**Berührte fremde Dateien, nur im Patch:** `src/kampf/Kampfplatz.tsx` (Eigenschaft `regent`), `src/scenes/RegionsSzene.tsx` (`Regentenort` folgt dem Kampf). `src/kampf/echtzeit.ts` ist für D905 unverändert.
**Am M1 zu prüfen** (nach dem Patch, `?regenten=1&flasche=1`):
1. Am Stauwehr „Stellen“ drücken und neben dem Flussvater stehen: Kommt der Wehrschlag zur Seite, und passt der Bogen am Boden dazu?
2. In der dritten Phase im Wasser stehen, bis „Klärstrom: raus aus dem Wasser“ erscheint, und ans Ufer laufen: Bleibt man heil? Mit `&regent=2` beginnt der Kampf kurz davor.
3. Rund 25 m weglaufen: Endet der Kampf mit dem Rückzugstext, und lässt er sich neu beginnen?
4. Verlieren: Wacht man in der Zuflucht auf?
5. Brutmutter und Werksleib je einmal: Gehen sie einem nach, ohne im Boden zu stecken?
6. Ist es zu leicht oder zu schwer? Werte in `content/regentenkampf/`, danach `npx tsx tools/regentsim.ts 200`.
**Bewusst nicht gemacht:** Bewegungen und Modelle (Mac), Ruf von Befallenen zwischen den Phasen (erst muss der Einzelkampf am M1 stimmen), neue Texte (A-80; die Phasenmeldungen kommen aus `content/regenten/`).

## Paket 24 — Auftragstiere verscheuchen (D904), 23.12.2026

**Commit:** Betreff „D904“.
**Was sich ändert** (nur `?kleintiere=1`, Vorgabe aus): Die Sporenhähne für „Was am Zaun frisst“ und der Trafomarder für „Harz für die Esse“ gehen nicht mehr in den Rundenkampf.
Auf das Tier zurennen verscheucht es, das zählt für den Auftrag. Reinigen zählt weiter. Neues Feld `vertrieben` im Spielstand, alte Stände laden unverändert.
Das Tempo der Figur wird jetzt über 0,5 s gemessen. Vorher konnte ein langsames Bild ein Tier aufschrecken, obwohl man ging.
**Neuer Stand des Patches:** `docs/patches/cloud-einbau.patch` enthält jetzt auch das Weglaufen. Ohne Patch ist das Tier sofort fort.
**Geprüft:** `make check` grün, hier 244 Testbefehle, in der Kopie mit Patch 245, je 5 Tore. In Chromium mit Softwaregrafik und Patch: Hinweis erscheint, der Hahn läuft weg, der Spielstand führt ihn, keine Tötung, kein Fehler in der Konsole.
Dafür war die Schwelle in der Kopie auf 0,6 m/s gesenkt, weil die Figur dort in Echtzeit nie Renntempo erreicht.
**Nicht geprüft:** Verscheuchen mit der echten Schwelle von 5 m/s im Browser, Trafomarder im Browser, Aussehen der Flucht, Spielgefühl. Eine Laufbewegung für beide Tiere fehlt, sie gleiten.
**Berührte fremde Dateien, nur im Patch:** `src/scenes/RegionsSzene.tsx` (Flucht in `Kreaturen`, eine Eigenschaft durchreichen).
**Am M1 zu prüfen** (`?kleintiere=1`, Auftrag bei Hof Tremmel angenommen):
1. Gehend an einen Sporenhahn heran: Steht „Losrennen verscheucht es“ da, und bleibt er stehen?
2. Losrennen: Läuft er weg (mit Patch), steht „vertrieben“ da, zählt das Heft hoch?
3. Einen befallenen Hahn langsam angehen und die Marke auflegen: Zählt auch das?
**Bewusst nicht gemacht:** Texte der beiden Aufträge (A-80). Neu notiert ist G-205: Die Regenten laufen noch im Rundenkampf, das ist das nächste Paket.

## Paket 23 — Trinken im Kampf (D903), 23.12.2026

**Commit:** Betreff „D903“.
**Für den Mac:** `git apply docs/patches/cloud-einbau.patch`, danach `make check`, dann die Patchdatei und ihre Zeile im Index löschen. Der Patch enthält D903 und die Verhärteten
aus Paket 18. Der alte Patch zu D898 passte nicht mehr und ist weg. **Bis zum Einspielen ändert sich im Spiel nichts.**
**Was sich mit dem Patch ändert** (nur `?flasche=1`, Vorgabe aus): H oder Steuerkreuz hoch trinkt auch im Kampf. 1,0 s bis zum Schluck, 0,4 s absetzen. Ein Treffer davor
verschüttet ihn. Das Absetzen lässt sich wegrollen. Werte in `content/trinken.json`.
**Geprüft:** `make check` mit Patch in einer Kopie grün, 245 Testbefehle und 5 Tore. Kampfbot mit 300 Kämpfen je Zelle, Zahlen in D903.
In Chromium mit Softwaregrafik gegen einen befallenen Keiler im Œntal: ein Schluck verschüttet (Flasche 3 auf 2, im Spielstand gebucht), der nächste heilt von 67 auf 100 %. Kein Fehler in der Konsole.
**Nicht geprüft:** Gamepad im Browser, Aussehen, Spielgefühl. Eine Trinkbewegung fehlt, die Figur steht dabei nur da.
**Berührte fremde Dateien, nur im Patch:** `src/kampf/echtzeit.ts` (Phase `trinken`), `src/kampf/Kampfplatz.tsx` (Taste, Meldung, Buchung), `src/scenes/RegionsSzene.tsx` (eine Eigenschaft durchreichen).
**Am M1 zu prüfen** (nach dem Patch, `?flasche=1`):
1. Verletzt gegen einen Wolf nach seinem Biss H drücken: Kommt der Schluck durch, bevor er wieder zubeißt?
2. Mitten in seinen Anlauf hinein trinken: Steht „verschüttet“ da, und fehlt ein Schluck?
3. Nach dem Schluck sofort rollen: Geht es ohne Wartezeit?
4. Fühlt sich eine Sekunde richtig an? Sonst `bisSchluck` ändern und `npx tsx tools/trinksim.ts` neu messen.
**Bewusst nicht gemacht:** Langsames Gehen beim Trinken (braucht eine Bewegung), Heilmittel aus dem Beutel im Kampf (das Menü ist dort zu).

## Paket 22 — Gesamtlauf, Tausch, Heilmittel (D902), 23.12.2026

**Commit:** Betreff „D902“.
**Was sich ändert:**
- `?tausch=1`: Die Schmiedin tauscht Chitinspan gegen Federstahl, sobald „Was am Werkstor hängt“ abgeholt ist. Die Magd tauscht Zunder gegen Harzverband nach „Brot wie früher“.
- `?flasche=1`: Im Beutel steht bei Harzverband, Quellwasser und Kräutersud der Knopf „Selbst nehmen“ mit dem Leben in Prozent.
- Ohne Schalter bleibt alles wie vorher.
**Geprüft:** `make check` hier grün, 244 Testbefehle und 5 Tore. `tools/gesamtlauf.ts` spielt drei Regionen mit allen Systemen zugleich, vier Spielweisen je 6 Läufe: keine neue Sackgasse, kein Speicherfehler.
In Chromium mit Softwaregrafik und drei Schaltern zugleich: Harzverband hebt das Leben von 20 auf 90 % und ist weg, der Tausch bucht 5 Späne gegen 1 Federstahl. Kein Fehler in der Konsole.
**Nicht geprüft:** Tausch der Magd im Browser, Gamepad im Beutel, Aussehen, Spielgefühl. Der Gesamtlauf rechnet Verhärtete mit, im Spiel stehen sie erst mit dem Patch aus Paket 18.
**Berührte fremde Dateien:** keine in den Ordnern des Macs. `src/ui/MenueBeutel.tsx` und `src/ui/Menue.tsx` (Strang Bedienung): eine neue Eigenschaft, ein Knopf.
**Am M1 zu prüfen** (`?tausch=1&flasche=1`):
1. Verletzt den Beutel öffnen, Harzverband wählen, „Selbst nehmen“ drücken: Steigt das Leben, sinkt der Vorrat?
2. Dasselbe nur mit dem Gamepad.
3. Mit dem abgeholten Auftrag bei der Schmiedin Federstahl tauschen.
**Bewusst nicht gemacht:** Brand-Tiere im Aschefeld (ohne Modell nur umbenannte Tiere, G-200), neue Fundorte für Lieferbuch und Zettel (brauchen Texte, A-80).

## Paket 21 — Kleintiere (D901), 23.12.2026

**Commit:** Betreff „D901“.
**Was sich ändert:** Nur mit `?kleintiere=1`, Vorgabe aus. An einem befallenen Hahn, Huhn, Hasen, Murmeltier, Uhu, Marder oder Molch im Tal steht „Marke auflegen“. F oder
Pad X, zwei Sekunden stillhalten, das Tier ist rein und eine Ladung weg. Wer rennt, schreckt es auf. Hase und Murmeltier brauchen für ihre Aufträge keinen Rundenkampf mehr.
**Geprüft:** `make check` hier grün, 238 Testbefehle und 5 Tore. In Chromium mit Softwaregrafik am Firnhasen (mit angenommenem Auftrag) und am Sporenhahn: Griff, Meldung, Ladung 3 von 4, Eintrag im
Spielstand; der Knopf verschwindet danach. Ohne Schalter kein Knopf. Kein Fehler in der Konsole.
**Nicht geprüft:** Aufschrecken durch Rennen im Browser (nur im Test), Abgabe des Auftrags im Browser, Gamepad, Aussehen, Spielgefühl. Die Figur macht beim Auflegen keine Bewegung.
**Berührte fremde Dateien:** keine in den Ordnern des Macs. `src/main.tsx`: ein Anschluss, ein Knopf, eine Weiche vor `beginneKampf`.
**Am M1 zu prüfen** (`?kleintiere=1`):
1. Im Laufschritt an einen Sporenhahn herangehen, F drücken, stehen bleiben: Wird er sichtbar rein?
2. Auf einen Hahn zurennen: Steht dort „Aufgeschreckt. Kurz warten“?
3. Während des Griffs weggehen: Bricht er ab, ohne Ladung zu kosten?
4. Den Auftrag „Die Zahl am Morgen“ mit zwei Firnhasen erfüllen und abgeben.
**Bewusst nicht gemacht:** Auftrag `streuner` umgestellt (ändert einen Bestandsauftrag), Kiemenbiber und Moderotter (sie sollen sich wehren, ihre Modelle haben keine Bewegungen). Siehe G-204.

## Paket 20 — Sudflasche (D900), 23.12.2026

**Commit:** Betreff „D900“.
**Was sich ändert:** Nur mit `?flasche=1`, Vorgabe aus. Unter den Lebenswerten steht „Sud 3/3“. H, Steuerkreuz hoch oder ein Klick darauf heilt 35 %, voll wird sie an
jeder Rast. Ist sie leer, wird loser Kräutersud aus dem Beutel getrunken. Bei der Magd steht im Abschnitt „Tausch“ der Ausbau für Setzlinge und Quellwasser.
Ohne Schalter tut die Taste H nichts; sie steht als neue Aktion `trinken` in `content/belegung.json`.
**Geprüft:** `make check` hier grün, 237 Testbefehle und 5 Tore. In Chromium mit Softwaregrafik: dreimal trinken (20, 55, 90, 100 %), danach „Du bist unverletzt.“, beide Ausbauten bei der Magd,
alles im Spielstand nachgelesen; ohne Schalter keine Anzeige und keine Wirkung. Kein Fehler in der Konsole.
**Nicht geprüft:** Rasten im Browser mit anschließend voller Flasche (nur im Test), Gamepad, Aussehen der Zeile, Spielgefühl.
**Berührte fremde Dateien:** keine in den Ordnern des Macs. `src/main.tsx`: ein Tastenhörer, eine Funktion, die Zeile in der Anzeige, die Tauschliste. `src/ui/Spielerwerte.tsx`, `src/ui/Ortsfenster.tsx`: je eine kleine Erweiterung.
**Für den Mac:** Trinken im Kampf fehlt noch. `trinke(stand, leben)` in `src/spiel/sudflasche.ts` rechnet Vorrat und Heilung; der Kampf braucht dazu eine Haltung mit Dauer, die ein Treffer abbricht (G-203).
**Am M1 zu prüfen** (`?flasche=1`):
1. Verletzt aus einem Kampf gehen und H drücken: Steigt der Balken, sinkt die Zahl der Schlucke?
2. Drei Schlucke trinken, an einer Zuflucht rasten: Steht wieder 3/3 da?
3. Mit zwei Setzlingen zur Magd gehen und ausbauen.
4. Mit Steuerkreuz hoch trinken.
**Bewusst nicht gemacht:** Trinken im Kampf (gehört dem Mac), Harzverband und Quellwasser direkt benutzen, Beigaben. Siehe G-203.

## Paket 19 — Tausch und ruhige Reviere (D899), 23.12.2026

**Commit:** Betreff „D899“.
**Was sich ändert:** Nur mit `?tausch=1`, Vorgabe aus. Im Fenster der Alten, des Försters und des Wirts steht ein Abschnitt „Tausch“. Ein Revier, das
durch Reinigen zur Ruhe gekommen ist, gibt an der nächsten Rast einmal Setzling und Reinprobe, mit kurzer Meldung. Zwei Reinproben tauscht die Alte
gegen eine Reinkultur, und die braucht man für Verhärtete (Paket 18).
**Geprüft:** `make check` hier grün, 236 Testbefehle und 5 Tore. In Chromium mit Softwaregrafik: Tausch beim Förster (1 Span weniger, 2 Köder mehr, danach „Wieder nach der
nächsten Rast“), Lohn für ein ruhiges Revier beim Laden, beides im Spielstand nachgelesen; ohne Schalter kein Abschnitt. Kein Fehler in der Konsole.
**Nicht geprüft:** Rasten im Browser mit anschließendem Lohn, Bedienung mit dem Gamepad, Aussehen des Fensters am M1, ob das Tempo der Belohnung sich gut anfühlt.
**Berührte fremde Dateien:** keine in den Ordnern des Macs. `src/main.tsx`: ein Aufruf, ein Effekt, zwei Eigenschaften am Ortsfenster. `src/ui/Ortsfenster.tsx`: ein Abschnitt.
**Am M1 zu prüfen** (`?tausch=1`):
1. Mit einem Chitinspan zum Förster gehen, tauschen, rasten, noch einmal tauschen.
2. In einem Revier genug Tiere reinigen und keines töten (Terrasse beim Dorf 2, Nordhang 4, Quelltopf 12), dann an einer Zuflucht rasten: Kommt die Meldung nach „Ausgeruht.“?
3. Den Abschnitt mit dem Gamepad anwählen und auslösen.
**Bewusst nicht gemacht:** Fundorte für Lieferbuch und Zettel (Texte warten auf A-80), Chitinweste (Kleidung wirkt noch nicht), Sudflasche. Siehe G-202.

## Paket 18 — Verhärtete (D898), 23.12.2026

**Commit:** Betreff „D898“.
**Was sich ändert:** Der Härtling für die dritte Waffenstufe hatte keine Quelle, die Reinkultur im Kampf keinen Zweck. Beides hängt an den Verhärteten,
und die gab es nur auf dem Papier. Fertig sind sechs Plätze als Daten, die Kampfwerte, der Verbrauch der Reinkultur, der sichere Härtling und die
Läuterung. **Im Spiel ändert sich damit noch nichts:** Tiere in der Welt brauchen `src/scenes/` und `src/kampf/`.
**Für den Mac:** Der Einbau steckt seit Paket 23 in `docs/patches/cloud-einbau.patch`; der frühere Patch passte nicht mehr.
Der Patch hängt die Tiere an die vorhandenen `einzeltiere` und reicht `verhaertet` bis `Kampfplatz` durch, alles hinter `?verhaertete=1`, Vorgabe aus.
**Geprüft:** `make check` hier grün, 235 Testbefehle und 5 Tore; dieselben 235 und 5 auch in der Kopie mit Patch. Die Kopie gebaut und in Chromium mit Softwaregrafik neben dem Keiler am Bannwald gestartet: ohne Schalter kein Tier; mit
Schalter ohne Reinkultur beginnt der Kampf und F meldet „verhärtet — ohne Reinkultur greift sie nicht“; mit Reinkultur „erst niederringen“. Kein Fehler in der Konsole.
**Nicht geprüft:** ein ganzer Kampf im Browser, Aussehen, Spielgefühl, Bildrate. Ein Verhärteter sieht heute aus wie ein befallenes Tier.
**Berührte fremde Dateien:** keine in den Ordnern des Macs. `src/main.tsx`: eine Zeile, der Beutel kommt nach dem Kampf aus den Folgen.
**Am M1 zu prüfen** (nach dem Patch, `?verhaertete=1`):
1. Vom Stadel am Hangweg Richtung Wehr gehen. Nach rund 230 m steht ein Wurzelkeiler. Kommt man auf dem 15 m breiten Streifen an ihm vorbei?
2. Ihn ohne Reinkultur töten: Meldung mit Härtling, er bleibt weg, auch nach dem Neuladen.
3. Den Keiler an der Hütte im Bannwald mit Reinkultur reinigen: drei Ladungen und eine Reinkultur weniger, er bleibt friedlich stehen.
4. Grathorn am Quelltopf: Ist der Kampf zu lang? Der Bot braucht 50 bis 65 s.
**Bewusst nicht gemacht:** Kirchturm und Zulauf (Biber und Otter haben keine Kampfwerte), ein eigenes Aussehen, neue Texte (A-80).

## Paket 17 — Prüflauf schneller (D897), 23.12.2026

**Commit:** Betreff „D897“.
**Was sich ändert:** `make check` braucht im Container 152 statt 180 s (549 statt 645 s CPU) bei gleich vielen Prüfungen: 234 Testbefehle, 5 Tore.
Der Kampfbot rechnet dieselben Kämpfe in gut der halben Zeit, die Höhenabfrage am Bauplatz ist rund doppelt so schnell. Die nutzt auch das Spiel
beim Laden; wie viel das am M1 ausmacht, ist nicht gemessen.
**Geprüft:** Kampfbot vorher und nachher bei 200 Kämpfen je Zeile gleich (126 Zeilen). Höhe, Wandabstand und Wegabstand an je 400.000 Stellen in
Œntal, Fahlmoos und Aschefeld bitgleich. Ausgabe des Geometrie-Tors gleich.
**Berührte fremde Dateien:** `src/world/hausplanum.ts` (`baueHausplanum`, `baueWegabstand`, `formbar` in `baueWeltplanum`). Kein Wert geändert.
**Am M1 zu prüfen:** `time make check` vorher und nachher.
**Bewusst nicht gemacht:** `tests/hofbodenintegration.test.ts` startet 23 Prozesse, weil jeder andere Schalter hat. Zusammenlegen hieße, die Prüfung umzubauen.

## Paket 16 — Balance: Reinigen im Rudel (D896), 23.12.2026

**Commit:** Betreff „D896“.
**Was sich ändert:** Solange ein zweiter Gegner kämpft, hält die Marke ein Tier höchstens 1,2 s statt bis zu 1,6 s. Zwei Wölfe zu reinigen
gelingt dem aufmerksamen Bot in 91 statt 66 % der Kämpfe, drei in 62 statt 25 %. Einzelne Tiere und „Der Eimer“ bleiben gleich.
**Geprüft:** alle Gegner einzeln mit drei Waffen und drei Spielerprofilen, sechs Rudel, Beute und Fortschritt über 200 Durchläufe. Zahlen in
`design/BRACHLAND_Reinigen_v1.md` §6 „Nachmessung D896“.
**Nicht geprüft:** Spielgefühl. Der Bot ist kein Mensch.
**Berührte fremde Dateien:** `src/kampf/echtzeit.ts` (neue Funktion `griffdauer`, eine Aufrufstelle in `setzeReinigenAn`).
**Am M1 zu prüfen:** `?kampf=wolf` (zwei Wölfe), einen niederringen und reinigen, während der andere lauert: Der Griff endet, bevor der zweite beißt.
**Benannt, nicht geändert:**
- Mit der Axt dauert Reinigen oft doppelt so lang wie Töten (Grathorn 16,8 gegen 49,3 s), den Fuchs reinigt sie kaum. Das ist die Schere aus D426.
- Der Wachwolf braucht einzeln 26,0 s zum Reinigen gegen 12,6 s zum Töten (aufmerksam, Klinge, 100 Kämpfe). Seine Werte gehören dem Mac.
- Wer alles reinigt, liegt beim Zähler knapp über der Schwelle. D422 will echte Spielzahlen abwarten.

## Paket 15 — Modelle verlustfrei gepackt (D895), 23.12.2026

**Commit:** Betreff „D895“. Enthält `leitung/gemeinsam` c4448cd und neuer.

| | vorher | nachher |
|---|---|---|
| 97 roh abgelegte Modelle | 10,87 MB | 7,50 MB |
| Vorab geladen (Workbox) | 48.581 KiB, 246 Dateien | 46.217 KiB, 246 Dateien |
| Start im Œntal | 32,50 MB, 126 Dateien | 32,17 MB, 126 Dateien |
| Start im Fahlmoos | 27,09 MB, 116 Dateien | 26,78 MB, 116 Dateien |

Dateigrößen ohne Serverkompression. Der Start ist seit Paket 2 durch neue Inhalte um 4,4 und 3,6 MB gewachsen.
**Geprüft:** jeder Puffer Byte für Byte, alle 97 Modelle mit dem Lader des Spiels, beide Regionen im Produktionsbau ohne Fehlermeldung,
Prüfsummen des Offline-Speichers.
**Nicht geprüft:** Aussehen, Entpackzeit am M1, `npm run dev` bleibt unverändert roh.
**Am M1 zu prüfen:** `npm run build`, `npm run preview`, Œntal starten: Bäume und Pflanzen stehen wie im Entwicklungsserver.
**Vorschlag:** Vercel nennt GLB nicht unter den Typen, die es selbst komprimiert (Doku, Stand 08.11.2026). Gzip auf alle vorab geladenen Modelle
würde weitere Megabyte sparen, braucht aber eine Änderung an den Ladewegen in `src/scenes/` und `src/world/`.
**Berührte fremde Dateien:** keine. `vite.config.ts` (eine Zeile).
**Bewusst nicht gemacht:** schon gepackte Modelle neu packen; Bilder verkleinern (nur mit Verlust, D883).

## Paket 14 — „Der Eimer“ in jeder Reihenfolge (D894), 23.12.2026

**Commit:** Betreff „D894“.

**Was sich ändert:** Ein Fehler aus D887 ist behoben, meinem eigenen Paket. Wer das Wasser oder den Wolf vor der Bitte der Magd
erledigt hatte, konnte „Der kleine Eimer“ nicht beenden. Jetzt nimmt sie es an und zahlt einmal.
**Geprüft:** 5.000 zufällige Läufe durch das Stück ohne Sackgasse, mit Neuladen an jeder Stelle; 600 ab alten Spielständen; ohne Stück
3.000 Läufe mit dem Saat-Auftrag. Alle Aufträge, beide Regionen, das Aschefeld und alle drei Enden: 200 Läufe wie bei D881.
**Nicht geprüft:** Wege, Kampf und Bild; die React-Haken selbst (der Durchspieler bildet ihre Wirkung nach).
**Gemeldet, nicht geändert (gehört dem Stück und dem Gesprächsunterbau):**
- A-85: Mit `?stueck=1` ist das Œntal nicht heilbar, weil der Saat-Auftrag der Magd fehlt.
- Wer der Magd mehrmals absagt, hört die Bitte erst nach drei Spieltagen wieder (72 Minuten oder drei Rasten). Beim Saat-Auftrag
  72 von 3.000 Läufen. Vorschlag: eine Antwort „Wegen der Kammer …“ in den Alltagsknoten, solange der Auftrag offen ist.
- Ein Stand, der den Fehler zwischen D887 und D894 schon hatte, bleibt darin hängen. Dafür gibt es keine Reparatur, nur ein neues Spiel.
**Am M1 zu prüfen:** `?stueck=1`, neues Spiel, ohne Gespräch zur Felsmulde, Eimer lesen, zurück zur Magd. Sie nimmt es an, der Auftrag ist erledigt.
**Berührte fremde Dateien:** `src/main.tsx` (`nimmAuftrag`, `holeAuftrag`).
Vier Tests, die diese Funktionen aus `main.tsx` ausschneiden, bekommen `nimmAn` und `holeAb` mitgereicht; ihre Prüfungen sind unverändert.
**Bewusst nicht gemacht:** A-85 und die Wartezeit ändern, weil beides im Stück liegt.

## Paket 13 — Tor misst das Spiel, vergessene Tests fallen auf (D892, D893), 23.12.2026

**Commit:** Betreff „D892, D893“. Basis `leitung/gemeinsam` 5cf18d3.

**Was sich ändert:** Der Prüflauf bricht sofort ab, wenn eine Testdatei in keinem Befehl der Kette steht. Das Geometrie-Tor
misst Häuser und Wasser so, wie das Spiel sie zeigt, und trennt Baufehler von Verfall. Im Spiel ändert sich nichts.
**Für Strang welt:** [Liste der Häuser](HAEUSER_BAUFEHLER.md). Wird das Tor nach einem Umbau rot, ist ein Befund neu oder größer.
Nach einer Reparatur `npm run geometrie -- oental --bestand`. Bitte neue Fehler nicht damit wegschreiben.
**Hinweis zur Ladezeit:** Rund 10 von 17 s Hausbau (alle Häuser, Node) gehen in `baueHausbewuchs`, vor allem in Höhenabfragen je Blatt.
**Geprüft:** Gegenprobe, ein aus dem Bestand entfernter Befund macht das Tor rot; Kantenbilanz an sechs umgedrehten Seiten.
**Nicht geprüft:** wie die Häuser im Bild aussehen, ob das hohe Wasser gewollt ist, Laufzeit am M1 (hier 42 statt 12 s, eigener Prozess).
**Am M1 zu prüfen:** `time npm run geometrie`; danach Haus 35 (1511, 956), Haus 1851 (364, −513) und das Wasser bei 668, 1210 ansehen.
**Berührte fremde Dateien:** keine in `src/`. `tools/geometrie.ts`, `tools/testlauf.py`, `package.json` (ein Test mehr).
**Bewusst nicht gemacht:** Häuser reparieren (Strang welt); Fahlmoos und Aschefeld im Prüflauf (Zeit); `tools/mess/blender-referenz01.test.mjs`
liegt außerhalb von `tests/` und läuft weiter nur von Hand.

## Paket 12 — Wege im Aschefeld (D891), 22.12.2026

**Commit:** Betreff „D891: Wege im Aschefeld geprüft“. Basis `leitung/gemeinsam` bafdd02.

**Was sich ändert:** neues Messwerkzeug `tools/mess/aschefeldweg-probe.ts`. Im Spiel nichts.
**Geprüft:** 17 von 17 Zielen von der Blockstelle aus erreichbar, Gegenprobe mit Mauer und tiefem Wasser bestanden.
**Nicht geprüft:** im Browser gelaufen, Tiere am Weg, ob sich die Strecken (meist 1,4 bis 2,6 km) gut anfühlen.
**Am M1 zu prüfen:** mit `?region=aschefeld&aschefeld=1` von der Blockstelle zum Werkstor laufen (rund 1,9 km).
**Bewusst nicht gemacht:** kein Test im Prüflauf, er würde ihn um rund 27 s Rechenzeit verlängern.

## Paket 11 — Sprachprobe, dritte Fassung (A-80), 22.12.2026

**Commit:** Betreff „A-80: Sprachprobe als kurze Gespräche“.

**Was sich ändert:** drei Probetexte als Gespräch in der [Sprachprobe](design/BRACHLAND_Sprachprobe_v1.md). Im Spiel nichts.
**Geprüft:** ein KI-Lektor ohne Kenntnis der Absicht. **Nicht geprüft:** Flos Urteil, ein Muttersprachler.
**Für den Unterbau:** Aufträge brauchen Rede und Gegenrede statt eines Textfelds, siehe ADR-0022.
**Am M1 zu prüfen:** nichts.
**Bewusst nicht gemacht:** Nr. 4 bis 10, erst muss die Richtung stimmen.

## Paket 10 — Sprechprobe und zehn Texte neu (D890), 22.12.2026

**Commit:** Betreff „D890: Sprechprobe gegen echte Dialogzeilen“.

**Was sich ändert:** neues Werkzeug `tools/sprechprobe.py` und die zweite Fassung der [Sprachprobe](design/BRACHLAND_Sprachprobe_v1.md). Im Spiel nichts.
**Geprüft:** Eichung an echten Dialogen, Sachtexten und der abgelehnten Fassung. **Nicht geprüft:** Flos Urteil steht aus (A-80).
**Am M1 zu prüfen:** nichts. Wer das Werkzeug nutzt, lädt einmal 476 MB in `.cache`.
**Bewusst nicht gemacht:** Aschefeld und Gesprächsentwurf umschreiben, erst nach dem Urteil.

## Paket 9 — Wanderfiguren nach der Heilung (D889), 22.12.2026

**Commit:** Betreff „D889: Wanderfiguren ziehen nach der Heilung weiter“.

**Was sich ändert:** Ist eine Region geheilt, stehen ihre Wanderfiguren an der Station für danach, auch wenn man ein Fundstück ausgelassen hat.
**Geprüft:** zwei neue Fälle in `tests/wanderfiguren.test.ts`, `make check` grün. **Nicht geprüft:** im Spiel.
**Am M1 zu prüfen:** nichts Eigenes.
**Bewusst nicht gemacht:** nichts bewusst ausgelassen.

## Paket 8 — Widersprüche in Bestandstexten (D888), 22.12.2026

**Commit:** Betreff „D888: Sieben Widersprüche in Bestandstexten behoben“.

**Was sich ändert:** sieben Sätze in Aufträgen, einem Ort und bei zwei Wanderfiguren. Ziele, Belohnungen und IDs bleiben.

**Geprüft:** Ein KI-Leser hat alle Texte von Œntal und Fahlmoos gelesen und Wege und Bestände nachgerechnet. `make check` grün.
**Nicht geprüft:** im Spiel, und durch einen Menschen.

**Am M1 zu prüfen:** nichts Eigenes.

**Bewusst nicht gemacht:** drei Fälle, die unter A-84 stehen, und der Text des Wirts, der in der Sprachprobe wartet (A-80).

## Paket 7 — Aufträge zahlen einmal aus, Aschefeld-Texte berichtigt (D887), 22.12.2026

**Commit:** Betreff „D887: Aufträge zahlen nur einmal aus“.

**Was sich ändert:** Ein Klick auf einen veralteten Knopf im Ortsfenster zahlt die Belohnung nicht noch einmal aus und setzt
einen erledigten Auftrag nicht zurück. Im Aschefeld stimmen Wege, Mengen und Reihenfolge der Texte jetzt überein.

**Geprüft:** neuer Fall in `tests/talwandel-reise-einbau.test.ts`, ohne die Behebung rot. `make check` grün.
**Nicht geprüft:** im Spiel mit Maus oder Pad.

**Berührte gemeinsame Datei:** `src/main.tsx`, zwei Zeilen in `nimmAuftrag` und `holeAuftrag`.

**Am M1 zu prüfen:** Einen Auftrag annehmen, erfüllen und beim Abholen schnell doppelt klicken. Der Beutel wächst einmal.

**Bewusst nicht gemacht:** nichts bewusst ausgelassen.

## Paket 6 — Aschefeld hinter dem Schalter (D885, D886), 22.12.2026

**Commit:** Betreff „D885, D886: Aschefeld als dritte Region hinter ?aschefeld=1“.

**Was sich ändert:** Mit `?aschefeld=1` führt die Ostkante des Fahlmooses ins Aschefeld, und die Entscheidung über das Ende
fällt am Werksleib. Ohne Schalter ist die Kante zu wie bisher und die Entscheidung bleibt am Steigrohr.
[ADR-0023](adr/0023-aschefeld-als-dritte-region.md), [Entwurf](design/BRACHLAND_Aschefeld_v1.md).

**Auch ohne Schalter anders:** Drei Wildschweine in Œntal und Fahlmoos haben eine Regionskennung bekommen, weil es sie im
Aschefeld noch einmal gibt. Alte Spielstände laufen über das vorhandene Verfahren (D617).

**Geprüft:** Durchspieler über drei Regionen (60 Läufe, keine neue Sackgasse, alle Enden, Speichern und Laden).
Regent in 600 Kämpfen je Team. In Chromium: Region startet ohne Fehler, Regent lässt sich ansprechen, Übergang ohne
Schalter zu, mit Schalter offen, zurück immer offen. `make check` grün.

**Nicht geprüft:** Aussehen, Bildrate, Begehbarkeit der Wege, der Echtzeitkampf gegen Wölfe am Werk, die Texte durch einen Menschen.

**Berührte fremde Dateien:** keine in `src/scenes/`, `src/world/`, `src/figur/`, `src/kampf/`.

**Für die Mac-Stränge:** Der Werksleib nimmt die Platzhalterform für Regenten ohne Modell und wippt wie ein Wels im Wasser
(`Regentenort` in `src/scenes/RegionsSzene.tsx`). Er steht an Land, das Eintauchen passt dort nicht.

**Am M1 zu prüfen:**
1. `?region=aschefeld&aschefeld=1&zeit=0.5&absetzen=1043,-960,0` öffnen. Steht der Regent auf dem Boden?
2. Von dort zu Fuß zum Werkstor (1196 / −909) und zur Kapelle am Werkszaun (1014 / −580). Kommt man durch?
3. `?region=fahlmoos&aschefeld=1&absetzen=1978,0,-90`, nach Osten laufen, hinüberreisen, zurückreisen.
4. Bildrate auf dem Werksgelände notieren.

**Bewusst nicht gemacht:** Modelle, eigene Tiere, Schlote und Gleise (G-200, brauchen Blender oder Freigaben).

## Paket 5 — Gespräche für fünf Bewohner, Entwurf (D884), 22.12.2026

**Commit:** Betreff „D884: Gespräche für fünf Bewohner, Entwurf“.

**Was sich ändert:** nur ein Dokument, [Bewohner-Gespräche v1](design/BRACHLAND_Bewohner-Gespraeche_v1.md). Im Spiel nichts.

**Für den Strang mit dem Unterbau:** §9 nennt fünf Dinge, die er können muss. Neu gegenüber Aufträgen ist nur eine
Bedingung („in Gespräch X wurde Y gewählt“) und eine Liste von Merkern im Spielstand.

**Geprüft:** zwei KI-Leser, einer blind auf Stimmen (42 von 55 richtig), einer auf Sprache und Logik (15 Funde, überarbeitet).
**Nicht geprüft:** Urteil eines Menschen, die Sätze nach der Überarbeitung, alles im Spiel.

**Am M1 zu prüfen:** nichts.

**Bewusst nicht gemacht:** keine JSON-Dateien. Ohne Schema vom Mac wären sie geraten und müssten umgebaut werden.

## Paket 4 — Weniger vorab laden (D883), 22.12.2026

**Commit:** Betreff „D883: Vorabladen ohne Probe-Dateien“.

| | vorher | nachher |
|---|---|---|
| Vorab geladen (Offline-Speicher) | 57,8 MB, 265 Dateien | 47,8 MB, 245 Dateien |
| Hauptskript, gzip | 1.064 kB | 1.028 kB |
| Start im Œntal | 28,11 MB, 125 Dateien | 28,08 MB, 125 Dateien |
| Start im Fahlmoos | 23,47 MB, 116 Dateien | 23,44 MB, 116 Dateien |

**Geprüft:** Produktionsbau, beide Regionen in Chromium (Software-Grafik) gestartet, Liste der geladenen Dateien gleich.

**Nicht geprüft:** Aussehen, `?takram=1` in Bewegung, Offline-Betrieb am Gerät.

**Berührte fremde Datei:** `src/scenes/RegionsSzene.tsx` (Takram-Probe wird nachgeladen, vier Zeilen).

**Am M1 zu prüfen**
1. `?takram=1` öffnen: Der Himmel der Probe erscheint wie vorher.
2. Spiel einmal laden, Netz trennen, neu laden: Œntal startet mit denselben Böden.

**Vorschläge für die Mac-Stränge (dort liegen die Dateien)**
- `creatures/flussvater-wehr.glb` (1,39 MB) lädt beim Start, obwohl der Regent weit weg steht. Erst bei Annäherung laden.
- `material/asphalt-korn.webp` (1,86 MB) ist die größte Datei beim Start und verlustfrei gespeichert. Kleiner geht sie
  nur mit Verlust, das braucht einen Blick am M1.
- `oental-lod2.json` (29 kB gzip) und `stauwehr-sicht.json` (24 kB gzip) stecken im Hauptskript und laden auch im Fahlmoos.

**Bewusst nicht gemacht:** kleine Fenster (Abspann, Stube, Figureneditor) nicht aufgeteilt, das spart zu wenig für das Risiko einer Ladelücke.

## Paket 3 — Töten zahlt Material (D882), 22.12.2026

**Commit:** Betreff „D882: Töten zahlt Material“.

**Was sich ändert**
- Ein getötetes Wildtier hinterlässt zu 35 % einen Chitinspan, ein getöteter Mensch einen Federstahl. Vorher gab ein
  Wildkampf nichts. Gereinigte geben weiter nichts und stärken die Marke.
- Die Schmiedin zeigt zwei Preise, etwa „Harzverband ×1 (0) oder Chitinspan ×8 (3)“. Reicht das Material, nimmt sie es zuerst.
- Funde im Rundenkampf hängen jetzt am einzelnen Tier, vorher an der Länge seiner ID.

**Geprüft:** Rate und Ertrag am echten Bestand, Ökonomie-Simulation ohne überlegene Spielweise (mit 280 und mit 120
Tieren), 104 Ökonomie-Prüfungen. Kampfbot mit 200 Kämpfen je Zeile und 60 je Zelle beim Reinigen: Reinigen kostet einen
aufmerksamen Spieler 0 bis 39 % mehr Zeit und 1 bis 7 Schaden mehr. Kampfwerte sind unverändert.

**Nicht geprüft:** im Browser gespielt, Zeilenumbruch der längeren Preiszeile.

**Auffällig, nicht geändert (Kampfwerte gehören dem Mac):**
- Drei Wölfe zugleich schlägt ein müder Spieler mit der Klinge in 7 % der Kämpfe, zwei in 59 %.
- Wegelagerer mit Wolf schlägt derselbe Spieler in 37 %. Das ist das erste Lager am Bruchweg.
- Der Speer ist gegen Menschen die schwächste Waffe (müde 46 %, parierend 44 %).

**Berührte fremde Dateien:** `src/main.tsx` (`kampfVorbei`, `belohne`, `schmiede`), `src/ui/Ortsfenster.tsx`, `src/ui/MenueBeutel.tsx`.

**Am M1 zu prüfen**
1. Einige befallene Keiler töten: Etwa jeder dritte bringt „Du nimmst: Chitinspan ×1.“
2. Einen Keiler reinigen: kein Fund, Meldung wie bisher.
3. Bei der Schmiedin die Preiszeile ansehen und mit 8 Chitinspan die Klinge schärfen: Harz bleibt im Beutel.
4. Im Stück „Der Eimer“: Auch der Wolf kann nach dem Töten einen Span geben. Passt das nicht zur Szene, bitte melden.

**Bewusst nicht gemacht:** alter Preis nicht gestrichen (dem Härtling fehlt eine Quelle), Schwelle der Mönche nicht geändert (A-82).

## Paket 2 — Sackgassen in Aufträgen (D881), Sprachprobe (A-80), 22.12.2026

**Commit:** Betreff „D881: Aufträge gegen Tiere ohne Sackgasse“.

**Was sich ändert**
- Ist eine Region geheilt, gelten ihre offenen Aufträge gegen Tiere als erledigt. Vorher blieben bis zu vier für immer offen.
- Firnhase und Alpenmurmel lassen sich im Rundenkampf jederzeit reinigen, solange ihr Auftrag läuft. Der Knopf heißt
  dann „Reinigen“, das Tier bleibt in der Welt und belegt keinen Teamplatz. Gesunde Tiere dieser Arten stellen sich nicht mehr.
- Verlangt ein Auftrag „besiegen“, zählen auch gereinigte und aufgenommene Tiere.
- Zehn Texte liegen als [Sprachprobe](design/BRACHLAND_Sprachprobe_v1.md) vor. In `content/` ist nichts geändert.

**Geprüft:** Fünf Spielweisen mit je 12 Läufen über beide Regionen am echten Tierbestand. Kein offener Auftrag bei vier
Spielweisen, alle drei Enden erspielbar, Stand nach Speichern und Laden gleich. Die fünfte tötet alles und verliert die
Eiprobe (A-81). Die Gegenprobe ohne die neue Regel findet die Sackgasse.

**Nicht geprüft:** im Browser gespielt, Lage und Lesbarkeit des Knopfs. Der Durchspieler kennt keine Wege und keinen Kampfausgang.

**Berührte fremde Dateien:** `src/main.tsx` (Auftragstaten, Auftragstiere, Ende des Rundenkampfs), `src/ui/BattleScreen.tsx` (Knopftext).

**Am M1 zu prüfen**
1. Bei der Alten „Die Zahl am Morgen“ annehmen, am Geröll einen Hasen mit Schimmer treffen: Knopf „Reinigen“, danach zählt der Auftrag 1/2.
2. Einem Hasen ohne Schimmer begegnen: kein Kampf.
3. Stand mit geheiltem Tal und offenem „Ein schwieriger Nachbar“ laden: Beim Förster lässt sich das Halfter abholen.

**Bewusst nicht gemacht:** kein Ersatzweg für die Eiprobe, das ist eine Frage der Geschichte (A-81).

## Paket 1 — Prüflauf schneller (D880, 22.12.2026)

**Commit:** Betreff „D880: Prüflauf schneller“, Basis ae44774a.

**Was sich ändert**
- `make check` führt Tests und Tore in einer gemeinsamen Warteschlange aus, die längsten zuerst, höchstens vier
  Plätze. `PRUEFPLAETZE=2 make check` belegt höchstens zwei.
- Tests auf derselben gebauten Welt (Moor, Tal) teilen sich einen Prozess und damit den Aufbau.
- Das Geometrie-Tor baut jedes Haus einmal statt zweimal und rechnet seine Strahlen selbst.
- Neun Testdateien liefen doppelt, sie laufen jetzt einmal. Sechs vorhandene liefen nie, sie sind jetzt in der Kette.

**Geprüft** (Container, 4 Kerne, 22.12.2026)

| | vorher | nachher |
|---|---|---|
| `make check` | rund 193 s | 121 s |
| Testdateien in der Kette | 220 | 227 |
| Testbefehle | 211 von 211 | 206 von 206 |
| Tore | 5 von 5 | 5 von 5 |

- Keine der 220 Testdateien fehlt (Mengenvergleich der alten und neuen Kette).
- Einzelprüfungen gleich: Moor 33, Tal 16, Kampfbot 348, Hofboden 118.
- Kampfbot: 2.808 Kämpfe vor und nach dem Umbau mit gleichem Hash.
- Geometrie-Tor: Bericht zeilengleich; `--raycaster` rechnet jeden Strahl mit three.js nach und fand keine Abweichung.
- Der Läufer hat einen eigenen Test: roter Test, rotes Tor, Hänger, Absturz und doppelter Befehl ergeben Rot.

**Nicht geprüft:** Laufzeit und Speicher auf dem M1.

**Berührte fremde Dateien:** keine in `src/`. `tools/kampfbot.ts`, `tools/geometrie.ts`, `tools/testlauf.py`,
`tools/mess/moorweg-probe.ts`, `tools/mess/oental-antritt-probe.ts`, `tests/kampfbot.test.ts`,
`tests/hofbodenintegration.test.ts`, `package.json` und `Makefile` können mit Mac-Strängen kollidieren. Bei einem
Konflikt in `scripts.test` gilt: neue Testbefehle übernehmen, doppelte weglassen (der Läufer meldet gleiche Befehle).

**Am M1 zu prüfen**
1. `time make check` auf dem alten Stand, dann zweimal auf diesem (der erste Lauf legt die Zeiten an).
2. Läuft daneben das Spiel oder ein Render: `PRUEFPLAETZE=2 make check`.
3. `python3 tools/testlauf.py --zeiten` nennt die 15 teuersten Befehle mit CPU-Zeit und Speicher.

**Bewusst nicht gemacht:** CI bleibt bei der einfachen Kette, damit ein zweiter Weg dieselben Tests ausführt.
