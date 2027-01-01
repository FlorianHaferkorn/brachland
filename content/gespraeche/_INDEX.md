---
last-reviewed: 2026-12-23
shelf-life-days: 180
owns: *.json
---
# content/gespraeche — Gespräche als Graph (_INDEX)

> Form nach ADR-0022: höchstens sechs Repliken bis zur Wahl, zwei oder drei Antworten, Weggehen geht immer, kein
> Punktwert (D862). `bezuege` nennt fremde IDs an einer Stelle; `null` heißt „noch nicht geliefert“, der Zweig schläft.

| Deine Aufgabe ist … | Lies |
|---|---|
| Einen neuen Bewohner anlegen | `FORMAT.md` → Muster `../../tests/vorlagen/bewohner-muster.json` |
| Einen Satz ändern | die Datei hier; der neue Wortlaut gilt von selbst als ungehört |
| Knoten, Bedingung oder Folge anlegen | `../../src/data/schema.ts` (`Gespraech`) → `../../src/bewohner/gespraech.ts` → `npm run validate` |
| Auftrag, Wolf oder Fundstück anschließen | `bezuege` in `magd.json`; dieselben Kennungen für Tests: `../../tests/vorlagen/bewohner-eimer.json` |

| Datei | Inhalt |
|---|---|
| `FORMAT.md` | Datenformat für Bewohner und Gespräch, Schritt für Schritt |
| `wirt.json`, `schmiedin.json`, `tremmel.json`, `alte.json`, `bursche.json`, `foerster.json`, `wart.json` | D919 · je ein Gespräch, das zu einem Auftrag führt; einmal je Spielstand, danach das Ortsfenster. Angeschlossen über `fenster` in `../bewohner/` |
| `werkstor.json`, `hinterauer.json`, `loferer.json`, `schreiberin.json`, `stille.json`, `kolbinger.json`, `pfoertnerin.json`, `estner.json`, `kuester.json` | D1102 · dasselbe für Werkstor, Fahlmoos und Aschefeld; die Stille schreibt nur in den Schlamm |
| Knoten `nach-…` in allen Dateien außer `magd.json` | D1103 · Rückkehrgespräche: je Auftrag eines, wenn das Ziel erreicht ist. Aufbau: `FORMAT.md` → Rückkehrgespräch |
| Knoten `sieg-…` in `schmiedin.json`, `bursche.json` | D1791 · einmal nach dem Flussvater, danach wieder das Ortsfenster. Steht hinter den Rückkehrgesprächen, damit Abholen vorgeht |
| `pegelwartin.json`, `zaehler.json`, `bote-erbe.json`, `dammgeher.json`, `eizaehlerin.json`, `pruefer-erbe.json`, `aschesammlerin.json`, `fuhrmann.json`, `revisor.json` | D1108 · die neun Wanderfiguren, je Station ein Gespräch. Kein Auftrag, kein Lohn. Angeschlossen über `gespraech` in `../wanderfiguren/`. Aufbau: `FORMAT.md` → Wanderfigur |
| `magd.json` | Die Magd: Ankunft, Bitte, Rückkehr in vier Ausgängen, der Eimer mit drei Antworten, die Morgen danach, Saatkammer. Was sie verschweigt, steht in keinem Text |
