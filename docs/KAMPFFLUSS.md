# Kampf · Gewicht, Fluss und Antwort

D1591–D1595 · 27.12.2026 · `?kampffluss=1`, Vorgabe aus. ADR-0007 §1 und D431 gelten.
Der Entwurf BRACHLAND_Kampfsystem_v2 beschreibt die abgelösten Runden. Für die Zeiten gelten
`src/kampf/echtzeit.ts`, die drei Grundwaffen in `content/waffen/` und die aktuelle Belegung.
D407 trennt Botentscheidungen von Regeln. D423 und D427 trennen Spielwerte von der Darstellung.

## Vom Tastendruck zur Antwort

**Rechenwerte in ms, keine Messung.** Tastaturereignis → `kampfdruck` → Absicht im nächsten
Spielbild von `Kampfplatz` → `simuliere` → `KampfFigur` → Figur und Kamera in `RegionsSzene`.
Zeit bis zum Auslesen, Reihenfolge der Bildaufrufe, Anzeige und Eingabegerät sind hier unbekannt.
Ab Auslesen rechnet der Kampf in Schritten von 1000/120 ≈ 8,33 ms, pro Aufruf höchstens
100 ms Spielzeit bei normalem Tempo. Phasen wechseln am ersten erreichten Schritt, Puffer
werden zu Schrittbeginn geprüft. Ein laufender Trefferstopp schiebt die Regelzeit auf.
Alle Angaben ab freiem Start bei genügend Ausdauer, ohne Stopp, Grundwaffen in der Reihenfolge
**Klinge / Axt / Speer**. Die Übergangsdauer beschreibt das Abklingen des Posenversatzes.
Die Bewegung darf schon währenddessen beginnen.

| Aktion | Ist ohne Schalter | Ziel mit Schalter | Begründung |
|---|---|---|---|
| J, erster Hieb | Ein Schlagfeld je Bild, dann 300 Puffer. Start im nächsten Schritt. Vorlauf 180 / 300 / 260, aktiv 120 / 230 / 120, Erholung 320 / 550 / 450. Übergang aus Hut 100, Folge 120. | D1591 sieht beim freien Start auch den zweiten Druck vor dem ersten Schritt. D1592 lässt den nächsten Hieb ab 412 / 722,5 / 537,5 zu. | Zwei Druckereignisse können vor der nächsten Abfrage liegen. Die Grenze bleibt bei 35 % Erholung. |
| I, schwer | Gleicher Puffer. Vorlauf 500 / 870 / 550, aktiv 140 / 210 / 140, Erholung 500 / 700 / 550. Danach überspringt J das erste Kettenglied. | D1592 setzt J ab 815 / 1325 / 882,5 beim ersten Glied an, auch nach Laufangriff wieder Glied eins. | Ein schwerer oder laufender Angriff hat den ersten leichten Hieb nicht ausgeführt. |
| K, Rolle | 300 Puffer, ab Beginn der Erholung, aus Block erst nach Loslassen. Dauer 550, Schutz ab 50 bis vor 350. Übergang 100, Rückkehr 220. | D1591 gibt der Rolle Vorrang, auch bei gehaltener Deckung, mit denselben Kosten und Grenzen. | Ein späteres J darf die bezahlbare Flucht nicht verdrängen. Keine Finte im Vorlauf, kein Abbruch im Aktiven. |
| U oder rechte Maustaste, Block | Haltezustand einmal je Bild. Aus Stand oder ab 35 % Erholung. Übergang 100, zurück 120. Frontal ±70°, passende Linie, Kosten halber Haltungsschaden. | D1595 prüft die gehaltene Taste in jedem laufenden Teilschritt. Ein kompletter Tipp zwischen Abfragen zählt einmal (8,33 ms). | Die Freigabe mitten in einem langen Bild soll zählen. |
| U kurz vor Kontakt, Parade | Bis einschließlich 150 nach Heben. Angreifer offen 700 mit Zeichen, sonst 450, Wachlinie 2500 (Haken). J/I warten auf Loslassen. | D1595 erlaubt direkt aus der gelungenen Parade einen bezahlten Konter während der Öffnung. | Die Abwehr öffnet einen Weg zum Gegenangriff. Schaden und Zeit der Ansage bleiben gleich. |
| 1 / 2 / 3 oder Tab, Waffe | Sofort im Stand, sonst verworfen. Mit Technik auch in Erholung. Hut zu Hut 200. | D1593 merkt den Wechsel bis zur erlaubten Grenze vor. Nach erstem J regulär ab 620 / 1080 / 830, mit Technik ab 300 / 530 / 380. | Der nächste Schlag muss die gewählte Waffe und deren Kosten benutzen. |

