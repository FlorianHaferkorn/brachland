---
last-reviewed: 2026-11-23
shelf-life-days: 90
owns: *.json
---
# content — Spielinhalte als validierte Daten (_INDEX)

> **Nichts hier wird hartkodiert.** Kreaturen, Regenten, Moves und Regionen sind Daten,
> die gegen die Zod-Schemas in `../src/data/schema.ts` geprüft werden. `npm run validate`
> ist Teil von `make check` — Inhalte, die dem Schema widersprechen, kommen nicht ins
> Repo. Das ist der Mechanismus, der 200 Kreaturen beherrschbar macht (ADR-0004).

## „Lies-wenn"-Routing

| Deine Aufgabe ist … | Lies |
|---|---|
| D1720 · Maße und Fassungen für das Blender-Musterhaus ändern | [Hausblätter](hausblaetter/_INDEX.md) |
| Lage und Abmessungen der modellierten Biberklause bearbeiten | `biberklause.json` |
| Den abgestorbenen Spürfuchs prüfen | `spuerfuchs-endzustand.json` bestimmt Vorkommen und Beobachtungstext. `spuerfuchs-bau06.json` enthält die Bodenbahn und Pfotenkontakte der Animationen. |
| Eine Kreatur anlegen | `../docs/design/BRACHLAND_Roster_Kapitel1.md` → `creatures/grathorn.json` als Muster |
| Einen Regenten anlegen | `../docs/design/BRACHLAND_Kampfsystem_v2.md` (Phasen) → `regenten/flussvater.json` |
| Einen Move anlegen | `../docs/design/BRACHLAND_Move-System_v1.md` → `moves/_INDEX.md` |
| Einen Gegenstand anlegen | `gegenstaende/kraeutersud.json` als Muster → `../src/data/schema.ts` (`GegenstandWirkung`) |
| Eine Region anlegen | `regions/oental.json` als Muster; `nachbarn` beidseitig, danach `npm run world <id> 384` und `npm run fernland <id>` (ADR-0014) |
| Einen Gegner nachstellen | `gegner/_INDEX.md` → `../tests/echtzeit.test.ts` |
| Die Lehrstrecke zur Enklave ändern (Stationen, Gegner, Start) | `strecken/_INDEX.md` → `../docs/design/BRACHLAND_Weg-nach-Brannburg_v1.md` → `npx tsx tools/streckensim.ts` |
| Reinigen (Marke) nachstellen: Schwelle, Griffdauer, Risiko, Dauer je Gegner | `reinigen.json`, `gegner/*.json` (`reinigen`) → `../docs/design/BRACHLAND_Reinigen_v1.md` → `npx tsx tools/reinigensim.ts` |
| Aufgabe menschlicher Gegner nachstellen: Rückzug, Frist bis zum Verschonen, wer nicht aufgibt (D426) | `aufgabe.json`, `gegner/*.json` (`mensch.gibtAuf`) → `../src/kampf/echtzeit.ts` (`AUFGABE`) → `../tests/aufgabe.test.ts` |
| Eine Belohnung vergeben, Material oder Preise ändern, die zwei Achsen nachrechnen | `belohnungen.json`, `oekonomie.json` → `../docs/design/BRACHLAND_Gegenstaende-und-Aufwertung_v1.md` → `npx tsx tools/oekonomiesim.ts` |
| Eine Waffe oder einen Schlag ändern | `waffen/_INDEX.md` → `../docs/adr/0008-waffenwerk-zwei-klassen.md` |
| Eine Hausfassade nach Foto anlegen | `fassaden/_INDEX.md` → `../docs/design/BRACHLAND_Fassaden_Fotoliste_v1.md` |
| Einen Gegenstand für Raum, Haus oder Figur brauchen (Eimer, Bank, Rucksack, Gürtel) (D1771) | erst `stammstuecke.json`: Stammstück aufrufen und variieren → `../tests/stammstuecke.test.ts` |
| Eine Taste oder Gamepad-Belegung ändern (D415) | `belegung.json` → `../src/spieler/eingabe.ts` → `../tests/eingabe.test.ts` |
| Bewegung ändern: Renn-, Reit-, Klettertempo, Gleiter, Fallschaden, Kälte, Tauchen (Entwurf), Reittier (Entwurf) | `bewegung.json` → `../docs/design/BRACHLAND_Physik-Pruefung_v1.md` §3 (jede Abweichung braucht `real` und `warum`) → `../tests/bewegung.test.ts` |
| Gewicht der Waffen in der Darstellung ändern: Trefferstopp, Kamerastoss, Reaktion des Getroffenen, Ton, Nachschwung im Clip (D420) | `gewicht.json` → `../src/kampf/gewicht.ts` → `../tests/gewicht.test.ts` | `waffen/` (Kampfwerte, nicht Darstellung) |
| Wie Figuren zwischen Clips wechseln, gehen, sich neigen, drehen, schauen, auf Treffer antworten (D457) | `figurlaufzeit.json` → `../src/figur/` → `../tests/figurlaufzeit.test.ts` | Kampfwerte (`waffen/`, `gegner/`), Tempo (`bewegung.json`) |
| Wie Tiere und Gegner sich über ihren Clips bewegen: Hang, Ansage je Gegner, Taumeln, Schütteln, Abgang, Sturz (D458) | `figurgegner.json` → `../src/figur/ansage.ts`, `../src/figur/vierbeiner.ts` → `../tests/gegnerbewegung.test.ts` | Kampfwerte (`gegner/` — Vorlauf, Aktiv, Erholung, Betäubung werden nur gelesen), Massen (`gewicht.json`) |
| Übergänge, Ketten oder Abbruch zwischen Clips bauen; wissen, wo ein Clip ausholt, trifft, ausläuft (D456) | `clipmarken.json` → `../tests/clipguete.test.ts`, `../tools/waffenclips.py` | `waffen/` (ab wann die Regel ketten lässt, ist ein Kampfwert) |
| Verstehen, was geprüft wird | `../src/data/schema.ts`, `../tools/quality.ts` |

