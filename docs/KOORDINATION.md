---
last-reviewed: 2026-12-20
shelf-life-days: 30
---
# BRACHLAND gemeinsam fertigstellen

Die Spielleitung vergibt Arbeit, prüft die Ergebnisse am gemeinsamen Stand und entscheidet über den Merge. Maßgeblich sind [Aufgaben und Entscheidungen](_INDEX.md), die Story-Bibel v2 (D374) und die geltenden ADRs. Die Arbeit folgt spielbaren Kapiteln (ADR-0004). Der erste gemeinsame Abnahmepunkt ist eine durchgängige Reise durch Œntal mit einem wieder ladbaren Übergang nach Fahlmoos.

## Zuständigkeiten und Aufwand

| Chat | Modell und Denkaufwand | Liefert zur Abnahme |
|---|---|---|
| Spielleitung | GPT-6.3 Astra hoch | Reihenfolge, gemeinsame Schnittstellen, Gegenprobe, Entscheidung und Rücknahmeweg |
| Renderer und Bildzeiten | GPT-6.3 Astra hoch | Messung auf dem M1, kontrollierter Gegenlauf und Bewegung bei gleicher Bildqualität |
| Story, Quests und Fortschritt | GPT-6.2 Sol hoch | Beide Wege, Figuren, Folgen je Kapitel, erreichbare Enden und Tests für andere Reihenfolgen |
| Welt, Landschaft und Ortsqualität | GPT-6.1 Terra mittel für Bildsichtung, GPT-6.2 Sol mittel für Code | Reproduzierbare Ortskette, Maßstab, Licht, Vegetation, Bebauung, Streaming und begehbare Übergänge |
| Spielstände, Offlinebetrieb und Release | GPT-6.2 Sol mittel | Alte und neue Stände, Schreibabbruch, Wiederanlauf, Offline-Erststart nach Installation, Update und Auslieferung |
| Spielsysteme, Figuren und Balance | GPT-6.2 Sol mittel | Bewegung zu Land und im Wasser, Begegnungen, Fortschritt, Tausch, Ressourcen und Botvergleich |
| Bedienung, Ton und Zugänglichkeit | GPT-6.2 Sol mittel | Tastatur, Controller, Fokus, Rückmeldungen, Tonregler, Untertitel und Lesbarkeit im Spielfluss |
| Wildtiere und VERIDIA-Zuchtlinien | GPT-6.2 Sol hoch | Spürfuchs, Myzelmolch und K7, anschließend die übrigen Tiere mit artgerechten Bewegungen |
| Menschen und Kleidung | GPT-6.2 Sol hoch | Brachgängerin und Bewohner, Gesichter, Körper, Kleidung und Ausrüstung mit gemeinsam geprüften Bewegungen |
| Regenten und Bossmodelle | GPT-6.2 Sol hoch | Flussvater und weitere Regenten, Modell, Phasen, Bewegungsanker und Abstimmung mit dem Kampf |

Ein Skript erledigt wiederkehrende Prüfungen pro Ort oder Spielstand. Für reine Extraktion reicht GPT-6 Luna. Bei Widersprüchen zählen aktueller Aufrufer, reproduzierbarer Test und das verbindliche Design. Nur bei ungelösten Abhängigkeiten über mehrere Bereiche erhöht die Leitung den Denkaufwand für eine einzelne Entscheidung. Keine neuen Chats pro Ort.

## Figuren vom Entwurf bis ins Spiel

Flo hat am 20.12.2026 den Weg über Modellblätter und 3D-Proben bestätigt. Die Spielleitung übernimmt die gestalterische Abnahme. Die Fachchats bauen eigenständige BRACHLAND-Modelle. Soulframe und Phantom Blade Zero geben den Qualitätsanspruch vor. Für die Freigabe zählen die tatsächlich spielbaren Bilder und die Messwerte auf dem M1. Die Studien sind KI-generierte Formreferenzen vom 20.12.2026. Sie werden weder als Spieltextur noch als Nachweis eines 3D-Modells verwendet.

> Seit D1773 (31.12.2026) gelten nur die Bilder aus [`bilder/zielbild/_INDEX.md`](bilder/zielbild/_INDEX.md). Die Studien hier belegen den Weg dorthin.

