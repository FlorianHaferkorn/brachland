---
last-reviewed: 2026-12-22
shelf-life-days: 180
owns: *.json
---
# content/stueck — das Stück der 20 Minuten (_INDEX)

> Ein in sich geschlossener Bogen, hinter `?stueck=1`, bis Flo ihn gesehen hat. Ohne Schalter ist nichts davon im Spiel.

## „Lies-wenn"-Routing

| Deine Aufgabe ist … | Lies |
|---|---|
| Texte, Orte oder Folgen des Bogens ändern | `der-eimer.json` → `../../src/data/schema.ts` (`Stueck`) |
| Platz des Wolfs am Bach, wann und vor wem er weicht, Schritte der Magd | `der-eimer.json` (`wolf.bach`, `wolf.anweg`, `wolf.weicht`, `uebergabe`, `plaetze.*.beimWolf`) → `../../src/spiel/stueck.ts` → `../../tests/fuehrung.test.ts` |
| Wasser, Verschütten, Geleit des Burschen ändern | `der-eimer.json` (`eimer`, `geleit`) → `../../src/spiel/eimer.ts`, `../../src/bewohner/geleit.ts` |
| Wo Magd, Alte und Bursche stehen | `../bewohner/` (`plaetze`), hier nur der Name des Platzes |
| Verstehen, wie der Ausgang entsteht | `../../src/spiel/stueck.ts` |

| Datei | Inhalt |
|---|---|
| `der-eimer.json` | D809 · Auftrag der Magd, drei Fundstücke, der Wolf der Felsmulde mit seinem Platz danach, Schöpfstelle am Bach, Hasen nach seinem Tod, Stimmen je Ausgang |
