---
last-reviewed: 2026-12-05
shelf-life-days: 90
owns: *.json
---
# content/figurenlinien — Figurenlinien mit Zweigen (_INDEX)

> D572 (A-27 (8), Quests v1 §5, §9.4): Je Linie aus dem Entwurf (F1–F9) eine Datei. Sie **verweist** auf Aufträge,
> Fundstücke und Wanderfiguren in deren eigenen Ordnern und sagt nur, **wie die Linie ausgehen kann** — als
> Zustandsliste, kein Skript, kein Dialogbaum. Flo 22.11.2026 (D399): Figurenlinien sind zerstörbar.

## „Lies-wenn"-Routing

| Deine Aufgabe ist … | Lies |
|---|---|
| Eine Linie oder einen Zweig anlegen | eine Datei hier als Muster → `../../src/data/schema.ts` (`Figurenlinie`, `Linienzweig`, `Linienbedingung`) |
| Verstehen, welcher Zweig gilt und was festgehalten wird | `../../src/spiel/figurenlinien.ts` → `../../tests/figurenlinien.test.ts` |
| Wissen, was jeder Ausgang erzählt | `../../docs/design/BRACHLAND_Quests_v1.md` §5 (Figurenlinien), §2.4 (Verpassbarkeit, Regel 5 und 6) |
| Sehen, was davon ins Heft kommt | `../../src/spiel/notizbuch.ts` (`heft` am Zweig) → `../../src/ui/HeftBuch.tsx` |

## Register

| Datei | Entwurf | Fraktion | Zweige |
|---|---|---|---|
| `pegelwartin.json` | F1 | Enklave | gemeldet (Latte dem Wirt, hält) · geheilt (hält) · Tür zu (Zwischenstand, kippt bei Heilung) |
| `zaehler.json` | F2 | Mönche | **abgewandt (zerstört durch die Schwelle, wie `misstraut` an seiner Station)** · Vollenden · nirgends |
| `bote.json` | F3 | Erbe | zu Ende geschrieben (hält) · Handel gehalten · weiß es schon (Aushang vor ihm gelesen) |
| `bursche.json` | F4 | Enklave | Mulde kalt (Flussvater **vor** dem Stadel, hält); a/b fehlen (Bruder, `bringe`) |
| `alte.json` | F5 | Mönche | Zahl stimmt nie (Firnhasen getötet statt gereinigt, hält, **sperrt** `was-im-heft-steht`) · bestätigt |
| `schmiedin.json` | F6 | Erbe | ohne Aushang (hält) · Kern gefasst; a/b fehlen (`bringe`, Gabe an den Boten) |
| `magd.json` | F7 | Enklave | Beutel behalten (geheilt, hält); a/c fehlen (`bringe`, Unterhof) |
| `foerster.json` | F8 | Mönche | Nachbar gereinigt; Hütte fehlt (der Verkeilte ist kein Gegner) |
| `wart.json` | F9 | keine | **Vorarbeiter tot (zerstört, schreibt ins Heft)** · beide verschont · Wolf tot — am Wegelager `lager-bruchweg` |

## Was ein Zweig ist

- **`wenn`** (alle) und **`ohne`** (keine) aus `Linienbedingung`: die Stationsbedingungen (`finde`, `regent`, `heile`,
  `auftrag` = abgeholt, `eingriffe`, `misstraut`) plus `angenommen`, `getoetet`/`gereinigt` (Tiere einer Kreatur,
  Anzahl) und `begegnung` (am Wegelager ging ein Gegner dieser Kreatur so aus: `getoetet`, `gereinigt`,
  `verschont`). Alle wachsen nur in eine Richtung — darum ist ein Zweig **unmöglich**, sobald ein `ohne` gilt.
- **`endgueltig`** / **`art: zerstoert`**: wird im Augenblick, in dem er gilt, in `stand.linien` festgehalten und gilt
  weiter, was auch kommt. Nur so lässt sich „vorher“ halten (Flussvater vor dem Stadel).
- **Vorrang** ist die Reihenfolge in `zweige`.
- **`sperrt`**: Aufträge, die danach niemand mehr anbietet (angenommene bleiben). Nie die einzige Quelle einer
  Komponente oder eines Werkzeugs (Regel 5) — darum sperrt `wart.json` den West-Auftrag noch nicht.
- **`heft`**: was der Brachgänger dabei gesehen hat, wörtlich ins Heft — nur, wo es in der Welt so ist.
- **`fehlt`**: Ausgänge aus dem Entwurf, die noch keine Daten sein können, mit Grund. Eine Linie mit `fehlt` gilt nie
  als „alle Ausgänge unmöglich“.

## Definition of Done

- **Input:** neue oder geänderte `.json` hier
- **Output:** `npm run validate` (Verweise, tote Zweige, verdeckte Zweige, Regel 5) und `npm test` grün
- **Fehlerfall:** Zweig tot → Bedingungen ordnen oder `ohne` streichen, nicht die Prüfung lockern