Für den [Faulbrand](design/BRACHLAND_Stilreferenz_v1.md#gestalt-des-befalls) gilt Flos Korrektur vom 20.12.2026. Flo wählt für den Spürfuchs die Marionette (`g150-spuerfuchs-studie-04.png`, Archiv). Das Zielbild im Schritt (`g150-spuerfuchs-studie-05.png`, Archiv) korrigiert die hängende Pose. Die [schwere Variante](bilder/zielbild/g150-spuerfuchs-studie-06.png) bestimmt die Körperform bei fortgeschrittenem Befall. In sechs und zwölf Metern Abstand müssen Schulterwulst, Rippenstränge und Hüftfächer noch erkennbar sein. Für die Animation gilt die [Bewegungsregie](design/BRACHLAND_Stilreferenz_v1.md#bewegungsregie-der-marionette). Der Befall lenkt den Fuchs, der auf eigenen Pfoten läuft. Die erste Fadenwitwe (`g150-spuerfuchs-studie-03.png`, Archiv) und die Horchlamellen (`g150-spuerfuchs-studie-02.png`, Archiv) bleiben zum Vergleich. Beim Flussvater bestimmt die [zweite Studie](bilder/messvorlage/g150-flussvater-studie-02.png) die Gestalt beim Angriff. Die ersten Blätter unten bleiben als Vergleich für die Grundanatomie erhalten. Jede weitere Art erhält ein eigenes Organ mit einer erkennbaren Funktion.

| Referenz | Woran wir die Figur erkennen | Was wir in Bewegung prüfen |
|---|---|---|
| [Spürfuchs](bilder/messvorlage/g150-spuerfuchs-studie-01.png) | Rotfuchs nach [R2.3](referenz/REFERENZ_TIERE.md), Sensorfell an Nacken und Schulter | Schritt, Trab, Halt, Wende, Absprung und Landung im Vergleich zum gesunden Fuchs. Fadenspannung vor der Blickwendung, sichere Stützpfoten auch im Gefälle, freie Gelenke und flimmerfreie Kontur |
| [Myzelmolch](bilder/zielbild/g150-myzelmolch-studie-01.png) | Schwarzgelber Feuersalamander, feuchte Haut und organisch austretendes Myzel | Gewichtsverlagerung im Kreuzgang, Kontakt mit nassem Boden, Sporenfächer bei Atmung und Angriff |
| [K7](bilder/zielbild/g150-k7-studie-01.png) | VERIDIA-Zuchtlinie, funktionale Klemmrippen am Rücken unter dem Fell | Schulterfreiheit beim Galopp und Biss, erkennbare Symmetrie und glaubhafter Verschleiß |
| [Brachgängerin](bilder/zielbild/g150-brachgaengerin-studie-01.png) | Gleiches Gesicht in Editor und Spiel, geflickte Waldläuferjacke, verwitterte Kapuze | Sprint, Rolle, Block, Treppe und Ufer. Riemen, Tasche, Axt und Speer kollidieren weder mit Körper noch mit Kleidung |
| [Flussvater](bilder/messvorlage/g150-flussvater-studie-01.png) | Riesenwels mit Filterorganen am Wehr | Barteln, Flossen und Maul folgen der Strömung und dem Angriff. Stauen, Fäulnis, Anlagentechnik und Heilung bleiben aus der Kampfkamera unterscheidbar |

1. **Vorlage und Maße.** Für jede Art und benannte Person den Ort, die Aufgabe und die Körpermaße aus belegten Quellen festhalten. Front, Seite, Rücken, Details und Maßstab ausarbeiten. Abweichungen zwischen Ansichten am gemeinsamen 3D-Körper auflösen. Das Spielmaß am Fußpunkt, Widerrist oder Maul prüfen. Zubehör zählt nicht zur Körperhöhe.
2. **Varianten.** Für Tiere gesund, leicht, mittel und schwer befallen, verhärtet und gereinigt mit Narbe als visuelle Entwürfe vergleichen. Die Zustände hängen von Herkunft und Story ab. Verwachsene bleiben an ihrem Standort. Die Darstellung ändert weder Fangregeln noch Werte oder Fortschritt. Bei Menschen sorgen Anatomie, Alter, Beruf, Kleidung und Abnutzung für Unterschiede. Veränderungen durch den Faulbrand brauchen eine Grundlage in der Handlung.
3. **Bau und Prüfung.** Quelle, Lizenz, bearbeitbare Blender-Datei oder reproduzierbares Bauwerkzeug, exportiertes Modell, Gelenke und Varianten gemeinsam übergeben. Mit `node tools/mess/figurenvergleich.mjs` den Bestand und mit `node tools/mess/figurenvergleich.mjs spuerfuchs PFAD.glb` einen Kandidaten prüfen. Welt und Kampf können verschiedene Dateien oder externe Clips verwenden. Die Ruhepose in Dateieinheiten sagt nichts über die endgültige Spielgröße aus.
4. **Im Spiel.** Vorher und nachher bei gleicher Kamera, Beleuchtung, Beladung und Wegstrecke dokumentieren. Nahansicht, normale Spielentfernung, Drehung und beide Richtungen des Detailwechsels prüfen. Körper, Kleidung, Schatten, Geräusche und Treffer müssen zeitlich zusammenpassen. Für die Bedienung zählen erkennbare Vorzeichen, freie Sicht auf die Aktion, lesbare Hinweise und unmittelbare Rückmeldung mit Pad und Tastatur.
5. **Freigabe.** Bei unveränderter Auflösung und Detailstufe den passenden Gang am M1 zweimal wiederholen. Bildrate, p95, Maximum, Ausreißer über 50 ms, GPU-Zeit und Bildausgabe getrennt erfassen. Das Ziel bleibt durchgehend 60 FPS. Ein Mittelwert allein reicht nicht. Ergebnisse ohne Geräteprüfung bleiben Kandidaten. Erst nach Abnahme aller fünf Referenzen die übrigen Arten, Personen und Regenten in kleinen Gruppen umsetzen. Jede Gruppe erhält einen Gegenlauf gegen ihre Vorgänger.

## Endwirt und Feldbuch

**20.12.2026 · G-150.** Flo hat fortschreitenden körperlichen Zerfall und die Grenze der
Heilbarkeit bestätigt. Im Œntal steht für neue Spiele eine einzelne [Marionette](../content/spuerfuchs-endzustand.json)
abseits der Pflichtwege. Die bestehenden Rettungswege bleiben spielbar. Die Marke verbraucht am toten
Wirt keine Ladung. Rückzug lässt ihn aktiv. Nach Ende des Geflechts oder Heilung des Tals ist er fort.
Der [Test](../tests/marionette.test.ts) prüft auch den Bestandsschutz früherer Spielstände.
Beim Blender-Export wurden die Pfotenbindungen und fünf Bewegungen mit der lebenden Variante abgeglichen.
Die Spielkamera zeigt den Größenunterschied zum alten Fuchs. Die Modellhöhe an der Schulter folgt R2.3.
Die für den Kampf getesteten Reichweiten bleiben bestehen. Die Nahkamera dient der Materialprüfung.

**G-156.** Das Feldbuch legt eine leicht unscharfe Sicht auf die Landschaft hinter Navigation,
Gegenstand und Beschreibung. Nur der Kräutersud hat bisher ein eigenes freigestelltes Inventarbild.
Die Leseflächen stehen im Vordergrund. Die gemeinsame [Darstellung](../src/ui/Spielmenue.css)
gilt auch für Ort, Regentenwahl, Reise und Aufwachfehler. Bei reduzierter Transparenz bleibt
der Hintergrund deckend. Die Geräteabnahme weiterer Gegenstände, Dialoge und Figuren ist offen.

## Wiederaufnahme D712

Flo hat am 20.12.2026 die Pause aufgehoben. Die ursprünglich sechs und inzwischen neun Fachchats liefern getrennte Änderungen und Prüfungen. Die Leitung führt sie zusammen und verantwortet die Geräteabnahme. Arbeitsordner `.cache/koordination/spieltest-2012/`. Die folgende Planung vom 17.12. dokumentiert den Ausgangspunkt.

Am frischen Weltstart ohne Testparameter zeigen J, I und K in der Browserprobe 82, 70 und 76 Prozent verbleibende Ausdauer ausgehend von jeweils 100 Prozent. U hebt die Deckung. Die Kamera wertet einen Mausweg nur einmal aus. Bei Zielbindung und demselben Zug über 18 Pixel rechts im Bild änderte sich der Blick nach dem Loslassen von 4,4° aufwärts auf 10,6° abwärts. Bildpaar unter `.cache/bilder/D712/{Vorher,Nachher}-blick.png`. Leben im HUD liest den jeweils aktiven Zustand. Ein über Begegnungen hinweg gespeicherter Lebensvorrat der Spielfigur ist weiterhin offen.

Der erste 30-m-Lauf am regulären Talweg ergab 7,02 s mit W und 3,70 s mit Shift + W. Die Ausdauer blieb bei 100 %. Der Sprinttext erschien nur im zweiten Lauf. Am Wehr ergaben die entsprechenden Läufe im Zwischenstand 11,82 und 9,67 s, im Umschaltmodus 10,02 s. Dort änderte sich auch die Ausdauer. Diese Einzelmessungen bei laufenden CPU-Prüfungen belegen die Bedienung. Eine Aussage über stabile Bildraten erfordert eigene Läufe.

Die Weltprüfung zählt Gebäude mit mindestens einem Messpunkt über 25 cm Überdeckung. In Œntal sanken die Zahlen an Türen von 1.118 über 749 auf 521 und an EG-Fenstern von 420 auf 383. Im Fahlmoos sanken sie an Türen von 173 über 102 auf 67. An Fenstern blieben 14. Bei der zweiten Korrektur blieben die Maße und horizontalen Positionen von 35.099 Öffnungen erhalten. Die Sichtprüfung der Türen erfolgte an Œntal 132 und 829 sowie Fahlmoos 31, Bildpaare unter `.cache/bilder/D712/`. Die Kollision lässt reguläre Häuser bisher geschlossen. Talweg und Wehr sind unter `.cache/bilder/D712-Berge/` mit und ohne das neue Relief verglichen.

Die [Offline-Prüfung](../tools/mess/spielabnahme.mjs) bestand im D712-Build die drei Browserfälle `offlinealtstand`, `offlineneuerstand` und `zweittaboffline`. Der letzte Fall prüft die Sicherung aus dem zweiten Tab gegen einen veralteten ersten Tab. Der vollständige Kapitelweg, die drei Enden und die Abnahme am physischen Controller bleiben offen.

Beim Offline-Versuch mit unbekanntem Reiseziel fehlte die Animationsdatei `held-clips.glb`. Seit D712 gehört sie zur Installation, die acht Gestalten lädt das Spiel weiterhin nach Bedarf. Der Installationsbestand wächst dadurch um 1.339 KiB. Der Wiederholungslauf bestand `zieloffline` und `offline`. Der reguläre Start ist mit `node tools/mess/talweg.mjs --port 4195` erneut prüfbar.

### Rückenspeer am Hang

Am 20.12.2026 wurden Standwende und beide Rollrichtungen auf zwei Œntaler Flächen mit der gleichen Startkamera und 3,6 Sekunden Wartezeit nach der Ladeanzeige verglichen. Der Speer dreht sich am Tragepunkt mit der Schulter. Die Bildpose stützt sich am örtlichen Gefälle ab. Die Positions- und Trefferberechnung bleibt unverändert. Die Stütze nähert die Auflage mit einer Ebene aus fünf Höhenproben an. Scharfe Stufenkanten können davon abweichen.

| Neigung und Richtung | Kleinster gemessener Speerabstand vor der Änderung | Nach der Änderung |
|---|---:|---:|
| 1,7° vorwärts | −75,7 cm | +1,4 cm |
| 1,7° rückwärts | −71,5 cm | +1,7 cm |
| 13,2° vorwärts | −99,6 cm | +2,1 cm |
| 13,2° rückwärts | −72,1 cm | +3,8 cm |

Grundlage ist die Geräteprobe D712 gegen die kombinierte Testfassung 0914. Negative Werte bedeuten, dass der Speer im Boden steckt. Standbilder der Rollmitte liegen unter `.cache/bilder/D712-Rueckenspeer/`. Beim Aufstehen aus der Rückwärtsrolle wirkt der Übergang auf der flachen Fläche noch steif. Die Messung gilt für den Speer und belegt keinen durchgängigen Fußkontakt.

### Sprintkehre am Talweg

Am 20.12.2026 sank beim abrupten Richtungswechsel im Sprint der größte gemessene Hüftsprung von 180,0° auf 13,25° pro Bild. Beim erneuten Anlaufen nach der Rückwärtsrolle waren es 32,26° und 16,27°. Der Gerätevergleich nutzte die isolierten Fassungen 0914 und 0922 mit denselben Tasteneingaben. Bildpaare unter `.cache/bilder/D712-Sprintkehre/` zeigen jeweils den größten Winkelschritt. Dieser fällt je nach Fassung auf ein anderes Bild. Die Begrenzung betrifft die gezeichnete Hüfte im freien Sprint. Bewegung, Ausdauer und Kampfwerte bleiben gleich. Die Winkel sind keine Messung des Fußgleitens.

### Feldbuch am Talweg

„Steuerung“ führt im Feldbuch zu den aktuellen Tasten für leichten und schweren Schlag, Block, Rolle, Sprint und Kamerarückstellung. Bei Block und Sprint steht dabei, ob die Taste gehalten wird oder das Spiel beim Antippen umschaltet. Die Karte am Talweg und der erste Fund am Hoftor verweisen auf die Hilfe. Im Heft bleiben die bereits gehörten Gespräche auch nach dem Laden lesbar.

Am 20.12.2026 bestand die isolierte Fassung 0937 bei 640 × 360 die Prüfung mit Sprint auf N und Kamera auf M sowie einem simulierten Standardcontroller. Beim Wirt löste A mit X keinen Sprung aus. Nach einem Fund löste ein im Dialog begonnenes B keine Rolle aus. Diese beiden Fälle liefen an Fassung 0922. Der Anschluss an einen physischen Controller steht aus.

## Spieltest D711

Am 17.12.2026 hat Flo die Entwicklung zum Testen pausiert. Die Einträge [G-151 bis G-156](_INDEX.md#A--offene-punkte-ledger--hier-abhaken-nicht-im-fließtext) gelten für die nächste ausdrücklich freigegebene Runde. Diese Übergabe startet keine Chats. Die Reihenfolge für die Abnahme beginnt mit Steuerung, Kamera, Anzeigen und geschlossener Fernsicht. Bei der Weltarbeit hat der Maßstab aller Gebäude Vorrang vor Fassadendetails.

### Sichtung am 17.12.2026

Stichproben aus laufenden Videos. Die Zeitmarken beschreiben das sichtbare Verhalten. Kameracode, Tasten und interne Abläufe lassen sich daraus nicht bestimmen.

| Aufnahme | Beobachtung | Anwendung in BRACHLAND |
|---|---|---|
| [Soulframe Preludes, 18:37–19:01](https://www.youtube.com/watch?v=39mdApK0ulU&t=1117s) | Am Hof bleibt die Figur links der Mitte. Durch die Öffnung sieht man den hellen Boden dahinter. Im Durchgang erscheint die Figur größer. Der Auftrag steht oben links, kleine Anzeigen sitzen unten am Rand. | Den Blick beim Abbiegen und am Türrahmen freihalten. An der Hochrunst-Hütte und an einem Hanghaus einen Weg vom Hof bis zum Fund und wieder hinaus spielen. Licht, Spuren und Fenster geben aus der Entfernung einen Anlass zum Erkunden. |
| [Phantom Blade Zero, 25:02–25:32](https://www.youtube.com/watch?v=--kqmaSkH2U&t=1502s) und [Bewegung, 00:10](https://www.youtube.com/watch?v=dhu-8OyfCQE&t=10s) | Im Gespräch bleibt der Blick auf beide Figuren frei. Danach steht der Fund am rechten Rand. In der Bewegung sieht man zwei unterschiedlich lange Balken links unten und Symbole rechts unten. | Leben und Ausdauer am selben Ort ablesbar halten. Bei Verbrauch, Schaden und Erholung sofort reagieren. Eine dauerhafte Ansicht anbieten. Fundmeldungen dürfen Weg und Gegner nicht verdecken. |
| [Phantom Blade Zero, 08:47–08:49](https://www.youtube.com/watch?v=1pWFw8wEeMQ&t=527s) | Im Charaktermenü steht die Auswahl links, das gewählte Objekt groß in der Mitte, seine Wirkung rechts. Oben bleibt die Kategorie erkennbar. Kurz darauf ist wieder die Spielwelt zu sehen. | Für BRACHLAND Ausrüstung als Feldinventar mit eigenen Materialien und Zeichen entwerfen. Auswahl, Objekt und Wirkung gleichzeitig lesbar machen. Beim Schließen Fokus und Kontrolle zuverlässig zurückgeben. |

### Vertiefung zum Spieltest

Weitere Stichproben vom 17.12.2026 aus zwei geschnittenen Guides. Die Zeitmarken belegen Bildfolgen und sichtbare Zustände. Aus den Schnitten lassen sich weder der automatische Kameraanteil noch Eingabeverzögerungen oder Paradefenster ableiten. Die folgenden Anwendungen sind Vorschläge zu G-146 und G-151 bis G-156. Die Orte und Aufträge existieren bereits. Die vorgeschlagenen Änderungen sind noch nicht abgenommen.

#### Was sich aus den Szenen ableiten lässt

| Szene | Sichtbarer Befund | Vorschlag für BRACHLAND |
|---|---|---|
| [Soulframe · 15:48–15:57](https://www.youtube.com/watch?v=HwAnB6z3WGo&t=948s) | Der dunkle Waldweg öffnet sich. Ein heller, fast kahler Baum steht vor dichten grünen Kronen. Durch die Lücke dahinter bleibt ein Bauwerk auszumachen. Auf der Karte folgt ein Suchbereich. | Die Sicht vom Wirtshaus zum Abstieg entlang der realen Wege prüfen. In der Ferne gibt die Hangkante die Richtung, näher der Laternenmast, erst am Mast die Kerben. Wenn das Haus die Sicht verdeckt, den Hinweis an der nächsten realen Wegbiegung setzen. |
| [Soulframe · 16:02–16:03](https://www.youtube.com/watch?v=HwAnB6z3WGo&t=962s) | Das Wasser berührt einen knorrigen Stamm. Am Rand liegen offener Kies, Gräser und Schatten auf unterschiedlicher Höhe. Eine Schnur am Stamm ist aus der Nähe erkennbar. | An der Wehrfurt eine markante Weide aus seitlichem Lauf prüfen. Erst Stammgabel und Lücken in der Krone müssen sie erkennbar machen, dann einzelne Zweige und der Treibsaum. Den nahen Durchblick der [Wehrweiden](../src/world/weidensicht.ts) getrennt vom geschlossenen Bergrücken dahinter testen. |
| [Soulframe · 15:03](https://www.youtube.com/watch?v=HwAnB6z3WGo&t=903s) | Das Journal trennt die Auswahl der Geschichte, den aktuellen Hinweis und die Beute räumlich. | Im [Heft](design/BRACHLAND_Quests_v1.md) bleiben Person, Ort und Wortlaut beisammen. Beim Wiederöffnen zur letzten gelesenen Aussage zurückkehren. Die Karte zeigt die bereits bekannte Weghilfe. Ein ungelesener Fund darf im Heft keine Lösung verraten. |
| [Soulframe · 16:26–16:33](https://www.youtube.com/watch?v=HwAnB6z3WGo&t=986s) | Schon auf Entfernung sind einzelne Arbeitsplätze als getrennte Silhouetten erkennbar. Beim Gespräch bleiben Person, Werkstücke und Raum im Bild. | Die Schmiede durch Feuerstelle, Arbeitsgeräusch und Werkbank auffindbar machen. Beim Ansprechen bleibt das Werkstück sichtbar. Beim Verlassen bleibt die Spielerin vor derselben Person und blickt in die ursprüngliche Richtung. |
| [Phantom Blade Zero · 03:19–03:28](https://www.youtube.com/watch?v=1ewhijwadWI&t=199s) | Der benannte Einzelgegner erhält eine feste Leiste am oberen Rand. In der Gruppe stehen kurze Leisten am jeweiligen Körper. Ein kleiner Punkt kennzeichnet die Auswahl. | Leben und Ausdauer der Spielerin behalten ihren Platz. In der Gruppe markiert eine eigene Kontur das gebundene Ziel. Die Anzeige zum Reinigen gehört an das tatsächlich greifbare Tier. Beim Kreuzen zweier Gegner dürfen Leisten und Aktion nicht zum falschen Tier wechseln. |
| [Phantom Blade Zero · 03:26–03:34](https://www.youtube.com/watch?v=1ewhijwadWI&t=206s) | Ein heller Impuls sitzt am Kontakt. Die radiale Unschärfe verdeckt zeitweise weitere Angreifer. | Die vorhandenen [Kontakttöne](../content/kampfton.json) mit Rückstoß und Materialreaktion verbinden. Metall schlägt Funken, ein Holzschaft federt, ein Fehlschlag schneidet hörbar durch die Luft. Die nächste Ausholbewegung muss auch neben dem Treffer scharf bleiben. |
| [Phantom Blade Zero · 03:46–03:47](https://www.youtube.com/watch?v=1ewhijwadWI&t=226s) | Beim langen Ausholen bleiben Waffenkopf, Oberkörper und freier Boden Richtung Spieler sichtbar. Der Zielpunkt bleibt am Rumpf. | Am Ufer den Rückwärtsschritt vor einem langen Angriff prüfen. Vor einer Wand seitlich Platz für die Kamera suchen. Bei freiem Blick den Spieler die Richtung bestimmen lassen. Kein automatischer Zielwechsel beim bloßen Vorbeilaufen. |
| [Phantom Blade Zero · 16:26–16:27](https://www.youtube.com/watch?v=1ewhijwadWI&t=986s) | Beim Wechsel zwischen zwei Heilmitteln ändern sich das Modell, die konkrete Wirkung und die Zahl der Anwendungen. Die Informationen bleiben an denselben Stellen. | Beim [Kräutersud](../content/gegenstaende/kraeutersud.json) erst die tatsächlich mögliche Heilung und den Vorrat zeigen, danach die Herkunft. Den Wert aus der verwendeten Spielregel beziehen, bei fast vollem Leben begrenzen. Auswahl kostet nichts. Nur eine erfolgreiche Anwendung reduziert den Bestand. |

#### Zwei Verbindungen zwischen den Systemen

**Ein Werkzeug bekommt seinen Sinn vor dem Fund.** Im [PlayStation-Spielbericht zu Phantom Blade Zero](https://blog.playstation.com/2026/10/28/phantom-blade-zero-how-boss-weapons-transform-combat-and-exploration/) führen Gegner Waffen vor, die später auch Wege erschließen. Für [Œntal](design/BRACHLAND_Traversal_v2.md) wäre der erste Hinweis eine abgerissene Leine an einer überfluteten Treppe. Der sichtbare Verlauf unter Wasser macht neugierig. Mit Tauchzeug lässt sich die Spur verfolgen. Der mühsame Uferweg bleibt offen und das Werkzeug bleibt an seine optionale Aufgabe gebunden. Nach der Rast mit gesunkenem Pegel muss dieselbe Treppe vom Land aus wiederzuerkennen sein. Nur an einem vermessenen, tatsächlich begehbaren Zugang testen.

**Eine Hilfe führt bis zur nächsten Entscheidung.** Die [Soulframe-Entwickler beschreiben die Wegführung zu neu verfügbaren Personen](https://forums.soulframe.com/topic/4625-soulframe-preludes-10-hotfix-9/). In BRACHLAND kann der bereits bekannte Satz einer Person an der passenden Abzweigung auf Wunsch erneut erscheinen. Im Moor etwa nennt Hinterauer die Richtung und den offenen Türflügel. Wer vor der richtigen Hütte steht, entdeckt die Karte durch den Blick in den Raum. Beim Rückweg gilt der neue Gesprächsstand. Die Ortsangabe bleibt auch bei abgeschaltetem Ton zugänglich.

#### Spielproben für die Abnahme

| Bestehender Ablauf | Prüfbare Frage | Gegenprobe |
|---|---|---|
| [Die letzte Kerbe](../content/auftraege/die-letzte-kerbe.json) vom Wirt zur [Pegellatte](../src/world/pegellatte.ts) | Findet eine ortsfremde Person vom Wirtshaus aus den Abstieg und die richtige Latte ohne schwebenden Pfeil? Erste falsche Abzweigung und Aufrufe der Karte protokollieren. | Bei Dämmerung, aus Gegenrichtung und nach Laden wiederholen. Wer den Fund zuerst gesehen hat, behält die Information. |
| [Das stehende Wasser](../content/auftraege/das-stehende-wasser.json) bis [Was danach wächst](../content/auftraege/was-danach-waechst.json) | Erklären Ufer, Heft und Bewohner denselben Zustand vor der Begegnung, nach dem Abschluss und nach der Rast? Dieselbe Perspektive am Ufer zeigt oberhalb des neuen Pegels noch die alte Linie. | Direktes Reinigen und Stellen mit späterer Heilung getrennt prüfen. Vor und nach der Rast neu laden. Sinkender Pegel, zugänglicher Boden und tatsächliche Wassertiefe müssen zusammenpassen. |
| [Die Karte hinter Glas](../content/auftraege/die-karte-hinter-glas.json) an der Hochrunst-Hütte | Sind Tür und Fund aus normaler Spielhöhe erkennbar? Durch die [Tür im Entwurf](../content/hochrunsthuette.json) mit 0,96 m Breite und 1,91 m Höhe gehen, drinnen wenden und den Fund lesen. Das sind Entwurfsmaße, keine amtliche Vermessung. | Mit gezogener und verstauter Waffe prüfen. Keine künstliche Vergrößerung für die Kamera. Beim Rückweg zur Torfhütte darf der Hinweis nicht erneut zur gelesenen Karte führen. |
| Eiprobe im Fahlmoos | Mit zwei befallenen Myzelmolchen zwischen [greifbar, zu weit entfernt und Marke leer](../src/kampf/markengriff.ts) unterscheiden. Zwei erfolgreiche Reinigungen lassen beide Tiere am Leben. | Bei Zielwechsel und Abbruch bleiben Tier, Meldung, Verbrauch und [Fortschritt](../src/spiel/fahlmoos-wegtext.ts) konsistent. Dieselbe Eingabe darf nach einem Kampfende kein Gespräch auslösen. |

Für weitere Orte dieselbe Prüfung aus vorhandenen Auftragsdaten ableiten. Pro Auftrag genügen für die Sichtprobe der letzte bekannte Hinweis, eine reale Abzweigung, der Fund und der sichtbare Zustand nach der Rückkehr. Fehlende Sichtachsen, unterbrochene Wege oder widersprüchliche Zustände einzeln melden. Die Prüfung legitimiert keine Verschiebung realer Gebäude und keine Änderung von Kampfwerten.

### Gemeinsame Gegenprobe

1. **Spielstart ohne Testparameter.** Auf gleicher ebener Strecke Gehen und Sprint jeweils aus dem Stand vergleichen. Die Zustände vor, während und nach einer Begegnung sowie nach Menüwechsel und Laden erfassen. Im freien Spiel fehlen die Eingaben des nur bei Begegnungen aktiven Kampfplatzes. Der Übungsmodus erzeugt Gegner und ist kein Ersatz. Gemeinsame Ausdauer, Trefferfenster, Speichern und friedliche Figuren schützen.
2. **Kamera.** In D711 führte ein einzelner kurzer Mauszug rechts im Bild bei Zielbindung zu weiterlaufender Neigung. Den Versuch mit und ohne Ziel wiederholen. Nach dem Loslassen darf sich die Neigung durch denselben Mausweg nicht weiter verändern. Rückstellung bei manueller Eingabe unterbrechen. Am Hang und zwischen mehreren Gegnern die Füße und die relevante Spielfläche im Blick halten.
3. **Gebäudebestand.** Die tiefste Stelle entlang der Wand als alleinige Bezugshöhe lässt bergseitig Gelände vor Fenster steigen. Türschwellen, Fensterunterkanten und Fußböden gegen die tatsächlich gezeichnete Fläche in jeder Detailstufe messen. Grundstück, Stützmauer, Sockel und Zuweg gemeinsam abgleichen. Je Haus Datenquelle, Abweichung und fehlende Maße ausgeben. Die begehbare Hochrunst-Hütte dient als Vergleich für echte Wandöffnungen. Werkstatt, Hof und Wohnhaus unterscheiden sich in Zugängen, Nutzung und Funden.
4. **Sicht und Bewegung.** Mit festgehaltenem Standort, Blickwinkel und Tageszeit Bergkämme abschwenken und dieselbe Strecke in Gegenrichtung laufen. Sichtbare Lücken von fehlender Verdeckung unterscheiden. Zweige seitlich und gegen den Himmel prüfen. Bildpaare bei identischer Ladezeit und Wiederholungsläufe mit FPS, p95 und langen Frames gehören zur Abnahme. Für Sprint, Bergdurchsicht und fehlende Anzeigen liegt zunächst Flos Spielbericht vor.

## Reihenfolge

1. **Gemeinsame Fassung.** Spielstände, Steuerung und Übergänge gegen die beiden Entwicklungsstände prüfen. Versionskonflikte vor neuen Eingriffen in gemeinsame Dateien auflösen. Parallel darf die Weltgruppe Ortsdaten prüfen und der Renderer Messungen vorbereiten.
2. **Œntal.** Spielstart ohne Testparameter, Einführung, Brannburg und Enklave, Aufträge und Begegnung am Wehr spielen. Frühen Sieg, später angenommene Aufträge und den zweiten Weg getrennt nachstellen. Nach der Rast müssen Wasserstand, Bewegung, sichtbare Welt, Dialog und gespeicherter Fortschritt dieselbe Geschichte erzählen. Auch nach der Heilung und nach einem Neustart testen. Der offene Nordübergang ist kein Beleg für den Kapitelabschluss.
3. **Regionen.** Fahlmoos mit eigenem Ökosystem, Figuren und Konsequenzen abnehmen. Danach dasselbe Verfahren für jede weitere Region, einschließlich Rückreise, Streaming gemäß ADR-0020 und dem Fortsetzen aus älteren Spielständen. Technische Abnahmegrenzen erzeugen keine künstlichen Reisesperren. Neue Menschen- und Tiermodelle bleiben bis zur Freigabe des Modellauftrags zurückgestellt.
4. **Gesamtspiel.** Beide Wege bis zu den drei Enden prüfen. Ressourcen, Händler und Nebenaufträge auf Sackgassen testen. Abschließend Installation, Offlinebetrieb, Aktualisierung, Wiederherstellung, Bedienung und Ton mit dem auszuliefernden Build auf dem Zielgerät prüfen.

## Aufträge und Rückgabe

Die Leitung gibt pro Auftrag Basisversion, erlaubte Pfade, Abnahmeszenario und Abbruchkriterium vor. Für jeden Umsetzungsschritt gibt es einen eigenen Branch oder einen isolierten Patch zur Prüfung. Pro Datei schreibt nur ein Chat. Gemeinsame Schnittstellen, Register, Testliste und Ledger führt die Leitung zusammen. Nur ein Messlauf belegt die M1-GPU. Keine parallelen Builds während der Messung.

Fachchats stimmen sich im gemeinsamen Rundenordner unter `.cache/koordination/` ab. Dort hält die Leitung Aufgaben und Abhängigkeiten fest. Jeder Chat schreibt in den eigenen Unterordner, übergibt den ersten belastbaren Befund früh und prüft selbständig die Beiträge der Partner. Bei einem Widerspruch liefert er einen Gegenfall. Die Leitung entscheidet anhand der wiederholten Prüfung, welche Fassung gilt. Sie übernimmt bestätigte Befunde ins Ledger und dauerhaft benötigte Prüfungen ins Projekt.

Jede Rückgabe nennt Fundstelle, Ausgangsfehler, Änderung, Testbefehl, Ergebnis, ausgelassene Prüfungen und Rücknahmeweg. Bei fachlicher Unsicherheit zuerst Projekt und Zielbilder prüfen, dann im Web Primärquellen und reale regionale Referenzen mit Herkunft und Lizenz belegen. Fremde Gestaltung bleibt Referenz. Nur verbleibende Entscheidungen zu Spielabsicht, Rechten oder Umfang gehen mit Empfehlung und Folgen gesammelt an Flo.

## Abnahme vor dem Merge

- Die Leitung reproduziert den Fehler und prüft unabhängig die Änderung sowie einen Grenzfall. Ein eingespielter Spielstand prüft Regeln. Die Abnahme des Kapitels erfordert zusätzlich den tatsächlichen Spielweg.
- Für Orte gelten [Ortsverfahren](VERFAHREN_ORT.md) und [Messlauf](MESSLAUF.md). Vergleich mit Felsmulde und dem jeweiligen Zielbild, gleiche Kamera, Ladezeit, Auflösung und Qualitätsstufe. Vorher und nachher beschriftet unter `.cache/bilder/<Dxxx>/` sichern. Bewegung, Flimmern und Detailwechsel separat prüfen.
- Am Wehr den gleichen Gang mehrfach abwechselnd messen. Bildausgabe, CPU und GPU getrennt ausweisen. Überlappende GPU-Zeiten niemals addieren. FPS, p95, Maximum, Intervalle über 16,67 und 50 ms sowie die verwendete Messtoleranz nennen. Fund und Minutensicherung getrennt prüfen. Ein guter Mittelwert reicht für durchgängige 60 FPS nicht aus.
- Vor Commit `make check`, bei Build- und Rendereränderungen zusätzlich `npm run build`. Für die Integration den aktuellen Zielbranch holen, Überschneidungen und Ledger-Nummern prüfen, sämtliche Tests der beiden Seiten erhalten und die vereinte Fassung erneut testen. Keine angehobenen Budgets. Erst nach fachlicher Abnahme und grünem CI für den geprüften Commit mergen. Bei Regression nur das verantwortliche Paket zurücknehmen.

### Ortsinventar auswerten

```sh
node_modules/.bin/tsx tools/ortverfahren.ts inventar --json | python3 tools/ortabdeckung.py
```

Die Zähler messen Inventareinträge je Region. Fehlende Zuordnung, fehlende Bilddatei und fehlender Ledgerverweis sind getrennte Befunde. Die Zähler erlauben weder einen Flächenanteil noch eine Aussage über die Qualität der gesamten Karte.
