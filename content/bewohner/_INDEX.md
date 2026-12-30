---
last-reviewed: 2026-12-22
shelf-life-days: 180
owns: *.json
---
# content/bewohner — Tageslauf und Bemerkungen (_INDEX)

> Eine Datei je Bewohner, gleiche ID wie in `../orte/`. Plätze, Fußwege, Tagesabläufe und was jemand im Vorbeigehen
> sagt (D862). Ohne `gespraech` und `ablaeufe` bleibt ein Bewohner, wie er war, und lässt nur Bemerkungen fallen.
> Im Spiel nur mit `?bewohner=1` oder `?stueck=1`.

| Deine Aufgabe ist … | Lies |
|---|---|
| Einen neuen Bewohner anlegen | `../gespraeche/FORMAT.md` |
| Tageslauf oder Bemerkung ändern | die Datei hier → `../../src/data/schema.ts` (`Bewohner`) → `npm run validate` |
| Verstehen, wann wer wo ist | `../../src/bewohner/tageslauf.ts` → `../../tests/bewohner.test.ts`, `../../tests/bewohner-alltag.test.ts` |
| Fußwege nach einem Umbau prüfen | `../../tests/tageswege.test.ts` (D1493–D1495). `../../tools/bewohnerwege.ts` liefert Vorschläge, kennt aber die Grenze von 0,2 m und die Gartenzäune nicht. |
| Jemand geht ein Stück mit dem Spieler | `geleit` in der Datei hier (`nachMerker` aus dem Gespräch) → `../../src/bewohner/fuehrung.ts` |
| Stimme und Geheimnis einer Figur | Entwurf von story: `BRACHLAND_Bewohner_v1` (D861) |

| Datei | Inhalt |
|---|---|
| `dorf-magd.json` | Die Magd vom Unterhof: Bach, Haus, Wirt; eigener Ablauf nach jedem Ausgang des Stücks |
| `dorf-alte.json` | tags am Zaun, abends beim Wirt; Bemerkungen; zählt |
| `dorf-bursche.json` | läuft die Hangkante ab, bessert den Zaun aus; Bemerkungen; hört |
| `dorf-wirt.json` | holt vor Tag Wasser am Bach, sonst vor dem Haus; Bemerkungen; verneint und gibt es doch |
| `dorf-foerster.json` | Waldrand, Pflanzung, Haus; Bemerkungen; der Wald ist jemand |
| `dorf-schmied.json` | Werkstatt, Holz, Hofweg; Bemerkungen; Maß und Werkstoff |
| `hof-tremmel.json` | Tremmel: Hof, Futter, hinterer Zaun; Auftragsgespräch (`fenster`) |
| `werk-schichtbuch.json` | Frau am Werkstor: Tor und Zulauf; Auftragsgespräch |
| `torfhuette-stecherin.json`, `moosrain-grabenmeister.json`, `filzenkontor-schreiberin.json`, `kranichrain-stille.json` | Fahlmoos: je ein Tag um den eigenen Platz; Auftragsgespräch |
| `gleis-heizer.json`, `werkstor-pfoertnerin.json`, `kieswerk-kranfuehrerin.json`, `kirche-kuester.json` | Aschefeld (`?aschefeld=1`): je ein Tag um den eigenen Platz; Auftragsgespräch |
| `steinbruch-wart.json` | Der Wart: zwei Runden um den Bruch, dazwischen Brotzeit; Auftragsgespräch (`fenster`) |