Die Grenzen ergeben sich aus Vorlauf + Aktiv + Anteil × Erholung. Nach einem Laufangriff gilt der eigene Abbruchpunkt (465 / 570 / 465 ms). Die 450 ms Kettenfrist
laufen erst nach vollständiger Erholung. Der Puffer altert im Vorlauf, ruht im Aktiven,
vor dem Abbruchpunkt und im Trefferstopp. Beispiel für die Schrittgrenze der Klinge
ist 412 ms rechnerisch, nach 50 Schritten sind 416,67 ms vergangen, im nächsten Schritt
beginnt der Folgehieb. Ein zu früher Druck während des 870-ms-Vorlaufs kann verfallen.
Die Übergänge kommen aus `content/figurlaufzeit.json` und `src/figur/kette.ts`.
Bei ausgeschalteter feiner Figur setzt die Szene 60 ms Blende für Hieb, Block und Rolle,
120 ms zwischen verschiedenen Hiebclips. Der Rollclip läuft über 550 + 200 ms.

## Kontakt und Antwort

| Antwort | Ist | Ziel | Begründung |
|---|---|---|---|
| Trefferstopp | J etwa 47 / 90 / 58, I 67 / 120 / 112. Bruch +20 bis 120, tödlich +30, Gegner 60. | Gleich, auf ganze Teilschritte aufgerundet. Ausweichen, Block und Parade ohne Stopp. | D427, jeweils stärkster Schadenstreffer des Schritts. Die Axt ergibt mit den heutigen Teilen 89,94 ms beim ersten Hieb, D427 nannte damals 96 ms. |
| Rückstoß | J 0,20 / 0,30 / 0,90 m, I 0,45 / 0,60 / 1,40 m, gleichförmig über 150 ms radial. Körperreaktion D427 getrennt, Spitze nach 55 von 220 ms. | D1594 berechnet die Bewegung beim Waffenkontakt aus Impuls und Bodenreibung. Die Reaktion folgt der Richtung beim Kontakt. | Gleicher Impuls beschleunigt ein leichtes Ziel stärker. |
| Haltung | J nimmt 34 / 52 / 20, I 60 / 80 / 50 Punkte vor Modifikatoren. Eigene Haltung 60, Regeneration nach 1200, Bruch 450, Zucken 300. | Gleich. Der Übungsgegner hat 50 Punkte und taumelt bei Bruch 900. | Haltung ist ein Spielwert, keine Masse. |
| Kamera | Eigener Treffer ab Kontakt, Abklingzeit 80 + 4 je N·s bis 200, Ausschlag bis 8 cm. Erlitten 80, bis 12 cm. | D1594 verwendet die Schlagseite auch bei ausgeschaltetem Richtungskampf. Stärke, Zeit und Einstellung bleiben. | Der Kamerastoß ist ein Spielmittel, 60 % des eigenen Ausschlags folgen der Schlagrichtung im Kameraraum. Der stärkere gewinnt, Wackeln 0 schaltet ihn ab. |

