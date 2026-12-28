# Einen Bewohner als Daten anlegen (D865)

Zwei Dateien je Bewohner, kein Code. Lauffähiges Muster: `../../tests/vorlagen/bewohner-muster.json`. Vorbild im Spiel: `magd.json`.

1. `content/bewohner/<id>.json`: Plätze, Fußwege, Tagesabläufe, Bemerkungen. `ort` ist die ID aus `content/orte/` (`art: bewohner`).
2. `content/gespraeche/<id>.json`: das Gespräch. `gespraech` in der ersten Datei nennt seine ID.
   `fenster: true` dort heißt: Passt kein Einstieg außer dem letzten, öffnet das Ortsfenster (D919). Nötig, sobald er Aufträge vergibt oder tauscht. `drinnen: true` zeigt dabei seine Stube.
3. Beide Dateien in die Tabelle ihres `_INDEX.md` eintragen, dann `npm run validate` und `tests/bewohner.test.ts`.

## Gespräch

| Feld | Bedeutung |
|---|---|
| `einstiege` | Von oben nach unten, der erste passende gilt. `einmal`: nur ein einziges Mal. Der letzte hat keine Bedingung und führt auf einen stillen Knoten |
| `knoten` | Was der Bewohner sagt (`sagt`) oder tut (`tut`), höchstens 6 Zeilen je Fassung |
| `fassungen` | Mehrere Wortlaute für dieselbe Stelle. Ungehörtes kommt zuerst, nichts kommt vor Ablauf der Ruhezeit wörtlich wieder |
| `still` | Nur Gesten, darf sich wiederholen |
| `antworten` | Bis 110 Zeichen; Taten in eckigen Klammern. Höchstens 4 mit `liste`. Derselbe Wortlaut darf zweimal stehen, wenn verschiedene `wenn` ihn woanders hinführen; ein Test sollte zeigen, dass nur einer gilt. Ohne offene Antwort erscheint von selbst „[Gehen.]“ |
| `nach` | Name des nächsten Knotens oder `ende` |
| `folgen` | `merke`, `auftrag` (annehmen, abschliessen, `beenden` = erledigt ohne Lohn), `gib`, `wasser` |
| `merker` | Alles, was er sich merkt, mit Erklärung. Kein Punktwert (ADR-0022 Punkt 4) |
| `bezuege` | Fremde IDs (Aufträge, Tiere, Fundstücke) an einer Stelle. `null` = noch nicht geliefert, der Zweig schläft |

Eine Antwort, deren Ziel gerade nichts Neues zu sagen hat, steht nicht zur Wahl. Darum bekommt jede Frage, die öfter
gestellt werden soll, mehrere Fassungen.

## Rückkehrgespräch (D1103)

Ein Einstieg mit `{ "art": "auftrag", "auftrag": …, "lage": "erfuellt" }`, vor allen anderen Einstiegen, führt auf
`nach-<kürzel>-da`. Der Knoten, in dem gedankt wird, trägt die Folge `abschliessen` und nennt den Lohn. Wer vorher
weggeht, holt ihn im Ortsfenster ab. Der Folgeauftrag kommt aus dem Gespräch, als Antwort mit `annehmen`; ist sein Ziel
schon erreicht, springt eine zweite Antwort in sein Rückkehrgespräch. Absagen brauchen dann dieselbe Bedingung wie die
Zusage, sonst sagt der Spieler ab, was er schon getan hat. Ob das Ziel schon erreicht ist, sagt `erreicht`, auch vor der ersten Bitte. Geprüft in `../../tests/rueckkehrgespraeche.test.ts`.

## Wanderfigur (D1108)

Eine Datei je Figur in `../wanderfiguren/`, dort mit `gespraech` genannt. Ihr `platz` ist `station-1`, `station-2` und so
weiter. Je Station stehen die Einstiege in dieser Folge: Sonderfall, `sN` mit `einmal`, `sN-nachtrag`, `sN-wieder`, `sN-still`.
Ganz zuletzt kommt `still` ohne Bedingung.

- `sN` sagt jeden Satz, den der Stationstext in Anführungszeichen setzt. Sonst stünde im Heft etwas, das niemand gesagt hat.
- Gilt ein Sonderfall (der Regent ist schon tot), bekommt `sN` dieselbe Bedingung mit `nicht`. Sonst redet die Figur beim
  nächsten Ansprechen wieder wie vorher.
- `sN-nachtrag` ist für das, was der Spieler erst nach dem ersten Gespräch erfährt.
- Das Gedächtnis heißt `wanderfigur-<id>`; mit `merker` und `bei` weiß ein anderer davon. Folgen sind nur Merker, keine Aufträge.

Geprüft in `../../tests/wandergespraeche.test.ts`.

## Bedingungen (`wenn`, alle müssen gelten)

`merker` (`vorHeute` = erst am nächsten Morgen, `bei` = im Gedächtnis eines anderen), `gespraeche`, `pause`, `tageszeit`, `taetigkeit`,
`platz`, `waffe`, `blut`, `taten`, `ausgang`, `auftrag`, `erreicht` (Ziel des Auftrags schon erreicht, auch wenn niemand darum gebeten hat, D1106), `finde`, `regent`, `heile`, `anteilGereinigt`, `wasser` und `getrunken` (nur im Stück „Der Eimer“, D867), dazu `nicht` um eine davon.

`heile` prüft, ob die Region geheilt ist. Mit `"direkt": true` muss der Regent selbst gereinigt worden sein. Eine Heilung nach seinem Tod genügt dann nicht.

## Tageslauf

- `ab` ist die Tageszeit 0 bis 1; ein Spieltag dauert 24 Minuten. Blöcke stehen aufsteigend, der erste beginnt bei 0.
- Eine Station gilt bis zum nächsten Block, mehrere laufen im Kreis. Zwischen allen benutzten Plätzen braucht es Fußwege.
- Der Ablauf wird um Mitternacht gewählt. Der letzte trägt keine Bedingung.
- `tut` nimmt nur die Tätigkeiten aus `TAETIGKEITEN` in `src/data/schema.ts`. Eine neue braucht einen Clip und damit Code.
- Ob ein Weg durch Mauern oder Wasser führt, prüft kein Schema. Vor der Abgabe mit `tools/mess/terrassenraster.ts` und im Spiel ansehen.

## Grenzen

Eine Bemerkung hat genau eine Zeile. Zu sehen ist alles nur mit `?bewohner=1` oder `?stueck=1`. Das Muster spricht im Ton des
Schmieds, ist aber kein freigegebener Text; für den Wortlaut gelten Flos Sprachregel und die Stimmen aus `BRACHLAND_Bewohner_v1` (D861).
