---
last-reviewed: 2026-12-23
shelf-life-days: 90
owns: *.json
---
# content/wanderfiguren — Fraktionsfiguren mit Stationen (_INDEX)

> Story-Bibel v2 §5 (D374): Jede Fraktion hat je Region **eine** Figur mit eigenem Weg. Sie zieht weiter, und wer zu
> spät kommt, trifft sie an der alten Station nicht mehr. Je Station ein Text; mit `?bewohner=1` führt
> `gespraech` an jeder Station zu einem kurzen Gespräch (D1108), ohne Auftrag und ohne Lohn. Der Text steht weiter im Heft.
> Angelegt mit D375.

## „Lies-wenn"-Routing

| Deine Aufgabe ist … | Lies |
|---|---|
| Eine Figur oder Station anlegen | eine Datei hier als Muster → `../../src/data/schema.ts` (`Wanderfigur`, `Stationsbedingung`) |
| Verstehen, wann sie wo steht | `../../src/spiel/wanderfiguren.ts` (`stationVon`) → `../../tests/wanderfiguren.test.ts` |
| Schreiben, was sie im Gespräch sagt | `../gespraeche/FORMAT.md` → Wanderfigur → `../../tests/wandergespraeche.test.ts` |
| Sehen, wie sie im Spiel erscheint | `../../src/main.tsx` (`figurOrte`) — gezeigt und angesprochen wie ein Bewohner |
| Wissen, wo die Stationen liegen und warum | `../../docs/design/BRACHLAND_Enklave_Lage_v2.md` → `python3 tools/enklave_karte.py` |

## Register

| Datei | Fraktion | Weg |
|---|---|---|
| `pegelwartin.json` | Enklave | Die Pegelwartin — will den Flussvater tot. Pegel unter der Terrasse → Bahnhof am Wehr → altes Dorf (trockengefallen) → Terrasse |
| `zaehler.json` | Grüne Mönche | Der Zähler — „Er reinigt nur.“ Hof am Stau → Ufer am Absetzbecken → Hof am Stau → Wehrkrone (nur wenn die Region geheilt wurde, und nur bis 40 Eingriffe) → Kirche am Nordhang, Stufe (D392: wer zu oft eingegriffen hat, findet ihn abgewandt; Schwelle ist Annahme, `docs/design/BRACHLAND_Quests_v1.md` §2.6) **D416:** Die Krone hält er nur, solange er *vertraut* (`bis: misstraut` — gewichtet ≤ 40 **und** mindestens die Hälfte der Reviere unberührt, D406); wer wenig, aber überall eingreift, findet ihn an der Kirche. |
| `bote-erbe.json` | Das Erbe | Der Bote — erscheint erst nach dem Wandel, mit einem Handel. Bahnhof → Silo drei (trockengefallen) → Hof über dem Nordufer, am Weg ins Fahlmoos |
| `dammgeher.json` | Enklave | **Fahlmoos** (D800). Damm bei der Torfhütte → Rand am Moosrain → stilles Gelege (nach dem Regenten) → ohne Stöcke am Moosrain (nach der Heilung) |
| `eizaehlerin.json` | Grüne Mönche | **Fahlmoos** (D800). Kranichrain → Brett mit den Schalen → Gelege (nur geheilt und solange sie traut) → Kranichrain, Steine umgedreht |
| `pruefer-erbe.json` | Das Erbe | **Fahlmoos** (D800). Torfstadel → Filzenkontor → offenes Gelege (nach dem Regenten) → Filzenkontor, Liste zu |
| `fuhrmann.json` | Enklave | **Aschefeld** (D886, hinter `?aschefeld=1`). Kapelle am Rain → Kieswerk → Kesselhaus |
| `aschesammlerin.json` | Grüne Mönche | **Aschefeld** (D886, hinter `?aschefeld=1`). Kirchhof → Halde → Kesselhaus |
| `revisor.json` | Das Erbe | **Aschefeld** (D886, hinter `?aschefeld=1`). Werkstor → Verwaltung → Kesselhaus |

## Was eine Station ist

`wo` (zwei, drei Worte für Notiz und Prüfausgabe), `ort` (lat, lon), `text` (höchstens 400 Zeichen, D918), `blick`, dazu:

- **`bis`** — tritt das ein, zieht die Figur weiter. Jede Station ausser der letzten braucht es.
- **`ab`** — erst dann steht sie an dieser Station; vorher ist sie nirgends.
- **`eingriffe`** (D392) — Bedingung neben `finde`/`regent`/`heile`/`auftrag`: wahr ab so vielen getöteten **oder** gereinigten Vorkommen (D385, der Zähler der Mönche). Der Regent zählt nicht mit.

Bedingungen sind eine geschlossene Liste gegen den Spielstand, wie bei den Aufträgen: `finde` (Fundstück gelesen),
`regent` (besiegt), `heile` (Region geheilt), `auftrag` (Belohnung abgeholt).

## Regeln

- **Keine `Ort`e.** Sie verschieben den Bewohnt-Radius der Häuser (D289) nicht, brauchen keinen Auftrag und stehen
  nicht auf der Karte.
- **Genau eine je Fraktion in einer Region mit Enklave** — `npm run validate` prüft das.
- **Nicht im Grundriss, nicht unter der Flutlinie**, solange der Regent staut; Stationen nach dem Wandel dürfen im
  trockengefallenen Talboden liegen.
- **Jede Station muss erreichbar sein** — der Test spielt alle Kombinationen der Bedingungen einer Figur durch.

## Was das Spiel damit tut — und was nicht

Es zeigt die Figur an ihrer Station und ihren Satz beim Ansprechen; wer sie anspricht, steht als `wanderfigur-<id>`
in `stand.orte`, seit D392 zusätzlich mit der Station (`wanderfigur-<id>:<n>`) — daraus liest das Heft
(`src/spiel/notizbuch.ts`) ihren Satz, auch wenn sie weitergezogen ist. **Nicht gebaut:** ob sie einem traut,
scheitert oder stirbt (Entwurf `docs/design/BRACHLAND_Quests_v1.md` §5–§6, Ledger A-27). Die Enden rechnet seit D801
`src/spiel/enden.ts` mit denselben Bedingungen, noch hinter einem Schalter.

## Definition of Done

- **Input:** neue `.json` in diesem Ordner
- **Output:** `npm run validate` und `npm test` grün
- **Fehlerfall:** Station unerreichbar → Bedingungen ordnen, nicht den Test lockern
- **Rollback:** Datei löschen; `wanderfigur-<id>` in `stand.orte` wird ignoriert
