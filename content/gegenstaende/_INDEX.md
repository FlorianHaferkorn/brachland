---
last-reviewed: 2026-11-22
shelf-life-days: 90
owns: *.json
---
# content/gegenstaende — Gegenstände (_INDEX)

> Der Grund, warum es sie gibt: Ohne Heilung war das Spiel eine Einbahnstraße. Man
> zog los, das Team nahm Schaden, und der einzige Weg zurück auf volle KP war die
> **Niederlage** — die heilt vollständig. Ein System, in dem Verlieren die
> zuverlässigste Erholung ist, belohnt das Falsche.

## „Lies-wenn"-Routing

| Deine Aufgabe ist … | Lies |
|---|---|
| Einen Gegenstand anlegen | eine bestehende `.json` als Muster → `../../src/data/schema.ts` (`GegenstandWirkung`) |
| Verstehen, wie ein Gegenstand wirkt | `../../src/spiel/gegenstaende.ts` |
| Beute-Wahrscheinlichkeiten ändern | `beuteChance` hier, Verteilung in `../../src/spiel/gegenstaende.ts` |
| Wissen, was der Beutel zu Beginn enthält | `../../src/spiel/spielstand.ts` (`LEERER_STAND`) |
| Material, Werkzeug, Zeug, Wissen anlegen oder eine Belohnungs-Kategorie füllen | `../belohnungen.json`, `../oekonomie.json` → `../../docs/design/BRACHLAND_Gegenstaende-und-Aufwertung_v1.md` |

## Register

| Datei | Wirkung |
|---|---|
| `harzverband.json` | **Harzverband** — Heilung 70 %, 10 % Beutechance. Fichtenharz auf Leinen. Schließt auch, was ein Sud nicht mehr erreicht. |
| `herzfunke.json` | **Herzfunke** — Wiederbelebung mit 50 % KP, 5 % Beutechance. Ein Akkuherz, halb entladen. Bringt einen Ausgefallenen zurück auf die Beine. |
| `koeder.json` | **Köder** — Fangchance +15 Punkte, 22 % Beutechance. Riecht nach dem, was hier oben selten geworden ist. Macht zutraulich. |
| `kraeutersud.json` | **Kräutersud** — Heilung 35 %, 30 % Beutechance. Aufguss aus Bergkräutern. Wirkt schnell, aber nicht tief — für zwischendurch. |
| `netzschlinge.json` | **Netzschlinge** — Fangchance +35 Punkte, 6 % Beutechance. Aus Kabelresten geflochten. Wer darin hängt, wehrt sich kürzer. |
| `quellwasser.json` | **Quellwasser** — Heilung 100 %, 2 % Beutechance. Aus einer Quelle oberhalb des Befalls. Selten, und man merkt warum. |
| `reinkultur.json` | **Reinkultur** — Reinigung (löst Befall), 8 % Beutechance. Unbefallene Sporenkultur. Verdrängt, was sich eingenistet hat. |
| `saatgut-rein.json` · `katalysator-v3.json` · `wasserprobe-quell.json` | **Reinkultur-Komponenten des Flussvaters** (D240) — Wirkung `komponente`, nicht im Kampf, keine Beute. Je eine als Belohnung von `nach-vorher-schmecken`, `was-am-stollen-steht`, `was-der-tresen-weiss` (Ruine/Hof, Altstollen, Becken — Story-Bibel §9). Am Regentenort nach dem Sieg eingesetzt (`src/spiel/heilung.ts`); `npm run validate` prüft, dass jede Komponente existiert und erreichbar ist |
| `torfkern.json` · `eiprobe-rein.json` · `regelkarte-inkubator.json` | **Reinkultur-Komponenten der Brutmutter** (D246) — wie beim Flussvater `komponente`, nicht im Kampf, keine Beute. Noch **keine** Auftragsbelohnung, weil die Region Fahlmoos fehlt; `validate` prüft die Erreichbarkeit, sobald es sie gibt (G-140) |
| `speisewasser-rein.json` · `winterhaar.json` · `stammkarte-null.json` | **Reinkultur-Komponenten des Werksleibs** (D886), wie oben. Belohnung von `das-kesselbuch`, `wo-der-dachs-war`, `fassung-null` |
| `zunder.json` | **Zunder** — Fokus +4, 12 % Beutechance. Trockener Baumschwamm, glimmt lange. Sammelt den Kopf für den nächsten Zug. |
| `chitinspan.json` · `federstahl.json` · `haertling.json` · `kernschlacke.json` | **Aufwertungsmaterial Stufe 1–4** (D393, Wirkung `material`). Span von getöteten Tieren, Federstahl aus dem Altbestand, Härtling vom getöteten Verhärteten, Kernschlacke vom getöteten Regenten. Span und Federstahl bleiben beim Tod liegen (`liegtBeiTod`) |
| `eichsiegel.json` | **Eichsiegel** — Wirkung `marke`, 5 Läuterung. Die Gegengabe für den, der nicht reinigt |
| `setzling.json` · `reinprobe.json` | **Zutaten** (Wirkung `zutat`): Setzling für die Sudflasche (Magd), Reinprobe für die Reinkultur (Alte). Beide aus ruhigen Revieren |
| `tauchzeug.json` · `kletterzeug.json` · `gleiter.json` · `halfter.json` | **Werkzeuge** (Wirkung `werkzeug`, einmalig; Traversal v2 §4–§5, D391). `kletterzeug` und `halfter` sind Auftragsbelohnungen. **D412** (Entscheidungen D411): Tauchzeug ist auch Anzug (hält die Kälteuhr an, `../bewegung.json` `kaelte.anzug`); Gleiter = Leinen und Gurtzeug vom Grathorn, Kappe neu genäht aus gewachstem Leinen; Halfter bindet das letzte Tragtier des Försterhofs — drei Texte neu |
| `chitinweste.json` · `wachstuchkittel.json` · `flechtenkutte.json` · `werkskluft.json` | **Zeug** (Wirkung `zeug`, einmalig, ein Platz): je ein Vor- und ein Nachteil, je einer Fraktion oder Spielweise zugeordnet. mit `?kleidung=1` Grundwirkungen D906, mit `?ausruestung=1` einschließlich Fundwegen und Stoffwerten D1578 |
| `stalljanker.json` · `paddeljacke.json` | D1578 · Einmalige Funde am Hoftor und am Steg. Mit `?ausruestung=1` wirken bei allen sechs Kleidern die Stoffwerte aus `wirkung.stoff`. [Wege und Bildvorlagen](../../docs/AUSRUESTUNG.md) |
| `fundwaffe-axt.json` · `fundwaffe-speer.json` | **Fundwaffen** (Wirkung `waffe`, einmalig): schalten Axt und Speer aus `../waffen/` frei, ändern keinen Kampfwert. Mit `?fundwaffen=1` (D912) beginnt man nur mit der Klinge; ohne Schalter besitzt man alle drei ab Start |
| `lieferbuch-esse.json` · `zettel-harz-auf-leinen.json` · `flurkarte-west.json` · `pegelbuch.json` · `wartungsblatt-k7.json` | **Wissen** (Wirkung `wissen`, einmalig): öffnet einen Tausch oder eine Anzeige (`schaltet`) |
| `schlussstein-stange.json` · `schluessel-schieberhaus.json` · `plombenzange.json` | **Zugang** (Wirkung `zugang`, einmalig): öffnet einen Ort oder eine Art Verschluss (`oeffnet`) |
| `meisterwurz.json` · `enzianwurzel.json` | **Bruchstücke** (D400, Wirkung `zutat` für `dauersud`, Kategorie `vital`): drei davon und ein Bossteil ergeben einen Dauersud — Meisterwurz Leben, Enzianwurzel Ausdauer. Nur einmalig, nie Beute |
| `mark.json` · `abwurf.json` | **Bossteile** (D400): was ein Verhärteter oder Regent hinterlässt — getötet Mark (nur Marksud), gereinigt Abwurf (beide Sude) |
| `fichtenspitzen.json` · `baldrianwurzel.json` · `schafgarbe.json` · `birkenporling.json` | **Beigaben** (D400, Wirkung `zutat` für `beigabe`): eine je Rast in die Sudflasche, wirkt bis zur nächsten Rast. Wirkwerte in `../oekonomie.json` `brauen.beigaben`, Entwurf |
| `einsicht.json` | **Einsicht** (D400, Wirkung `erfahrung`, Kategorie `erfahrung`): aus Aufträgen, Linien und Orten, nie aus Kämpfen; bezahlt Techniken (`../techniken.json`). Wiegt nichts |
| `gaskartusche.json` · `kohlensaeure.json` · `zaunbatterie.json` · `branntkalk.json` | **Betriebsstoffe der Geräte** (D410, Wirkung `zutat` für `geraet`, mit Traglast): Gas, Kohlensäure und Batterie sind Altbestand, Branntkalk wächst nach; die Räucherkanne brennt den vorhandenen `zunder`. Welche Füllung wie weit reicht, steht in `../geraete.json` |