Quellen für Stopp, Reaktion und Kamera sind D427, `content/gewicht.json`, `src/kampf/gewicht.ts`
und `src/kampf/kamerastoss.ts`. Die Kamera klingt exponentiell ab, die Angabe ist die Zeit
bis zum Faktor 1/e. Beim Heben, Rollen oder Wechseln gibt es keinen eigenen Kamerastoß.

## Regeln und Grenzen

1. **D1591**. Aus dem Stand bleiben der erste und der jüngste Folgeangriff erhalten.
   Die Folge bekommt beim Ansetzen des ersten Hiebs den normalen Puffer. Bei laufendem
   Schlag gilt der jüngste Wunsch. Eine Rolle verdrängt die Angriffe und einen vorgemerkten
   Wechsel. Die Landung behält ihren Vorrang. Bei fehlender Ausdauer bleibt der Wunsch
   bis zum Ablauf bestehen. Der Grenzschritt bei genau 300 ms zählt mit.
2. **D1592**. Nur ein leichter Kettenhieb verbraucht eine Stelle in der Kette.
   Abbruchzeiten, Trefferfenster, Nachdrehen und die Kettenmarken der Clips bleiben erhalten.
   Die in D423 erwogenen 53 % für die Axt sind hier nicht gesetzt.
3. **D1593**. Letzte verfügbare Waffenwahl, Tab zählt ab der vorgemerkten Waffe weiter.
   300 ms Gültigkeit außerhalb von Aktivphase und Erholung, dort ruht die Wechseluhr.
   Ein gepufferter Hieb wartet in der Erholung mit. Die Technik „Wechsel im Fluss“ erlaubt
   die Wahl schon in der Erholung, die Zeit des alten Schlags läuft weiter. Bei Zucken,
   Betäubung oder Tod verfällt der Wechsel. Fokusverlust verwirft die Eingaben.
4. **D1594**. Der Stoß bewegt die Kapsel. Die zusätzliche Neigung des Leibs ist die
   vorhandene Darstellung der Verformung und beeinflusst die Reichweite nicht.
   Trefferstopp und Kamerastärke folgen weiter der Wucht aus D427, auch beim zweiten Ziel.
5. **D1595**. Nach erfolgreicher Parade darf J oder I die gehaltene Deckung einmal direkt
   verlassen. Das Fenster läuft mit der Betäubungsdauer des Angreifers. Im HUD steht
   währenddessen „pariert · Konter frei“. Der Konter kostet den vollen Betrag, hat seinen
   normalen Vorlauf und kann verfehlen. Ein gewöhnlicher Block öffnet dieses Fenster nicht.
   Halten nach dem Konter hebt die Deckung an der nächsten erlaubten Grenze wieder.

## Rechnung für den Stoß

`src/kampf/gewicht.ts` liefert aus D420 die Geschwindigkeit. Setzungen in
`content/gewicht.json` sind 600 W, beidhändig der Faktor 1,4, Drehweg 120° oder
Stoßweg 0,6 m. Für den Zweihandhieb der Klinge gilt der beidhändige Antrieb.
Masse und Trägheitsmoment stammen aus `content/waffenteile.json` und dem Stabmodell
in `src/kampf/baukasten.ts`, bei `waffenbau=1` einschließlich des gewählten Einsatzes.
Die Gegnerwaffen nutzen die zugeordneten Referenzfamilien. Die Zielmassen in
`gewicht.json` sind Näherungen, etwa 40 kg für den Wolf, 100 kg für den Keiler und
75 kg als Standard für die Spielerin.

Beim Schwung beträgt die wirksame Masse am Treffpunkt m = I/r² in kg und dessen
Geschwindigkeit v = ωr in m/s. Dabei ist r der Abstand des Kopfschwerpunkts zur Hand.
Damit ist mv = Iω/r. Beim geraden Stoß zählen Masse und Geschwindigkeit der ganzen Waffe.
Die Richtung im Raum bleibt ab Kontakt fest. Setzungen aus `content/kampffluss.json`
sind 45° seitlich nach vorn für Querhiebe, 60° abwärts für Oberhiebe. Von rechts geht
die Bewegung nach links. Beim Oberhieb geht nur v cos(60°) in die Ebene, die Stützkraft
des Bodens nimmt die senkrechte Komponente auf. Stiche laufen vorwärts.

