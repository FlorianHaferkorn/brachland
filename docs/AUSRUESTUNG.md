# Ausrüstung

## Bestand vor D1576 am 27.12.2026

Zum Ausprobieren direkt zu [Spielweg, Werten und Bildvorlagen](#spielen-mit-d1576d1580).

Die Tabelle folgt den 55 Dateien in `content/gegenstaende/` und den drei Waffen in `content/waffen/`. Axt und Speer stehen jeweils beim zugehörigen Fund. Geprüft sind Vergabe, Regel und Anzeige im Code des Echtzeitspiels. Eine Zeile nennt jeweils mindestens einen Erwerbsweg, sofern belegt. Eine durchgespielte Route oder Bildprüfung liegt damit nicht vor.

- **Nur Daten** bedeutet, dass es weder eine Vergabe noch eine genutzte Spielregel gibt. Ein Strich beim Erwerb bedeutet, dass das Stück im normalen Spielstand auch mit den bisherigen Schaltern keine belegte Quelle hat.
- **Beutel** zeigt bei Besitz Namen, Anzahl und Beschreibung im Feldbuch. Nur beim Kräutersud lädt die Vorschau ein Einzelbild. **Figur** bezeichnet den Anschluss eines Waffenmodells. Editortracht und allgemeine Fundzeichen zählen nicht als angelegte Gegenstände.
- **Fund** setzt `funde=1` und das Lesen des genannten Fragments voraus, **Tausch** und **Ruhelohn** setzen `tausch=1` voraus. Beim Übergang vom Fahlmoos ins Aschefeld muss `aschefeld=1` gesetzt sein. Flasche, Heilmittel und Brauen sind in der Vorgabe aktiv.
- Die Wirkungsspalte nennt den besonderen Nutzen. Bei `physik=1` zählt zusätzlich die Masse aller Beutelbestände zur Weglast, auch bei abgelegtem Zeug. Die kg-Werte sind die Bestandswerte aus `gewicht`, Herleitung und Setzungen in [Gegenstände und Aufwertung §11](design/BRACHLAND_Gegenstaende-und-Aufwertung_v1.md).

| Gegenstand | kg | Erhältlich über | Wirkung im Bestand | Sichtbar über |
|---|---:|---|---|---|
| `chitinweste` | 4 | Tausch bei der Schmiedin mit `kleidung=1`, 20 Span und 2 Federstahl | −15 % erlittenen Kampfschaden, −10 % Ausdauererholung | Beutel, Anziehen |
| `wachstuchkittel` | 1,2 | — | Bei vorhandenem Stück mit `kleidung=1` im Markengriff ×1,10 statt ×1,25 | Beutel bei Besitz |
| `flechtenkutte` | 1,5 | — | Mit `kleidung=1` nur +10 % Schaden erlitten, Erkennung unverändert | Beutel bei Besitz |
| `werkskluft` | 1 | — | Mit `kleidung=1` nur +0,10 auf den Grifffaktor, Ladezeit unverändert | Beutel bei Besitz |
| `klinge` | — | Startwaffe | Schläge, Schmiede | Figur |
| `fundwaffe-axt` → `axt` | 2 | Bei `fundwaffen=1` am Bruch, sonst Axt ab Start | Schaltet die Axt frei, Schmiede | Beutel beim Fund, Figur |
| `fundwaffe-speer` → `speer` | 1,8 | Bei `fundwaffen=1` nach „Bis zur Kante“, sonst Speer ab Start | Schaltet den Speer frei, Schmiede | Beutel beim Fund, Figur |
| `tauchzeug` | 5 | Spind im Schuppen am Nordufer nach `absetzbecken` | Tauchen mit Luftvorrat, Kälteschutz im Wasser | Beutel, Luftanzeige |
| `kletterzeug` | 4,5 | „Was noch drin liegt“ | Klettern prüft den Besitz nicht | Beutel |
| `halfter` | 0,5 | „Ein schwieriger Nachbar“ | Reiten prüft den Besitz nicht | Beutel |
| `gleiter` | 8 | — als Stück, Fähigkeit nach erstem Regentenabschluss | Gleiten im Fall aus Fortschritt abgeleitet | Fluganzeige |
| `chitinspan` | 0,1 | Getötete Tiere bei Sieg, Fund `jagdhuette` | Schmiede, Tausch | Beutel |
| `federstahl` | 1 | Getötete Menschen bei Sieg, Fund `bruchkante` | Schmiede, Tausch | Beutel |
| `haertling` | 0,6 | Getötete Verhärtete bei Sieg mit `verhaertete=1` | Schmiede Stufe 3 | Beutel |
| `kernschlacke` | 2,5 | — | Nur Daten und Simulation, Stufe 4 ist ein Vorschlag | — |
| `eichsiegel` | 0,02 | Fund `stauwehr` | +5 Läuterung je Stück | Beutel |
| `einsicht` | 0 | Bei `techniken=1` aus Linien, Folgeaufträgen, verborgenen Orten, Regenten | Techniken an Zufluchten | Lernangebot |
| `kraeutersud` | 0,2 | Start, Wegelager | Heilung, Reserve bei leerer Flasche | Beutel mit Bild |
| `harzverband` | 0,08 | Wegelager, „Bis zur Kante“ | Heilung, Schmiede | Beutel |
| `quellwasser` | 0,5 | „Das stehende Wasser“ | Heilung, stärkere Flasche | Beutel |
| `herzfunke` | 0,3 | Wegelager, „Was im Stau liegt“ | Schmiede, keine Wiederbelebung im Echtzeitkampf | Beutel |
| `reinkultur` | 0,4 | „Die Runde“, Tausch bei der Alten | Reinigung Verhärteter | Beutel |
| `koeder` | 0,15 | Wegelager, „Was am Zaun frisst“ | Tausch beim Wirt, kein Fangbonus im Echtzeitkampf | Beutel |
| `netzschlinge` | 0,6 | Wegelager, „Eine für den Hof“ | Keine Fangwirkung im Echtzeitkampf | Beutel |
| `zunder` | 0,05 | „Bis zur Kante“ | Tausch bei der Magd, kein Fokus im Echtzeitkampf | Beutel |
| `setzling` | 0,15 | Ruhelohn, Fund `quelltopf` | Mehr Schlucke bei der Magd | Beutel |
| `reinprobe` | 0,4 | Ruhelohn, Fund `grat-nord` | Tausch bei der Alten gegen Reinkultur | Beutel |
| `fichtenspitzen` | 0,05 | Sammelstelle | Flasche, schnellere Ausdauererholung | Beutel |
| `baldrianwurzel` | 0,05 | Sammelstelle | Flasche, weniger verwundbar im Griff | Beutel |
| `schafgarbe` | 0,03 | Sammelstelle | Flasche, Nachheilung | Beutel |
| `birkenporling` | 0,1 | — | Nur Daten, die Flasche nimmt ihn nicht an | — |
| `meisterwurz` | 0,05 | Sammelstelle, „Wer zurückkommt“ | Marksud | Beutel |
| `enzianwurzel` | 0,08 | Sammelstelle | Bittersud | Beutel |
| `mark` | 0,3 | Verhärteten getötet oder Regenten besiegt | Marksud | Sudangebot der Alten |
| `abwurf` | 0,3 | Verhärteten gereinigt oder Regenten geheilt | Ersetzt Mark derselben Quelle, beide Sude möglich | Sudangebot der Alten |
| `saatgut-rein` | 0,5 | `nach-vorher-schmecken` | Reinkultursatz Flussvater | Beutel |
| `katalysator-v3` | 0,1 | `was-am-stollen-steht` | Reinkultursatz Flussvater | Beutel |
| `wasserprobe-quell` | 0,5 | `was-der-tresen-weiss` | Reinkultursatz Flussvater | Beutel |
| `torfkern` | 1,2 | `was-unter-dem-torf-bruetet` | Reinkultursatz Brutmutter | Beutel |
| `eiprobe-rein` | 0,3 | `ein-gelege-ohne-fahl` | Reinkultursatz Brutmutter | Beutel |
| `regelkarte-inkubator` | 0,05 | `die-karte-hinter-glas` | Reinkultursatz Brutmutter | Beutel |
| `speisewasser-rein` | 0,6 | `das-kesselbuch` | Reinkultursatz Werksleib | Beutel |
| `winterhaar` | 0,02 | `wo-der-dachs-war` | Reinkultursatz Werksleib | Beutel |
| `stammkarte-null` | 0,05 | `fassung-null` | Reinkultursatz Werksleib | Beutel |
| `lieferbuch-esse` | 0,4 | Fund `halle-gabelung` | Tausch von Span gegen Federstahl | Beutel |
| `zettel-harz-auf-leinen` | 0,005 | Fund `kirchturm` | Tausch von Zunder gegen Verband | Beutel |
| `flurkarte-west` | 0,05 | Fund `stollenmund` | Alter Almweg | Beutel, Karte |
| `pegelbuch` | 0,3 | Fund `pegellatte` | Wasserstände | Beutel, Karte |
| `wartungsblatt-k7` | 0,005 | — | Nur Daten | — |
| `schluessel-schieberhaus` | 0,1 | Fund `stauwehr` nach dem Sieg über den Flussvater, nur `?regentenlohn=1` mit `?flut=1&wehrziel=1` | Tür der Hütte am Wehr. Offen ab dem gespeicherten Sieg, auch ohne den Schlüssel im Beutel | Hütte am Wehr |
| `schlussstein-stange` | 3 | — | Nur Daten | — |
| `plombenzange` | 0,4 | — | Nur Daten | — |
| `branntkalk` | 0,5 | `der-graben-zieht-nicht` | Gerät nur im Entwurf | Beutel |
| `gaskartusche` | 0,35 | `der-baut-an` | Gerät nur im Entwurf | Beutel |
| `kohlensaeure` | 3 | `die-zweite-anlage` | Gerät nur im Entwurf | Beutel |
| `zaunbatterie` | 1,2 | `ein-haken-hinter-drei` | Gerät nur im Entwurf | Beutel |

### Belege und Grenzen

- Erwerb folgt aus `src/main.tsx`, `src/spiel/spielstand.ts`, `auftraege.ts`, `begegnungen.ts`, `funde.ts`, `fundwaffen.ts`, `tausch.ts` und `tauchzeug-spind.ts`. Die konkreten Vergaben stehen in `content/auftraege/` unter `belohnung`, in `content/fragmente/` unter `fund`, in `content/sammelstellen.json` und `content/oekonomie.json`. Ein Unikat in `content/belohnungen.json` allein legt noch kein Stück in die Welt.
- Die Wirkung ergibt sich aus `src/spiel/kleidung.ts`, `schmiede.ts`, `sudflasche.ts`, `dauersude.ts`, `techniken.ts`, `marke.ts`, `heilung.ts`, `src/spieler/wegphysik.ts` und `src/kampf/Kampfplatz.tsx`. Mark, Abwurf und Einsicht sind abgeleitete Ansprüche. Ihre Datenmassen werden dem Beutel nicht zugeschlagen. Der alte Rundenkampf, der Waffenbaukasten D403 und die Ökonomiesimulation liefern keine zusätzlichen Wege im Echtzeitspiel.
- Für die Anzeige zählen `src/ui/MenueBeutel.tsx`, `Ortsfenster.tsx`, `kartenwissen.ts`, `src/main.tsx` und `src/scenes/RegionsSzene.tsx`. Die beiden Fundstücke nutzen die vorhandenen Waffenfamilien. Ihre Tabellenmasse bezeichnet den Beuteleintrag. Für die Klinge existiert kein solcher Eintrag.

## Spielen mit D1576–D1580

Am 27.12.2026 ist der Versuch über `/?ausruestung=1` erreichbar. Der Schalter ist in der Vorgabe aus.
Für einen Vergleich einen eigenen Spielplatz nehmen. Funde, Materialausgaben und Schmiedestufen sind echte Spielstandänderungen.
Ohne Schalter ruhen die beiden neuen Stücke, die Stoffwirkungen und die neue Fassung. Bereits ausgegebenes Material kommt beim Abschalten nicht zurück.

Vom Talweg am Fahrweg entlang zum Hoftor gehen. Mit **F** das Blatt lesen und mit **Eingabe** schließen.
Erst dann kommt der Janker zusammen mit dem bisherigen Stahl in den Beutel. **Esc → Beutel → Stalljanker → Anziehen**.
Der Beutel nennt die Masse trocken und jetzt. Ein anderes Stück ersetzt das getragene, **Ausziehen** macht den einen Platz frei.
Am Steg die Paddeljacke holen. Zum Vergleichen vor dem Wolf im hohen Gras **B** halten und langsam gehen.
Nach dem Schwimmen erneut den Beutel öffnen. Auch beim Wechsel bleibt der nasse Janker schwer.

### Wege und Wirkung

Alle sechs Stücke sind einmalig. Die fünf Lesefunde haben eine eigene Quittung je Stück im vorhandenen Feld `funde`.
Schon gelesene Stellen werden wie bei D915 nachgetragen, selbst wenn man den Ort verlassen hat.
Am Körper ist keines der Stücke als Modell angebunden. Im Beutel sind alle sechs auswählbar.

| Stück und Herkunft | Erwerb im Œntal | Trocken / zusätzliches Wasser bis | Vorteil und Preis gegenüber Grundkleidung |
|---|---|---:|---|
| Stalljanker, neu | Am Hoftor, unter der Wagenplane (`hoftor-fahrweg`) | 1,80 / 1,65 kg | Halbiert die Hörweite im Gras, Kälteuhr −6 %. Saugt viel Wasser auf, Tempo zu Fuß −4 %. |
| Paddeljacke, neu | Am Steg, Drahtseil an der Furt (`steg-an-der-furt`) | 0,95 / 0,24 kg | Kälteuhr −28 %. Steifer Rumpf, Tempo −8 %, Hörweite +25 %. |
| Wachstuchkittel der Hebamme | Am ersten Haus der Enklave (`erstes-haus`) | 1,20 / 0,18 kg | Im Markengriff ohne weitere Effekte Faktor 1,10 statt 1,25 auf erlittenen Schaden. Saum verkürzt den Schritt, Tempo −6 %, Hörweite +45 %. |
| Flechtenkutte der Mönche | Kirche am Nordhang (`opferstock`) | 1,50 / 1,30 kg | Sichtweite der Tiere −30 %. Erlittener Schaden +10 %, Hörweite +15 %, Tempo −3 %. Geruch bleibt. |
| Werkskluft von VERIDIA | Am Schaukasten am Werkstor (`werkstor-aushang`) | 1,00 / 0,28 kg | Hörweite −15 %, mit Kernfunken Ladebedarf −20 %. Im Griff allein Faktor 1,35. |
| Chitinweste der Schmiedin | In Brannburg gegen 20 Chitinspan und 2 Federstahl | 4,00 / 0,65 kg | Erlittener Schaden −15 %, Ausdauererholung −10 %, Tempo −5 %, Hörweite +35 %, Geruchsreichweite des Wolfs +25 %. |

**Waffen und Verbesserung.** D399 und D912 gelten zusammen. Mit **1** führt man den Lenker. Der Spalthammer
liegt am Bruch beim Wart, in bis zu 3 m Abstand mit **F** mitnehmen. Die Fanggabel gibt der Förster nach Abgabe
von „Bis zur Kante“. **2** und **3** wählen die gefundenen Waffen. Alte geschärfte Waffen bleiben erhalten.
Die Schmiedin nimmt für die drei Stufen 8 Span, dann 14 Span und 3 Federstahl, dann 22 Span, 4 Federstahl und
3 Härtlinge. Deshalb sind in der Probe auch die Verhärteten aus D898 aktiv. Jede Stufe behält den linearen
Zuschlag von 12 Prozentpunkten aus D177. Der Herzfunke verliert dabei seinen bisherigen Tauschzweck.
Die Massen im Beutel für Axt und Speer sind die älteren Setzungen 2,0 und 1,8 kg.
[Waffenentwürfe v2](design/BRACHLAND_Waffen-Entwuerfe_v2.md) nennen für die Darstellung rund 1,21 kg für
die Klinge, 2,10 kg für die Axt und 1,57 kg für den Speer. Keine Änderung der Waffengeometrie oder Schlagwerte.

**Wasserfunke.** Nach „Der Kern im Stau“ kann die Schmiedin vor der Heilung des Flussvaters das Glas für zwei
Harzverbände fassen. Das ist der gesonderte Preis aus [D188](design/BRACHLAND_Kernfunken_v1.md).
Wer zuerst heilt, lässt dem Tier das Glas, wie im [Rückkehrgespräch](../content/gespraeche/schmiedin.json).
Die Probe belässt eine bereits eingesetzte Fassung auch bei späterer Heilung. Vier gewöhnliche Treffer mit
Werkskluft füllen den Funken, sonst fünf. Auch bei Paraden gilt Grundladung geteilt durch 0,8.
**I** entlädt den vollen Funken per schwerem Schlag. Die Ladung folgt Ereignissen, keiner Uhr.
Grundschaden, Fenster, Kosten und Kampfgeschwindigkeiten bleiben unverändert.

### Bildvorlagen

Für die Zielbilder dieselbe erwachsene Figur und denselben Maßstab verwenden. Spuren von Nässe an den
tiefsten Stellen und Druckstellen unter Verschlüssen zeigen. Das Türkisgrün des Befalls bleibt frei.
Die Waffen sind in [Waffenentwürfe v2](design/BRACHLAND_Waffen-Entwuerfe_v2.md) beschrieben.

| Stück | Schnitt, Stoff und Abnutzung |
|---|---|
| Stalljanker | Hüftlang, gerade Seitennähte, überschnittene Schultern. Graubraune, dichte Wolldecke vom Hof, der doppelte Deckenrand bildet den Saum. Ein Stück blaues Arbeitshemd ersetzt das linke Taschenfutter. Am rechten Unterarm ist die Wolle vom Anlehnen ans Gatter blank. |
| Paddeljacke | Kurzer Schlupfpulli mit hoch angesetzten Ärmeln und engem Halsbund. Anthrazitfarbenes, kaschiertes Neopren vom Paddelverein, verblichene orange Schulterfelder. Ausgeriebene Achseln tragen ovale schwarze Fahrradflicken, am Bauch ist der Abdruck des Spritzdeckenbunds stehen geblieben. |
| Wachstuchkittel | Knielanger Wickelkittel mit seitlichem Bindeband und verdeckter Knopfleiste. Ockerfarbenes gewachstes Leinen. Das Wachs ist am Ellbogen hell gebrochen, der Saum rechts mit einem Stück aus einer Packtasche eingefasst. |
| Flechtenkutte | Weite, geschlitzte Regenpelerine aus einem graubraunen Zeltüberwurf mit kurzem Kapuzenschild. Flache Flechteninseln nur auf den lange draußen liegenden Schulterpartien. Am Rücken zwei kahle Streifen von Trägern, grob verriegelter Riss am Schlitz. |
| Werkskluft | Taillenkurze Monteurjacke aus schieferblauem Mischköper, enger Ärmelabschluss, flache Brusttasche. Leitbänder laufen innen vom Brustkontakt zur Armklammer. Das Schild VERIDIA ist an einer Ecke lose, die Manschette mit hellerem Industriegarn repariert. |
| Chitinweste | Armausschnitte wie bei einer Arbeitsweste, Seiten mit gebrauchten Spanngurten geschlossen. Dunkles Leder trägt überlappende, ungleich breite Hornplatten auf breiten Nietscheiben. Scheuerstellen unter den Achseln, weiße Spannungsränder am unteren Niet und eine ausgewechselte Platte. |

### Rechenweg und Grenzen

- Massen der vier alten Stücke aus D398, Werte im Griff, Schutz, Sicht und Ladebedarf aus [D393 §5.6](design/BRACHLAND_Gegenstaende-und-Aufwertung_v1.md).
  Die Weste wiegt fertig 4 kg, der 2-kg-Rohling aus [D403 §6](design/BRACHLAND_Waffen-Baukasten_v1.md) ist nur die Grundlage.
  Trockenmassen der beiden neuen Stücke, Schnitt, akustische Reichweiten, Geruch, Wasseraufnahme und Kältefaktoren sind
  **Setzungen D1578** in [den Gegenstandsdaten](../content/gegenstaende/_INDEX.md). Keine Textil- oder Tiermessungen.
- Auf dem Boden zählt die Trockenmasse aller Kleider einmal, auch im Gepäck. Mit zusätzlichem `physik=1` ersetzt
  die ganze Beutellast diesen Summanden. Die Probe alleine lässt Werkzeuge und Zweitwaffen wie in A-28.9 außer Ansatz.
  Bei gleicher Antriebskraft und ebener Leistung ist der Lastfaktor für Antritt und Tempo
  `m / (m + Zusatzmasse)`, mit 90 kg Bezugsmasse aus [D1529](../src/spieler/wegphysik.ts).
  4 kg zusätzlich ergeben 39,24 N Gewichtskraft bei 9,81 m/s². Der Schnitt begrenzt nur das Zieltempo.
  Beim Bremsen kürzt sich die Masse aus der Reibungsgrenze. Die schnellen Antritte und Bremsungen des Grundspiels
  bleiben für die Steuerbarkeit erhalten, siehe [Laufen D1331](../content/bewegung.json). Keine neuen Kampf- oder Flugtempi.
- Pro Stoff nähert sich die Wassermasse in kg dem Grenzwert nach `Ziel + (alt − Ziel) × exp(−dt / τ)`.
  Zeitkonstanten in Sekunden für Aufnahme und Trocknen stehen am Stück. Nur beim Schwimmen wird das getragene Stück nass.
  Das Gepäck gilt als gegen neues Wasser geschützt. Die Rechnung fasst Ablaufen und Verdunstung zusammen.
  Wasser im Stoff zählt an Land als Last. Im Wasser gibt es dafür keine zusätzliche Abwärtskraft.
  Die Nässe lebt wie die Kälteuhr im laufenden Spiel und beginnt nach einem Neuladen trocken.
- Wärme wirkt nur auf die vorhandene Kälteuhr im tiefen Wasser. Das Tauchzeug hat Vorrang. Das Ufer setzt die Uhr
  wie in D412 zurück. Es gibt keine Körpertemperatur an Land. Rascheln verändert die Entfernung, aus der ein Wolf
  im Gras nachsieht. Im Stand schweigt der Stoff. Wind trägt den Geruch weiterhin unabhängig von der Sicht.
- Die Fundorte vertreten die späteren Linienausgänge. Die Reaktion der Leute auf Kutte und Kluft ist Erzähltext.
  D404 bestätigt den gestaffelten Ausbau auf sechs bis acht Waffenfamilien und die Auswahl von Teilen.
  Diese Probe bleibt bei den drei vorhandenen Spielfamilien. Weitere Familien und der Baukasten brauchen
  eigene Abstimmung von Form, Reichweite, Bewegung und Kampfwerten. Die Zuteilung von Dienstmesser und
  Wechselklinge ist in Waffenentwürfe v2 noch ein Vorschlag. Für Kapitel 1 bleibt es nach A-28 bei drei Stufen.
  Der Stand ist in [G-202, A-28 und A-31](_INDEX.md) verzeichnet. Regeltests ersetzen keine Spielprüfung.

<a id="geraeteprobe"></a>

## Geräteprobe D1586–D1590 am 27.12.2026

Mit `/?geraete=1` in die Welt oder mit `/?geraete=1&kampfprobe=1&kampf=keiler` in den Einzelkampf. Die Probe
beginnt mit Harzrauch. Das Abflammgerät bleibt gesperrt. Im Spiel stehen links das Symbol des gewählten Geräts und die
Restmenge in Zundereinheiten, kg CO₂ oder Impulsen. Nur mit `kampfprobe=1` nennt die Tafel auch Aufsatz,
Reserven, Tasten, Wind und verbleibende Wirkung. Die Angaben zum Spielweg stammen aus dem Code. Die Bildprüfung liegt bei der Leitung.

| Standardtaste | Wirkung |
|---|---|
| 4 | Räucherkanne wählen. Ist sie schon gewählt, zwischen Harzrauch, Rainfarn und nassem Laub wechseln. |
| 5 / 6 | Kohlensäurelöscher mit Schneerohr / Weidezaungerät mit Treibstab wählen. |
| R | Einsetzen. Reicht der Vorrat nicht, lädt derselbe Druck eine Reserve nach. Ein Treffer im Vorlauf kann das verhindern. |
| L / F | Ziel aufschalten / in Reichweite mit der Marke greifen. Rauch und Kälte öffnen beim niedergerungenen Tier ein Fenster. |
| 7 | Köder in Blickrichtung werfen. Nach der Landung folgen bewegliche Tiere dem Futter. |
| 8 | Im Kampf eine Netzschlinge um ein niedergerungenes Tier legen und sofort einen Griff beginnen. |

Die drei Geräte sind für die Probe geliehen und kommen je mit einer Füllung. Am Übungsplatz gibt es je Runde
separate Reserven, Köder und Schlingen nach [Gerätewerten](../content/geraetewerte.json). In der Welt hält der
Gurt seine angebrochenen Füllungen über Begegnungen hinweg bis zum Neuladen. Nachschub, Köder und Schlingen
werden dort aus dem gespeicherten Beutel abgezogen. Die im [Waffen-Baukasten §18–20](design/BRACHLAND_Waffen-Baukasten_v1.md#18-die-geräte)
vorgeschlagenen Erwerbsaufträge sind keine beschlossenen Fundorte. Kohlensäureflasche und Zaunbatterie haben
noch keine Weltvergabe. Zur Prüfung der Wechsel gibt es den Übungsplatz. Wechsel im Stand statt an der Rast
und die geliehenen Geräte ohne zusätzliche Weglast erleichtern den direkten Vergleich.

### Verbrauchsgegenstände

| Gegenstand | Belegter Weg | Benutzung und Wirkung |
|---|---|---|
| Harzverband | „Bis zur Kante“, Lager am Bruchweg | Außerhalb des Kampfs im Beutel selbst nehmen, bis zu 70 % Leben. Bei vollem Leben kein Verbrauch. |
| Kräutersud | Zwei zum Start, „Was am Zaun frisst“ | Im Beutel bis zu 35 % Leben. H trinkt aus der Sudflasche, bei leerer Flasche aus dem losen Vorrat mit der aktuellen Flaschenstärke. |
| Zunder | „Bis zur Kante“, mit `tausch=1` auch beim Wirt gegen Köder | Ein Stück füllt die Kanne für vier einfache Einsätze. Nasses Laub kostet zwei Einheiten. |
| Köder | „Was am Zaun frisst“, Lager am Hofgraben | Ein Wurf, nach dem Aufprall 10 s Lockwirkung im Umkreis von 12 m. Kein zweiter Wurf währenddessen. |
| Netzschlinge | „Eine für den Hof“, Lager am Hofgraben | Ein regulärer Griff mit allen Kosten, Abstands- und Kulturprüfungen. Kein Verbrauch bei Fehlschlag. Andere Gegner können weiter stören. Menschen und die besondere Wachlinie sind ausgeschlossen. |

Die Heilmittel bleiben bei der bestehenden Sofortwirkung aus [Gegenstände §11](design/BRACHLAND_Gegenstaende-und-Aufwertung_v1.md).
Eine neue Verbandshandlung im Kampf ist dort ein Vorschlag mit Messvorbehalt. Die Fangboni der alten Rundenregeln spielen hier keine Rolle.

### Physik und Setzungen

Die Größen und Wirkzeiten stammen aus [Geräteentwurf](../content/geraete.json) und Waffen-Baukasten §18–20.
Alle zusätzlichen Größen sind Setzungen für die Probe, einschließlich Vorlauf, Erholung, Ausdauer, Streuwinkel
und der nachfolgenden Modellparameter. Die [Physikdaten](../content/physik.json) liefern g = 9,81 m/s² und
das lokale Windfeld. Mit `wetter=1` hat der aktuelle Wettervektor Vorrang. Die [Regeltests](../tests/geraeteeinsatz.test.ts)
prüfen Rechenwerte und Grenzen, keine Wirksamkeit realer Geräte.

- **Rauch** beginnt bei 0,88 m mit 5 m/s aus dem Balg. Zwei Stöße pro Sekunde nach D414. Die Strömung
  gleicht die Geschwindigkeit mit einer Zeitkonstante von 0,32 s an. Für die Auftriebsbeschleunigung gilt
  näherungsweise g · Δρ/ρ, zu Beginn mit 12 % Dichteunterschied. Beim Einmischen der Umgebungsluft sinkt
  dieser Unterschied mit dem Volumenverhältnis. Gaußverteilung mit σ² = σ₀² + 2Dt, D = 0,085 m²/s.
  Die Wolke enthält je einfacher Abgabe 90 mg, Wirkung ab 14 mg/m³ in Atemhöhe je Wolke. Das ist eine
  Spielschwelle für den Symbionten. Wind kann die Wolke vorher wegtragen. Die Reichweite ab Austrittsort
  bleibt auf den Nahbereich begrenzt. Hindernisse fangen die Wolke ab, eine Umströmung ist nicht modelliert.
  Der Rauch beruhigt gemäß D411 den Befall. Harzrauch verhindert nach dem laufenden Schlag neue Angriffe
  für 6 s ab letztem Kontakt, skaliert mit dem Elementkreis. Rainfarn lässt zurückweichen, nasses Laub
  blendet auch die Trägerin. Eigener Rauch kann die Ausdauererholung für 1,8 s aussetzen.
- **CO₂** hat 2 kg nutzbare Füllung bei 5 kg Betriebsmasse. Der Strahl braucht mit angesetzten 25 m/s
  0,1 s bis 2,5 m. Der Massenstrom beträgt 2 kg / 10 s = 0,2 kg/s, auch bei einem abgebrochenen Stoß.
  Pro Stoß zählt jedes Ziel einmal. Halbiertes Bewegungstempo und das Grifffenster sind Spielwirkungen.
  Gasansammlung in Senken und Abkühlung des Horns gehören nicht zur Strahlregel.
- **Treibstab** gibt bei Berührung bis 1,2 m einen Impuls ab. 8 kV und 3 J entsprechen nach E = CU²/2
  einer Ersatzkapazität von 93,75 nF. Mindestabstand 1 s. Ein nasser Parallelpfad nimmt bis zu 35 % der
  Energie für die Eigenwirkung auf. Regen, Bodenfeuchte und Waten verlängern den Stab nicht. Die Aufteilung,
  das Zucken, der Spielschaden und zehn Impulse pro Batterie sind Spielsetzungen. Es gibt keine Simulation
  von Körperwiderständen. Die weiteren Aufsätze für Löscher und Zaungerät bleiben Entwurf.
- **Köder** wiegt 0,15 kg und verlässt die Hand in 1,25 m Höhe mit 8 m/s vorwärts und 4 m/s aufwärts.
  Für den kurzen Wurf genügt die Wurfparabel ohne Luftwiderstand. Der weiche Köder bleibt beim Aufprall liegen.
  Die Lockwirkung verwendet einen Radius als Ersatz für die individuelle Futtersuche.

### Rauch und Kältenebel im Bild

D1586–D1590, Fortschreibung am 27.12.2026. Die [Gerätewerte](../content/geraetewerte.json) unter `schwaden`
sind Setzungen für die Darstellung. Die Trefferprüfung und die Wirkungsschwelle bleiben unverändert.

- **Räucherkanne.** Die 48 Karten teilen sich auf die laufenden Balgstöße auf. Bei gleichzeitigem Kältenebel
  bleiben 24 für Rauch. Gegenüberliegende Karten halten den Schwerpunkt auf der berechneten Bahn.
  Die Höhe innerhalb der Wolke verändert den Windweg um 0,32 je Meter. Die Scherung ist eine Näherung für
  die langsamere Luft in Bodennähe. Sie verformt die Darstellung, die Atemprobe verwendet weiter die
  kugelsymmetrische Gaußverteilung. Aus der Konzentration in der Mitte in mg/m³ mal √(2π) σ in m folgt die
  Säulendichte in mg/m². Umgerechnet in kg/m² und multipliziert mit 4500 m²/kg ergibt sie die optische Tiefe.
  Die Teilkarten teilen sich diese Masse. Zwischen der doppelten und der einfachen Wirkungsschwelle klingt
  die Sichtbarkeit aus, damit der letzte Regelschritt keine sichtbare Restwolke abschneidet.
- **Schneerohr.** Die sichtbare Fahne steht für kondensiertes Wasser und Kohlensäureschnee. CO₂-Gas selbst
  ist unsichtbar. Jede abgegebene Teilmenge folgt dem Strahl bis zur bestehenden Reichweite. Im Kern wird
  Seitenwind wegen des hohen Strahlimpulses vernachlässigt. Danach nähert sich das waagerechte Tempo in
  0,025 s um rund 63 % dem Windtempo an. Senkrecht gilt für die kalte Mischung ein reduziertes
  g von 0,4 × 9,81 m/s² nach unten und linearer Widerstand mit 0,55 s Zeitkonstante. Der Boden nimmt den
  senkrechten Impuls auf. Die gesetzte Dichtedifferenz bleibt während der kurzen Sichtzeit konstant.
  Das ist ein Ersatz für Wärmeübergang und Durchmischung. 12 Querschnitte für den Kern und 12 für den
  Nachlauf fassen jeweils die tatsächlich ausgestoßene Masse zusammen. Die Streuung beginnt bei σ = 0,08 m,
  wächst im Kern mit dem halben Kegelradius und danach nach dem Diffusionsgesetz des Rauchs. 32 m²/kg beziehen
  sich auf die abgegebene Gesamtmasse als Näherung für die sichtbaren Teilchen. Ihr Anteil klingt innerhalb
  von 1,1 s aus. Ein unterbrochener Stoß liefert ab dem Abbruch keine neue Masse.
- **Licht und Boden.** [Rauchkarten](../src/kampf/rauchkarten.ts) verwenden die Deckung 1 − exp(−τ) für
  optische Tiefe τ, moduliert durch selbst erzeugtes Rauschen. Die Himmelsfarbe mischt 72 % Himmel und 28 %
  Boden des Hemisphärenlichts. Für die Sonne gilt die Streufunktion nach Henyey und Greenstein mit
  Asymmetrieparameter 0,45. Mischanteile und Streuparameter sind Bildsetzungen. Mehrfachstreuung und
  Eigenverschattung fehlen. Beim Zeichnen der Karten ist die Tiefe der Szene im selben Renderziel gebunden.
  Sie lässt sich erst danach in [Kontur](../src/scenes/Kontur.tsx) lesen. Für den 0,16 m breiten Saum dient
  deshalb eine lokale Ebene aus der vorhandenen Bodenhöhe. An Wänden und Geländekanten bleibt der normale
  Tiefentest. Die [Aufbauprobe](../tests/schwaden.test.ts) prüft ein gemeinsames Instanzfeld mit einer
  Materialseite. Sie erfasst keine Zeichenaufrufe der Grafikkarte.