## Register

| Pfad | Inhalt |
|---|---|
| `lebendig.json` | D1711 · Abschnitte aus 100STYLE und CMU je Dorfbewohner, Tempo, Ruhe, Überblendung, Blick, Werkstück und Fensterlicht für `?lebendig=1`. Schema `LebendigDaten`. |
| `heftnotizen.json` | D1620 · Notizen der Spielerin zu Wetter, Weg und Pegel für die leere Heftseite. Schema `Heftnotizen`. |
| `creatures/grathorn.json` | Grathorn (Basis Steinbock, Element Stein, Chitinplatten-Gehörn). 3 Mutationsstufen, Spawn an `natural=cliff` ab 900 m, Budget 3.000 Tris |
| `creatures/trafomarder.json` | Trafomarder (Basis Baummarder, alt-tech + faeulnis, Trafostation-Verwachsung). Spawn an `power=substation`, Budget 4.000 Tris |
| `regenten/flussvater.json` | Der Flussvater — Regent von Œntal, Riesenwels mit Kläranlagen-Organik. **Drei Phasen** (wasser → faeulnis → alt-tech/stein), 480 KP. Der Grund, warum Wechseln Pflicht ist |
| `regenten/brutmutter.json` | Die Brutmutter — Regent von Fahlmoos, Kreuzotter mit Inkubator. Drei Phasen (faeulnis → sporen → faeulnis/wasser), 500 KP, Frost als Engpass (D246). **Noch nicht im Spiel:** Region `fahlmoos` fehlt (G-140) |
| `regenten/werksleib.json` | Der Werksleib — Regent im Aschefeld (D886), Dachs mit Kesselhaus. Drei Phasen (brand → alt-tech → brand/faeulnis), 600 KP |
| `regentenkampf/flussvater.json`, `regentenkampf/brutmutter.json`, `regentenkampf/werksleib.json` | D905: Körper, Schläge, Pausen und Leben je Regent im Echtzeitkampf, gemessen mit `../tools/regentsim.ts` |
| `regions/oental.json` | Œntal = Inntal-Süd (Brannenburg/Wendelstein-Fuß). BBox, Regent, Traversal „Klettern", Zielspielzeit 6 Std. D329: Nutzungszustände der drei Referenzhäuser an der Weststraße. D333: Straßenverfall anhand der OSM-Weg-ID sowie Ortstafel und Laternen anhand der OSM-Knoten-ID. **D375:** `flutlinie` 499 m (nur Datum, ADR-0017), `enklave` (Name vorläufig „Die Terrasse“, Bezugspunkt der Abstandsprüfung in `validate`), `verborgeneOrte` (drei, je mit Verhärtetem — nur Datum; Lage und Wege in `../docs/design/BRACHLAND_Enklave_Lage_v2.md`) |
| `regions/aschefeld.json`, `reviere/aschefeld.json` | Aschefeld = Raubling, östlich vom Fahlmoos (ADR-0023). Übergang nur mit `?aschefeld=1`. Acht Reviere, erzeugt mit `npx tsx tools/reviere.ts aschefeld --schreiben` |
| `haltestellen.json` | OSM-Haltestellen für beide Regionen als ID, Breite, Länge. Reproduzierbar mit `tools/strassenpunkte.py --haltestellen` aus denselben OSM-0.6-Auszügen wie die Straßenpunkte. |
| `strassenpunkte.json` | D539: OSM-Knoten für Lampen, Ortstafeln und Tempo sowie aus Wegnamen und `lit=yes` abgeleitete Ausstattung beider Regionen. Erzeugt mit `../tools/strassenpunkte.py`, Herkunft in `../assets/HERKUNFT.md`. |
| `hochrunsthuette.json` | OSM-Anker und entworfene Bauhöhen der Diensthütte Hochrunstfilze. |
| `schieberhaus.json` | OSM-Anker und Maße der gestalteten Wartungsöffnungen am Wehr. |
| `kirchen.json` | D751: Schiff, Chor, Anbau und Turm je Kirche als Ecken des Grundrisses, dazu Turmform, Wandhöhe und Dachneigung. |
| `wildboden-oental.json` | D1724 · Œntal, Standort und Konkurrenz an Zellgrenzen aus `tools/wildboden.ts`. |
| `wildboden-fahlmoos.json` | D1724 · Fahlmoos, Standort und Konkurrenz an Zellgrenzen. |
| `wildboden-aschefeld.json` | D1724 · Aschefeld, Standort und Konkurrenz an Zellgrenzen. |
| `wildwuchs.json` | D1722–D1724 · Pflegezonen, sieben Gesellschaften, Ereignisse, Freiflächen und Bildmarken für den Œntaler Haussaum. |
| `wildbach.json` | D1636 · Œntaler Kartenlinien, Stufen, Abfluss, Ufer und Ton. |
| `stauwehr-stroemung.json` | Lage und Ausdehnung der beiden angeströmten Wasserblöcke, Bachrichtungen am Stauwehr. |
| `stauwehr-baeume.json` | D745: Baumstandorte (Ost, Süd, Höhe des alten Holzes in Metern), gelichtete Stämme und Farnhorste am Stauwehr. Seit D749 die einzige Quelle, der alte Blender-Wald ist aus der GLB entfernt. D1817: `weide` versetzt die vordere Weide (alter und neuer Ort, Drehung, Höhe), nur mit `?wehrziel=1`. |
| `stauwehr-wald.json` | D531: Gruppen aus Findlingen, Totholz und Farn am Stauwehr, jeweils mit Spielkoordinate, Modellvariante, Drehung und Maßstab. |
| `staubecken.json` | D1028: Masse des Staubeckens am Stauwehr in Spielmetern: Umriss, Zuläufe, Riegel mit Scharten, Rinne, Kiesbank und Wendekolk. Der Pegel steht nicht hier, er kommt aus `flutlinie` in `regions/oental.json`; nur die Überschwemmung (`flut`, D1366) hat ihren eigenen. `flut.auslauf` (D1367) sagt, wie tief und wie schnell er nach dem Sieg fällt. |
| `milbinger-substanz.json` | D347: Gartensäume entlang der im DOP20 erkennbaren Pflanzstreifen und örtliche Verfallsstufen der LoD2-Häuser. Dachschäden und Relikte gehören zur Spielwelt. |
| `dorfheute.json` | D1621–D1635 · Annahmen für Epochen, Pflege und Verfall, Bewuchs, Ausrüstung und Asphalt. `muster` benennt Halle 1684, Saat, Nahabstand, Werkbankleuchte, Fotokarten, Putzaufbau, Wiesenmaße, Halmdichten und Wechsel der Rasenstufen. D1700–D1702 ergänzen Ausblendweiten, Giebelefeu und Maße für Hochpass, Regen und Ausbesserung. Schema `Dorfheute`. |
| `massstab.json` | D352: reale Referenzmaße mit Quelle (Efeublatt, Figur, Bordhöhe, Baumhöhen), Schema `MassReferenz`; `../tools/massstab.ts` prüft die gebaute Geometrie dagegen, `../src/world/hausbewuchs.ts` liest die Efeugrösse daraus. Neue Zeile: Spanne, Quelle, `belegt`. |
| `geraetewerte.json` | D1586–D1590 · Physik und Setzungen für die Geräteprobe, Rauch und Kältenebel, Betriebsstoffe und Übungsbestand. Einsätze in `geraete.json`, Schema `Geraetewerte`. |
| `gegnersinn.json` | D1556–D1560 · Kraft, Reibung, Abstand und Reaktion je Jagdweise mit `?gegnersinn=1`. Massen aus `fussspuren.json`. |
| `kampffluss.json` | D1594 · Gleitreibung, Winkel der Schläge und Waffenfamilien der Gegner für `?kampffluss=1`, Schema `KampfflussDaten`. |
| `kampfprobe.json` | D1515 · Reaktion, Streuung, Fehlerquote und Ausdauerreserve für drei Botprofile, Saat, Abstände und Zeitgrenzen. Nur für den renderfreien Durchlauf. |
| `aufgabe.json` | D426: Menschen geben beim ersten Haltungsbruch auf — Rückzug 0,8 m/s (Rückwärtsgehen), bis 5 m vom Rand der Spielerin, nach 6 s ab dem Bruch gehen sie (verschont); bis dahin kann sie ihn noch töten. Schema `AufgabeDaten`, gelesen von `../src/kampf/echtzeit.ts`. Wer nicht aufgibt, trägt `mensch.gibtAuf: false` in `gegner/*.json` (Standard: Menschen geben auf, Tiere nie). Arbeitswerte, nicht am M1 gespielt |
| `reinigen.json` | D376: Werte der Kampfhandlung „Reinigen“ (Story-Bibel v2 §2) — Reichweite, Schwelle/wund, Griffdauer (`halten`), Kanaldauer nach Tiergrösse, Lösen, Verfall, Verwundbarkeit, Markenladung und Fassung, Verhärtete, Band der Griffzahl (`griffe`, D389); Schema `ReinigenDaten`. Die Dauer je Tier steht seit D389 in `gegner/*.json` (`reinigen`), die Grössenformel hier gilt nur noch für Gegner ohne eigenen Block. Hinter dem Schalter `Kampfwelt.marke`, im Spiel noch nicht verdrahtet. Messreihe: `../docs/design/BRACHLAND_Reinigen_v1.md` |
| `trinken.json` | D903: Trinken im Kampf. `bisSchluck` (bis dahin bricht ein Treffer ab), `absetzen` (durch Rolle abkürzbar), `verschuettet`; Messreihe `tools/trinksim.ts` |
| `vorkommen-kollisionen.json` | D617 · Regionen mit historisch gemeinsamen Vorkommenskennungen. |
| `einstellungen.json` | D394: die 18 Einstellungen mit einfachem Wert, die vor dem ersten Fremdtest stehen müssen (Qualitätsstufe, Auflösung, Schatten, Vegetation, Sichtweite, Vollbild, Helligkeit, HUD-Grösse, Lautstärke, Maus, Rennen, Tastensymbole, Lehrhinweise, Richtungskampf, Signalfarbe, Textgrösse) — je mit Werten, Standard, Stufenwerten und heutigem URL-Schalter; Schema `Einstellungen`. **Noch von keinem Code gelesen** (Store nicht gebaut); Herleitung in `../docs/design/BRACHLAND_Menue-und-Einstellungen_v1.md` §6 | **D415:** +3 (S): `blocken-modus`, `gamepad-totzone-links`/`-rechts`; `url` nur noch bei `sichtweite` (mit `urlWerte` 1/1.6/2) — `?schatten=`, `?gras=`, `?belichtung=` messen etwas anderes (Schattenstärke, Realismusschalter, absolute Belichtung) und übersteuern die Einstellung deshalb nicht; neuer Block `automatik` (Qualitätsvorschlag, Arbeitswerte ohne Messlauf). Gelesen von `../src/spiel/einstellungen.ts`. **D427:** +2 (S): `lautstaerke-effekte` (Effekte-Bus des Kampftons, 100 %) und `kamerawackeln` (Zugänglichkeit, 0/50/100 % = aus/gering/voll, Standard 100 %, `?wackeln=`). **D457:** +1 (S): `figurfein` (Zugänglichkeit, Schalter, Standard an, `?figurfein=0`) — schaltet die Bewegungs-Laufzeit `../src/figur/` ab |
| `aktionsblick.json` | D1514 · Winkel, Höhen und Radius der Sichtprobe für `?aktionsblick=1`, Schema `AktionsblickDaten`. |
| `blick.json` | D1809 · Je Figur, wie oft sie im Gespräch wegsieht (0 bis 1) und wie alt sie ist (Tempo der Lider), für `?blick=1`, Schema `BlickDaten`. Küster .9, Schmied .03. |
| `stammstuecke.json` | D1771 · Je Gegenstand ein Stammstück, erlaubte Varianten, ältere Bauten mit Grund. Schema `Stammstuecke`. |
| `belegung.json` | D415/D1511 · Aktionen und Standardbelegung (Schema `Belegung`). Kontext, Tastatur, Maus, Pad und optionale weitere Knöpfe unter `controller=1`. `geteilt` begründet Mehrfachbelegungen, `sperre` schützt Browsertasten und `doppel` trennt Tippen und Halten. Auswertung in `../src/spieler/eingabe.ts`. |
| `belohnungen.json` | D393: **Belohnungs-Kategorie → Gegenstand** (Vertrag mit den Aufträgen: `aufwertung-1..4`, `verbrauch`, `werkzeug`, `waffe`, `ruestung`, `marke`, `wissen`, `zugang`, seit D400 `vital` und `erfahrung`). `mengen`: Gegenstand und Menge je Sprosse der Belohnungsleiter; `unikate`: Vorrat je Region, jedes Stück höchstens einmal; `leiter`: was jede Sprosse bringt. Schema `Belohnungen`, aufgelöst von `../src/spiel/belohnung.ts` (`verteile`). `validate` prüft Art, Einmaligkeit und dass kein Unikat in zwei Vorräten liegt |
| `kartenzeichnungen.json` | D916: was ein gefundenes Blatt in die Karte einträgt, erzeugt von `tools/kartenzeichnungen.ts` |
| `oekonomie.json` | D393: **Aufwertungs-Ökonomie als Entwurf** — Schmiedepreise in Material (Stufe 4 als Vorschlag), Beute je Getötetem, Läuterung und Markenschwellen, ruhiges Revier, Sudflasche, Tausch je Bewohner, Annahmen und einmalige Mengen je Region; seit D400 `brauen` (Dauersude, Bossteile, Beigaben), `erfahrung`, `toeten` (leeres Revier, Verhärtung). Schema `Oekonomie`; das Spiel liest daraus Material und Schmiedepreise (D882), Tausch und Lohn für ruhige Reviere (D899, `?tausch=1`), Flasche und Brauen noch nicht. Rechnung: `npx tsx tools/oekonomiesim.ts`, Herleitung `../docs/design/BRACHLAND_Gegenstaende-und-Aufwertung_v1.md` **D416:** Block `reviere` — `bezug` (wogegen ruhig/leer gemessen werden: `begegnet`, mit Boden `mindestBestand` 0,25 des Bestands) und `nachwachsen` (ab 3 Rasten, 2 je Rast, bis zur Hälfte der Getöteten); gelesen von `../src/spiel/reviere.ts`. |
| `sammelstellen.json` | D907/D908: 42 Fundorte: Fichtenspitzen, Baldrian und Schafgarbe in Œntal und Fahlmoos, Meisterwurz und Enzian (einmalig) im Œntal, dazu Menge und Ruhezeit. Geschrieben von `tools/sammelstellen.ts`, nicht von Hand ändern |
| `techniken.json` | D400: **elf Techniken als Entwurf** in drei Zweigen (Kampf, Reinigen, Bewegung), bezahlt mit Einsicht. Jede nennt, was sie berührt (`anzeige`, `welt`, `traversal`, `oekonomie`, `kampfwert`); wer einen geprüften Wert berührt, muss die Messung nennen (Schema `Technik`). Fünf sind ohne Messung baubar. Kein Grundverb liegt hinter einer Technik (ADR-0007). Das Spiel liest die Datei noch nicht; Herleitung `../docs/design/BRACHLAND_Gegenstaende-und-Aufwertung_v1.md` §13 |
| `waffenteile.json` | D403: **Waffen-Baukasten als Entwurf** — je Familie (Klinge, Axt, Speer) Köpfe und Schäfte mit echter Masse und Länge und einem `anker` (Quelle oder „Überschlag“), vier Materialgüten (= die alten Waffenstufen), drei Härtungen, dazu Zeug (Grundstück × Material × Futter) und Gestalten (rein kosmetisch). Schema `Waffenbaukasten`. `../src/kampf/baukasten.ts` leitet daraus Waffen ab; der Referenzbau ist die heutige Waffe, bitgleich (`../tests/baukasten.test.ts`). D1582 · `werkstatt` enthält Masse und Kontaktbreite der drei Einsätze sowie den Rat der Schmiedin und Materialfundorte. Mit `?waffenbau=1` liefern die Teile die Abweichung von `waffen/*.json`, D420 nutzt die Grundform. Messung: `npx tsx tools/baukastensim.ts`, Herleitung `../docs/design/BRACHLAND_Waffen-Baukasten_v1.md`. D429: Spaltkopf 1,40 kg, Stiel 0,70 kg, langer Stiel 0,87 kg — wie das Modell der Zweihand-Fällaxt |
| `waffenfamilien.json` | D405: **Plan der Waffenfamilien** — acht Familien (drei Bestand, fünf Entwurf) und zwei zurückgestellte, je mit Spielgefühl, Abgrenzung, Verhältnis zum Reinigen, Gewichtsanker, vorhandenen und fehlenden Clips, Messbedarf, Erwerb, Aufwand; dazu `fernkampf` (Bogen, Armbrust, drei Geschosse, Regeln) als ungeprüfter Entwurf zu ADR-0019. D1584 · Gesperrte Probekörper für Schlägel und Einreißhaken. Spielbare Waffen stehen in `waffen/`. Schema `Waffenfamilienplan`; Herleitung `../docs/design/BRACHLAND_Waffen-Baukasten_v1.md` §11–§12 |
| `wirken.json` | D405: **Wirken der Marke als Entwurf** — sieben Funktionen der Armklammer (Lesen, Rufen, Stillen, Stoss, Binden, Schirm, Nachhall), jede kostet Markenladungen und verlangt Markenstufe und Einsicht; `beruehrt`/`messung` wie bei den Techniken. Schema `Wirken`; das Spiel liest die Datei nicht. Herleitung ebd. §13 **D410:** Jeder Eintrag trägt `status`; es gelten nur noch Lesen und Rufen (Sensor, Rückruf), fünf sind `ersetzt` mit `ersetztDurch` — nichts gelöscht |
| `verhaertete.json` | D898: feste Plätze der Verhärteten mit Tier, Stufe, Lage und Faktoren auf Leben und Schaden. Regeln `../src/spiel/verhaertete.ts`, geprüft von `validate`. |
| `kleintiere.json` | D901: Arten, die die Marke ohne Kampf annehmen, dazu Schrecktempo, Beruhigung, Dauer des Griffs und Flucht (D904). Regeln in `../src/spiel/kleintiere.ts`. |
| `erloesen.json` | D1802: ab welcher Befallstufe die Marke nur noch erlöst, als was Erlösen zählt (`zaehltAls`, für die Marke `zaehltFuerLaeuterung`, für die Mönche `zaehltFuerMoenche`), Meldungen. Regeln in `../src/spiel/erloesung.ts`, Vorgabe seit 01.01.2027. |
| `erloesen-saetze.json` | D1802: Sätze der Vorgabe seit 01.01.2027 (`?erloesen=0` = alter Satz): Datei, alter Satz, neuer Satz. Auswahl in `../src/spiel/saetze.ts`, Prüfung in `../tools/satzliste.ts`. |
| `regentenlohn.json` | D1803: wer den Gleiter trägt und welche Freigabe ein Regent gibt. Regeln in `../src/spiel/regentenlohn.ts`, nur mit `?regentenlohn=1`. |
| `fussspuren.json` | D1550 · Lastwechsel, Trittformen und Massen aus D1450, Bodenwiderstand, Feuchte, Verdeckung, Lebensdauer und Reichweite als Setzungen. |
| `tierbiegung.json` | D1815: Wie weit sich Wolf, Keiler und Molch in die Kurve biegen, je Art Obergrenzen, Rumpflänge und Schwung des Schwanzes; Herkunft der Werte steht darin. Regel in `../src/world/tierbogen.ts`. |
| `tiergang.json` | D1057: Wie schnell frei laufende Tiere wenden, je Grösse, ruhig und erschreckt; welche Arten durch Wasser gehen. Regel in `../src/world/tierkurs.ts`. |
| `regenbild.json` | D1666 · Stoffreaktion, Schutz, Radlauf, Wasserfilm und Tropfen für `wetter=1&regenbild=1`, Schema `Regenbilddaten`. |
| `wetter.json` | D1596–D1600 · Saat, Häufigkeiten, Wetterprofile, Wasserhaushalt, Wirkungen und Schutzorte. Schema `Wetterdaten`, Annahmen in `../docs/PHYSIK.md`. |
| `physik.json` | D1528–D1534 · Naturgrößen und Setzungen der Physikprobe, Schema `Physik`, Herleitung in `../docs/PHYSIK.md`. D1561 · Tagesfenster und Luftwerte aus D1068 für den Mittagshimmel. |
| `bewegung.json` | D412: **Bewegungswerte der Figur** nach den Entscheidungen D411 — Laufschritt 4,2 und Rennen 8,5 m/s (`rennenProbe` 7,0 / 8,5 für `?renntempo=` am M1), Reiten 5 / 13, Klettern 1,0 m/s bei 13,75 m Reichweite, Gleiter 3 : 1 und 4 m/s, Fall (schadlos bis 4,5 m, tödlich ab 15 m, Rolle 0,5 mit Rollfenster 0,3 s seit D413, Endgeschwindigkeit 53 m/s), Kälteuhr (240 / 600 s, Anzug = `tauchzeug`); **Entwurf, von keinem Code gelesen:** `tauchen` (2,25 m/s, Luft als Vorrat) und `tragtier` (das letzte verwilderte Tragtier des Försterhofs, 450–500 kg, `kampfwerte: null`; seit D413 liest `../src/spiel/reiten.ts` seine Masse für `traegt()`). Jeder Block mit `real`, `warum`, `quelle`; Schema `Bewegung` prüft Reihenfolgen und die Traglast, `validate` die Querverweise. Gelesen von `../src/spieler/tempo.ts`, `ausdauer.ts`, `gleiten.ts`, `bewegung.ts`, `../src/spiel/reiten.ts` |
| `kampfton.json` | D427: **Kampfton** — elf Bänder (Schwung leicht/schwer, Treffer Fell/Rinde/Stoff/Metall, Block, Parade, Rolle, Schritt, Griff) mit je 2–3 Dateien unter `../public/ton/kampf/`, Grundpegel und Streuung (± Pegel, ± Halbtöne); Oberfläche je Gegner (Tiere Fell, Wurzelkeiler und Übungspfosten Rinde, Menschen und Spielerin Stoff, gedeckte Linie Metall — Setzung), Pegel erlittener Treffer nach Schaden, Abspielrate 0,6–1,6. Tonhöhe und Pegel nach Masse aus `gewicht.json` `ton`. Schema `Kampfton`; `validate` prüft Datei und Herkunft. Gelesen von `../src/ton/kampfton.ts`. D1831 · Sieben Trittarten mit Dateien, Pegel, Streuung und Tempogrenzen. Alle verwenden vorerst dieselben drei Kenney-Aufnahmen. |
| `hauszugang.json` | D1498 · Breite, Prüftiefe, Höhen- und Hanggrenze sowie Einbindung der Podeste für `?hauszugang=1`. Schema `HauszugangDaten`. |
| `kamerafrei.json` | D1506–D1510 · Radius, Nachlauf, Ausweichwinkel, Haltezeit und Weitwinkel der Spielkamera. Setzungen für `?kamerafrei=1`, Schema `KamerafahrtDaten`. |
| `gewicht.json` | D420: **Gewicht spürbar machen — nur Darstellung, kein Kampfwert.** Physik des Schlags (Leistung 600 W, Zweihand ×1,4, Bogen 120°, Stossweg 0,6 m, Bremsmoment 60 N·m, Unterarm 0,3 m — Überschläge), Körper je Waffe (Klinge, Axt, Saufeder aus dem Baukasten-Referenzbau; Hirschfänger, Langes Messer aus dem Modell D414), Massen der Gegner (Jagdverband), Trefferstopp 30–120 ms nach Impuls, Kamerastoss, Reaktion (Δv = J/m), Ton, Halt im Clip. Jeder Block `real`/`warum`/`quelle`. Schema `Gewicht`, gelesen von `../src/kampf/gewicht.ts`; im Spiel noch nicht verdrahtet |
| `figurenwahl.json` | D1601–D1608 · Vorlagen, Formgrenzen in mm, Körpergröße in cm und Farbfelder im Figureneditor. Schema `FigurenwahlDaten`. |
| `figurlaufzeit.json` | D1840 · `stoffgang` für `?stoffgang=1`, sechs Stoffe in SI, Nässe, Windlast und Tasche. Schema `StoffgangDaten`, Herkunft bei den Werten. D1485–D1489: Nahbereich und Form der Gelenke. D457: **Laufzeit der Bewegung — nur Darstellung, kein Kampfwert, kein Tempo.** Dauer je Übergangsart (Inertialisierung, 0,10–0,25 s), Gang (Rückfall-Tempo der Clips `Walk` 1,03 / `Run` 2,07 m/s — gemessen wird beim Laden —, Grenzen für Schrittfrequenz 0,6–2,2 und Schrittweite 0,7–1,4), Fuss (Standhöhe, Halt höchstens 10 cm, Lösen 70 ms, Neigung höchstens 22°), Neigen (Anteil der Kurven- und Schublage, Grenzen), Drehkette (Halbwerte Kopf/Schultern/Hüfte), Blick (Grenzen, Anteile), Atem, Trefferantwort; Schema `Figurlaufzeit`. **D461:** `gang.stufen` (Gangarten der Spielfigur `Koerper_Gang` 1,40 / `Koerper_Laufschritt` 4,19 / `Koerper_Sprint` 8,49 m/s, Rückfall — gemessen wird am Aufstandspunkt), `gang.sohle` (Fersenkante und Ballen gegen die Knochen), `gang.rennen` 4,04 (Rückfall für `Run` seit D460), `landung.clipRolle`/`rolleAb` (Lande-Rolle = `Koerper_Rolle` ab Bild 5), `sprung` (Abdruck, Flughaltung, `fallAb`), `wenden` (Wenden im freien Stand: `an`, Schwellen 60° / 135°, Rumpfanteil, Clips), `uebergang.luft`. Gelesen von `../src/figur/werte.ts`; Herleitung `../docs/design/BRACHLAND_Waffenbewegungen_v1.md` §8.6, §10.6. Arbeitswerte, am M1 in Bewegung noch nicht gesehen D1840 · Kettenlängen, Rand, Dämpfung und Rücklaufzeiten mit Herkunft in `stoffgang`. D1845 · stoffschatten enthält den leuchtdichteerhaltenden Farbabgleich des Umgebungslichts für gangkleid. |
| `koerpergroessen.json` | D1767: **Körpergröße je Bau in m** (Schema `Koerpergroessen`). `groesse` ist der eine Wert, an dem eine Figur im Ganzen wächst oder schrumpft, `roh` die gemessene Höhe ihres Baus davor. Bisher der Wirt mit 1,70 m. Gelesen in `../src/spieler/koerpermass.ts`, geprüft in `../tests/koerperbild.test.ts` |
| `figurgegner.json` | D458: **Körpersprache der Tiere und Gegner — nur Darstellung, kein Kampfwert.** `vierbeiner` (Drehkette, Rumpf am Hang: Nicken ≤ 28°, Rollanteil 0,4, Streckreserve, Kopfausgleich; Gang: Rate 0,5–1,8 gegen das gemessene Cliptempo, Hysterese), `uebergang` (Inertialisierung je Wechsel), `ansage.profile` je Gegner-Bauplan (`zurueck`, `hoch`, `nickGrad`, `kopfGrad`, Scharren, Zittern, Seite der Linie, `anstieg`, `ketteAnteil` — Endwerte von Keiler/Grathorn/Wolf = D169–D171), `taumel` (Pendel nach Körperhöhe), `schuetteln` (Frequenz nach Masse), `abgang` (Wende, Halten der Aufgabe), `sturz`; je Block `real`/`warum`/`quelle`. `npm run validate` prüft das Schema `Figurgegner` und dass jeder Gegner ein Profil hat |
| `clipmarken.json` | D456: **Marken in den Clips der Spielfigur — nur Darstellung, kein Kampfwert.** Je Waffe die eine Hut (`Klinge_Stand`, `Axt_Stand`, `Speer_Stand`, `Messer_Stand`, `Hirsch_Stand`), je Clip `waffe`, `art`, `beginn` (hut/anlauf/frei), `ende` (hut/gehalten/schleife/liegt), `bilder`; je Hieb und Stoss `einstieg`, `scheitel`, `durchzug`, `kette` (Kettenpose), `halt`, `vorn` — alles Bildnummern bei 24/s wie in `../tools/waffenclips.py`. Schema `Clipmarken` (`../src/data/schema.ts`), geprüft von `npm run validate` und `../tests/clipguete.test.ts`; gelesen von der Laufzeit (D457) **D457:** gelesen von `../src/figur/clipmarken.ts` (`einstieg`, `kette`, `halt`) für Ketten ohne Rückkehr in die Hut **D460:** dazu vierzehn Clips der Fortbewegung (`Koerper_Gang` … `Koerper_Schwimmen`, mit eigener `bildrate`: Beginn bei 0 s, Bild b bei (b − 1) / Rate) und drei Trage-Huten (`Axt_Trage`, `Speer_Trage`, `Messer_Trage`) |
| `geraete.json` | D410: **Geräte mit Elementangriffen als Entwurf** — sechs Geräte, je ein Element aus `ELEMENTE` (kein zweites System), je zwei bis drei Aufsätze mit Form, Reichweite (höchstens 4 m), Schaden und Haltung in leichten Klingenhieben, Zustand und Verbrauch; dazu was das Ding real ist, wo das Spiel abweicht, Risiko für den Träger, Betriebsstoff, Erwerb, Clips, Messbedarf. Schema `Geraete`, Rechnung `../src/kampf/geraete.ts`. D1586–D1590 lesen die Einsätze für die Probe. Herleitung `../docs/design/BRACHLAND_Waffen-Baukasten_v1.md` §16–§23 |
| `hofbaukasten.json` | D360: Maße, Farben und Verfallswerte des Inntaler Einfirsthofs für `../tools/hofbaukasten.py`, Schema `Hofbaukasten`. Jede Zahl mit Quelle (Bauwelt-Notiz, Ledger) oder `annahme: true`; `npm run validate` lehnt eine Zahl ohne Beleg und ohne Kennzeichnung ab. |
| `hofbauten.json` | D363: welche OSM-Gebäude (Index in `welt.gebaeude` je Region) ein Hof-Baukasten-Modell ersetzt, mit Saat, Stufe und Grund; Schema `Hofbauten`, `npm run validate` prüft, dass `public/bauten/<modell>.glb` existiert. |
| `regions/fahlmoos.json` | Fahlmoos = Kollerfilze und Rosenheimer Becken (Raubling/Kolbermoor), eigene Karte nach ADR-0014. Regent Brutmutter, 6 Œntal-Arten als Platzhalter (G-144), Traversal „Wasser“ (UNKLAR), `nachbarn`: Œntal im Süden |
| `creatures/nebelgams.json` | Nebelgams (Gams, Stein, Silikat-Hufe). 2 Stufen, `natural=scrub`, schnellster Steinträger |
| `creatures/kiemenbiber.json` | Kiemenbiber (Biber, Wasser, Filterkiemen-Kragen). 3 Stufen, `waterway=stream` — im 96er-Raster praktisch nicht vorhanden, siehe Ledger G-22 |
| `creatures/sporenhahn.json` | Sporenhahn (Auerhahn, Sporen, Sporenfächer). 3 Stufen, `landuse=forest`. Konter gegen Flussvater-Phase 1 |
| `creatures/myzelmolch.json` | Myzelmolch (Feuersalamander, Sporen, Leuchtmyzel-Adern). 2 Stufen, `natural=wood`, Glaskanone |
| `creatures/wurzelkeiler.json` | Wurzelkeiler (Wildschwein, Holz, Wurzelpanzer). 3 Stufen, `landuse=meadow` — die häufigste Kreatur der Region |
| `creatures/linsenuhu.json` | Linsenuhu (Uhu, Alt-Tech, Facetten-Linsenaugen). 2 Stufen, `natural=cliff`, **nur nachts** |
| `creatures/spuerfuchs.json` | Spürfuchs (Fuchs, Alt-Tech, Sensor-Fell). 3 Stufen, `landuse=farmyard`, schnellste Kreatur des Kapitels |
| `creatures/moderotter.json` | Moderotter (Kreuzotter, Fäulnis, Fäulnisdrüse). 2 Stufen, `waterway=ditch` — kommt im aktuellen Raster **nicht** vor, Ledger G-22 |
| `creatures/firnhase.json` | Firnhase (Schneehase, Frost, Frostkristall-Fell). 2 Stufen, `natural=scree` ab 1000 m. Einziger Frost-Konter gegen Flussvater-Phase 2 |
| `moves/` | 53 Moves mit eigenem Index — Aufbau, Bänder und Zuordnung zu den Linien stehen in `moves/_INDEX.md` |
| `gegenstaende/` | 57 Gegenstände mit eigenem Index, darunter zwei nur mit `?ausruestung=1` (D1578) — Heilung, Wiederbelebung, Reinigung, Fanghilfen, Fokus, Reinkultur-Komponenten (D240); seit D393 Material Stufe 1–4, Werkzeuge, Zeug, Fundwaffen, Wissen, Zugang, Zutaten, Eichsiegel; seit D400 Bruchstücke und Bossteile für Dauersude, vier Beigaben, Einsicht; seit D410 vier Betriebsstoffe für Geräte. Siehe `gegenstaende/_INDEX.md` |
| `fragmente/` | Fundstücke an OSM-Orten mit eigenem Index — die Geschichte der Region, ohne Sprecher. Siehe `fragmente/_INDEX.md` |
| `orte/` | Zufluchten und Bewohner an OSM-Gebäuden; seit D375 die Enklave auf der Hangterrasse und Zufluchten in Ringen darum. Siehe `orte/_INDEX.md` |
| `bewohner/` | D862 · Tagesablauf mit Plätzen und Fußwegen, Bemerkungen im Vorbeigehen. Siehe `bewohner/_INDEX.md` |
| `gespraeche/` | D862 · Gespräche als Graph mit Bedingungen, Wahl und Folgen (ADR-0022). Siehe `gespraeche/_INDEX.md` |
| `wanderfiguren/` | **Fraktionsfiguren mit Stationen** (D375, Story-Bibel v2 §5): je Fraktion eine je Region, drei bis fünf Stationen, zieht mit dem Weltzustand weiter. Siehe `wanderfiguren/_INDEX.md` **D405:** Der Zähler (`zaehler.json`) trägt an seiner `eingriffe`-Bedingung `gewichte` — getötet 1, gereinigt 0,25 (D404); `../src/spiel/wanderfiguren.ts` rechnet damit **D416:** Station 4 des Zählers endet mit `misstraut` (Stufe „vertraut“). |
| `enden.json` | D801 · **Die drei Enden**: Fäden je Region, Schwelle, Ort der Entscheidung, Bildfolgen. Vorgabe aus (`aktiv`), zur Probe `?enden=1`. Rechnung in `../src/spiel/enden.ts`, Ort und Vorgabe offen (A-59) |
| `stueck/` | D809 · Das Stück der 20 Minuten, „Der Eimer“, hinter `?stueck=1`. Siehe `stueck/_INDEX.md` |
| `fahlmoos-zuwanderung.json` | D639 · Abgleich der Grundvorkommen mit Donoren und zwei erreichbaren Zielplätzen. |
| `reviere/fahlmoos.json` | D639 · Bestandszahlen der Filze und Grenze zum Nordhang. |
| `reviere/oental.json` | D416: **Reviere des Œntals als Daten** (Schema `Revierkarte`/`Revier`) — 13 Reviere im 64×64-Raster der Region (ein Zeichen je Zelle, ~62 m), erzeugt von `../tools/reviere.ts` (Kerne von Hand mit Begründung, Grenzen nach Weg: Naismith-Steigung, Flutlinie 499 m als Wand). Je Revier Zufluchten, verborgene Orte, Fläche, Höhe, Anteil unter der Flut, erwartete Tiere je Kreatur (`verteileKreaturen`, Seed 7), Nachbarn. `validate`: lückenlos, zusammenhängend, Nachbarn symmetrisch und gleich der Zellkante, jede Zuflucht in genau einem Revier. Gelesen von `../src/spiel/reviere.ts` über `../src/data/inhalte.ts` (`REVIERWELT`) |
| `strecken/` | **Lehrstrecken** (D390, Story-Bibel v2 §6 Schritt 0): der Weg vom Spielbeginn zur Enklave als Folge von Stationen — Lektion, Gegner (Art und Zahl aus `gegner/`), Bild oder Fundstück, Zuflucht, Wege. D604 liest Start und Ankunft, D1545 mit `?lernbogen=1` auch die Kampfstationen. Siehe `strecken/_INDEX.md` |
| `auftraege/` | 23 Aufträge (D392: vier Figurenaufträge mit Belohnungsvertrag `lohn`, `docs/design/BRACHLAND_Quests_v1.md`; D391: zwei Nebenaufgaben für Kletterzeug und Reittier vorbereitet; seit D393 mit `kletterzeug` und `halfter` als Belohnung) — der kritische Pfad bis zur Heilung (D240); Zielart `reinige` statt `fange` seit D375. Fortschritt wird aus dem Spielstand abgeleitet, nicht mitgeschrieben. Siehe `auftraege/_INDEX.md` |
| `waffen/` | 3 Waffen des Echtzeitkampfs (Klinge, Axt, Speer) — Phasen, Bogen, Wirkung je Schlag (ADR-0008, D191). Siehe `waffen/_INDEX.md` |
| `gegner/` | 11 Gegner des Echtzeitkampfs (Übungsgegner, 7 Tierprofile, 3 Menschen) — Schlag, Kette, Linien, Leben, Haltung, Körper (ADR-0007, D194). Siehe `gegner/_INDEX.md` |
| `creatures/alpenmurmel.json` | Alpenmurmel (Alpenmurmeltier, Stein, Erdpilz-Rückenpolster). 3 Stufen, `landuse=meadow` ab 700 m |
| `creatures/schneehuhn.json` | Alpenschneehuhn (Frost, Frostfeder-Fächer). 3 Stufen, `natural=scree` ab 950 m — zweite Frost-Linie neben dem Firnhasen |
| `creatures/k7-wolf.json` | **K7** (Wolf, alt-tech + frost, Klemmrippen-Rückenmodul) — die **erste Zuchtlinie**. 3 Baustände a/b/c statt Mutationen, `landuse=industrial`. Flache Werte ohne Ausreißer, angreifbar über das Element (Stein ×2), nicht über die Zahlen. Bringt die vier neuen Moves `haltebiss`, `kuehlrippen`, `reifriss`, `sterilgang` mit |