Für ein Ziel der Masse M mit Restgeschwindigkeit u entlang dieser Richtung gilt
beim vollkommen unelastischen Stoß **J = max(0, v − u) / (1/m + 1/M)** in N·s.
Die Waffe verliert J, das Ziel erhält J. Der Kopf läuft mit v − J/m weiter.
Weitere Ziele desselben Schwungs erhalten nur den Rest in der Reihenfolge der Trefferprüfung.
Der Verlust an kinetischer Energie steht für Verformung und Wärme. Rechenprobe im Test
mit 2 kg bei 10 m/s gegen ruhende 8 kg ergibt 16 N·s und danach je 2 m/s.
Das sind weiter 20 kg·m/s insgesamt.

Die Gleitreibung bremst mit F = μMg in N. Mit μ = 0,45 (Setzung) und g = 9,81 m/s²
aus `content/physik.json` endet die Bewegung nach v₀/(μg) Sekunden und
v₀²/(2μg) Metern. Ein Hindernis nimmt die gesperrte Komponente auf. Die Bewegung kann so
bei einem schweren Ziel schon nach wenigen Millimetern enden.

**Vereinfachungen für das Spiel.** Der Kontakt wird in der Bodenebene relativ zum eigenen
Schritt gerechnet. Die aktive Fortbewegung beider Kämpfer, Fußarbeit am Hang, Haftreibung,
Drehung des getroffenen Körpers und erneuter Muskelantrieb zwischen zwei Zielen sind
nicht Teil dieser Stoßrechnung. Die Kapsel gleitet auf eben angenommener Standfläche,
damit das vorhandene Gelände- und Kollisionsmodell zuständig bleibt. Ein normaler Block
überträgt den Waffenimpuls, eine Parade lenkt ihn ab und lässt die Kapsel stehen.
Bei Tierangriffen, Geräten, Flutstoß und Regenten bleiben die bisherigen Sonderregeln
und vorgegebenen Bewegungswege erhalten. Für diese Fälle fehlt ein gemeinsames Modell
von bewegter Masse und Kontaktgeschwindigkeit. Der Impulstest gilt für den einzelnen
Waffenkontakt, nicht für die gesamte Kampfbewegung.

## Nachstellen

- Übungsplatz mit einem Übungsgegner über `/?kampf=kapsel&kampfprobe=1&kampffluss=1`.
  L erfasst das Ziel. J zweimal, dann I und im Durchzug J. K mit WASD oder ohne Richtung
  rückwärts. U halten, kurz vor Kontakt neu heben, bei Parade mit gehaltenem U kontern.
  1 Klinge, 2 Axt, 3 Speer, Tab nächste Waffe. Für den Vergleich nur `kampffluss=1` entfernen.
- Für die Richtung `/?kampf=wegelagerer&kampfprobe=1&kampffluss=1&richtung=0` und
  J gefolgt von J. Ohne `richtung=0` gilt die Einstellung für Richtungskampf,
  die Pfeiltasten wählen die Linie. `kampfprobe=1` wählt hier jeweils das Einzelduell.
- Die renderfreie Prüfung über `node --import tsx tools/kampfprobe.ts 1` und
  `node --import tsx tools/kampfprobe.ts kampffluss=1 1` spielt jeweils eine gemeinsame
  Saat für 18 Gegner × 3 Waffen × 3 Profile. Je 162 Kämpfe endeten vor der Zeitgrenze.
  Das ist eine Funktionsprüfung. Sie belegt weder Balance noch die Zeit bis zur
  Bildschirmausgabe. Messungen und Bilder übernimmt die Leitung, das Spielgefühl prüft Flo.
