---
last-reviewed: 2026-11-23
shelf-life-days: 90
owns: *.test.ts
---
# tests — Was festgehalten wird (_INDEX)

> Läuft über `tsx`, kein Testframework. Jede Datei ist ein Programm, das Zeilen
> ausgibt und mit Code 1 endet, wenn etwas nicht stimmt. `npm run test` hängt sie
> aneinander, `make check` ruft das auf.
>
> **Kein Test hier prüft, dass Code läuft.** Sie prüfen Aussagen, die man beim
> Ändern versehentlich umkippt — und fast jede davon steht hier, weil sie schon
> einmal falsch war.

## „Lies-wenn"-Routing

| Deine Aufgabe ist … | Lies |
|---|---|
| D1711 · Werkzeuggriff, Werkstückkontakt, Ablage und Freigabe der Modelle. | `werkstattaufnahme.test.ts` |
| D1711 · Clipbindung aller sechs Gestalten, Werkbank, Finger, Mixerübergabe und Gespräch. Hängende Hände neben der Kleidung, verschränkte Arme aus der geprüften Haltung (D1739). | `lebendigclips.test.ts` |
| D1711 · Auswahl nach Kleidung und Ort, 90 s Ruheanteil, Pausen, Einzel- und Paarsperre sowie Zuwenden. | `lebendig.test.ts` |
| D1709/D1710 · 48 Phasen am gepackten Schneider-Förster und der Schmiedin. Dreiecksabstände einschließlich verdeckter Hemdflächen, Auflage der Feile und Handfreiheit. | `standstoff.test.ts` |
| D1709 · Standclips, Sohlentreue, Schwerpunkt, Stützlast, Hand- und Stoffkontakte, Gelenkgrenzen, Armumfänge, Ellbogenvolumen und unveränderte Punktpuffer an sechs Bewohnern. Mit `--tempo` zusätzlich CPU-Grenze von 0,1 ms je Figur. | `standhaltung.test.ts` |
| D1735 bis D1739 · Der Wirt im umgepassten Schnitt: Schalter, Kragen auf der Weste und am Hals, Taschen, Ausschnitt, Spitzen und Ruhehaltungen. Dazu die Gewichte der Schürze der Magd ohne Sprung. | `wirtschneider.test.ts` |
| D1710 · Kragenmaße, Naht, Öffnung, Spitzenauflage, Knöpfe und Durchblick am V des gepackten Schneider-Modells | `kragen.test.mjs` |
| D1721 · Meshopt-Export, Scanbreiten, WebP-Speicher, Budgets, GLB-Zugriffe, Kollisionshüllen, Regenschatten und gebogene Brüstungsbretter | [hausspiel.test.py](hausspiel.test.py) |
| D1721 · Reihenende 1018 mit Scanbruch, Laibung und Schwelle, Efeu am Holz, Stammhüllen, Kraut und freiem Weg. D1730 · Himmelsraster und Stoffe des Vorlagenlaubs | [reihenbau.test.py](reihenbau.test.py), [Steildach](reihendach.test.py), [wandefeu.test.py](wandefeu.test.py), `reihengarten.test.ts` |
| D1720/D1721 · Querfirst, Brandwand, Einbauten, Putzbruch, Glas und leere Stöcke, Efeuanschlüsse, Kernlaub mit Rindenkreuzungen, Trauflaub mit Sockel, Außenholz, Einzelblattansätzen und Aussparungen, Blattkarte312 mit lokalen Adern, Efeudach375 mit Innenlage und gemeinsamen Fächern, Efeupolster359 mit gemeinsamer Belegung und Überlagerung, Trieblage348 mit gemeinsamer Lage und formtreuer Versetzung, Laubgruppen336 mit Haftung, sechs gemeinsamen Spitzen und Dreiecksvergleich, Blattdeckung326 mit Nahprofil und Spitzen am selben Ansatz, Laubinseln307 mit Deckung und Trägervergleich, Ranklaub303 mit Anschluss und Wiederholungsprüfung und drei Stufen ohne Blender | [siedlung.test.py](siedlung.test.py) |
| D1720 · Baugruppen, Ladenbänder, Auflager, Kippkante der Scheite, geschlossene Bruchkanten, Mauertexel und Netztiefen, Splitterkonturen und Gruppierung, Putzvolumen, ungestreckte Wandfelder, Detailkamera und Dreieckszahlen ohne Blender | [hausbau.test.py](hausbau.test.py) |
| D1690 · Formbund, Hemdüberwurf, verdeckter Saum, Leiste und freie Ärmel | [bund.test.py](bund.test.py) |
| D1690 · 5–50 mm Melierung, Scanstreuung, Farbgrenze, Außenlagen, Käfig, echte Bahnen falls vorhanden, Schnittkanten, Richtung der UV, Rückweg aus GLB in Meter, Dreiecksvorgaben und Fehlerfälle bei offener Naht | [tragbar.test.py](tragbar.test.py) |
| D1690 · Hautgewichte am Lot, Zugausgleich mit zwei festen Nahtpunkten, Hosenbein an der versetzten Mittelnaht, Vererbung an Loden, Hemdrand, Deckung am Armloch und Nahtschutz, Rückbindung einschließlich Normalen, Probelauf mit künstlichen Bahnen über den GLB-Export bis zum Spiel-Lader, Originalkarten der Stiefel byteweise | [einkleiden.test.mjs](einkleiden.test.mjs) |
| D1690 · Schalter für beide Entfernungen, Stoffmaske, Leinen, Lodenfilter mit drei Wellenlängen, Wollsaum, Stiefel, die vier ausgelieferten WebP-Karten und den Rückfall bei fehlenden Scans, Steppnaht und Ärmelnormalen | `schneiderstoff.test.ts` |
| D1690 · Sechs Spielhaltungen am Försterskelett, Schaftüberdeckung, Saum- und Westenzugabe, Rücken-, Schulter- und Kragenabstand, Kragenumlauf, freie Spitzen und Kontakt zur Passe, sichtbare Rückseiten mit Innenstoff, Gewichtssummen, Hautlot mit Raumwinkel und Rohwert, Schnittpaare auch an Gürtel, Bund und Stiefeln, Hauptdehnung und zehn längste relative Kantenzuwächse. Mit lokalen GLBs beide Budgets und über `--schritte` je 24 Gang- und Laufphasen prüfen. `--arme` prüft alle Bewohnerclips an acht Zeitpunkten je Clip auf Achseneinschluss, Querschnitt, Ellbogenabstand, Hautdurchtritt und Hauptdehnung. R8 prüft in `Idle_Ruhig` zusätzlich die Reihenfolge der Arme, Auflage an Bauch und Gegenarm, Verdeckung der rechten Hand, Außenradius und mit Schnittkörper die äußere Ellbogenluft. R9 prüft Breite und Dicke aller drei Umschläge, Eckenradien, Zwirnlängen und Flickenauflage, die fünf linken Fingerkuppen einzeln, die Beugung der Langfinger und Schnittpaare Hemd/Weste in acht Atemphasen. Dateigrenze 4.640 KB. | `schneiderbewegung.test.ts` |
| D1690 · Armlochtiefe und seitliche Abdeckung des Hemdrumpfs mit bewegten Sichtstrahlen in der Armprobe | `schneiderseite.ts` |
| D1690 · 1.000 Skelettaktualisierungen mit Unterarmdrall, Saum, Ärmel und Korrekturformen, Grenze 0,3 ms im Mittel und keine Änderung der Punktpuffer | `schneidertempo.test.ts` |
| D1686–D1688 · Innen-, Außen-, Schritt- und Bundnähte, Öffnungen, Beinstellung und Zugaben, Wadenbogen, Einschlag, Schaftauflage zwischen Saummarken, Knickwinkel an Nähten, Besatzlasten, Biegeenergie, Druckfeder und Kräfte der Hose | [hose.test.py](hose.test.py) |
| D1680–D1682 · Kräfte, Drehmoment, Loslassen, Reibung, Flächenkontakt, Nahtlängen und Stichpaare der Weste, Armloch mit Prüfzylinder, offene Front, Stehkragen, Masse mit Futter, Ruhelängen, Kragenbogen, Besatzflächen und Zusatzlast, Knopfpaare, Stoffkarten und Lagenfolge im lokalen Hemdexport prüfen | [weste.test.py](weste.test.py) |
| D1656–D1663 · Vergleich mit dem Zuschnitt der sechsten Runde, seitliche Kragenbreite, Stegneigung unter Zug, Höhe, Halsluft und Öffnung am Kegel, Spitzen auf schräger Auflage, Nahtpaare, Einhalteweite, Zugaben, Manschettenfalten, Schlitz, Saum, Kellerfalte, Bruchkanten, offener Hals, Kragenabstand, Armloch, Dreiecke, offene Ränder, Heftlage und erstes Simulationsbild des Hemds prüfen. Mit lokalem GLB auch die Startlage am Körper, mit NumPy die einseitige Kragenauflage, Lagenfolge, Manschettenweite, statische Zugbegrenzung und den Schwerpunkt. | [schneiderei.test.py](schneiderei.test.py) |
| Durchgang, Rückwand und Decke der Biberklause sowie Maßstab und Bodenanschluss der Lesesteine prüfen | `felskammer.test.ts` |
| Ausgelassene Instanzreihen der drei Grasringe und bitgleiche Feldtexturen beim Nachziehen am Stauwehr prüfen | [grasreihen.test.mjs](grasreihen.test.mjs) |
| Konstant gewordene Farb-, Normalen-, Rauheits- oder Metallkanäle bei intakter Texturbindung | `figurenmaterial-kanaele.test.mjs` |
| GLB-Materialexport, UV-Sätze, gebundene Bilder und ausdrückliche Materialvorgaben | `figurenmaterial.test.mjs` |
| Figurenvergleich mit Spiel-Soll, Quellhash, sichtbarem Maß, fehlenden Referenzen und konstantem Metallkanal | `figurenvergleich-spiel.test.mjs` |
| Bildzeitgrenzen der 152-m-Hofroute prüfen | [hofwertung.test.mjs](hofwertung.test.mjs) |
| Hausfront-Räume, Fenster-UV oder Haus/Garten-Attribute ändern | `hausfront.test.ts` → `../src/world/terrain.ts`, `../src/world/baender.ts` |
| Referenzhaus oder lokale Bauteile ändern | `referenzhaus.test.ts` |
| Hofauswahl oder freie Eingänge ändern | `hofhaeuser.test.ts` |
| Sichtfenster für das Wasserspiegelbild ändern | [spiegelausschnitt.test.ts](spiegelausschnitt.test.ts) prüft Nahgrenze, Teilsicht, leere Sicht und Filterpixel bei versetzter Kamera. |
| Große Kachelpuffer stückweise laden | `kachelupload.test.ts` | D725: höchstens 2 MB je Bild, Inhalt vollständig, verworfene Aufträge schreiben nicht mehr |
| Geometriepuffer gruppieren und kopieren | `kachelgruppen.test.ts` | D311: Puffer bei Sortierwechsel behalten. D328: gestaffelte Kopien ergeben identische Indizes, Attribute und Hüllkugeln. Enge Hüllbox für starre Stauwehr-Netze in Farb- und Schattenpass. |
| `hausindex.test.ts` |
| Materialarbeit im Hofshader sparen | `hausspar.test.ts` |
| Fensteröffnungen, Scheibentiefe und Laibungen ändern | `fenstertiefe.test.ts` → `../src/world/terrain.ts` |
| Lagerton oder Audio-Freigabe bei erster Eingabe ändern | `lagerton.test.ts` → `../src/ton/lagerton.ts` |
| EZ-Baum-LOD bei schnellen Richtungswechseln ändern | `ezlod.test.ts` → `../src/scenes/ezlod.ts` |
| Geometriekompression oder Bauwerk-Export ändern | `bautenpack.test.ts` → `../tools/bautenpack.ts` |
| Kampfregeln, Elemente, Fokus oder Phasen ändern | `battle.test.ts` → `../src/engine/battle.ts` |
| Echtzeitkampf: Fenster, Reichweiten, Kosten, KI ändern | `echtzeit.test.ts` → `../src/kampf/echtzeit.ts` |
| Waffenclips oder ihre Regelzeiten ändern | `waffenclips.test.ts` → `../tools/waffenclips.py`, `../src/kampf/echtzeit.ts` |
| Axt-Griff, Gleiten am Stiel oder Schneide der Axtclips ändern (D429) | `axtgriff.test.ts` → `../src/kampf/waffenhand.ts` `gleiteAmStiel`, `../tools/waffenclips.py`, `../tools/waffenmodelle.py` |
| Anhalten der Bildschleife (`frameloop`), Sprünge bei Menü oder Fundstück, R3F-Update | `pausenuhr.test.ts` → `../src/spieler/pausenuhr.ts` |
| Kamera an Türen und Wänden, Hüttenkollision | `tuersturz.test.ts` → `../src/kampf/sichtlinie.ts` `kameraVersperrt`, `../src/world/hochrunst.ts` `hochrunstSturz` |
| Clips der Spielfigur bauen oder ändern, Marken für Ketten und Übergänge lesen (D456) | `clipguete.test.ts` → `../tools/waffenclips.py`, `../tools/weltformel.py`, `../content/clipmarken.json`, `../public/figuren/held/held-clips.glb` | `waffenclips.test.ts` (Schlüssel), `axtgriff.test.ts` (Axt) |
| Trefferstopp, Kamerastoss, Reaktion, Ton oder Nachschwung nach dem Gewicht ändern (D420) | `gewicht.test.ts` → `../src/kampf/gewicht.ts`, `../content/gewicht.json`; Nachschwung der Clips in `waffenclips.test.ts` |
| Trefferstopp im Kampf je Waffe, Kamerastoss der Kamera, Reaktion des Leibs, Einstellung Kamerawackeln (D427) | `trefferwucht.test.ts` → `../src/kampf/echtzeit.ts` `trefferstoppVon`, `../src/kampf/kamerastoss.ts`, `../src/kampf/gewicht.ts` |
| Laufzeit der Bewegung: Übergänge (Inertialisierung), Ketten, Ebenen, Fuss am Boden, Gang ans Tempo, Neigen, Drehkette, Blick, Atem, Trefferantwort (D457) | `figurlaufzeit.test.ts` → `../src/figur/` (alle Module ausser `laufzeit.ts`), `../content/figurlaufzeit.json` |
| Bewegung der Tiere und Gegner: Rigplan Vierbeiner, Rumpf je Beinpaar (auch am echten Skelett), Gang ans Tempo, Ansage an die Phase gebunden, Taumeln, Schütteln, Sturz, Wende, Landezustand (D458) | `gegnerbewegung.test.ts` → `../src/figur/vierbeiner.ts`, `ansage.ts`, `landung.ts`, `laufzeit.ts`, `../content/figurgegner.json` |
| Fortbewegungs-Clips in der Laufzeit: Tempo am Aufstandspunkt, drei Gangarten, Schrittabgleich, Sprung, Lande-Rolle, Wenden im Stand (D461) | `gangclips.test.ts` → `../src/figur/fortbewegung.ts`, `sprung.ts`, `wende.ts`, `landung.ts`, `laufzeit.ts`, `../content/figurlaufzeit.json`, `../public/figuren/held/held-clips.glb` |
| Kampfton: Bänder, Dateien, Herkunft, Tonhöhe und Pegel nach Masse, Variation (D427) | `kampfton.test.ts` → `../src/ton/kampfton.ts`, `../content/kampfton.json` |
| Schwierigkeit prüfen (ganze Kämpfe mit Reaktionszeit) | `kampfbot.test.ts` → `../tools/kampfbot.ts` |
| Tiere mit Gelenken (D762–D764, D840–D859, D960–D974) | `tiergelenke.test.ts` | Flussvater, Myzelmolch und K7: Bodenlage des verformten Netzes in jedem Clip, stehende Füsse im Schritt, Befall und Fernstufe schalten, Kampfphase führt den Clip. Molch und Flussvater alt und fein. Lader: `tierlader.ts`. |
| Myzelmolch, feine Fassung (D1000–D1008) | `molchfein.test.ts` | Befall richtig herum, Füsse, Läufe, Hals, Furchen und Schwanz in der Form, Flanke hinter dem Fächer frei, Farbe und Durchlicht der Häute, Mantel als eine Fläche, Auge über dem Lid, Eingriffe in den Shader, stehende Füsse in jedem Gang, Schulter gegen Becken, Welle beim Schwimmen, Bauch unter Last, Fächer im Atem, Abschütteln beim Reinigen. |
| Flussvater, feine Fassung (D1020–D1024, D1311, D1312) | `flussvaterfein.test.ts` | Barteln (Dicke, Verlauf), Kinnbarteln, Wurzelvorhang, ausgehöhlte Arme, Atmung, Signalpunkte, Glanz im Programm, Trägheit, Sichthülle, Schaumsaum, Schaumfeld und Gischt (D1312); Kampfbewegungen gegen die Schlagdaten des Regentenkampfs (D905). |
| Lage des Flussvaters im Bach (D843) | `wehrlager.test.ts` | Längs im Bett, nahe der Mitte, Kopf gegen die Strömung, in sechs Richtungen. |
| Staubecken des Flussvaters (D1028) | `staubecken.test.ts` | Pegel aus der Flutlinie und überall gleich hoch, Ufer dicht, der Bach läuft unterhalb weiter, Wege, Zähler und Regentenort unverändert, das Lager liegt in der Rinne neben dem Wendekolk, Klinge und Wehrschlag reichen und treffen in der Kampfrechnung, auf dem Grund träfe keiner, nichts steht im tiefen Wasser. |
| Überschwemmung am Wehr (D1366 bis D1368) | `ueberschwemmung.test.ts` | Mit `?flut=1` steht der Talboden unter Wasser, der Flussvater steckt als Pfropf im Verhau, Fundstück und Wege bleiben erreichbar, das Wasser ist überall trüb. Treibendes Holz hat Wasser unter sich und meidet das Tier; nach dem Sieg fällt der Pegel, der Bach bleibt, das Holz liegt am Boden und die Bank ist eine Böschung. |
| Grosser Flussvater im Staubecken (D1313–D1316, D1360, D1361) | `grosserwels.test.ts` | Der 15-m-Wels liegt frei in der Rinne, der Schwanzbogen steht aus dem Wasser, Trefferkörper und Reichweiten passen zum Mass, die Figur kommt an ihn heran und kann jedem Schlag ausweichen; trübes Wasser nur im Becken, Tiefenfläche unter dem Spiegel, Deckel nur unter undurchsichtigem Wasser, Fundstück trocken und erreichbar, Vorgabe und Vorratsspeicher einig. |
| Zurückweichen vor einer Person (D844) | `zurueckweichen.test.ts` | Genau drei Schritte mit Halt dazwischen, Blick bleibt auf ihr, schräger Ausweg, ohne Platz geducktes Stehen. |
| Brachgängerin, Spielfassung (D760) | `heldfein.test.ts` | Netze, Skelett, Frisuren, Haarbänder ohne Platten, Schattenhülle und Lidschluss der verringerten Hauptfigur. D1239 prüft zusätzlich Kopflicht, Lidbereiche im gepackten Atlas und unveränderte Netze. |
| Figuren im Qualitätstor (D715) | `figurentor.test.ts` | Gegenprobe: Ausnahmen für Grösse, UV, Bilder und Haarwurzeln gelten nur für geführte Dateien; Nahstufe steht nicht im Precache. |
| Bewegungen der Bewohner (D921) | `bewohnerclips.test.ts` | Lockere Hände ohne Waffe, Tragen mit Eimern, Eimer an der Hand beim Schöpfen; die gemeinsame Clipbank bleibt unverändert. |
| Magd nah und fern (D920) | `magdfein.test.ts` | Netze, Skelett, Gewichte, Bewegungen, Lippen und Lider der feinen Magd; ihr Fernmodell trägt dieselben Knochen, der Wechsel verschiebt nichts. |
| Försterschnitt (D1570–D1574) | `foersterschnitt.test.mjs` | Umschläge und Staufalten am eigenen Schienbein, geschlossene Sohlen mit engem Rahmen und zwei Auflagebereichen, Nahtzugabe und Unterarmgewichte der Manschetten, Kragenhöhe am Nacken, Sohlenbreite an der Spitze und Abstand von Übertritt, Taschen, Nähten und Knopfgarn zum Stoff im Stand und in vier Gehphasen. Kniegewichte, Auflage der Knieflicken und Schnittprüfung beider Hosentaschen gegen den Westensaum. Leinenfarbe und Handatlas. |
| Stofffall des Försters (D1575) | `stofffall.test.mjs` | Flächengewicht, Fallbeschleunigung, Naht, Gleitreibung auf bewegter Auflage, Mehrlänge, Wiederholbarkeit, getrennte Schulter- und Rumpfkarte, Höhen und beide Neigungen samt Verdeckung je Stoff. `foersterschnitt.test.mjs` prüft zusätzlich Ösen und Leisten in Gehphasen und den Wangenton beider Handrücken. Mit `FOERSTERSTOFF=4` und `FOERSTERSTOFF=5` auch Halt der Kragenfasern. Stufe 5 prüft Armloch, Falten bis zum Bund, Knie, Erhalt der Höhen beim Begrenzen der Beuge und den getrennten Bericht für Netz und Relief. Im Stofffalltest zusätzlich Bogenlänge, Höhenaufteilung, deterministisches Flachsgarn und synthetische Farbkorrektur. Feinrunde mit Stufe 5 prüft Nahtlage zur Westenkante, Abrieb an Faltengraten, gemeinsamen Filzton und Faseransätze am vereinfachten Kragen. |
| Bursche, Wirt und Alte nah und fern (D929) | `bewohnerfein.test.ts` | Netze, Skelett, Gewichte, Kleidung und Haut an den richtigen Stellen, Hosenbeine nur am eigenen Bein, Bewegungen und Fernmodell der drei. Mit `FIGUREN=<ordner>` auf Proben, `FOERSTERPROBE=<datei>` ersetzt nur das Nahmodell des Försters. D1342: Fernmodell und Schattierer rechnen dieselben Stoffwerte |
| Ladeschlange der feinen Figuren (D929) | `ladeschlange.test.ts` | Nie zwei zugleich, die nächste zuerst, ein Ladefehler hält die übrigen nicht auf; das gemeinsame Strähnenbild `Haarfoto` liegt einmal auf der Karte und wird mit der letzten Figur frei; übersetzt wird für das Ziel der Hauptkamera (D930). Die private Faltenkarte wird freigegeben (D1575). D1721 · Gepackter Förster, Morphtextur der Wimpern im three-Modul, Wiederholung, Abbruch, Ziel- und Kontextwechsel sowie Wiederherstellung nach Fehlern. |
| Aufwachen ferner Leute (D930) | `aufwachen.test.ts` | Feine Bewohner nach der Ruhe ferner Leute (D735): Kleidung und Haar springen im ersten Bild nicht und decken sich mit einem Zwilling, der nie ruhte; die Sichtkugel fasst jede Ecke. |
| Trage-Haltung (D924) | `tragehaltung.test.ts` | Nur die gewählte Seite trägt, der freie Arm schwingt weiter, nach dem Lösen steht genau die laufende Bewegung. |
| Figuren im Qualitätstor (D715) | `figurentor.test.ts` | Gegenprobe: Ausnahmen für Grösse, UV und Bilder gelten nur für geführte Dateien; Nahstufe steht nicht im Precache. |
| Reinigen im Spiel: Taste, Anzeige, Kampfende, Folgen, Marke im Stand, Migration v3 (D417) | `marionette.test.ts` | Endwirt im Œntal, Griff und Verbrauch, ältere Stände, Auftragswertung, Talheilung und Bewegung des ausgelieferten Modells. |
| `markengriff.test.ts` → `../src/kampf/markengriff.ts`, `../src/kampf/kampfende.ts`, `../src/spiel/begegnungen.ts`, `../src/spiel/marke.ts` |
| Aufgabe menschlicher Gegner (D426): wer aufgibt, verschont/getötet, Folgen für Zähler, Reviere, Beute | `aufgabe.test.ts` → `../src/kampf/echtzeit.ts` (`gibtAuf`, `AUFGABE`), `../src/kampf/kampfende.ts`, `../src/spiel/begegnungen.ts`, `../src/spiel/reviere.ts`, `../src/spiel/wanderfiguren.ts` |
| Kampfbot als Messwerkzeug ändern (Optionen, Protokoll), alte Messungen nachrechenbar halten | `kampfprotokoll.test.ts` → `../tools/kampfbot.ts`, `../tools/kampfprotokoll.ts` |
| Reinigen (Marke): Fenster, Griff, Kosten, Risiko, Dauer je Gegner ändern | `reinigen.test.ts` → `../content/reinigen.json`, `../content/gegner/*.json` (`reinigen`), `../src/kampf/echtzeit.ts`, `../tools/reinigensim.ts` |
| Wachlinie (K7-Wolf im „Eimer“, D791): Takt, Linie, Parade stellt, Aufbäumen beim Reinigen, lahm, Rückzug ändern | `wachlinie.test.ts` → `../content/gegner/wachwolf.json` (`wache`), `../src/kampf/echtzeit.ts`, `../src/kampf/wildrueckzug.ts` |
| Nachgehen des gereinigten Wolfs (D792, D856, D963): Abstand, Halt, Umkehr, Tempo- und Drehgrenzen ändern | `begleiter.test.ts` → `../src/spieler/begleiter.ts` |
| Bewegungen nach Aufnahmen (D953): Auswahl der Parade, Dauern und Knoten wie die Vorgabe | `videoclips.test.ts` |
| Ansage über Körper, Klinge und Ton, gleicher Abstand vom Zeichen zum Treffer bei allen Gegnern und Regenten, feste Körper (D957, D958) | `kampfbild.test.ts` |
| Lebensbalken der Gegner: heller Verlust, Nachlauf, wann ein Balken zu sehen ist (D1245) | `lebensbalken.test.ts` |
| Gehgrenze und Klettern (D954): Wiesenhang vor der Felsmulde wird gelaufen, Fels geklettert | `klettern.test.ts` → `../src/spieler/klettern.ts` |
| Vollen Eimer tragen (D797): verschütten, abstellen, aufnehmen, füllen | `eimertragen.test.ts` → `../src/spieler/eimertragen.ts` |
| Körpertrennung im Kampf (D794): Figur und Gegner stecken nicht ineinander, Rolle taucht durch | `koerpertrennung.test.ts` → `../src/kampf/echtzeit.ts` `trenneKoerper` |
| Bild der Wachlinie (D795): richtiger Clip je Phase, Maul vorn beim Schaden, Zusammenbruch einmal und ganz, Hämmern tötet nicht | `wachclip.test.ts` → `../src/kampf/wachclip.ts`, `../src/kampf/echtzeit.ts` |
| Die Witterungsanzeige oder eine Richtung anfassen | `peilung.test.ts` → `../src/spieler/peilung.ts` |
| Kamera bei Zielaufschaltung (Schulter, Gegneransicht) ändern | `sichtlinie.test.ts` → `../src/kampf/sichtlinie.ts` |
| Eine Blender-Szene neu exportieren oder an der Kollision drehen | `staemme.test.ts` → `../tools/staemme.ts`, `../src/spieler/kollision.ts` |
| An der Tonwertkurve (`LOOK_GAMMA`, `LOOK_S`, AgX) drehen | `tonwert.test.ts` → `../src/scenes/tonwert.ts` — Sollwerte neu **messen** |
| An Erfahrungskurve, Stufen oder Mutation drehen | `fortschritt.test.ts` → `../src/spiel/fortschritt.ts` |
| Klettern, Springen oder Zehrraten ändern | `ausdauer.test.ts` → `../src/spieler/ausdauer.ts` |
| Auftragsziele oder Vorbedingungen ändern | `auftraege.test.ts` → `../src/spiel/auftraege.ts` |
| Reiten oder Waten ändern | `reiten.test.ts` → `../src/spiel/reiten.ts`, `../src/world/wasserfeld.ts` |
| Zustände, Narben, Volltreffer, Genauigkeit oder Move-Wirkungen ändern | `zustaende.test.ts` → `../docs/design/BRACHLAND_Creature-Bible_v1.1.md` |
| Am Gleitverhältnis, an Tempo oder Schwerkraft drehen | `gleiten.test.ts` → `../src/spieler/gleiten.ts`, `../src/spieler/tempo.ts`, `npm run gleit` |
| Fallschaden, Endgeschwindigkeit, Kälteuhr, Renn-/Reit-/Klettertempo oder `?renntempo=` ändern (D412) | `bewegung.test.ts` → `../src/spieler/bewegung.ts`, `../content/bewegung.json` |
| Am Biomraster, an der Siedlungsregel oder der Prop-Verteilung drehen | `siedlung.test.ts` → `../src/world/osm.ts`, `../src/world/props.ts` |
| An der Teamreihenfolge oder am Beutel ausserhalb des Kampfes drehen | `menue.test.ts` → `../src/spiel/team.ts`, `../src/spiel/gegenstaende.ts` |
| Am Speicherformat, an der Migration, an Plätzen oder Export/Import drehen (D415) | `speicherformat.test.ts` → `../src/spiel/speicherformat.ts`, Beispielstände `staende/` |
| Reviere, ruhig/leer, Verhärtung, Nachwachsen, Zähler „vertraut“ oder die Revierökonomie ändern (D416) | `reviere.test.ts` → `../src/spiel/reviere.ts`, `../content/reviere/`, `../content/oekonomie.json` `reviere` |
| Eine Einstellung, die Rangfolge oder die Qualitätsautomatik ändern (D415) | `einstellungen.test.ts` → `../src/spiel/einstellungen.ts`, `../src/spiel/qualitaetsvorschlag.ts` |
| Eine Taste, eine Aktion oder das Gamepad ändern (D415) | `eingabe.test.ts` → `../content/belegung.json`, `../src/spieler/eingabe.ts`, `../src/spieler/gamepad.ts` |
| Pause, Tab-Wechsel oder Kontextverlust ändern (D415) | `spielphase.test.ts` → `../src/spiel/spielphase.ts` |
| `ezlod.test.ts` | Prüft stetige, lückenlose Dreistufenblenden auch bei schnellen Wechseln und Richtungsumkehr. |
| `propauswahl.test.ts` | Die zwei Prop-Listen dürfen keinen Chunk verlieren. Seit die Attrappen gebündelt werden (G-111), wird die Nahliste alle 8 m neu bestimmt und das Bündel alle 60 m. D157 prüft Baumvarianten über alle Stufen; D158 den Randfall, dass ein neuer Fernanker trotz gerade erfolgter Nahbewertung beide Listen erneuert. Geprüft wird zusätzlich ein **Lauf** über 76 Schritte: jeder Chunk in Reichweite steht genau einmal |