## Stand Œntal

**12 von 35** geplanten Kreaturen: die 10 Wildling-Linien aus Kapitel 1, der
Trafomarder als einziger Verwachsener und die K7 als erste Zuchtlinie. Es fehlen
weitere Zuchtlinien und die Verhärteten. Damit sind **7 Elemente** vertreten, und
jede Phase des Flussvaters hat einen Konter.

**`brand` fehlt mit Absicht.** `../docs/design/BRACHLAND_Roster_Kapitel1.md`: „Brand
existiert in Kapitel 1 nicht" — das Element gehört ins Aschefeld, und eine
Brand-Linie hier würde jener Region ihr Alleinstellungsmerkmal nehmen. Der Preis
steht ebenfalls dort: Flussvater-Phase 2 ist dadurch **nur über Frost** konterbar.
`npm run quality` sagt beides an und blockt eine Brand-Linie im Œntal (G-62).

### Was `npm run vorkommen` dazu sagt

Die K7 steht mit **3 Vorkommen** in der Region. Das ist kein Fehler, sondern der
Zuschnitt ihrer Zone: `landuse=industrial` deckt 0,08 km² von 15,9 km² ab. Eine
Wachlinie steht am Werk, nicht im Wald (D69). Damit man sie überhaupt findet, zeigt
seit `die-runde.json` ein Auftrag dorthin — der Geber sitzt am Werkstor.

Zwei Linien standen zwar in den Daten, kamen aber im gebauten Weltraster praktisch
nicht vor: `kiemenbiber` und `moderotter`. Ursache war die Rasterung von Bächen,
nicht die Auflösung; behoben, heute 33 und 17 Vorkommen. Ledger G-22.

## Definition of Done (neuer Inhalt)

- **Input:** JSON im passenden Unterordner
- **Output:** `npm run validate` grün, `npm run quality` ohne **neuen** Blocker
- **Fehlerfall:** Schemafehler → Datei korrigieren, **nicht** das Schema aufweichen
- **Rollback:** Datei löschen; nichts referenziert sie hart
