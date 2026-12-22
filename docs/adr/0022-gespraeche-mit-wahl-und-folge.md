---
last-reviewed: 2026-12-22
shelf-life-days: 365
---
# ADR-0022 — Bewohner sprechen, der Spieler antwortet, das Dorf merkt es sich

**Status:** Accepted · 2026-12-22 (Flo hat der Ablösung von D54 zugestimmt, übermittelt durch die Leitung; die Form in
Punkt 1–7 ist Entwurf des Chats story) · **ersetzt D54 in einem Punkt** („keine Dialogbäume“), dazu die gleichlautenden
Sätze in Story-Struktur v1 („Was das für NPCs heißt“, „Was ausdrücklich nicht kommt“) und Story-Bibel v2 §5 („Kein
Dialogbaum“) · D54 gilt weiter für Fundstücke und gegen den Auftraggeber-Hub · ADR-0004, ADR-0007 und D399 gelten
unverändert

## Kontext

D54 (16.08.2026) hat Dialogbäume ausgeschlossen, weil sie die teuerste Art sind, Text auszuliefern: Zustandsmaschine,
Porträts, Erwartung einer Vertonung, Übersetzung. Das war für ein leeres Tal richtig. Inzwischen stehen dort sechs
Bewohner mit ausgearbeiteten Geheimnissen (Quests v1 §5), und der Spieler kann ihnen nichts sagen. Er liest im Stadel,
dass der Bruder des Burschen umgekehrt ist, und hat keinen Weg, es ihm zu verschweigen. Flo misst Geschichte und
Figuren an Red Dead Redemption 2. Dort treten wir mit Tiefe auf kleinem Raum an, nicht mit Menge.

## Entscheidung

1. **Ein Gespräch ist kurz und hat eine Wahl, die zählt.** Höchstens sechs Repliken der Figur bis zur Wahl, zwei oder
   drei Antworten, danach höchstens vier Repliken. Weggehen ist immer möglich und gilt als Antwort.
2. **Der Spieler antwortet mit dem, was er weiß.** Wählbar ist nur, was er gesehen, gelesen oder getan hat. Lügen und
   Verschweigen sind Antworten. Keine Antwort trägt ein Etikett (gut, böse, „wird sich merken“).
3. **Jede Wahl hat zwei Folgen:** eine sofort im Satz der Figur, eine später an einem Ort, an einem Tageslauf oder im Mund
   eines anderen. Was später kommt, ist vorher ausgesprochen worden (Quests v1 §1 Regel 9).
4. **Gedächtnis statt Beliebtheitswert.** Der Spielstand hält fest, was gesagt und getan wurde und wie viele Rasten das
   her ist. Es gibt keine Punktzahl, auch keine verborgene. **Verstrichene Zeit ändert nur den Ton.** Verloren geht
   etwas allein durch eine Tat oder eine Weltwende (D399), nie durch eine Uhr.
5. **Bedingungen sind eine geschlossene Liste** wie bei den Aufträgen, kein Skript. Inhalte sind Daten.
6. **Fundstücke tragen weiter.** Ein Gespräch erklärt kein Fundstück. Es setzt voraus, dass man es gelesen hat, und
   ändert, was es bedeutet.
7. **Keine Sackgasse.** Kein Gespräch verschließt die Hauptlinie, ein Werkzeug oder die einzige Quelle einer
   Aufwertung (Quests v1 §2.4).

## Verworfen

- **D54 beibehalten**, Zustandszeilen ausbauen: billig, aber der Spieler bleibt Zuhörer.
- **Verzweigter Baum mit Nachfragen zu jedem Thema:** viel Text ohne Einsatz. Wer alles fragen kann, muss nichts wählen.
- **Sprachmodell zur Laufzeit:** braucht Netz und Konto und kann nicht versprechen, was ein Bewohner verschweigt.

## Konsequenzen

- **Leichter:** Verschweigen wird eine Handlung. Die Ausgänge aus Quests v1 §5 lassen sich spielen statt nur auswerten.
- **Schwerer:** mehr Text. Schätzung, nicht gemessen: rund 1.000 Wörter je Bewohner, zusammen mehr als alle heutigen
  Spieltexte (rund 4.400). Jede Zeile braucht die Stimmprobe mit verdeckten Namen.
- **Was D54 befürchtet hat:** Die Zustandsmaschine bleibt klein (Punkt 1 und 5), Porträts entfallen, weil die Figur im
  Raum steht, eine Vertonung ist ausgeschlossen. Die Kosten einer Übersetzung bleiben und steigen mit dem Text.
- **Grenze:** gilt für die sechs Bewohner von Brannburg. Wanderfiguren und Fahlmoos behalten vorerst ihre Zeilen.

Entwurf: [Bewohner v1](../design/BRACHLAND_Bewohner_v1.md). Belege der Stimmen:
[Probegespräche](../design/BRACHLAND_Bewohner-Probegespraeche_v1.md).
