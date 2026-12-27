# Texte für Start, Feldbuch, Ladebild und Pause

Stand 27.12.2026 · D1601–D1608 · Vorschläge nach Durchsicht des Quellcodes. Die Texte im Spiel bleiben unverändert. „Vorgabe“ bezeichnet die Fassung ohne `oberflaeche=1`. Geschweifte Klammern stehen für wechselnde Angaben.

## Spielstart

[Start](../src/start.ts) und [Spielaufbau](../src/main.tsx) laden den Spielstand direkt. Eine eigene Titelseite gibt es in dieser Arbeitskopie nicht. Der [bisherige Editor](../src/ui/HeldEditor.tsx) trägt bereits die Überschrift „Figur erstellen“. Der im Auftrag zitierte Satz „Wer geht ins Œntal?“ kommt hier nicht mehr vor.

| Ort | Wortlaut | Vorschlag |
| --- | --- | --- |
| [Start bei Ladefehler](../src/main.tsx) | „{Region} konnte nicht geladen werden. Prüfen Sie die Verbindung und versuchen Sie es noch einmal.“ | „{Region} konnte nicht geladen werden. Verbindung prüfen.“ Den Knopf „Erneut laden“ beibehalten. |
| [Rückkehr nach fehlgeschlagener Reise](../src/main.tsx) | „Die Ankunft konnte nicht bestätigt werden. Der letzte gesicherte Ort bleibt erhalten.“ | „Ankunft unbestätigt. Letzter Spielstand erhalten.“ |

## Feldbuch

| Ort | Wortlaut | Vorschlag |
| --- | --- | --- |
| [Karte, unter der Legende](../src/ui/Menue.tsx) | „Eingezeichnet ist nur, was Sie selbst gefunden haben. Kein Schnellreisen — der Weg ist die Region.“ | „Nur eigene Entdeckungen · Keine Schnellreise“ |
| [Heft](../src/ui/Menue.tsx) und [offenes Heft](../src/ui/HeftGespraeche.tsx), Fundstücke | „Noch nichts gefunden.“ | Entfällt. „0 von {Anzahl}“ steht bereits darüber. |
| [Beutel, Kleidung](../src/ui/MenueBeutel.tsx) | „Sie tragen es.“ / „Ein Kleidungsstück zur Zeit.“ | „Angelegt“ / „Nur ein Kleidungsstück gleichzeitig“ |
| [Beutel, Heilmittel](../src/ui/MenueBeutel.tsx) | „Sie sind unverletzt.“ | „Volle Gesundheit“ |
| [Steuerung, Eingabeart](../src/ui/MenueSteuerung.tsx) | „Umschalten · Einmal auslösen zum Einschalten, erneut auslösen zum Ausschalten.“ / „Halten · Wirkt, solange Sie die Eingabe halten.“ | „Umschalten“ / „Halten“ |
| [Steuerung, Zielen](../src/ui/MenueSteuerung.tsx) | „In der freien Welt geht die Kamera hinter die Figur zurück.“ | „Außerhalb des Kampfs · Kamera zentrieren“ |
| [Spielstände, leerer Platz](../src/ui/MenueUnterseiten.tsx) | „Auf Platz {Ziel} ein neues Spiel beginnen? Ihr bisheriges Spiel bleibt auf Platz {Quelle}.“ | „Spielstand auf Platz {Quelle} bleibt erhalten.“ Zielplatz im Titel lassen. |
| [Spielstände, Bestätigung](../src/ui/MenueUnterseiten.tsx) | „Möchten Sie fortfahren?“ / „Bestätigen Sie die Aktion für diesen Platz.“ | Beide Zusätze streichen. Warnung vor Verlust, Platznummer, beide Bestätigungsschritte und „Abbrechen“ beibehalten. |

## Ladebild und Kampfpause

| Ort | Wortlaut | Vorschlag |
| --- | --- | --- |
| [Letzter Ladeschritt](../src/scenes/ladezeit.ts), Vorgabe | „Gleich geht es los“ | „Start wird vorbereitet“ wie bereits im [neuen Ladebild](../src/ui/Ladebild.tsx). |
| [Ladebild, längere Wartezeit](../src/ui/Ladebild.tsx), beide Fassungen | „Beim ersten Start nach einer neuen Fassung dauert das länger.“ | „Längere Ladezeit nach Updates möglich“ |
| [Pause](../src/ui/MenueRahmen.tsx), Vorgabe | „Der Kampf steht still. Beutel und Heilung sind erst danach wieder offen.“ | „Beutel und Heilung erst nach dem Kampf“ |
| [Pause](../src/ui/MenueRahmen.tsx), `oberflaeche=1` | „Beutel und Heilung sind nach dem Kampf wieder verfügbar.“ | „Beutel und Heilung erst nach dem Kampf“ |