## Register

| Datei | Was festgehalten wird |
|---|---|
| `heldmaterial.test.ts` | D343: Kleiderprobe vor dem Skinning, ursprüngliche Farb- und Normalenkarten, getrennter Hautshader und Materialrückfall. |
| `lagerton-gesamt.test.ts` | D602 prüft Gesamtregler, Tabwechsel und Entfernung am Ausgang des Lagers. |
| `lagerton.test.ts` | Vorbereitung ohne Klangquellen und synchrones Resume bei Eingabegeste; eine Kontextinstanz bei mehreren Gesten sowie Fallback nach verweigerter Vorbereitung. |
| `texturluecken.test.ts` | D1721: ungebackene Texel übernehmen die Umgebung, gebackene und volle Bilder bleiben unverändert. |
| `bautenpack.test.ts` | Tatsächlicher Runtime-Decoder: Attribute, Weltmatrizen, Materialwerte/-gruppen, Namen und orientierte Dreiecke bleiben beim verlustfreien Meshopt-Roundtrip erhalten; Quellschutz und Größenstabilität bei Wiederkompression. Sichtfelder schließen jede GLB-Dreiecksecke ein. Schattenindex, Felder und Farbgeometrie ergeben eckengleiche Dreiecke, auch die Speichergröße wird geprüft. |
| `schwaden.test.ts` | D1586–D1590 · Windversatz, Scherung, Verdünnung, Ventilabbruch, Sinken und ein gemeinsames Instanzfeld ohne Grafikkarte. |
| `geraeteeinsatz.test.ts` | D1586–D1590 · Wind, Auftrieb, Verdünnung, Griff, Nachfüllen, CO₂-Massenbilanz, Kontaktimpuls und Nässe, Köderwurf, Schlinge, Heilmittel. |
| `gegnersinn.test.ts` | D1556–D1560 · Kraft, Drehmoment, Flanke, Deckung, Fehlbiss, Wunden, Rudel und Ansagedauer sowie Regentenvergleich. Nachsetzen nach später Wunde, Betäubung und Vierteldrehung des verhärteten Keilers. Öffnungen, Bremsen, Wartefrist, Sicht nach Betäubung und fünf Pausenvergleiche mit je 20 Saaten pro Waffe. |
| `echtzeit.test.ts` | 188 Prüfungen (Stand D355; D355: Richtungskampf aus), das Kampftor (D166–D170): Reichweite ±5 cm, Winkel, ein Treffer je Schwung, Rollenfenster in 5-ms-Schritten (≥ 200 ms, nach Reaktionszeit erreichbar), Ausdauer 5 Schläge/4 Rollen, Haltung bricht beim 2. Treffer, Zielwahl, KI aus 12 Anlaufrichtungen, Angriffsrecht: zwei Gegner nie zugleich im Schlag, im Wechsel, der Wartende ausser Reichweite (D167), Waffenklassen als Werkzeuge statt Stufen und Zielwahl/Zielwechsel (D168), der Keiler als erster echter Gegner (D169), Zucken, Pille statt Kreis und der Grathorn (D170), Moveset/Puffer/Kette/Vorschritt/Rückstoss/Trefferstopp und der Wolf mit Doppelbiss (D171), das Rudel umzingelt (D172, 130 Prüfungen), gleiches Ergebnis bei 10/30/144 B/s. Druckt die Messtabelle |
| `waffenmodelle.test.ts` | D421: `waffen.glb` ohne Entpacken gelesen — Spitze, Ende und Länge jeder Kampfwaffe (Klinge, Axt, Speer, je Stufe 3) ±1 cm wie vor D421 (Reichweite hängt an der Länge), Ursprung (Hand) im Griff, Gewicht (`masse_kg`) im Anker, kein Gold, Axt mit einer Schneide nach −X, Stahl heisst `Steel` (Schmiedestufe); seit D429 die Zweihand-Fällaxt: Länge wie vor D429, zwei Griffpunkte (Ursprung = rechte Hand vorn am Stiel, `griff_links` ≤ 3 cm vor dem Stielende, beide im Stiel), Kopf 1,3–1,55 kg, Stiel 0,6–0,85 kg, Kopfhöhe an der Schneide 9–10 cm |
| `waffenfein.test.ts` | D1320/D1323/D1324: fünf feine Waffen je Stufe und drei Gegnerstücke (jeder Gegner ein eigenes), Axtstufen als verschiedene Netze, Speermasse wie in den Daten — Spitze und Ende wie `waffen.glb` (±1 cm), Masse, Dreiecke, Bilder am Stahl, linke Hand der Axt; `fasseAn` schiebt nur quer zur Waffe, erst bei geschlossener Faust, und nimmt die Gleitlage der Axt mit |
| `axtgriff.test.ts` | D429: an den **ausgelieferten** Dateien (`held-clips.glb`, `waffen.glb`) mit three.js abgespielt wie im Spiel (`legeAnHeldHand`, `gleiteAmStiel`): Trefferfenster unverändert (Clipdauer, Scheitel, Durchzug je Axtschlag wie vor D429; `Axt_Hieb` statt `Axe_Overhead`), linke Hand am Stielende (quer ≤ 3,5 cm), rechte im Scheitel vorn (≥ 40 cm vom Ende), im Durchzug beide am Ende (≤ 16 cm), Schneide im Scheitel und Durchzug ≤ 20° neben der Bahn des Kopfs, nie der Nacken zuerst; ohne linke Hand am Stiel gleitet nichts |
| `clipguete.test.ts` | D456 (Auftrag D455), 525 Prüfungen an der **ausgelieferten** `held-clips.glb`, mit three.js abgespielt wie im Spiel, Marken aus `content/clipmarken.json`: eine Hut je Waffe (jeder Clip beginnt/endet in ihr: Knochen ≤ 2°, Füsse ≤ 1,5 cm; linker Fuss vor ≥ 15 cm), Marken geordnet und auf Schlüsselbildern, Scheitel/Durchzug = `hieb`, Clipdauer; je Hieb und Stoss: Überlappung (Tempospitze des Beckens vor der Waffenspitze), Handbahn als Bogen, Gegenbewegung im Ausholen, kein gemeinsamer Halt, weich ein/aus, Füsse stehen und gleiten nicht, Schritt hebt, Blick ≤ 25°, freie Hand lebt (Klinge, Hirschfänger), Schneide ≤ 20° (Langes Messer), **Zwischenbilder treu** (Hand/Ellbogen/Spitze im halben Bild ≤ 3 cm neben dem Bogen — findet springende Armverdrehung). `GLB=<datei>` misst eine andere Datei (Vorher), `BERICHT=1` druckt die Messwerte **D460:** 698 Prüfungen; neu Nr. 13 Fortbewegung — `Koerper_Gang`/`_Laufschritt`/`_Sprint` schliessen als Schleife, decken 1,4 / 4,2 / 8,5 m/s bei Rate 1 (Aufstandspunkt ±4 %; dazu die Messung der Laufzeit `natuerlichesTempo`), **Standfuss gleitet nicht** (≤ 1,5 cm je Bild, gemessen 0,0–0,1), Ballen nicht unter dem Boden, Gang immer mit Bodenkontakt, Lauf/Sprint mit Flugphase, Beckenhub, Arme gegengleich, Schultern gegen Becken; `Run` = `Koerper_Laufschritt`, `Roll` = `Koerper_Rolle`; Clips mit eigener `bildrate`; `SPUR=<Clip>` druckt die Fussspur, `TIEF=<Clip>` den tiefsten Knochen je Bild; D782: `kontakt` nachgemessen |
| `waffenclips.test.ts` | D171 (seit D420 auch Nachschwung der Messerhiebe: Bremsweg, Hüfte bremst, Gewicht vorn, Füsse stehen, Spitze über dem Boden, Halt nach `gewicht.ts` `nachschwung`; Befund am Bestand nur gemeldet): Scheitel und Durchzug jedes Schlags (`hieb`, Clipsekunden) liegen auf Schlüsselbildern von `tools/waffenclips.py`, Haltungen sind Schleifen, `menschbau.ANIM_WAFFEN` = `waffenclips.CLIPS`, die Waffendatei trägt jeden gebrauchten Clip, die Wanderin keinen; seit D414 die Messerhiebe aus `TREFFER` (Scheitel/Durchzug auf Schlüsseln, Füsse stehen im Schlag, Gewicht nach vorn, Hüfte führt, Bogen ≥ 60°, Ausholen zwischen Klinge und Axt), neue Clips in `held-clips.glb`, Modelle in `waffen.glb`, Clips in `waffenfamilien.json`/`geraete.json`; seit D429 die Axtschläge in `TREFFER` (dieselben Prüfungen, Nachschwung nach `nachschwung('axt')`, Spitze aus `griff`), `Axe_Overhead` nicht mehr in `held-clips.glb` **D456:** 412 Prüfungen — dazu `FENSTER` (Klinge, Saufeder, Hirschfänger): Schlüssel auf Scheitel/Durchzug, Füsse stehen, Gewicht vor, Hüfte führt, Halt nach `gewicht.ts`, Stösse gerade und gestreckt gehalten, hintere Hand führt den Speer, linker Fuss vor in jeder Hut, Klinge ohne `Klinge_U_*` **D460:** 413 Prüfungen — `menschbau.ANIM_WAFFEN` trägt auch die vierzehn gerechneten Clips und die drei Trage-Huten |
| `reinigen.test.ts` | D376/D389: 115 Prüfungen — der Schalter (ohne `Kampfwelt.marke` keine Handlung; eine unbenutzte Marke ändert über 12 s keinen Teilschritt), das Fenster (erst unter der Schwelle; betäubt, Erholung oder lauernd; Menschen nie, Verhärtete nur mit Reinkultur, nichts ohne Ladung), der Griff (hält `halten` s, Fortschritt bleibt und verfällt, mehrere Griffe, Ergebnis `gereinigt`), das Risiko (Treffer ×`verwundbar`, bricht und kostet Fortschritt; Lösen dauert) und ein kleines Band aus `../tools/reinigensim.ts` (40 Kämpfe je Zeile: einzeln langsamer, aber unter doppelt; zu zweit teurer, nie aussichtslos). **D389:** jedes Tier in `../content/gegner/` trägt `reinigen` (kein Mensch, kein Übungsgegner), die Regeln rechnen mit Dauer und Griffdauer des Gegners und fallen ohne sie auf die Grössenformel zurück, Griffzahl im Band `griffe` aus `../content/reinigen.json`, Schema lehnt `reinigen` bei Menschen ab ausser `freiwillig` (D385), die Gams liegt ihre eigene Griffdauer, Auswertung `bewerte` gegen den Zielkorridor, Keiler und Fuchs bleiben unter 1,5× der Tötungszeit |
| `markengriff.test.ts` | D417: 69 Prüfungen, renderfrei. **Eingabe:** F und Pad X sind `reinigen` und verdrahtet; der Griff beginnt nur, wenn Schwelle, Reichweite, Ladung, Befall und Fenster stimmen, sonst eine Antwort mit Grund (erst niederringen, zu weit, leer, Lücke abwarten, ausschwingen, Mensch, verhärtet); aufgeschaltet ein Mensch → die Marke nimmt das Tier daneben. **Ladung:** Fuchs in drei Griffen gereinigt, genau eine Ladung weg, lebt; Rolle im Griff löst erst und rollt dann, Fortschritt bleibt. **Anzeige:** aus → nah → greifbar → Kanal. **Kampfende:** getötet/gereinigt/steht je Gegner, auch bei Niederlage. **Folgen:** `gereinigt` und `besiegt` (Menschen nicht), Markenladung, Sammelpunkt sieht jedes Ende mit `{ art, gegnerId, region, x, z, zeit }`; Beute D379. **Aufträge:** Aufnehmen zählt nicht mehr als Reinigen, echte Reinigung zählt; Zähler ¼. **Migration v2 → v3:** `gefangen` → `gereinigt`, Marke voll, jedes alte Feld unverändert, Fortschritt bleibt; idempotent; v3 ohne Marke (D416 zuerst) wird ergänzt |
| `kampfbot.test.ts` | D171/D172: Band statt Punkt — einzeln gewinnt ein aufmerksamer Bot ≥ 90 %, zu zweit ≥ 60 %, das Rudel (drei Wölfe) ≥ 40 % und schlägt einen müden meistens; kein Kampf läuft in die Zeitgrenze (28 Zeilen à 60 Kämpfe) |
| `aufgabe.test.ts` | D426: 34 Prüfungen, renderfrei. **Wer:** Wegelagerer, Speermann, Axtmann geben auf, kein Tier; `mensch.gibtAuf: false` (Anführer) nicht; das Schema nimmt das Feld nur im Block `mensch`. **Bruch:** der erste Haltungsbruch der Spielerin → `aufgegeben`, betäubt, ohne Deckung; danach 3 s kein Angriff, er weicht zurück bis `abstand` (ausser Reichweite jedes Schlags aus dem Stand), kein Angriffsrecht. **Ende:** nach der Frist `verschont` (Kampfbericht, Sieg); trotzdem töten geht in der Frist (`getoetet`, `aufgegeben`). **Ausnahmen:** Tier bricht ohne Aufgabe, Anführer greift weiter an, `Kampfwelt.aufgabe = false` wie vor D426, ein zweiter Bruch setzt die Frist nicht zurück. **Rudel:** der Wolf greift weiter an, keine Atempause durch den Aufgegebenen. **Folgen:** Menschen in keiner Liste, Begegnungen `getoetet`/`verschont` mit `mensch`, Schema nimmt beides; Zähler: getöteter Mensch voll, verschonter nichts; Reviere zählen Menschen nicht; Beute: der Verschonte gibt nichts |
| `kampfprotokoll.test.ts` | D407: Bot-Optionen und Kampfprotokoll — ohne Optionen ist der Bot der von D171 (Fingerabdruck aus `fce9a34`), Zuhören ändert nichts; `reichweite: 'schritt'` schlägt aus weiterem Abstand, aber nicht weiter als Reichweite + Vorschritt; `aufgabe` beendet den Kampf gegen Menschen beim Haltungsbruch und nie später als der Tod, Tiere geben nicht auf (seit D426 die Regel aus `echtzeit.ts`, der Bot verschont); der Fingerabdruck rechnet seit D426 mit Gams und Wolf in den Werten von `fce9a34` (Erholung 0,7 s, Griff 1,2 s), weil er den Bot prüft, nicht die Daten; der Heiler tötet den Wolf seltener über die Schwelle; jeder Griff hat genau eine Quelle (Summe = Kanäle), Fortschritt in 0…1; jede Erholung des Gegners genau einer Ursache |
| `schmiede.test.ts` | D177: Stufen enden bei 3, bezahlt wird nur, was im Beutel ist, eine geschmiedete Klinge trifft im Echtzeitkampf härter |
| `oekonomie.test.ts` | D393/D400/D405, 103 Tests (D405: Zähler gewichtet — Heiler und Umgeher unter 40, bei 30 nur der Umgeher; Befund „Heiler schlägt Umgeher bei 40“ festgehalten; Wirken kostet Reinigungen; Waffenfamilien 6–8, etwa fünf in Kapitel 1; D400: Dauersud braucht Bruchstücke und Bossteil, Mark trägt nur Leben, Einsicht nie aus Beute, Technik mit Kampfwert braucht Messung, keine der vier Spielweisen schlägt eine andere auf sechs Achsen; D398: jedes Stück hat ein Gewicht, ein volles Bündel wiegt höchstens 10 kg): jede Belohnungs-Kategorie löst sich auf; Mengenware je Sprosse, derselbe Schlüssel gibt dasselbe; **kein Unikat zweimal** (Wunsch geht vor, leerer Vorrat ist ein Fehler); Markenstufe, Fassung, ruhiges Revier; Schmiede in Material, Flasche gedeckelt; beim Tod bleibt nur loses Material liegen; Überschlag Œntal: keine kämpfende Spielweise schlägt eine andere auf beiden Achsen → `../src/spiel/belohnung.ts`, `../src/spiel/oekonomie.ts` **D416:** Zähler aus `misstraut` gelesen; `bilanz` (Annahme 12 Reviere) unverändert — die echten Reviere prüft `reviere.test.ts`. |
| `waffenbau.test.ts` | D1581–D1583 · Fund, Schmiedepreise und Wechsel, alter Stand, Export und Import, Kampf, physikalische Kontrollrechnung, höchstens fünf Vergleichszeilen, Rat und Fundorte im Fenster. |
| `waffenentwuerfe.test.ts` | D1584 · Schlägel und Haken bleiben gesperrt. Masse, Schwerpunkt und Trägheit aus Abmessungen nachgerechnet. |
| `waffenbau-kampfprobe.test.ts` | D1585 · 100 Ausführungen und zwei Entwürfe im Paarvergleich und in Einzelduellen der Kampfprobe, Ausdauergrenze jeder Stufe. |
| `baukasten.test.ts` | D403, 37 Tests: **der Referenzbau jeder Familie ergibt die heutige Waffe bitgleich** (Datei und `WAFFEN`); Körper in echten Einheiten (Klinge 1,0–1,3 kg); Richtung jeder Ableitung (langer Hebel langsamer, weiter, härter, teurer; Stoss gegen Drehung beim Speer); Aktivfenster, Bogen, Clip, Linie, Schritt bleiben unberührt; Tempo aller 33 Formen in ±25 %, Reichweite in ±0,35 m; Materialgüte = Schmiedefaktor der Stufe; Preise nennen vorhandene Gegenstände → `../src/kampf/baukasten.ts` |
| `gewicht.test.ts` | D420, 105 Prüfungen: `gewicht.json` gegen Schema und Querverweise; Körper aus dem Baukasten-Referenzbau (Masse = Anker der Waffenfamilie), **Schlagzeit-Verhältnis = `faktoren().zeit`** für jeden Bau ohne Kraftteil; Physik plausibel (Klingenspitze 10–25 m/s, Axtkopf 8–20, Stoss 3–10); Impuls Hirschfänger < Klinge < Saufeder < Messer < Axt; Trefferstopp, Kamera, Reaktion (Δv = J/m), Ton, Nachschwung monoton und begrenzt; `trefferBild` ändert `WAFFEN` nicht |
| `trefferwucht.test.ts` | D427, 52 Prüfungen: **Trefferstopp im Kampf je Waffe** — der erste leichte Schlag trägt Waffe und Wucht 1, die Welt steht `trefferstopp(trefferImpuls(…))` still (Klinge 47 ms < 60 < Saufeder 58 < Axt; Axthieb ohne Bruch 96 ms), schwerer Schlag länger, Gegnertreffer ohne Waffe 60 ms, der stärkste im Teilschritt zählt, Obergrenze 150 ms; **Kamerastoss**: Axt stärker und länger als Klinge, der stärkere gewinnt (keine Summe), Anteil in Schlagrichtung, e-faches Abklingen, unter 2 mm nichts, `kamerawackeln` 0 % aus / 50 % halb; erlitten nach Schaden ohne Richtung; **Reaktion**: Verlauf (voll nach einem Viertel, aus am Ende), Richtung im Raum der Gruppe wie `rotation.y`; Einstellungen `kamerawackeln` (0/50/100, `?wackeln=`) und `lautstaerke-effekte` |
| `figurlaufzeit.test.ts` | D457, 83 Prüfungen, renderfrei: **Inertialisierung** — Kurve erfüllt Anfangs- und Endbedingungen (Lage, Tempo; Ende mit Beschleunigung null), schwingt nie über, nie länger als die Dauer; Pose beim Wechsel stetig in Lage und Geschwindigkeit (Drehung und Lage), Wechsel im Wechsel, kurzer Weg über 180°, Bewegung vom Ziel weg hält an; Federn unabhängig von der Bildrate. **Kette** — ohne Marken genau die Clipzeit von vor D457, mit Marken Kettenpose bei `KOMBO_AB` und Einstieg des geketteten Hiebs, Scheitel/Durchzug unberührt, nie rückwärts, unsinnige Marken übergangen; Dauern je Übergangsart aus den Daten, alle 0,1–0,3 s; Clipmarken-Leser ohne Datei leer. **Ebenen** — Oberkörper ab `spine_01`, jede Spur in genau einer Ebene. **Fuss** — Normale am Hang, Klemmung 22°, Becken, Zwei-Gelenk-Dreieck schliesst, Standfuss hält/löst/fasst ohne Sprung und nie weiter als `haltMax`. **Fortbewegung** — Tempo aus der Fussbahn, Standmitte, kein Gleiten bei 4,2 m/s (Rate × Weite × Strecke = Tempo, 170–180 Schritte/min), Gleiten bei 8,5 m/s beziffert, Vergleich vor D457 (41 %), stetig über das Tempo; Kurvenlage, Schublage, Drehkette (Kopf vor Schultern vor Hüfte, Grenze, kurzer Weg, straff), Blickgrenzen, Atem. **Treffer** — Scheitel nach Schaden, Richtung, Ausklingen, Einstellung. **Kosten** der reinen Teile (Ausgabe; Grenze 0,15 ms); D782: Kontaktmarke — Vorlauf endet dort |
| `niederlage.test.ts` | D951: spielt den echten Clip `Death` auf ebenem Boden und auf Hängen bis 30° in fünf Richtungen: Leib liegt am Ende auf (keine Stelle über 0,3 m, keine in der Erde), kein Sprung schneller als freier Fall, im Stand kein Versatz, nichts addiert sich auf; Gegenprobe: ohne Auflage liegt der Clip in der Luft |
| `gegnerbewegung.test.ts` | D458, 178 Prüfungen, ohne Renderer (three.js nur als Skelett): **Rigplan Vierbeiner** — jeder Knochen von `RIG_VIERBEINER` steht in jeder Datei unter `public/creatures/kampf/`, vier Läufe in zwei Paaren, Wirbel → Hals → Kopf eine Kette, die Clips der Laufzeit vorhanden; **Rumpf je Beinpaar** — die Gerade geht durch Schulter und Becken (−20…25°), bergauf steht die Schulter über der Mitte (nicht alles auf den tiefsten Fuss), über der Grenze muss kein Lauf sich strecken, Paar-Reserve, Querhang, starrer Leib in vier Richtungen; am echten Skelett von Wolf, Grathorn, Fuchs, Gams: Sohlen in der Ruhe am Boden, eben unverändert, 20° bergauf Rumpf 17–23° und Sohlen ±2 cm am Boden, Läufe ±1 cm an ihrer Stelle, Querhang, Ansage bewegt das Becken und lässt die Läufe stehen; **Gang** — Schwelle = geometrisches Mittel der gemessenen Tempi, Hysterese, Rate × Cliptempo = Tempo von 0,8–6,5 m/s, Gleiten wird genannt; **Ansage an die Phase gebunden** — je Gegner und Schlag (auch Kette) monoton 0 → 1 im Vorlauf, steht nach `anstieg`, stetig am Wechsel Vorlauf → Aktiv, 0 am Ende des Aktivs und in jeder anderen Phase, hängt nur an Phase und Zeit; Endwerte Keiler/Grathorn/Wolf = D169–D171; Seite der Linie; Menschen ohne Rumpfversatz; Folgeschlag kleiner; A-51 (1): die neuen Klingenclips tragen dieselben Scheitel/Durchzüge, kein `Klinge_U_*` wird mehr gespielt, der Kampfplatz schreibt keine Zeit der Regel; **Taumeln** (Pendel, Hüllkurve, Kopf), **Schütteln** (Masse, Fenster vor dem Abgang), **Sturz**, **Wende**, Trefferfeder in Grad; **Landezustand** — Absatz nichts, eigener Sprung weich, hart genau dann, wenn der Aufprall Schaden macht (D412), Rolle (D413), Clips, Zähler, Dauer im Stand und in Bewegung. Gibt die am Clip gemessenen Tempi aus |
| `bahnwendung.test.ts` | G-151 · Große Richtungswechsel im Sprint über den Gangübergang verteilen. |
| `gangclips.test.ts` | D461, 72 Prüfungen, ohne Renderer (three.js nur als Skelett), an der ausgelieferten `held-clips.glb`: **Tempo am Aufstandspunkt** — `messeGang` mit Sohle liest `Koerper_Gang` / `Koerper_Laufschritt` / `Koerper_Sprint` mit 1,40 / 4,19 / 8,47 m/s (Soll aus `../docs/design/BRACHLAND_Waffenbewegungen_v1.md` §10.2 ±2 %; die Knöchelmessung von D457 daneben: 1,23 / 4,04 / 8,02), Rückfallwerte in den Daten = Messung; synthetisch: abrollender Fuss, Stand → `null`; **drei Gangarten** (`gangStufen`) — bei 4,2 und 8,5 m/s spielt ein Clip allein bei Rate und Weite 1 ± 2 %, 0,6–9,5 m/s ohne Gleiten, Rate und Weite stetig über die Gangarten, zwei Gangarten = `gangMischung`; vorher zum Vergleich (`BERICHT=1` druckt Rate, Weite, Restgleiten bei 1,4 / 4,2 / 8,5 m/s vorher und nachher); **Schrittabgleich** — zur Kontaktmitte des Gangs steht in allen drei Clips derselbe Fuss, im Lauf der andere in der Luft; **Sprung** (`sprung.ts`) — Absprung → Abdruck → Flughaltung nach der Cliplänge, Kante erst nach `fallAb`, Absatz nichts; **Lande-Rolle** — `Koerper_Rolle` ab Bild 5; **Wenden im Stand** (`wende.ts`) — erst ab `abGrad`, Hüftsprung = Clipwinkel, keine zweite Wende im Clip oder im abklingenden Übergang, Seite nach Vorzeichen, Kehrt ab `kehrtAbGrad`, Blick läuft nicht um, Standmitte bleibt liegen, Versatz klingt ab; Drehkette im Stand (Hüfte steht, Rumpf/Hals teilen den Winkel, danach Aufholen ohne Sprung); **am echten Skelett, verdrahtet wie in der Szene** (Gruppe → Versatz → Skelett, Mixer, `PosenTraegheit` mit harten Beinen, `Koerperfein.schritt`; ohne Knochenschicht und Fuss-IK): sechs Abläufe — Körper endet bei ±90° / 180°, die Hüftlinie springt nie (≤ 8° je Bild), ein stehender Fuss wandert höchstens 3,3 mm je Bild (Grenze 5; `SPUR=1` zeigt die Bilder); D783: Mischtempi 1,0–8,5 m/s mit Standfusshalt ≤ 1 cm je Auftritt |
| `aufnahmeclips.test.ts` | D1331 · Stand, Gang und Lauf nach echten Aufnahmen: Tempo je Doppelschritt, Schleife schliesst, Knie strecken sich, Flugphase fällt nach der Schwerkraft; am Hang sinkt kein Schuh ein und der Körper federt Unebenheiten ab (D1332); Schritte neben dem Blick rutschen nicht (D1333) |
| `nachschwung.test.ts` | D1335 · Lasten und Hände folgen verzögert, bleiben begrenzt, driften nicht und schwingen bei 30 und 120 Bildern gleich; Schritte streuen bei gleichem Tempo; Neigung; rechter Sprintarm gespiegelt |
| `kampfton.test.ts` | D427, 110 Prüfungen: `kampfton.json` gegen Schema, jede Datei liegt unter `public/ton/kampf/` und steht in `assets/HERKUNFT.md`, keine überzählige, zusammen < 400 KB; jeder Gegner hat eine Oberfläche; Band nach Ereignis und Oberfläche (Wolf Fell, Keiler Rinde, Mensch Stoff, gedeckte Linie Metall); **Masse wirkt** — Axt tiefer und lauter als Klinge, Hirschfänger heller und leiser, Wucht lauter nicht tiefer, Schwung der Axt tiefer; Rate und Pegel in den Grenzen; nie dieselbe Datei zweimal hintereinander; Effekte-Bus = Gesamt × Effekte, stumm schweigt |
| `geraete.test.ts` | D410, 47 Tests: Geräte nutzen das **vorhandene** Elementsystem (gleiche Dämpfung wie `funkenFaktor`); Schwächen der fünf Tiere aus `content/gegner/` abgeleitet; gegen jedes Tier wirkt in Kapitel 1 ein Gerät stark, keines gegen alle; kein Aufsatz reicht weiter als der weiteste Hieb; die Räucherkanne kann nicht töten, das Abflammgerät immer; was nicht tötet, läuft auf nachwachsendem Stoff → `../src/kampf/geraete.ts` |
| `battle.test.ts` | 16 Tests: Elementmatrix ausgewogen, Fokus-Ökonomie, Elementvorteil entscheidet, Phasen erzwingen Wechseln, Zehrung, Determinismus, Kampfdauer im Korridor |
| `peilung.test.ts` | 11 Tests. Anlass war ein **Vorzeichenfehler**, der nur bei Blickrichtung 0 unauffällig war — der Pfeil zeigte beim Drehen in die falsche Richtung |
| `kampfpause.test.ts` | D1282: Im Echtzeitkampf zeigt das Menü nur Pause und Einstellungen; Eingaben in der Pause erreichen den Kampf nicht. |
| `seitenzeichen.test.ts` | D1281: Das Zeichen im Reiter zeigt auf eine vorhandene Datei. |
| `kamerafrei.test.ts` | D1506–D1510 · Wand, Ecke, Hochrunst-Tür, Dachtraufe, Bäume, Kantenruhe, Rückfahrt, Trefferstoß und Kampfbild. Prüfgrenze 0,20 m je 1/60 s. |
| `kameradach.test.ts` | D1508 · Abstand zu Dreieck, Kante und Ecke, Kachelwechsel und Vordach aus dem Hausgenerator. |
| `kameralaub.test.ts` | D1509 · Projektion, Materialmasken, Raster im Farbbild, Schatten und Spiegelkamera ohne Renderer. |
| `sichtlinie.test.ts` | D192: Stamm zwischen Schulterkamera und Ziel zieht den Arm ein; Stamm nur neben dem Ziel nicht; Versatz zählt mit; feste Probenweite (0,3 m) überspringt keinen Stamm — mit 12 Proben je Strecke passiert; D781: Arm und freie Länge stetig, Stamm zwischen Figur und Gegner, Hang hinter der Figur; D1325: Schulterwahl wechselt am Stamm genau einmal, weich, ohne Flattern |
| `tonwert.test.ts` | D199: `agxMitLook` (CPU) trifft den Shader `CustomToneMapping` — 34 in Chromium gemessene Farbproben bei Belichtung 2,4 und 2,5, Toleranz 1/255. Hält `npm run licht` auf der Kurve, die das Spiel zeigt |
| `nebel.test.ts` | D204: `nebelAnteil` (CPU-Kopie des Nebel-Shaders) — Mittelbereich wie das alte `smoothstep`, Decke `NEBEL_MAX`, monoton, Höhendunst nur über der Kamera |
| `hofgruen.test.ts` | D299: lokale Baumwahl ohne Verlust/Duplikate oder Seedänderungen; Strauchvarianten bleiben in der Mittelstufe erhalten. |
| `hofstrauch.test.ts` | D299: deterministische Geometrie/UV, korrekte Meterhöhe und Bodenstand, gültige Attribute und Windgewichte. Prüft auch Gehölzstandorte nach Straßennutzung, Boden, Zugang und vorhandenem Bestand. |
| `pflanzensicht.test.ts` | D1721 prüft die getrennten Listen für Licht und Spielblick, einschließlich Wind, Teilwechsel und Spiegelung. D1724 · Sichtwechsel, Teilübertragungen, Fernwerfer, Spiegel und Gegenprobe je ausgelassenem Dreieck an vier Kartenpunkten. |
| `spiegelschatten.test.ts` | D568 prüft diagonale Grenzen des Spiegelbilds und die Reichweite des Schattenfilters. |
| `beckenspiegel.test.ts` | D731 prüft, wie lange das Spiegelbild der Felsmulde im Stand und in Bewegung stehen bleibt. |
| `bachfein.test.ts` | D1705–D1708 · Schalter, Lichtweg, Abflussgang, Schaum, schaumfreier Uferkeil, Wasserlot und Klang der Kaskade. |
| `bachoberflaeche.test.ts` | D1705–D1708 · Zusammenhängende Schaumflecken, Körnung der Walze, Wellensteilheit und Regenringe. |
| `wildbach.test.ts` | D1636 · Anschlüsse, Gefälle, Durchfluss beider Scharten im Bandnetz, geknickte Felslippen, Flug- und Schaumzeit, Lichtweg, Wellenphase an Rauschsteinen, Spritzbahnen, Stammauflager, Bodenkontakt der Scans und Pflanzenfüße, Sicht über die Hangbank, Furt und Schalter. |
| `bachbett.test.ts` | D569 prüft beide Regionen, Pegel, Tiefen, Bodenpunkte, Seggen, Kies und unveränderte Gräben, Fälle und Teiche. |
| `roehricht.test.ts` | D569 prüft in der GLB den Bodenkontakt, das Flachwasser und den gemeinsamen Wind von Schilf und Schatten. |
| `uferholz.test.ts` | D570 prüft an Wehr, Wiesenbach und Moorbach Bodenkontakt, Wiederholbarkeit und Kamerasprünge des Uferholzes. |
| `seggen.test.ts` | D569 prüft die Nah- und Fernstufe der Uferhalme. D571 prüft wechselnde Kameras und gemeinsame Instanzpuffer. |
| `kies.test.ts` | D569 prüft die stufenlose Vereinfachung des Ufergeschiebes über die projizierte Breite. |
| `wehrbett.test.ts` | D578 vergleicht gepufferte und direkte Höhen bitgenau. D568 prüft die Spielhöhe, die Gewässertiefe und die Trennung von Wegen und Wasser am Stauwehr, mit `--welt` im Weltstandard. D576 prüft Bodenindex, Hang, Nahfläche und unabhängige Sichtfelder. |
| `wehrspur.test.mjs` | D578 prüft Zeitfenster, überlappende GC-Ereignisse und fehlende oder abgebrochene Speicherungen. |
| `hofkraut.test.ts` | D747 prüft, dass Hofkraut ortsfest steht, Wege, Wände und gepflegte Höfe frei lässt und reale Wuchshöhen hat. |
| `taglicht.test.ts` | D746 prüft, dass es die Sonne von `klartag` bei 47,7° Nord gibt und sie seit D754 die Vorgabe des Tages ist. |
| `mittagshimmel.test.ts` | D1564 · Schalter, Zeitgrenzen, feste Stimmungen, Streuung gegen D368, AgX-Farbe und Tiefenstaffelung auf 50, 200 und 800 m. D1666 · Regenlicht, Übergang der Wolkendecke, Dunstgrenze und Rückkehr zum Mittag. |
| `klarluft.test.ts` | D1068: Die festen Werte des klaren Mittags stimmen mit der Himmelsrechnung überein; ohne Schalter ändert sich nichts. |
| `schattenblick.test.ts` | D1072: Schwelle, Trägheit und Ruhe der Belichtung im Schatten bei Lichtflecken und Sprüngen. |
| `wehrwald.test.ts` | D568/D749 prüft die Standorte der Weltbäume und Weiden am Stauwehr und die Aussaat ringsum. |
| `spiegelausschnitt.test.ts` | Wasserschicht, Spiegel-Nahgrenze, leere Sicht und bilineare Proben beim TAA-Versatz. D577 prüft zusätzlich getrennte Wasserstücke, Wellen am Fels und einen verdeckten Bach. |
| `ezblattschatten.test.ts` | D300: gezeichnetes Tiefenmaterial behält trotz three.js-Überschreibung bei Alpha-to-Coverage die Nadel-/Laubschwelle der Farbkarte. Prüft außerdem Feldboxen der Blattkarten und den LOD-Bestand beim Wechsel zwischen Farb- und Schattenkamera. |
| `hofbodenintegration.test.ts` | Reale Hofhäuser mit Sockelkontakt, Trittplatten, Verfallsstufen und gezeichneter Ranke. D322 und D323 prüfen weitere Straßen und die Giebelfuge zwischen 308 und 346. D329 prüft die drei Nutzungszustände, D330 die Öffnung bei 508 und Blatt- und Rahmenattribute. D331 und D335 prüfen Dachmaße, Fenstervertiefung und den Regenläufer am offenen Bruch. D340 prüft die amtliche Firstspanne und den lokalen Dachschalter. |
| `hofbodenkontakt.test.ts` | D307: Pixelzentren, Auswahl, Maskenverlauf und ausgesparte Grundrisse. D342 prüft gültige Milbinger Fassadenabstände, freie Türvorfelder und getrennte Atlasteile. |
| `hofboden.test.ts` | D307: Lokalität, Stetigkeit und freie Türvorfelder der CPU-/GLSL-Bodenmasken. |
| `hofsockel.test.ts` | D307: geschlossene Sockelkörper, stetige Endhöhen, Türspalten und Bodenanschluss am gewellten Hang. D336 prüft Frostabtrag bei durchgehender Sockelkappe. D342 prüft eingebettete Feldsteinfronten, Gehrungen und freie Wandstöße. |
| `siedlungsreste.test.mjs` | D542: prüft reproduzierbare Wracks, Hütten und Bauschutt in beiden Regionen, freie Straße, Ufer, Hindernisraster und Instanz-Geometrie. |
| `strassenquerschnitt.test.ts` | D337: Übergänge zum Wegband, Bordhöhe an Zufahrten und Freihaltung im GPU-Grasraster. D338 prüft Abmessungen und Materialkoordinaten. D339 prüft den Beginn der Fahrspuren hinter dem Gehweg sowie Erdanschluss und Flankenbewuchs. D340 prüft die Höhen an Geländeknick, Bord und Einfahrt sowie den DGM1-Auslauf. D346 prüft Randabtrag, Schutzbereiche und Fahrbahnhöhe. D537 prüft den Moorpfad zwischen den Vertices auf allen fünf Gelände-LODs. |
| `strassenwuchs.test.ts` | Gleicher OSM-Weg bei unterschiedlicher Nutzung, geschützte Querung, Profilversatz, vermessene Zufahrt, Bandattribute und beide Regionsdateien. |
| `fernring.test.ts` | D349–D351: Œntal voll und halbiert (D350 spart > 15 %), Fahlmoos halbiert. DGM1-Ring auf dem groben Fernraster (vier Feinlinien je Zelle), Treffer an den Stützpunkten < 1 cm, Ringrand ohne Stufe zum groben Raster, alle Dreiecke nach oben. D619. Identische Netzpuffer bei Tag und Nacht. |
| `efeuwuchs.test.ts` | D359: 40 Saaten × 3 Stärken — Wurzeln am Boden, nichts über Traufe und Wandrand, Fenster frei (ausser bei Verfall), Triebe überwiegend aufwärts, oben lichter als unten, schwacher Bewuchs nicht höher als starker. |
| `streukarten.test.ts` | D361/D366: unter der Krone geschlossene Decke (> 90 % der Punkte im dichten Kartenkern), Laub unter Buche, Nadeln unter Fichte, auf der Wiese jenseits Krone + 1 m nichts, Decke > 3 × dichter als die Inseln; D361: Bodenstreu deterministisch je Zelle, Wald dicht, Wiese < 1/5, Wasser frei, Karten 1,5 cm über dem Gelände und nach der Neigung gekippt, Streckung in Toleranz, gehäuft statt gleichmässig (Variationskoeffizient in 5-m-Feldern > 0,45). D485 prüft den nächsten Kronenrand und die Artenwahl bei Gleichstand, einschließlich negativer Rasterkoordinaten. D544 prüft Schaftauflage, Wurzelanschluss, Wegfreihaltung, Kollisionskapsel, Fernsilhouette und verzweigte Nahstreu. |
| `atmosphaere.test.ts` | D368: physikalischer Himmel (`?himmel=physik`) — klare Luft gibt blaues Zenit, die Luft von `zielbild` ein warmes nahe am Kunstwert; Kopplung hält Helligkeit von Nebel, Sonne und Fülllicht und alle Stärken, Fernland-Dunst = Nebel; tiefe Sonne wärmer; Tabellen unter 400 ms je Stimmung. |
| `bodenpflanzen.test.ts` | D366: Bodenpflanzen deterministisch, nur auf Waldböden (nicht Wiese, Wasser, Siedlung, Acker), Sauerklee im Schatten unter der Krone, Brombeere im Licht, Moos auf Kuppen statt in Mulden, Felder 3 cm über Grund, Büschel senkrecht und höchstens 25 % über der Massstab-Spanne. |
| `haussaum.test.ts` | D1721 · Wuchshöhen, D272-Ausschnitte, Farnscan, Kiesraster, Ranken, Lichtgrenze bei 8 m, freier Pfad, Fußkanten und Hangnormalen der Windkarten. |
| `hausweg.test.ts` | D1721 · Wegknick, Plattenüberdeckung, Auflager, Krümmung und Dreieckzuwachs an Gebäude 1683. |
| `vorlagen/vorlage-masken.json` | D1721 · Referenzmasken aus Siedlung 14. `hausblatt.test.ts` projiziert die gepackten Netze. `reihengarten.test.ts` prüft die Instanzen und den Bodenkontakt. |
| `hausblatt.test.ts` | D1721 · Gelieferte GLB gegen Export, Kernlaub, Trauflaub, Ranklaub303, Laubinseln307 und Blattkarte312 mit gepackten Blatt-UV an 1018 mit eigener Aufruf- und Dreiecksgrenze, GLTFLoader mit Meshopt, Knotenmatrix, Sockelkontakt, Schuttauflage, Pfadfreiheit, Mauer-UV, gebackene Wandkarte, Werkstoffprobe, Masken, Budget mit Saum, fehlende Stufen, Œntal, Tür und Standplatz, Boden, Kameradach, Regen, Tageslicht, Sichtfaktor, Glasreflexion und Tonkurve. |
| `hofbau.test.ts` | D363: Hof-Baukasten-Lage aus dem Grundriss — gedrehtes Rechteck 36 × 14 m: Masse, Modellmitte auf der Grundrissmitte (< 0,1 m), Höhe an der tiefsten Ecke, Gebäude als ersetzt gemeldet. |
| `hoftrittplatten.test.ts` | D307: geschlossene Platten, Außennormalen, Schwellenabstand und Hangkontakt. |
| `hofplatz.test.ts` | D298: Grundrissauswahl, Hofmaske und Ausschluss des Hausinneren; Scan-Shader-Hook bleibt beim Klonen für Wind erhalten (33 Prüfungen, einschliesslich deterministischer Randgruppen und gesperrter Wege). |
| `referenzhaus.test.ts` | D303: lokale Auswahl, echte Fenster-/Türtiefe, Umlauf, UV und vollständige Geometrieattribute. |
| `hausindex.test.ts` | D305: exakte Rückexpansion, harte Kanten/UV/Seeds, Hashkollisionen, Vorzeichen von Null, 16-/32-Bit-Grenze sowie reales Haus-/Garten-Merge. |
| `hausspar.test.ts` | D305: Shader-Gegenläufe, Gradienten vor räumlichen Zweigen, vollständige Rauheits-/Glas-/Glutpfade und unveränderter Rückfall. |
| `laubenkasten.test.ts` | D306: geschlossene Pflanzkörper, Rand/Erde, Außenwinding, Fläche/Budget, Determinismus und örtliche Hausintegration. |
| `hofhaeuser.test.ts` | D304: begrenzte Hofauswahl, freie Eingänge trotz Garagen/Nachbarn, Gebäudemitte und Integration der Referenzbauteile. |
| `hausfront.test.ts` | D297: Raum-UV/Seed auf allen Scheibenecken und neutral auf anderen Bauteilen, vollständige Fenster-UV und deterministische Varianten bei 0°/37°; Raycasts auf obere Scheiben entdecken verbliebene opake Vorhänge; Gärten mit neutralen Raumdaten, Haus/Garten per mergeGeometries gemeinsam renderbar; Pflegezone: Kanten, Ecken und 1,6-m-Grenze, Wald ausgeschlossen (31 Prüfungen) |
| `hauspom.test.ts` | D365: POM-Gewicht nach Abstand/Winkel, Lagenzahl 8–24, Strahlschleife (ebene Fläche ohne Versatz, voller Versatz bei überall tief, Stufenkante getroffen), Shadertext (feste Schleifengrenze, Umleitung der Weltlage). |
| `bodenpom.test.ts` | D559: Boden-POM — Gewicht nach Abstand, Blickhöhe und Hangneigung, Lagenzahl, Schutt tiefer als Laub/Erde, Shadertext (feste Schleifengrenze, Ableitungen vor der Verzweigung, alle drei Scan-UVs folgen). D563/D564: Schattenstrahl im Lichtpfad, Fels-Höhe triplanar, Fels-Versatz auf allen Projektionen. |
| `volumennebel.test.ts` | D560: Nebeldichte nach der Höhenformel des Zielbilds, Henyey-Greenstein über die Kugel normiert, Shadertext (feste Schrittzahl, Schattenvergleich, Werte aus dem Zielbild). |
| `figurgrenze.test.ts` | D735: Hüllkugel je Netz im Weltmass, Sichtprüfung vor und hinter der Kamera, Ruhe und Rückbau. |
| `strom.test.mjs` | Akkustand und Netzteil aus festen `pmset`-Ausgaben, Schwellen für die Drosselwarnung der Messwerkzeuge. |
| `instanzsicht.test.ts` | D736: Gekürzte Pflanzenbündel über eine volle Umdrehung: Nichts Sichtbares fehlt, Ort und Farbe bleiben zusammen, zwei wechselnde Kameras packen nicht dauernd um, Rückbau. D737: Feldprüfung gegen den Vergleich je Pflanze. |
| `figurschatten.test.ts` | D1060: Tiefenversatz der Figuren gegen die echte Schattenkamera, Grenze und Abschaltung. |
| `bildstapel.test.ts` | D1062: Grenze der wartenden Bilder, Freigabe nach Fertigmeldung, kein Stillstand bei verlorenem Kontext. |
| `kantenglaettung.test.ts` | D739: Auswahl der Glättung, Vorgabe aus, Kantendeckung nur an ausgestanzten Karten, Schnittstelle zum three-Baustein. |
| `hochskalierung.test.ts` | D721: Vorzeichen und Umlauf des Teilbildversatzes gegen die echte Projektion, Schalter und Mip-Makro. |
| `programmwache.test.ts` | D1067: warten auf Programm und Texturen, eine Textur und ein neues Programm je Bild, Frist, nie wieder verschwinden, Protokoll des Abstands. |
| `ladestand.test.ts` | D1067: Die Ladeanzeige nennt nur gezählte Teile. |
| `bildpunkte.test.ts` | D1480 und D1490–D1492 · Vorgabe, Rückschalter und Einzelversuche für Horizont, Grasringe und Hauskacheln. Prüft die Grasnetze und den mischenden Straßenkörper im Œntal ohne Grafikkarte. |
| `bodenloch.test.ts` | D722: Nur Bodenblöcke am gebackenen Zielboden tragen das Programm mit `discard`; Blockwahl am Lochrand. |
| `ohne-dorf.ts` | D1635: Hilfsdatei, setzt `dorfheute=0`, bevor die Hausmodule laden. Für Tests am früheren Ort. |
| `wandlage.test.ts` | D387 („Putzkorn“): rechnet mit 32-Bit-Zahlen nach, wie weit die Wandkoordinate springt, wenn die Wandnormale aus Bildschirm-Ableitungen der Weltlage kommt (2 m: über 1 m, 10 m: Dezimeter, 40 m: mehr als ein Pixel), und sperrt den Rückfall in `hausmaterial.ts`/`hauspom.ts` (Normale aus dem Eckenattribut, Flächenart gerundet, Verfallsrauschen bandbegrenzt). |
| `fenstertiefe.test.ts` | D296: erzeugte Hausgeometrie bei 0°/37°, Fenster an allen vier Fassaden; Frontstrahlen passieren die Fassadenebene und treffen Scheiben 18 cm dahinter, schräge Strahlen die nach innen gerichtete Laibung; vollständige Attribute, endliche Normalen, keine entarteten Dreiecke, Glut nur auf Scheiben |
| `staemme.test.ts` | G-136: Jede Blender-Szene hat Stämme im Kollisionsfeld (≥ 100, alle im Freihalte-Radius, also richtige Achsenlage), der Stauwehr-Stamm aus dem Lock-On-Video ist bekannt und verdeckt die Sicht, `public/bauten/staemme.json` passt zu den GLB |
| `szenenkoerper.test.ts` | D944: Mauern, Felsen und Stämme der Felsmulde halten auf, der Bogen lässt durch, Wolfsplatz und Becken bleiben zu Fuss erreichbar, von der Mauerkante kommt man hinunter und im Sprung hinüber, die Kamera übergeht die Körper, `../public/bauten-ziel/koerper.json` passt zu den GLB |
| `tragebeine.test.ts` | D945: Beine der Spielfigur stehen in `Axt_Trage`, `Messer_Trage`, `Speer_Trage` und `Idle` auf 10 und 30 % Gefälle, mit und ohne `?figurfein=0`; ohne Rücksetzung klappt ein Bein hoch |
| `fortschritt.test.ts` | 20 Tests. Anlass: Die erste Kurve machte Kreaturen bei der Mutation **schwächer** (L13 = 184 KP, L14 = 162 KP). Hält jetzt Monotonie und die Zahl der Kämpfe je Mutation fest |
| `ausdauer.test.ts` | 22 Tests. Hält die Kletterhöhe als **Rechnung** fest (bis D412 16/s × 2,2 m/s, seither rund 7,3/s × 1,0 m/s = 13,75 m gegen 14 m Klippe; Tempo aus `tempo.ts`, nicht mehr abgeschrieben) und die Hysterese am Nullpunkt. D412: Hysterese- und Ruheprobe laufen jetzt bis zum Nullpunkt aus der Rate (vorher feste 7 s bzw. 4 s) |
| `regenstrasse.test.ts` | D1666 · Wassersäule, Überlauf und Trockenrand der Blumenstraße, Bruchglanz und Relief in beiden Asphaltprogrammen. |
| `regenbild.test.ts` | D1666 · Stoffe, Schlagregen, Glas, Dach, Bank, Zaun und Krone, Abfluss am Dorfweg, Fresnel, Kies, lokale Belichtung, farbneutraler Wiesenfilm, Leuchtdichte und Farbverhältnisse im Gras, Ringtempo, Krone und Streulicht, trockene Shadertexte, Strichlänge und -dichte, Spritzer und reduzierte Bewegung. |
| `wetter.test.ts` | D1596–D1599 · Schalter, feste Strecken, Kalender, Wasser, Haftung, Schleichen, Kleidung und Klanglage. |
| `wetterelemente.test.ts` | D1599 · Nachbrand, Zunder, leitender Boden und Flug der Pollen. |
| `wetterschutz.test.ts` | D1600 · Baumdeckung mit Hindernissen, Erreichbarkeit der Schutzorte und Rückweg. |
| `physik.test.ts` | D1528–D1534 · Sprungvergleich ohne und mit Schalter, Fallzeiten, Aufprall, Pendel, Bremsweg, Last, Gleiten, Wasserdruck und Drift. |
| `wasserphysik.test.ts` | D1530 · Auftrieb, Anstoß, Impulserhalt, Untertauchen und Auflage des Stamms, Fließtempo, Wellen und Wasserlot. |
| `windphysik.test.ts` | D1531 · Böen, Staudruck und Endgeschwindigkeiten von Regen und Schnee. |
| `himmelsphysik.test.ts` | D1532 · Lichtschalter unabhängig von Bewegung, Dämmerung am Torfstadel, Sonnenhöhe an vier Daten, Schatten, Mondbahn, Datum und Schall. |
| `bewegung.test.ts` | 62 Tests (D412, D413: +12 für Rollfenster und die Folge im Kampf). Fallschaden am Aufprall (Sprung und Gleiterlandung schadlos, 4,5 / 9,75 / 15 m, Rolle halbiert, tödlich hilft keine Rolle), Endgeschwindigkeit 53 m/s (500 m Fall in der Bildschleife nachgestellt), Kälteuhr (4 / 7 / 10 min, Ufer, Anzug, Kapelle knapp, Kirchturm ohne Anzug nicht), Tempi aus D411 (Rennen unter dem Weltrekord, Sprungweite 9,4 m), `?renntempo=` lässt nur Probewerte zu; Schema und Traglast des Tragtiers (Entwurf) |
| `lehrstrecke-einstieg.test.ts` | D604 · Testet Neubeginn, Vorrang von Spielständen und Messadressen sowie die einmalige Begrüßung. |
| `fundtextEingabe.test.ts` | D604 · Prüft Öffnungsbild, gehaltene Schließtasten, Loslassen, Tastatur, Pad-Ereignisse und Aufräumen. |
| `reiseEingabe.test.ts` | D608 · Prüft Dialog, Abbruch, Doppelauslösung, Eingabevorrang und Fokus. |
| `regentenEingabe.test.ts` | D610 · Regentenwahl, Rückkehr, Abbruch und Doppelauslösung. |
| `kampfabschluss.test.ts` | D620 · Instanzbindung, Umweltereignis, doppeltes Ende und Abbau beim Szenenwechsel. |
| `kampfabschluss-einbau.test.ts` | D623 · Aufwachen im StrictMode mit doppelter Meldung, Schreibabbruch und Reiseverweigerung. |
| `bewohnerzeichen.test.ts` | D659 · Kontur, Transparenz und gemeinsame Ressourcen der Sprechmarke. |
| `positionsschreibung-platzwechsel.test.ts` | D672 · Wechsel nach verweigerter Speicherung eines Funds. |
| `mooruebergang.test.ts` | D673 · Weg nach dem Abschluss am Werkstor und nach der Rückkehr aus dem Moor. |
| `torfstadel-wandel.test.ts` | D674 · Heilung, fehlende Tiere, Bericht und Rast am Torfstadel. |
| `spiegelland-weg.test.ts` | D676 · Lage an der Bernauer Achen, Gelände und fehlender Brückenbelag. |
| `nahlaub.test.ts` | D727 · Nahes Laub fällt weg, Holz und Schatten bleiben. |
| `bodenzeichen.test.ts` | D943 · Warnzeichen liegen am Hang auf dem Boden und decken sich mit der Trefferfläche. |
| `kampfsicht.test.ts` | D941 · Laub und Mauer lösen sich nur vor den Kämpfenden auf. |
| `weidensicht.test.ts` | D677 · Blick auf die Figur durch nahe Blätter der Wehrweiden. |
| `wehrfang.test.ts` | D678 · Beide Anmarschwege mit Tierbewegung und Wassertiefen. |
| `wehrfang-anschluss.test.mjs` | D678 · Wegsteuerung und Rückkehr nach einer vorzeitigen Begegnung. |
| `regionsstand-wiederaufnahme.test.ts` | D681 · Veraltete Adresse und Spielstand nach Gebietswechsel. |
| `werkstor-heimkehr.test.ts` | D682 · Auftrag nach der Heilung vor der ersten Rast abgeben. |
| `kampfmenue-eingabe.test.ts` | D683 · Fokus und gleichzeitige Eingaben im Kampf. |
| `wehrblock.test.ts` | D684 · Fels am Wehr bei vier Geländestufen. |
| `moorbegegnung.test.mjs` | D685 · Begegnung und Auftrag bei der Molchprobe auseinanderhalten. |
| `spiegelland-bruecke.test.ts` | D686 · Höhenprofil der Achbrücke aus Laserpunkten und Oberflächenmodell. |
| `wildrueckzug.test.ts` | D687 · Abstand, Verhalten und Dauer beim Verlassen einer Wildbegegnung. |
| `wildrueckzug-abschluss.test.ts` | D687 · Einmaliger Abschluss ohne Sieg und ohne Aufwachen. |
| `offline-weltdaten.test.ts` | D690 · Lesbare Weltdaten und Erholung nach Ladeabbruch. |
| `heimatplatz.test.ts` | D1280: Heimatplätze aller Tiere in drei Regionen gegen Häuser, Wasser und Gehgrenze. |
| `figureneditor.test.ts` | D1601–D1608 · Vorlage, Zufall, Körpermaß, Lichtwahl, alter Spielstand, Export und Gruppenwechsel am Standardpad. |
| `gesichtsform.test.ts` | D1601–D1608 · Vier lokale GLBs, je sechs Kopfformen, Wimpern, Augenabstand, Mimik und Rücknahme. |
| `buehnenkamera.test.ts` | D1601–D1608 · Toröffnung, Bodenkontakt der Halme, Standring, Bügel, Ballenauflagen, Kameraschnitt und stetige Fahrt bei Drehung, Zoom und Gruppenwechsel. |
| `heldeditor-eingabe.test.ts` | D691 · Frühes Standardpad, Fokus und Regler im Figureneditor. |
| `fahlmoos-rueckkehr-wegtext.test.ts` | D692 · Rückweg ab Stadel und Ankunft mit früherer Kirchenrast. |
| `fahlmoos-ressourcen.test.ts` | D695 · Fänge, Reinigungen, Vorrat und Abschluss der Brutmutter ab Hinterauer. |
| `standardpad.ts` | D1511 · Gemeinsame Testhilfe für ein Standard-Gamepad mit Bildschritten, Gerätewechsel und kleinem DOM. |
| `controller.test.ts` | D1511/D1513 · Sticks, Totzone, Bewegung, Kampf und Zielwechsel, Abstecken, Pause, Tod und Rückkehr. |
| `controller-menues.test.ts` | D1512 · Standardpad in den React-Menüs, Dialogen, Figurenwahl und Rundenkampf. |
| `aktionsblick.test.ts` | D1514, D1749 · Zielwechsel, Reichweite, Wand, Tür, Funde, Rastmarken und freie Sicht für „Ansprechen“. |
| `ortsblick.test.ts` | D1748 · Blick im Ortsfenster aus jeder Richtung zur Person und zurück. |
| `gamepad-wechsel.test.ts` | D699 · Standardpad vor dem Szenenstart, gehaltene Tasten beim Gerätewechsel. |
| `moorfang.test.ts` | D700 · Fünf Begegnungen auf dem Rundweg ab dem Gelege. |
| `spiegelland-anschluss.test.ts` | D701 · Getrennte Höhenmessung an den Fugen der Achbrücke. |
| `wehrpause.test.mjs` | D702 · Zeichenaufrufe und Bildziele während und nach der Lesepause. |
| `fahlmoos-nordhang-eiprobe.test.ts` | D703 · Weg zur nächsten lebenden Quelle, Einzelreinigung und Abgabe im Moor. |
| `moorabschluss.test.ts` | D704 · Gelege, Torfkern, Heilung und Abschlussbericht mit den beiden Speicherfassungen. |
| `wehrdialog.test.mjs` | D705 · Zeitmarken und Bildzählung beim Öffnen, Lesen und Schließen der Regentenwahl. |
| `spiegelland-wegprobe.test.ts` | D706 · Achbrücke, Trittfläche und Kollisionsschub auf dem Hin- und Rückweg. |
| `wehr-rastabbruch.test.ts` | D666 · Abbruch der ersten Rast und Positionsspeicherung während beider Regentenhandlungen. |
| `bote-nach-fahlmoos.test.ts` | D668 · Rückkehr nach der Heilung und bleibende Heftnotizen. |
| `spiegelland-terrain.test.ts` | D669 · Kachelbezug, Rastergrenzen und Fehlstellen in der Uferprobe. |
| `wehrkampf.test.ts` | D670 · Fänge, Sieg, Niederlage, erste Rast und spätere Heilung am Wehr. |
| `brutgelege.test.ts` | D663 · Lage der Nester, Schalenöffnung und Dreiecke am realen Moorboden. |
| `pegellatte.test.ts` | D659 · Standplatz, Kerben und Blick vom echten Haltepunkt. |
| `oental-wegtext.test.ts` | D621 · Wiederlesbare Einführung bis zum Saal, Wehr und bestätigter Rast. |
| `regentenPad.test.ts` | D622 · Standard-Pad mit gehaltenen und gleichzeitigen Tasten bei der Auswahl. |
| `fahlmoos-einstieg.test.ts` | D611 · Wegbeschreibung, Rastpunkt und Reihenfolge der Fahlmoos-Aufträge. |
| `fahlmoos-wegtext.test.ts` | D616 · Kartentext vor und nach dem Torfstadel. |
| `oental-probenstand.test.ts` | D616 · Nachtrag früher Abholungen und einmaliger Verbrauch. |
| `vorkommen-region.test.ts` | D617 · Regionsübergreifende Identität, Altdaten, Reinigung und Bestand. |
| `gangwache.test.mjs` | D649 · Gegenfälle für Standbild, Stillstand, verlorene Sichtbarkeit und fehlende Zeitmarken. |
| `lichtgang.test.mjs` | D649 · Aktuelles Speicherformat, Ortswahl und Auswertung der Messgruppen. |
| `moorweg.test.mjs` | D665 · Fünf Halte im Moor mit Boden-, Wasser- und Kollisionsprüfung. |
| `blickneigung.test.ts` | D712 · Einmalige Eingabe, manuelle Sicht und Rückstellung bei 30, 60 und 120 Hz. |
| `speertragepose.test.ts` | G-150 · Tragepunkt und Länge beim Abrollen auf geneigtem Boden. |
| `kampfwechsel.test.ts` | D712 · Rollendruck nur einmal für Landung oder Ausweichen auswerten. |
| `freieaktionen.test.ts` | D712 · Freier Kampf und Waffenwahl. |
| `lebensvorrat.test.ts` | D780 · Lebensvorrat über Begegnungen, Sturz und Rast. |
| `waffenhand.test.ts` | D785 · Waffen bleiben unter React StrictMode in der Hand, keine doppelte Körperkopie. |
| `gelenke.test.ts` | D1485–D1489 · Kniebreite und Rundung, Ellbogenspitze, Umfang, Volumen, Orientierung, Ruhe, Nähte und Kleidungsabstand bei Beugung, Übergang bis 18 m in beiden Richtungen. |
| `unterarm.test.ts` | D1351 · Zwischenknochen im Unterarm: Ruhelage unverändert, 50 bis 130° Handdrehung schnüren den Ärmel nicht ein, kein Umschlag, Klone folgen der eigenen Hand. |
| `koerpermass.test.ts` | D1400 · Gelenkabstände auf den Zielmaßen, Ecken folgen ihren Knochen, Sohlen am Boden, Knie unter 22°, Hände offen; zweimal anlegen und Klone ändern nichts, Waffenclips bleiben. D1573 prüft getrennte Standbreiten und Fingerbeugung von Förster und Probe. D1575 prüft Daumenabstand, Kuppenabstände und Fingerfächer im Stand in beiden Proben. Alle übrigen Spuren bleiben gleich. |
| `griff.test.ts` | D1327 · Griffdaten vollständig und menschlich, linke Faust auf dem Stiel, gelöst ist alles wie im Clip, Haut bleibt in Ruhe unverändert. |
| `flamme.test.ts` | D1381: Farbton der Flamme weit weg vom Befall, Glut kühlt ab, Massstab und Freigang des Abflammgeräts. |
| `pausenuhr.test.ts` | D788 · Das übrige Bild nach dem Anhalten dauert 1 ms; kein Kamera- und Figurensprung bei Menü, Fundstück oder Kampfwechsel. |
| `tuersturz.test.ts` | D789 · Über der Tür der Hochrunst-Hütte ist für die Kamera Wand; darunter bleibt der Weg frei. |
| `schlankeanzeige.test.ts` | D1440 · Wann die schlanke Lebens- und Ausdaueranzeige sichtbar ist. |
| `spielerwerte.test.ts` | D712 · Leben, Erschöpfung und ungültige Werte. |
| `hausplanum.test.ts` | D740 · Bauplatz am Hang, Böschung unter 1 : 1, Wege unverändert, Stufenmaß; D750 · Traufstreifen nur an der Wand. |
| `kirche.test.ts` | D751 · Kirchendaten passen zum Grundriss, Turmspitze auf amtlicher Höhe, kein Dach steiler als 50°. |
| `winkeldach.test.ts` | D752 · Winkelhaus zerfällt in Flügel, Dach folgt dem Grundriss, Wand und Dach schließen; D753 Rinne, Sparren und Laube nur im Freien. |
| `lichtung.test.ts` | D756: Altbäume weichen aus der Lichtung, Jungbäume bleiben am Fußpunkt, liegendes Holz auf dem Boden. |
| `muldenhang.test.ts` | D755: Westhang der Felsmulde verbuscht, Mulde und Wege bleiben frei, gleicher Seed gleicher Hang. |
| `bachplatz.test.ts` | D1081: Bett und Spiegel am Bachplatz, freie Plätze der Figuren, Lagen der Steine und des Zauns; D1082: Wasserkante endet im Ufer, nicht in der Luft; D1083: Bodennetz und Höhenfunktion stimmen neben dem Bett überein. |
| `fundstelle.test.ts` | D1095: Fundtext wartet auf die ganze Landschaft, auch nach dem Laden eines Spielstands neben einem ungelesenen Fund und hinter der Blende beim Aufwachen. |
| `spielbild.test.ts` | D1096: hinter einem Fenster stehen Spielzeit und Uhr, der Aufbau läuft weiter, danach ruht der Bildablauf. |
| `ankunftsblende.test.ts` | D1084: Blende bleibt zu, solange Boden oder Aufsätze fehlen, hält Mindest- und Höchstzeit, ein zweiter Sprung beginnt von vorn. |
| `feldblumen.test.ts` | D1085: Höhe, Netz und Dreieckszahl der sechs Wiesenblumen, gleicher Umriss in beiden Stufen. |
| `wegsaum.test.ts` | D1086: Querprofil am Bach mit `?wegsaum=1`: Decke frei, Kante licht, Trittgras nach einem Meter fast geschlossen. |
| `flaechenbild.test.ts` | D1089–D1093: Behebungen sind Vorgabe, Dächer nie violett, Fichtennadel breiter als ein Bildpunkt, Gras auf Lichtungen geschlossen. |
| `ruecklicht.test.ts` | D1087: Mischung zwischen Stützzeiten, Feld des Zielbilds bleibt, Felsmulde deckt den ganzen Tag ab. |
| `bachsteg.test.ts` | D1080: Bohlen liegen über dem Gelände, flache Stufe, Netze geschlossen und nach außen. |
| `uferlicht.test.ts` | D757: Die Kaustik verteilt Sonnenlicht nur um, der Mittelwert bleibt. |
| `sonnenlauf.test.ts` | D758: Sonne läuft von Ost über Süd nach West, trifft das freigegebene Tageslicht um 0,39, Licht springt nur im Dunkeln. |
| `hausausbau.test.ts` | D759: Läden sitzen beidseits des Fensters und klappen nach außen, Umlaufsinn, Flügeltiefe, Dachfarben ohne Violett. Trennung der Feinteile ohne Verlust. |
| `altbau.test.ts` | D1410: Altbau-Baukasten am Wirtshaus und an einem zweiten Haus, Hofwände auf dem Umriss, Hofboden, Pfütze und Hindernisse; Plane und Handtuch liegen auf und nichts sticht durch (D1413). |
| `torfstadel.test.ts` | D1430: Torfstadel auf dem Aufmaß, Wasser nur in Senken, Gelände daneben unverändert, Netze, freie Wege, Stunden von Laterne, Nebel und Abend; Dachbewuchs folgt der Moosrechnung, Sicht vom Ankunftsweg und von der Bank. |
| `hofzufahrt.test.ts` | D1420: Radspuren, Decke ohne Stufe, Bewuchs neben Fahrbahn und Häusern, Pfad zur Tür, Aufmaß des Putzhauses gegen LoD2, freie Fenster. |
| `bergwiese.test.ts` | D1461: gleicher Bestand bei jedem Besuch, freie Wege und Wälder, Blüten in Gruppen, Maße und Dreiecke der Netze. D1535/D1536 prüfen Netzwahl bis 12 m, Übergabe bis 16 m, Auslauf, vollständigen Bestand beim Nachziehen, Deckung von Rispen und Altgras sowie Sprünge je Meter auf 40 m Testwiese. |
| `grasfluss.test.mjs` | D1535/D1541 · Vier Schalterkombinationen, D1461-Nahfeld, Deckung, Höhe, lineare RGB-Kanäle bei 8/12/20/40/90 m mit sieben Atlasstufen, Talweglicht mit Schatten, Durchlicht und Verdeckung, Gegenprobe Runde 3, Filter bei 75/250 m, Puffertausch, Halmfüße und Grasspitzen am Gelände. Runde 5 prüft das erste sichtbare Blatt, AgX, halbe Mipstufen, Bachufer und Hangfuß am Talweg. |
| `fussspuren.test.ts` | D1550 · Bodenfilter, Druck, Profil, Tierkontakte und Auflage beider Figuren auf der Tiefenkarte bei Gang, Lauf, Sprint und Mischgang. |
| `spurkarte.test.ts` | D1552 · Bytegleiche Shader ohne Schalter, Nahabfrage, Ringnaht, Auslaufen und rechnerischer Vergleich beider Schuhe mit der Torfkachel D1436. |
| `schleichen.test.ts` | D1441 · Belegung, Ducken, Grasgrenze, Entdeckungsabstände, Nachsehen auf der letzten Spur und Auslösung der Begegnung in der Spielszene. |
| `bergwiese.test.ts` | D1461: gleicher Bestand bei jedem Besuch, freie Wege und Wälder, Blüten in Gruppen, Maße und Dreiecke der Netze. |
| `atlasrand.test.ts` | D741 · Leerraum im Atlas verdunkelt schmale Halme nicht mehr, Inseln bleiben gleich. |
| `laubstreu.test.ts` | D742 · Falllaub behält Mitte, Länge und Lage, Oberseite nach oben, geknickt. |
| `durchlicht.test.ts` | D741 · Durchlicht greift in three.js, Rückwurf plus Durchlass bleibt unter dem einfallenden Licht. |
| `haussitz.test.ts` | D712 · Prüft Türschwellen und Antritt am Hang. |
| `haustuerstandort.test.ts` | D712 · Zugang auf Hanggrundstücken. |
| `zwischenland.test.ts` | D712 · Gebirgszüge und Übergänge beider Regionen. |
| `spielabnahme-offline.test.mjs` | D712 · Offline-Bereitschaft ohne Diagnosefenster. |
| `endwirt-abnahme.test.mjs` | Endwirt-Prüfer mit bestätigter Zielaufschaltung, Siegmeldung, Schreibung beim Rückzug, geschütztem Platz und V1-Archivmigration. Läuft in `npm test` ohne Browser. |
| `altstaende.test.mjs` | D712 · Lesbare frühere Spielstände, neue Versionen und konkurrierender Import oder Neustart. |
| `spielweg.test.mjs` | D644 · Eingaben im Browsergang, Lesehalte, Kurs- und Stillstandskontrolle. |
| `oental-antritt.test.ts` | D644 · Gelände, begehbare Korridore und Reihenfolge der Interaktionen im Œntal; Hang, Wasser und Hindernisse an Plätzen und Wegen der Leute am Bach (D877). |
| `torfspur.test.mjs` | D618 · Zuordnung von Bildzeiten zu Geländegrenzen und Schreibvorgängen. |
| `fahlmoos-heilweg.test.ts` | D613 · Früher Kartenfund, früher Sieg, Abholungen bei Hinterauer und Rückkehr. |
| `auftragspeilung.test.ts` | D613 · Abholbereite Aufträge und Kartenwechsel. |
| `myzelmolch-reinigung.test.ts` | D613 · Reinigung von zwei verschiedenen Vorkommen bis zum Auftragsnachweis. |
| `absetzbecken.test.ts` | D614 · Ufer, Wasserstand und Tiefe der Messprobe, Zugriff aus dem Spiel begrenzen. |
| `schwimmpose.test.ts` | D624 · Schwimmhaltung am echten Rig, Rückkehr zur Landpose und Zeitverhalten. |
| `fahlmoos-rueckmeldung.test.ts` | D654 · Frühe und späte Annahme, Wiederbesuch, Heft und alte Spielstände am Gelege. |
| `fahlmoos-kapitelweg.test.ts` | D625 · Kartenetappen, früher Fund und Sieg, Heilung und Abschluss nach erneutem Laden. |
| `aufwachdialog.test.ts` | D626 · Fokus, Controller, Wiederholung und Lebensdauer des Rasthinweises. |
| `hofaufnahme.test.mjs` | D614 · Diagnose im selben Lauf ohne Änderung der Grenzwerte. |
| `fahlmoos-molchauftrag.test.ts` | D611 · Verschiedene Vorkommen für den Reinigungsauftrag. |
| `hofspur.test.mjs` | D611 · Zeitbezug und überlappende Messfenster im Hoflauf. |
| `regentenfortschritt.test.ts` | D609 · Zwei Wege, alte Stände, spätere Heilung, einmaliger Verbrauch und Rast. |
| `regentenprotokoll.test.ts` | D609 · Protokoll nach Ansprache bei unmittelbarer und späterer Reinigung und nach Neuladen. |
| `stueck.test.ts` | D809 · Schalter, Ausgänge, Stimmen je Ausgang, Platzwechsel des Wolfs nur außer Sicht. |
| `enden.test.ts` | D801 · Schalter, Schwelle, beide Wege durch beide Regionen, Vollenden und Übernehmen nie zugleich, nie stehen alle Enden zu. |
| `auftragsbestand.test.ts` | D804 · Jeder Tierauftrag gegen den echten Bestand beider Karten, Vorbedingungen ohne Kreis, Aufnahmebrücke. |
| `ortsEingabe.test.ts` | D606 · Öffnen, Fokus, Belegung, Fundvorrang und Halten von Ortstasten mit simuliertem Pad. |
| `eingabeart.test.ts` | D831 · Hinweise im Kampf folgen Pad oder Tastatur. |
| `oental-saal.test.ts` | D606 · Wegbeschreibung, Zugang von der Zufahrt und Auftrag vor und nach der Rast prüfen. |
| `wasserhimmel.test.ts` | D643 · Alle sechs Ansichten und alle Filterstufen mit aktuellem Licht, stabilen Ressourcen und Aufräumen. D1666 · Vollständiger Pfützenwürfel und Rückkehr zum Hauptbild. |
| `wasserlot.test.ts` | D606 · Uferlinie, Sohlen- und Wattiefe in zwei Armen des Wehrbachs aus der Referenzgeometrie prüfen. |
| `lernbogen-aufstellung.test.ts` | D1546 · Œntal mit `?lernbogen=1`, Fahrweg, Gelände, Nahmeldungen aus der Szene, Spielaufrufer, sechs Aufstellungen, Kosten und Abwehr, getrennte Ausgänge der Füchse und Ausnahme für den Furtwolf. D1553 und D1555 prüfen den Haltungsbruch und die einzelnen Hinweise. |
| `lernbogen-ufer.test.ts` | D1554 · Zuweg ab Remise, Uferprofil, LOD0-Lot, Strömung, Ausdauer und Übungsfolge bis zum Ausstieg. |
| `lernbogen.test.ts` | D1527 · Erste Belastung je Regel gegen die frühere Lektion auf dem Weg nach Brannburg und die anschließenden Aufträge. Bekannte Lücken mit Gründen und Gegenprobe. D1546 und D1555 vergleichen alle sieben Fälle mit und ohne `?lernbogen=1`. |
| `strecken.test.ts` | 26 Prüfungen (D390). Schema `Strecke`: fünf bis acht Stationen, erste kampffrei, Bild oder Fundstück je Station, Werkzeugweg nennt sein Werkzeug, unbekannte Lektion/Feld abgelehnt; über die echten Dateien: jede Lektion kommt vor, Reihenfolge aus D381 (erster Kampf → Reinigen → Rast → Kampf am Tor), jeder Gegner hat eine Datei in `content/gegner` |
| `fuehrung.test.ts` | D868–D870 · Platz des Wolfs am Bach und Auslöser der Magd, wer an ihn herantritt, Bursche und Magd gehen wirklich mit. D871–D873: Platzwechsel beim Verlassen der Mulde, Warten auf den Wolf, sein letztes Wegstück. |
| `eimer.test.ts` | D867 · Verschütten, Abstellen, Abgeben und Ausschütten, wer getrunken hat, Geleit des Burschen, Zweige im Gespräch der Magd. |
| `tageswege.test.ts` | D1493–D1495 · Alle Fußwege, Abendgänge und Wanderstationen gegen Gewässer, Steilhang, Häuser, Zäune und Stämme. Ankünfte aus Lauflänge und Tempo. |
| `bewohner-alltag.test.ts` | D1100, D1102 · Tagesabläufe in allen drei Regionen: jeder Fußweg ist in der Welt frei, niemand springt oder verschwindet, Uhrzeiten passen zu den Texten; „Abholen“ zeigt auf den Geber. D1205: drei Wege halten Abstand von Büschen. |
| `stammstuecke.test.ts` | D1771 · Kein Gegenstand wird ein weiteres Mal gebaut, jede Stelle im Register gibt es, jedes Stubenmodell gehört zu einem Stück, Gegenprobe mit zweitem Rucksack. |
| `gespraeche-auftraege.test.ts` | D919, D1102 · Sechzehn Auftragsgespräche: alle Wege enden, Zusage nimmt den richtigen Auftrag an, zweites Ansprechen und erledigte Aufträge geben das Ortsfenster frei. D1726 vergleicht Antwortfolgen und prüft das Gedächtnis. |
| `bewohner.test.ts` | D862, D863 · Gespräch, Gedächtnis, Tageslauf, Uhr, Spielstand; Rückkehr in vier Ausgängen, 60 Zufallsläufe ohne wörtliche Wiederholung. |
| `nachlauf.test.ts` | D1204 · Nach einem Halt holt jeder Bewohner auf seinem eigenen Weg auf, nicht in der Luftlinie; an allen eingetragenen Wegen. |
| `vorlagen/bewohner-eimer.json` | D862 · Platzhalter-IDs für das Stück „Der Eimer“. |
| `wanderfiguren.test.ts` | 24 Tests (D375, D392: Zähler der Mönche `eingriffe` — Töten und Reinigen zählen gleich, Regent nicht, Schwelle). Station einer Fraktionsfigur aus dem Weltstand: weiterziehen, verpassen, `ab` vor dem Erscheinen, fort nach der letzten; über die echten Dateien: jede Station ist in irgendeinem Verlauf erreichbar |
| `notizbuch.test.ts` | D392 und gerenderte Gesprächsrubrik. D1620 prüft Notizen auf leerer Seite und Vorrang vorhandener Einträge. Das Heft als Sicht auf den Spielstand: Wortlaut und Reihenfolge, Auftrag erst nach dem Annehmen und nie mit Ziel, Satz einer Wanderfigur je gehörter Station, alter Stand ohne Stationsvermerk, unbekannte IDs; über die echten Dateien: die vier Aufträge aus D392 tragen `lohn` nach Vertrag, beide Hälften des Spind-Rätsels stehen in der Welt Nach Laden: wörtliche, eindeutige und fokussierbare Stationsgespräche. |
| `oental-frueher-sieg.test.ts` | D602 prüft nachträgliche Aufträge, Reinkulturen, Heilung, Botenstationen und erneutes Laden nach frühem Sieg. |
| `auftraege.test.ts` | 28 Tests. Der Fortschritt wird abgeleitet, nicht gezählt — geprüft wird unter anderem, dass `schneehuhn` nicht `schneehuhn-alt` mitzählt |
| `heilung.test.ts` | 15 Tests (D240, D241 `wildZustand`): unbesiegt oder unvollständig heilt nicht, je eine Komponente verbraucht, Eingabe unverändert, zweimal heilen geht nicht |
| `stube.test.ts` | 40 Tests (D242): jede Raumart ohne NaN, in ihren Wänden, Anker (Fenster, Glut, Figur, Kamera) am richtigen Ort, fest je Id |
| `talwandel-reise-einbau.test.ts` | D630 · Kalte Zielwelt, blockierte Sitzung, Talwandel und Heilung auf beiden Seiten der Grenze. |
| `fahlmoos-zuwanderung.test.ts` | D639 · Quellbestand, Auftragswert, Rasten, Schreibabbruch und Wiederanlauf. |
| `zuwandernde-vorkommen.test.ts` | D639 · Zielplätze, verbrauchte und doppelte Tiere, Gelände und Quellen. |
| `fahlmoos-probenstand.test.ts` | D631 · Belegte Belohnungen, Altsieg, Wiederaufnahme und verbrauchte Kulturen. |
| `menueSchalter.test.ts` | D635 · Tastatur, Standardpad, gehaltene Eingaben, Vorrang der Dialoge und Fokus beim Schließen. |
| `tauch-nahwasser.test.ts` | D660 · Verspätetes Lot, Wiederaufnahme und Quellwechsel am Teich. |
| `wehrwasser.test.ts` | D660 · Messnetz, Fallstreifen, Kachelstöße, Heilpegel und sichtbare Zusammenflüsse. |
| `tauchen.test.ts` | D650 · Tiefe, Grenze zur Sohle, Ufer, Luft und selbsttätiger Aufstieg. |
| `tauchlot-oental.test.ts` | D650 · Reale Wassertiefe am Absetzbecken vor und nach dem Ablassen. |
| `tauchluft-rast.test.ts` | D650 · Alte Speicherstände, Füllung nur bei gesicherter Rast und Konkurrenz mit der Positionsschreibung. |
| `tauchanzeige.test.ts` | D650 · Hinweise zu Luft und belegter Taste für den Abstieg. |
| `tauchzeug-spind.test.ts` | D646 · Gesperrter Spind, Werkzeug genau einmal, gespeicherte Freigabe und Kälteschutz. |
| `spielplatzwechsel.test.ts` | D648 · Belegte Plätze, Schreibfolge, Rast, Fehlversuche und Neustart. |
| `menuemass.test.ts` | D1620 · Grenzwerte, getrennte Masken und leere Vergleichstabellen mit künstlichen Daten. |
| `oberflaeche.test.ts` | D1609–D1620 · Startadresse, Regler, sicherer Rückweg, Pause, Beutel, Heft, Reise und Ladefortschritt mit Schalter. |
| `ortsbilder.test.ts` | D1609–D1620 · Wirt, Schmiedin, Rast und Gespräch mit Pad und Tastatur, Bildausschnitt am Tresen. |
| `ortsspalte.test.ts` | D1654, D1620 · Anzeigenamen aller Tierlinien, Bedienung, Wortlaut und Platz für die längsten Aufträge in drei Größen. Mit `ORTSSPALTE_BROWSER=1` zusätzlich Umbruch und Scrollbereich in Chromium prüfen. |
| `stubenbild.test.ts` | D1655, D1620 · Lichtwege, Mondspalt, Torfschichten, Auflagen und Kamera, Modellgröße, örtliches Laden samt Talaufnahme, Abbruch, Freigabe und Ruhe der Außenwelt; alle acht Modelle so gepackt wie im Bau (D1746); Decke über der Unterlage des Feldbetts (D1747). |
| `einblick.test.ts` | D1782 · Weiter Blick, Heranfahren und Gesprächsfeld: Dauer, Abbruch, einmal je Spieltag, reduzierte Bewegung, Schalter aus. |
| `wirtsstube.test.ts` | D1782 · Vorgabe aus, unter 80.000 Dreiecken, Tresen auf Griffhöhe, Fensterlicht und Blick frei, Kameras im Raum bei 4:3 bis 21:9, Platz für den Gegenstand des Wirts. |
| `stubenstart.test.ts` | D1729 · Vorgabe aus, Reihenfolge Raum, Person, Programme, Frist, Abbruch, Schattenwerfer je Sorte, Dateivorrat und gleiche Dateiliste wie der Raum. |
| `hausrat.test.ts` | D1762 · Stammstücke und Merkmale: gleicher Startwert gleiches Stück, Decken sinken nie unter die Auflage, der Zufall des Raums bleibt, Rucksack und Tasse mit Teilen an oder ab, kein Raum baut Hausrat selbst nach. |
| `stubeneinrichtung.test.ts` | D1745, D1762 · Vorgabe aus, alles innerhalb des Raums, Person von der Tür aus frei zu sehen und ihr Platz leer, Eingang frei, Schuppen am Nordufer mit Spind zu und offen, Dreiecke begrenzt, nur vorhandene Modelle, Freigabe. |
| `wanderkarte.test.ts` | D1609–D1620 · Ausschnitt, Maßstab, Wald- und Lichtungsgrenzen, Bachanschlüsse, Standort, Schummerung, Farbkontrast, Verlauf des Schleiers, Wegspur, Höhenstufen, Kartengeheimnisse und Druckspeicher. |
| `platzvorschau.test.ts` | D1609–D1620 · Spielzeit, WebP-Grenze, alte Stände, Rückfrage und Löschen nur der bestätigten Fassungen. |
| `wartezeit.test.ts` | D1609–D1620 · Zielstunde über Mitternacht, Bewohner, Licht, Erholung, Nachwuchs und fehlgeschlagene Rast. |
| `menueUnterseiten.test.ts` | D647 · Reiterwechsel, Eingabefokus und Rückfragen der Unterseiten. |
| `material.test.ts` | D882: Material nur von Getöteten, fester Wurf je Tier, Rate am echten Bestand, beide Wege zahlen etwas aus. |
| `verhaertete.test.ts` | D898: Plätze im Tal frei und zu Fuß erreichbar, Marke greift nur mit Reinkultur, Härtling nur vom Getöteten, Speicherrunde. |
| `tausch.test.ts` | D899: Preise genau, einmal je Rast auch nach dem Laden, kein endloses Vermehren, ruhiges Revier zahlt einmal, Reinkulturen reichen für die Verhärteten im Tal. |
| `sudflasche.test.ts` | D900: Heilung je Schluck, voll nach der Rast und nicht nach dem Laden, loser Sud springt ein, Ausbau wie die Überschlagsrechnung, unsinnige Zahlen bleiben in den Grenzen. |
| `nur-echtzeitkampf.test.ts` | D1363: Vorgaben an, jedes Auftragstier hat einen Echtzeitgegner oder ist ein Kleintier, am Regenten keine Vorbereitung und kein Griff mit der Marke, der Beutel nennt keinen Rundenkampf; D1364: `?pixel=` |
| `kleintiere.test.ts` | D901: herangehen, greifen, stillhalten, aufschrecken, abbrechen; Buchung wie nach einem Kampf und nur einmal; am echten Bestand bleiben nur Biber und Otter ohne Handlung. D904: Verscheuchen erfüllt den Jagdauftrag, zählt nicht als Tötung und übersteht das Speichern. |
| `parade.test.ts` | D1111: Der Paradenbot rechnet ohne Vorschlag mit der Spielregel, bleibt nicht an der Zeitgrenze hängen und schlägt erst nach seiner Reaktionszeit zurück; mit 0,7 s lohnt sich die Parade gegen den Wolf, und feste Körper kosten keinen Sieg. |
| `kampffluss.test.ts` | D1591–D1595 · Puffer und Abbruch im Grenzschritt, Kettenbeginn, Waffenwechsel, Parade, Impulsbilanz, Reibweg und Kampfprobe. |
| `kampfprobe.test.ts` | D1519 · Kurzdurchlauf jeder Paarung, Reaktion, Rollfenster, Treffer, Tod, Zeitgrenze, Körperkontakt beim Myzelmolch und deterministische Tabelle. D1560 · Grenzfälle für Siegquote und längste Angriffspause. |
| `wehrsieg.test.ts` | D1518 · Zwei echte Siege am Wehr mit und ohne Flut. Prüft Kampfbericht, Mark, Gleiter, beide Auftragslöhne, Pegel, Speichern, Laden und Rast. |
| `regentenkampf.test.ts` | D905: keine Phase wird übersprungen, der Flussvater wendet nicht, die anderen bleiben an der Leine, Wahl nach Winkel, Abstand und Wasser, gleiche Saat gleicher Kampf; Fairness je Regent mit und ohne Flasche. → `../src/spiel/regentenkampf.ts`, `../tools/regentsim.ts` |
| `ausruestung.test.ts` | D1576–D1580 · Fund und Tausch, Kleidung im Beutel, Spielstand, Antritt und Nässe, Kälte, Witterung, Schmiede und Ladung des Wasserfunkens mit `?ausruestung=1`. |
| `kleidung.test.ts` | D906: ein Platz, nur Wirksames ist tragbar, Erholungsfaktor, Spielstand hin und zurück, Weste spart Schaden beim Töten und Reinigen. → `../src/spiel/kleidung.ts` |
| `kraeuter.test.ts` | D907: pflücken, ruhen, Traglast, ein Kraut je Rast in die volle Flasche, loser Sud ohne Kraut, Wirkungswerte, Spielstand, Stellen je Region. → `../src/spiel/kraeuter.ts`, `../src/spiel/sudflasche.ts` |
| `dauersude.test.ts` | D908: Mark und Abwurf, jedes Teil einmal, Höchstwert, Ausdauer über 100, einmalige Wurzeln, Spielstand, Bot mit und ohne Sude. → `../src/spiel/dauersude.ts` |
| `techniken.test.ts` | D909: Einsicht aus dem Spielstand, Lernen, Fährte, Sammlerblick, Speicherrunde. → `../src/spiel/techniken.ts` |
| `buendel.test.ts` | D911: Bündel beim Tod: liegen lassen, aufheben, vom Befall getragen, 3.000 Zufallsschritte ohne Verlust, Speicherrunde. → `../src/spiel/buendel.ts` |
| `funde.test.ts` | D915: Funde bei den Fundstücken, Eichsiegel in der Marke, alte Stände |
| `fundwaffen.test.ts` | D912: Start nur mit der Klinge, Axt am Bruch trocken und zu Fuß erreichbar, abseits des Lagers, Saufeder vom Förster, geschärfte Waffen alter Stände bleiben. → `../src/spiel/fundwaffen.ts` |
| `trinken.test.ts` | D903: Trinken im Kampf. Schluck nach 1 s, Absetzen durch Rolle abkürzbar, Treffer davor kostet den Schluck, Taste in Welt und Kampf, Bot mit und ohne Lücke |
| `kampftechniken.test.ts` | D914: Nachsetzen nach der Parade, Waffenwechsel in der Erholung |
| `gesamtlauf.test.ts` | D902: Aufträge, Marke, Rast, Reviere, Schmiede, Tausch, Flasche, Kleintiere und Verhärtete zugleich über drei Regionen; keine Sackgasse, haltbarer Spielstand, Töten und Reinigen lohnen sich beide. D1103: dasselbe mit Gesprächen, Tagesabläufen und abgebrochenen Gesprächen. |
| `rueckkehrgespraeche.test.ts` | D1103: jedes Rückkehrgespräch über die echten Auftragsregeln in jeder Lage der Ziele. Jeder Weg endet, zahlt genau einmal und nimmt nur Offenes an; kein Knoten ist tot. D1726 prüft beide Fassungen. |
| `wandergespraeche.test.ts` | D1108: jedes Gespräch einer Wanderfigur an jeder Station und in jeder erreichbaren Weltlage. Jeder Weg endet, kein Knoten ist tot, was das Heft zitiert, wird auch gesagt, und nach dem Tod des Flussvaters redet niemand mehr von ihm wie vorher. |
| `bildspeicher.test.ts` | D1109: Geteilte Bilder liegen einmal auf der Karte, freigegebene kommen nach verlorenem Kontext wieder, nie gezeigte bleiben liegen, verlassene Bauwerke gehen und kommen; das Spiel baut das volle Geländenetz nicht. |
| `speicherbuch.test.mjs` | D1109: Das Speicherbuch rechnet Texturen, Mipstufen, komprimierte Formate und Puffer auf das Byte und bucht Gelöschtes aus. |
| `durchspielen.test.ts` | D881: fünf Spielweisen durch beide Regionen, keine Sackgasse, alle drei Enden, Stand hält Speichern und Laden. |
| `testlauf_test.py` | D880, D892: Der Prüflauf führt die Typprüfung einzeln aus, verschluckt keinen Fehler, lässt keinen Befehl aus und meldet Testdateien ohne Platz in der Kette. |
| `modellpacken.test.ts` | D895: Gepackte Modelle liefern dem Lader dieselben Zahlen wie die rohen. |
| `geschichte.test.ts` | D1501–D1505 · Alle Aufträge, Fundorte, Geber, Entscheidungen und Enden mit Speichern nach jedem Schritt, mit und ohne Stück und Aschefeld. D1726 prüft zusätzlich 240 Wege durchs Œntal samt Rast, Proben, Verweisen und Rückkehr. |
| `stueck-durchspielen.test.ts` | D894: „Der Eimer“ in zufälligen Reihenfolgen mit Neuladen, ab leeren und alten Spielständen; Abholen zahlt einmal. |
| `musterlicht.test.ts` | D1635 · Rückstrahlung und Verdeckung an Halle 1684 aus den WebP-Karten, AgX-Näherung, Glasreflex, Anstrich und Licht auf der Werkbank. |
| `putzbruch.test.ts` | D1635 · Schnittflächen, Rundung und Unterhöhlung, zwei Haftpunkte je Scholle, Schuttvolumen und Einbettung im Boden. |
| `musterhaus.test.ts` | D1635 · Halle 1684 mit Scans und Fotomaterial. Zeichenpuffer, Dreieckgrenze, Kontaktketten bis zum Geländenetz und Sichtstrahlen von den Nahkameras und aus ort-0. Runde 15 prüft zusätzlich die Projektion mit verkürztem Kameraarm, den Raumabschluss, Fassvolumen und Geometriekosten. Gewölbtes Falllaub, Pfannenatlas, beidseitige Auflage am Holzstoß, örtliche Werkbankleuchte, Schattenöffnungen, Stufenwechsel und Auflager der Fernpfannen. |
| `dorfmuster.test.ts` | D1621 · Ortsprobe mit Torwand 1684, Wohnblock 1709, Glasbruch, Dachtrieben, Laubverdeckung, Putzschichten, Schutt, Kameraschwenk und Teilupdates der Instanzpuffer. |
| `dorfheute.test.ts` | D1621–D1635 · Bauzeit, Pflege, Daten und Türen aller generierten Häuser des Œntals mit und ohne Schalter, Durchlass unter dem Rolltor 1684 und sieben Gegenläufe mit dorfmess. |
| `dorftempo.test.ts` | D1700 · Einzelversuche, Farbpass im 180-m-Ausschnitt bei 506/508, Schattenwerfer, Schwenk und unveränderte Schnittpuffer. |
| `dorfgras.test.ts` | D1700 · Rasenstücke je Stufe, Profilübergänge und Teiluploads auf geneigter Testfläche. |
| `dorfefeu.test.ts` | D1701 · Deckung aus Atlas und Blattdreiecken, Außenumriss, Breitenstreuung, Überhang und Budget an 506. |
| `dorfefeulicht.test.ts` | D1701 · Schatten an 506 mit Tageslicht, Ortsfeld und Giebelholz im Vergleich zu Atlas und Einzelblättern. |
| `dorfputz.test.ts` | D1700/D1702 · Projektion des Strahlwegs, Höhenmischung, Farbwerte und Fernproben im Hausshader. |
| `kalkmuster.test.ts` | D1702 · Farbmittel und zweidimensionale Autokorrelation ab 0,5 m auf 12 × 6 m am Hanghaus 1871, getrennte Ursachenprobe mit Originalkarten. |
| `dorfoeffnung.test.ts` | D1635 · Laibungstiefe, Antritt, Balkon, Türwand und Standort der Rast. |
| `dorfkalk.test.ts` | D1635 · Wandfelder, Kontur in Nah- und Fernstufe, Abstand und Überlauf des Schnittpuffers. |
| `dorfstrasse.test.ts` | Schollen, Fahrspur, begehbare Flächen, Zusammenhalt des Rostgerippes und Bodenauflage der vier Felgen. |
| `dorfboden.test.ts` | D1635 · Hofmaske und Bodenkarten im Geländematerial, Schalter und Bildabrufe. |
| `dorfscans.test.ts` | D1635 · Dateigröße, Kanäle der Putzhöhen, Deckung je Bildstufe, Wurzelanschluss und ausbleibende Abrufe ohne Schalter. |
| `dorfwiese.test.ts` | D1635 · Halmdichte, Wuchshöhe, Fußkanten und Lücken am Hof, projizierte Blattdeckung bei 2, 5 und 10 m, Blattlicht, Torweg, Sichtauswahl, Geometrieaufwand und Nesselherden am Wohnblock. |
| `wildkamera.test.ts` | Kamerafahrt an Jungstämmen, Hang und Laubschnitt vor der Linse. |
| `brachensaum.test.ts` | Fugen, Wegefreiheit, Kartenmaßstab und Auflage nach dem Laden. |
| `wildwand.test.ts` | D1724 · Ablaufspuren und Moos an aufgegebenen Häusern. |
| `wildefeu.test.ts` | D1724 · Haftstellen, Fenster, Deckung, Dachanschluss und Durchlicht im Efeuatlas. |
| `ortsgehoelz.test.ts` | D1724 · Hecken, Altgras, Neigung, Dürrständer, Saum vor echten Öffnungen, Kampfkreis, freie Wege und Bestand an vier Kartenpunkten. |
| `wildplatten.test.ts` | D1724 · Fugen, Tritt und Auflage, Übergang zur Streu und Laubpalette. |
| `wildfarbe.test.ts` | D1724 · Holzmaske, Lichtweg, Randverlauf und Kronendecke. D1732 · Kartenzugriffe der sparsamen Rinde. |
| `wildpuffer.test.ts` | D1724 · Bildfrist mit Prüfuhr, Teilübertragungen nach Sichtwechsel, Fernbestand und Wurzelfächer. |
| `wildmodell.test.ts` | GLB im Spiel-Lader mit Meshopt und WebP, lokale Scanmaße, Horstatlas, Blattmaß, UV-Verhältnis, Holzauflage und Stufenbudget. |
| `wildprobe.ts` | D1724 · Kartenaufbau für die Prüfung in jeder Region. |
| `wildwechsel.test.ts` | Schneisen, Türseiten, Rasterweg zu Aufträgen, Vorkommen und Rastplätzen. |
| `wildwuchs.test.ts` | D1722–D1724 · Stammplan, Wuchshöhen, Flächen, Bodenauflage, Licht und Dreiecksschätzung. |
| `dorfwuchs.test.ts` | Triebe und Blätter mit Halt, Öffnungen und Wuchshöhe. |
| `dorfzubehoer.test.ts` | Auflage, Neigung und Freihaltung an Dach und Boden. |
| `hauskacheln.test.ts` | D1500 · Haus- und Gartenkacheln beider Regionen im gemeinsamen Zeichenpuffer, Attribute und Wandfläche je Haus mit und ohne Hauszugang, Modellhof gesondert. |
| `hauszugang.test.ts` | D1500 · Sichtseite an Haus 1103, Wiese an 1871, Hanggrenzen und manipulierte Zugänge. |
| `hausanschluss.test.ts` | D1500 · Walmschnitt, Wandanschluss, offene Dachränder und Strahlursprung hinter der Laibung. |
| `hausmessung.test.ts` | D893: Umgedrehte Flächen fallen auf, sich berührende Körper nicht; die Lochprobe sieht fehlende Wände und Dächer. |
| `beutelZeilen.test.ts` | Beutelbeschreibungen bleiben am Anfang und Ende zwischen ganzen Schriftzeilen. |
| `beutelkontext.test.ts` | Gegenstandstexte gegen Rundenkampf, Schmiede, Traversal und reine Funddaten. |
| `kartenwissen.test.ts` | D916, D1772: Almweg auf dem Wegenetz, Wasser nur hinter dem Wehr, ohne Blatt keine Zeichnung |
| `kartenlayout.test.ts` | D632 · Text und Legende auf kleinen Karten, Reiter, Fokus und Scrollschritte. |
| `klanglage.test.ts` | D821 · Ortsklang je Biom und Tageszeit, Schrittfolge, Regler, Untertitel-Sperrzeit. |
| `stuecklage.test.ts` | D824 · Felsmulde passt zur Ortsakte, Ereignisse des Wolfs, Dorfklang. |
| `gespraechsbild.test.ts` | D825 · Gegenüber und Begleiter liegen neben dem Gesprächsfenster. |
| `startregion.test.ts` | D827 · `start.ts` legt die Region nicht vor dem Umstellen der Adresse fest. |
| `bauwerkstand.test.ts` | D828 · Bauwerksteile tragen den Stand ihrer Datei in der Adresse. |
| `gespraechskamera.test.ts` | D933 · Die nahe Gesprächskamera findet einen freien Platz neben der eigenen Schulter und fährt nicht durch die eigene Figur. |
| `sprechen.test.ts` | D934 · Mundbewegung aus dem Satz: Tempo, geschlossene Lippen bei M, B und P, Pausen, Ende. |
| `mimik.test.ts` | D934 · Jeder Ausdruck der fünf feinen Köpfe verschiebt wirklich Ecken, gemessen am Modell. |
| `selbstschatten.test.ts` | D1221 · Eingebackener Selbstschatten der Köpfe: freie Richtung und Öffnung an einer Wand, Eckfeld in allen fünf Modellen. D1229: geglättete Strähnenrichtung `_STRICH` ebenso. D1239: Schatten des Haars auf der Haut daneben. |
| `straehnen.test.ts` | D1230 · Einzelsträhnen der feinen Köpfe: Vorgabe an (D1346), Lage am Kopf, passt zum Haarnetz im Modell, Karten bleiben Unterlage, Anteil nach Abstand. D1231: eigene Grenzen, andere Figuren fallen durch. D1232: prüft jede eingetragene Strähnendatei, seit D1233 auch die der Magd. |
| `wimpern.test.ts` | D1237 · Wimpern der fünf feinen Köpfe: sitzen am Oberlid, wandern mit dem Lidschlag, ersetzen die alten Bänder ganz, fester Saatwert; ab 5 m kein Zeichenaufruf (D1238) |
| `lidhaut.test.ts` | D1238 · Oberlid der fünf feinen Köpfe trägt Hautton: Helligkeit im Hautbild gegen die Haut ringsum zwischen 0,6 und 1,15 |
| `torfanlauf.test.mjs` | D633 · Ortsfenster, Zeitbezug und Kontrollläufe auf Weg 40. |
| `talwandel-rast.test.ts` | D605 · Abbruch und Wiederholung der Rast, Autosave während des Schreibens, Altstand und Fehlerfälle. |
| `wiederaufnahme.test.ts` | D603 und D608 · Veraltete Verläufe, Dokumentwechsel, Reiseabsicht, Region vor dem Spielimport, Editor, Altstand, Rast, Lesefehler, Adressvorrang und Vorladen beim Leerstart. |
| `region.test.ts` | 34 Tests (D248, ADR-0014): Region aus der Adresse, Kante aus der Position (Nord ist −z), Nachbarn aus `content/regions/`, Ankunft an der Gegenkante, andere Schalter bleiben beim Hinübergehen erhalten; ohne Adresse behält das Œntal seine Blender-Szenen. D550 prüft Maßstab, begehbare Schwelle, Wand- und Türblatt-Kollision, den Sohlenkontakt auf den Dielen und den Sichtstrahl zur Dienstkarte in Hochrunst. |
| `weltbau.test.ts` | Multipolygon-Relationen mit Lichtungen, Moorbiom und Kompatibilität alter Weltdateien. D333 prüft den Rundlauf der OSM-Straßenattribute und den Umgang mit uneindeutigen Breiten und Beleuchtungswerten. |
| `impostor.test.ts` | D367: Impostor-Ansicht passt zur Bake-Richtung (`tools/baumbau.py`), Instanzdrehung und Mischung zwischen Nachbaransichten; Register trägt je Fernbaum Rahmen und Atlanten. |
| `zustaende.test.ts` | 38 Tests zur Creature Design Bible v1.1. Hält drei Befunde fest, die beim Zusammenführen von Blatt und Code herauskamen: **Resistenz und Verteidigung wären derselbe Effekt gewesen**, **Krit gab es nicht**, und **Move-Effekte wurden nie angewendet** — `moveDef()` warf sie weg |
| `menue.test.ts` | 25 Tests an den zwei Stellen des Menüs, an denen ein Fehler still bliebe. **Teamreihenfolge:** Sie steht an zwei Orten (Team und `erfahrungRef`), und laufen die auseinander, trägt die falsche Kreatur die falsche Erfahrung — sichtbar erst beim nächsten Stufenaufstieg. **Beutel ausserhalb des Kampfes:** `wendeAn` behauptet seit jeher, „Kampf und Beutel ausserhalb" gleich zu bedienen; aufgerufen hat es bis 20.08.2026 nur der Kampf. Der Kräutersud wird direkt aus `content/` gelesen und gegen dasselbe Zod-Schema geprüft, nicht als Attrappe — der Inhaltslader benutzt `import.meta.glob` und läuft ausserhalb von Vite nicht | **D415:** „Spielstandversion nicht gesprungen“ wird zu „Versionssprung nur mit Migration“ (Version 2, `MIGRATIONEN[1]`) — der Schutz liegt jetzt in `speicherformat.test.ts`. **D417:** prüft jede Migration bis zur aktuellen Version, nicht eine feste Zahl
| `speicherersatz-abbruch.test.ts` | D602 simuliert eine abgebrochene Ersetzung und einen erneuten Versuch mit vorhandenem Spielstand und abweichender Rast. Prüft auch die abgebrochene Übernahme eines Altstands. |
| `zuwanderung-speicher.test.ts` | D641 · Frühere Fassungen, Quell- und Zielkennungen, Aus- und Einlesen, Abbruch ohne Paar-Schreibung. |
| `speicherformat.test.ts` | 61 Tests bis D578, darunter erste Rast, Erstprüfung und abgewiesener Folgestand. Zwei echte v1-Formen unter `staende/` (`v1-oental-unterwegs.json` mit allen Feldern bis D413, `v1-frueh-ohne-neue-felder.json` ohne die später ergänzten) laden **ohne Verlust**, Feld für Feld; der alte Schlüssel `aktuell` bleibt liegen; kaputt / neuere Fassung / fremd: aufbewahrt unter `sicherung/`, gemeldet, Rückfall auf die Rast; ein ungültiger Stand überschreibt keinen guten; Export/Import mit Prüfsumme (übersteht Umformatieren, nicht ein geändertes Feld). Die Beispielstände sind nach dem Code von `speichereStand` gebaut, nicht aus einem Browser exportiert **D416:** Version 3 — ein echter v2-Stand (`staende/v2-oental-mit-wild.json`) migriert ohne Verlust (jedes Feld, `geschrieben` bleibt), `begegnungen` leer, `reviere` ohne Rast; v1 läuft über die ganze Kette; `KOMMT_SPAETER` nennt die Eingriffe nicht mehr. **D417:** die Prüfungen nennen die aktuelle Version (4) statt einer Zahl; die Migration v3 → v4 selbst prüft `markengriff.test.ts`
| `reviere.test.ts` | D416, 72 Tests: Lage (Zufluchten und verborgene Orte im richtigen Revier, `revierAnGeo` = `revierAn`, zwei Regionen nebeneinander nach ADR-0020), Schnittstelle D417 (`vermerkeBegegnung` hängt an, rundet, zählt dieselbe Meldung einmal, verwirft Ungültiges), Zustand aus `besiegt`/`gefangen` über die Zelle der Vorkommen-ID ohne Doppelzählung, Schwellen aus `oekonomie.json` (ein Griff befriedet nicht, ein Tod leert nicht), Marke an der Rast, Zähler vertraut/geduldet/abgewandt mit der echten Station, Rast: jedes zweite leere Revier zieht einen Verhärteten nach, Nachwachsen ab Rast 3, höchstens die Hälfte, nie ins ruhige Revier, nie nach der Heilung, nie ohne befallenen Nachbarn; Ökonomie mit echten Revieren: keine Spielweise dominiert, in beiden Bezügen |
| `einstellungen.test.ts` | 42 Tests (D415). Rangfolge Adresse › gespeichert › Stufe › Standard, Adresse wird nie gespeichert, Ungültiges/Unbekanntes fällt beim Laden weg, gesperrter Speicher läuft für die Sitzung, Stufenwechsel meldet die mitgezogenen Werte; Qualitätsvorschlag (M1 → Hoch, SwiftShader → Niedrig, RTX ohne WebGPU-Pfad → Hoch, Handy/4 Kerne höchstens Mittel) und Bildzeit-Anpassung. Logik, nicht Richtigkeit am Gerät
| `eingabe.test.ts` | 42 Tests (D415). Jede Taste, die vor D415 fest im Code stand, liegt auf derselben Handlung (26 Aktionen), ausser Blick heben/senken R/F → T/G; keine ungeduldete Kollision (Q/E und F in getrennten Spielzuständen, die vier Pfeile als Bestand D174 geduldet); freie Belegung meldet Kollisionen, hält Sperrliste und Esc fest; Gamepad: Totzone radial und neu skaliert, LT/RT-Schwelle, B tippen/halten, Stickruck
| `spielphase.test.ts` | 18 Tests (D415). Menü = echte Pause, verborgener Tab pausiert und bleibt pausiert bis „Fortsetzen“, Kontextverlust lässt sich nicht wegklicken und wird gemeldet, Ereignisse beim Laden wirken danach, Sichern beim Verbergen nie im Kampf
| `siedlung.test.ts` | 9 Tests an einer Kunstwelt: 400 × 400 m Wiese, zwei Häuser 12 m auseinander, eines 150 m entfernt allein. Prüft, dass zwischen den zwei Siedlung entsteht, dass die einzelne Hütte Wiese **bleibt** (D77), und dass kein Prop in einem Grundriss landet (G-82). Bewusst an einer Kunstwelt statt an `oental.json`: Eine Prüfung gegen die Datei bestünde, solange die Datei alt ist |
| `gleiten.test.ts` | 34 Tests (D412: +3, der Testfall fällt jetzt mit Endgeschwindigkeit; „Aus 400 m > 80 m/s“ ersetzt durch „= 53 m/s und tödlich“). Prüft **die Regel, nicht die Reichweite** — die hängt am Gelände und misst `npm run gleit`. Der wichtigste Test ist der unauffälligste: dass ein Sprung auf ebener Fläche den Gleiter **nicht** öffnet. Läge die Schwelle unter der Sprunghöhe von 1,49 m, schwebte man über jede Geländestufe |
| `reiten.test.ts` | 42 Tests für Reiten und Wasserfeld (D413: Tragen nach Tragfähigkeit — kein Wildtier trägt, das Tragtier schon, 140 kg nicht tragfähig; die alte Regel geprüft als Probe hinter `?reitprobe=1`). Hält fest, dass die Watbreite die **Linienbreite** ist (4 m) und nicht die Rasterweite (15,6 m) — genau diese Verwechslung hat `../tools/wassercheck.ts` im ersten Anlauf ruiniert |
| `ortverfahren.test.ts` | D459, Verfahren Ort für Ort (`../tools/ortlogik.ts`): Akte Felsmulde ergibt Kamera, Bildwinkel und Absetzpunkt aus D445 und den Sonnenstand von `zielbildfels`; Abnahme an den Ledgerwerten D445–D448 (vorher: Helligkeit, Sättigung, Himmel; nach D448: Helligkeit, Fläche unter 0,2 und über 0,7 — A-46), Toleranzgrenze, Magenta und schwarzes Bild; Bildraten-Ausgabe lesen, Engpass Welt/Geometrie/Pixel (D450); zehn Schritte, nur Schritt 5 geht zurück, höchstens zwei Nachstellschritte, keine absoluten Pfade |
| `reihenwand.test.ts` | D1751: Dächer der Reihe 1016 bis 1018 enden an der gemeinsamen Wand, freie Giebel und Dächer über Garagen behalten ihren Überstand, ohne Vermessung läuft der First von Haus zu Haus |
| `ortsnetze.test.ts` | D566 prüft Export aller fünf prozeduralen Orte, Lesbarkeit, Lage und Größe sowie Erkennung beschädigter Zwischendateien. |
| `fuchsfein.test.ts` | D980–D991, D995, D1053/D1054: Marionette hinter `?tierfein=1` gegen Zielbild Studie 06 (Kopf, Ohren, Lunte, Bogenhöhe am verformten Netz), Gang über der Welt (Umläufe je Sekunde, stehende Pfoten, Pfoten im Stand am Hang), Vorgriff des fernen Vorderlaufs, gebrochenes Rot, weisse Lunte, Fäden ohne Leuchten, Schulterhut, Krallen, ein Skelett je Bindung auch nach Neuaufbau; dazu Hang und Ellbogen des ausgelieferten Fuchses. Gegenprobe an anderer Datei: `env spuerfuchs-marionette=<datei.glb> npx tsx tests/fuchsfein.test.ts`. |
| `tierkurs.test.ts` | D1057: Wendetempo je Grösse und Laune, Bogen nicht durch Wasser, Wand oder Steilhang, Rutschweg der Pfoten beim Drehen. |

## Warum kein Framework

Vitest oder Jest würden Abhängigkeiten, Konfiguration und eine zweite Art, TypeScript
zu laden, mitbringen — für Programme, die im Kern aus einer Vergleichsfunktion und
`console.log` bestehen. Die Ausgabe dieser Tests ist zugleich Dokumentation: Wer
`npm run test` laufen lässt, sieht die Erfahrungskurve als Tabelle und die
Kletterhöhe in Metern, nicht nur grüne Häkchen.

## Definition of Done

- **Input:** neue oder geänderte `*.test.ts`
- **Output:** in `package.json` unter `scripts.test` eingehängt, `make check` grün
- **Fehlerfall:** roter Test → erst prüfen, ob der **Test** falsch ist. Das war hier
  schon dreimal der Fall (Peilung, Ausdauer, Auftragsreihenfolge) und steht jeweils
  als Kommentar in der Datei
- **Rollback:** `git checkout -- tests/`
