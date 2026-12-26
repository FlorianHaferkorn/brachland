---
last-reviewed: 2026-12-26
shelf-life-days: 180
---
# Elf Fragen an jeden Ort (D1460, D1526)

> Flo, 26.12.2026: „diese Fragen und ggf. noch weitere (recherchiere andere Quellen für das Thema) sollten wir immer stellen“

**Wann:** zweimal je Ort. Vor dem Zielbild in je einem Satz beantworten, vor der Abgabe an Flo am laufenden Spiel nachprüfen.
**Wer:** wer den Ort gestaltet, nicht das Verfahren „Ort für Ort“ mit günstigem Modell ([Abschnitt 5](VERFAHREN_ORT.md#5-was-du-nicht-entscheidest)).
**Wohin mit den Antworten:** in den Bericht an die Leitung, offene Schwächen in die Ledgerzeile des Orts.
**Maß:** Eine Frage darf offen bleiben, wenn der Grund dabeisteht. „Hier passiert nichts, das ist ein Durchgang“ ist eine gültige Antwort. Ein Ort, der auf alles eine Antwort erzwingt, wirkt gestellt.

## Die elf Fragen

| Nr. | Frage | So prüft man es im Spiel | Quelle |
|---|---|---|---|
| 1 | **Wohin zieht der Blick, und was sieht man als Zweites?** | Vom üblichen Ankunftsweg stehen bleiben, Bild auf Briefmarkengröße verkleinern: Ist noch etwas da, das zieht? | [Z] |
| 2 | **Was bleibt verdeckt und zeigt sich erst beim Näherkommen?** | Den Ankunftsweg gehen. Ändert sich unterwegs etwas, oder war von Anfang an alles zu sehen? | [Z] |
| 3 | **Woran erkennt man den Ort wieder?** Umriss, Kante im Gelände oder ein Mensch, der hier sitzt. | Aus 100 bis 200 m und aus einer zweiten Richtung ansehen, auch abends. | [L] |
| 4 | **Was ist hier geschehen, und welche drei Spuren belegen es?** | Texte ausblenden. Kann jemand, der den Ort nicht kennt, den Hergang ungefähr nennen? | [S] |
| 5 | **Wer war oder ist hier, und wovon lebt er?** Werkzeug, Vorrat, Weg zum Wasser, Brennholz. | Jeder Gegenstand hat einen Besitzer und liegt dort, wo dieser ihn ablegen würde. | [S], D398 |
| 6 | **Was lernt man hier, ohne dass es jemand sagt?** | Tastenhinweise und Texte aus. Versteht man, was geht und was nicht? Eine Tür, die aufgeht, sieht anders aus als eine, die zu bleibt. | [T], [H] |
| 7 | **Wo steht man ungeschützt, wo geborgen?** Und sieht man vom geschützten Platz aus das nächste Ziel? | Zwei Standpunkte benennen und dort je ein Bild aufnehmen. | [P] |
| 8 | **Was soll man fühlen, und was trägt das?** Zuerst das Gefühl, dann Licht, Enge, Ton, Wetter. | In einem Wort benennen. Ein anderer nennt sein Wort, ohne unseres zu kennen. | [T] |
| 9 | **Was findet nur, wer genau hinsieht?** | Mindestens eine Sache, die man verpassen darf, ohne dass etwas fehlt. | [S] |
| 10 | **Was ändert sich, wenn man wiederkommt?** Tageszeit, Wetter, Folge einer eigenen Tat. | Morgens und abends hingehen, dazu vor und nach dem Auftrag, falls es einen gibt. | [T] |
| 11 | **Was konnte man vorher, und was kann man danach?** | Vom vorigen Ort her kommen und zum nächsten weitergehen. Wo konnte man die Handlung gefahrlos versuchen, wo wird sie schwieriger, wo ändert sich die Lösung und wo muss sie sitzen? Ohne Hinweise nachspielen. | [Lernbogen](LERNBOGEN.md) |

## Beispiel Torfstadel am Filzenrand (am gebauten Ort, 26.12.2026)

Fragen 1 bis 10 geprüft an `?region=fahlmoos&torfstadel=1&zeit=.8` (D1430 bis D1435) und am [Ortstext](../content/orte/torfstadel.json). Kein Blindvergleich.

1. Vom Torfweg aus die Laterne am Tor, danach ihr Spiegelbild in der Pfütze davor.
2. Der [beschriebene Ankunftsweg](../content/orte/torfstadel/ankunft.json) kommt von Osten. Von dort sieht man nur eine dunkle Bretterwand; Laterne, Tor und Torfstapel zeigen sich erst an der Stadelecke. Geprüft in `tests/torfstadel.test.ts`.
3. Niedriges, langes Dach vor hohem Wald, abends das Licht. **Schwach:** Aus 100 m ist der Umriss klein, und es ist niemand da.
4. Hier wird gearbeitet: Der Stapel ist oben angebrochen, Stecheisen und Schaufel lehnen am Tor, vor der Bank ist der Boden zertreten.
5. Jemand, der Torf sticht und davon heizt oder tauscht. Hinterauer ist es laut Ortstext nicht sicher: Sie sitzt vor der Torfhütte, rund 1,5 km weiter nordöstlich.
6. Licht heißt Zuflucht. Das gilt nur, wenn an gefährlichen Orten nicht dieselbe Laterne hängt.
7. Ungeschützt auf der Wiese, geborgen auf der Bank am Südgiebel: Wand im Rücken, Blick auf den Ankunftsweg und den Abzweig nach Norden.
8. Erleichterung.
9. Kerben im Holz über dem Torfstapel, eine je Fuhre.
10. Abends Laterne und Nebel, tagsüber keines von beiden. Nach der Heilung des Moors liegt frisch gestochener Torf rechts vom Tor, und eine Kerbe kommt dazu.
11. Wer schon in der Kirche am Nordhang gerastet hat, konnte dort die Marke laden. Am Torfstadel kann man laut [Wegtexten zur Eiprobe](../content/orte/torfhuette-stecherin/kapitelwege.json) zusätzlich lernen, wann nach einer Rast Molche nachziehen und wann der Bestand dafür fehlt. Ob man das ohne Text erkennt, ist unbelegt.

## Quellen

Frage 11 verbindet die Ortsprobe aus Frage 6 mit dem [Weg über mehrere Orte](LERNBOGEN.md). Keine der folgenden Quellen enthält eine Prüfliste für einen einzelnen Ort. Die Fragen sind daraus abgeleitet und auf BRACHLAND zugeschnitten. Übernommen werden Prinzipien, keine Gestaltung (ADR-0007).

- **[Z]** Nintendo zu „Breath of the Wild“, CEDEC 2017, in [englischer Zusammenfassung aus zweiter Hand](https://gist.github.com/idbrii/e39fe96279aa1670319bfa521d907399): Große Formen dienen als Landmarke, mittlere verdecken und enthüllen, kleine geben den Takt. Bauten ziehen verschieden stark an.
- **[S]** Harvey Smith und Matthias Worch, „What Happened Here?“, GDC 2010, gelesen über [Nieman Storyboard](https://niemanstoryboard.org/2011/01/14/harvey-smith-on-environmental-storytelling-and-embedding-narrative/): Der Spieler erschließt den Hergang aus Spuren. Manches muss man verpassen können.
- **[T]** Dan Taylor, [Ten Principles of Good Level Design, Teil 2](https://gamedeveloper.com/design/ten-principles-of-good-level-design-part-2-), 2013: vom Gefühl rückwärts planen, Taten sichtbar nachwirken lassen, die Spielregeln durch den Ort zeigen.
- **[P]** Christopher Totten, [Designing Better Levels Through Human Survival Instincts](https://gamedeveloper.com/design/designing-better-levels-through-human-survival-instincts): offener, ungeschützter Raum gegen geborgenen Platz mit Ausblick.
- **[H]** Steve Lee (Arkane), [An Approach to Holistic Level Design](https://gdcvault.com/play/1024301/contactUs), GDC 2017: Spiel, Darstellung und Geschichte zusammen denken. Nur über Mitschriften gelesen, den Vortrag selbst nicht gesehen.
- **[L]** [Studie zu Kevin Lynchs Stadtelementen in offenen Spielwelten](https://cs.wellesley.edu/~pmwh/mvmap/papers/open_world_elements/open_world_elements.html), Wellesley: Landmarken, Kanten und vor allem Figuren dienten der Orientierung. Nur drei ausgewertete Personen, also ein Hinweis und kein Beleg.