## Regeln

- **Jedes Stück wiegt etwas** (D398): `gewicht` in kg ist Pflicht (`validate`), Herleitung in
  `../../docs/design/BRACHLAND_Gegenstaende-und-Aufwertung_v1.md` §11. Loses Material und Verbrauch tragen `traglast`.
- **Einmaliges liegt in genau einem Vorrat** (D393): Werkzeug, Zeug, Fundwaffe, Wissen und Zugang tragen
  `einmalig: true` und stehen in `../belohnungen.json` `unikate` — `validate` lehnt alles andere ab.
- **Wenige Arten.** Fünf Wirkungen im Kampf, nicht fünfzehn. Ein Beutel voller Varianten
  derselben Sache ist Verwaltung, keine Entscheidung.
- **Benutzen kostet den Zug.** Sonst ist Heilen in jeder Runde die dominante
  Handlung und der Kampf ein Abnutzungsrennen, das über Vorratshaltung entschieden
  wird statt über Elemente.
- **Höchstens ein Fund je Kampf.** Mehrere Funde auf einmal entwerten den einzelnen;
  ein Beutel, der schneller wächst, als man ihn leert, ist Ballast.
- **Der Wurf hängt an der Vorkommens-ID.** Neuladen und noch einmal kämpfen bringt
  nicht denselben Fund zweimal.

## Definition of Done

- **Input:** neue `.json` in diesem Ordner
- **Output:** `npm run validate` grün; mindestens ein Gegenstand mit `beuteChance > 0`
- **Fehlerfall:** Schemafehler → Datei korrigieren, nicht das Schema aufweichen
- **Rollback:** Datei löschen; der Beutel verträgt unbekannte IDs (sie werden ignoriert)
