---
last-reviewed: 2026-12-22
shelf-life-days: 365
---
# ADR-0023 — Das Aschefeld als dritte Region hinter einem Schalter

**Status:** Proposed · 2026-12-22 (D885) · ergänzt [ADR-0020](0020-zusammenhaengende-welt-mit-nachladen.md)

## Kontext

Die Story-Bibel v2 §5 legt die Entscheidung über das Ende an den Werksleib im Aschefeld. Die Region gab es nicht, deshalb
steht die Entscheidung seit D801 an einem Platzhalter im Fahlmoos, dem Steigrohr (Ledger A-59). Bibel und Roster setzen
nur drei Dinge fest: Industrieruine, Regent „Der Werksleib“ (halb Gebäude, erster Regent, Quelle des Notfallprotokolls)
und die Elemente Brand, Alt-Tech, Fäulnis. Spiegelland und Hochstand liegen dazwischen und fehlen ebenfalls.

## Optionen

| | Aufwand | Folge |
|---|---|---|
| (a) Entscheidung bleibt am Steigrohr | keiner | Das Finale steht dauerhaft am falschen Ort |
| (b) Aschefeld als dritte Region, Spiegelland und Hochstand später oder nie | eine Region | Drei Regionen tragen einen vollständigen Bogen |
| (c) Alle fünf Regionen vor dem Finale | drei Regionen | Bibeltreu, aber das Spiel hat auf lange Sicht keinen Schluss |

## Entscheidung

**(b).** Das Aschefeld entsteht jetzt, hinter `?aschefeld=1`, Vorgabe aus.

1. **Lage:** Raubling, direkt östlich des Fahlmooses, gleiche Breitengrade, gemeinsame Kante bei 12,080° Ost. Die
   Karten schließen lückenlos an, wie ADR-0020 es braucht.
2. **Schalter am Übergang, nicht an der Region:** Der Eintrag in `nachbarn` trägt `schalter`. Ohne ihn ist die Ostkante
   des Fahlmooses der Rand der Welt wie bisher. Der Rückweg trägt keinen, damit ein Spielstand im Aschefeld nie festsitzt.
3. **Umzug der Entscheidung:** `content/enden.json` bekommt einen Block `aschefeld` mit neuem Ort, einer weiteren
   Voraussetzung (Werksleib) und je Ende einem dritten Faden. Namen, Knöpfe und Bildfolgen bleiben. Ohne Schalter gilt
   das Steigrohr unverändert.
4. **Schwelle bleibt 0,6:** Von drei Regionen müssen zwei halten. Damit steht nach drei Regenten immer mindestens ein Ende
   offen. Bei zwei Regionen blieb bei gemischtem Spiel ohne Zweitweg keines.
5. **Brand** kommt nur mit dieser Region ins Spiel (Roster Kapitel 1).

## Konsequenzen

- Werkzeuge und Tests mit fester Regentenliste rechnen jetzt mit drei Regionen.
- Drei Wildtiere tragen dieselbe Kennung wie Tiere in den alten Karten. Sie stehen in `content/vorkommen-kollisionen.json`,
  alte Spielstände laufen über das vorhandene Verfahren (D617). Ein Test vergleicht alle Karten.
- Offen bleibt, was Modelle braucht: der Werksleib ist eine Platzhalterform, eigene Brand-Tiere fehlen, das Gelände hat
  keine Schlote, Gleise oder Aschefläche (Ledger G-200).

## Rückweg

`schalter`-Eintrag im Fahlmoos und den Block `aschefeld` löschen, dann ist die Region nur noch über ihre Adresse
erreichbar. Kein Spielstand ohne Schalter kennt sie.
