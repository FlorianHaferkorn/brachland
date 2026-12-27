# Werkbank der Schmiedin

D1581–D1585, fortgeschrieben am 27.12.2026. Über `?waffenbau=1` bei der Schmiedin mit **F** öffnen oder mit
`?waffenbau=1&stube=dorf-schmied` direkt ansehen. Mit Tab oder Pfeiltasten wählen, mit Eingabe bestätigen, mit Esc schließen.

## Vergleich im Fenster

Der erste leichte Schlag dient als Vergleich. Die beiden Streifen einer Zeile beginnen bei null und reichen bis zum
größeren der beiden Werte. Oben steht der bisherige Wert, unten der nach dem Umbau. Das Fenster rundet auf ganze
Zahlen und lässt Zeilen mit gleichem Ergebnis weg. Diese Rundung betrifft ausschließlich die Anzeige.

| Anzeige | Grundlage |
| --- | --- |
| Schaden | Grundschaden des Schlags vor Abwehr und weiteren Einflüssen |
| Wucht | Haltungsschaden des Schlags in Spielpunkten, abgeleitet aus dem Verhältnis der Waffenimpulse |
| Tempo | Rechnerische Schläge pro Minute, 60 s geteilt durch Vorlauf, Aktivzeit und Erholung zusammen. Ein einzelner Schlag wird vollständig wiederholt. Ketten, Abbruch und Pausen für die Ausdauer sind ausgenommen. |
| Reichweite | Reichweite der Trefferprüfung in cm, einschließlich der Änderung der Spitzenlage gegenüber der Grundform |
| Gewicht | Gesamtmasse in g, einschließlich des Einsatzes |

Bei **Schiene und Schliff** am geraden Blatt mit Einhandgriff steigt der Schaden von 22 auf rund 24 und die Wucht
von 34 auf rund 35. Die Waffe wiegt dann 1135 statt 1100 g. Das Tempo rundet sich beide Male auf 97 Schläge pro Minute,
die Reichweite bleibt bei 240 cm. Deshalb erscheinen drei Zeilen.

Die [Werkstattdaten](../content/waffenteile.json) liefern den Rat zum gewählten Teil und die Hinweise auf fehlendes
Material. Im Œntal geben [Im Heu](../content/fragmente/mulde-im-heu.json) zwei Chitinspan und
[Am ersten Haus](../content/fragmente/erstes-haus.json) einen Federstahl. Bei einem Sieg mit Tötung geben gewöhnliche
Tiere Chitinspan, Menschen Federstahl und [Verhärtete](../content/verhaertete.json) Härtlinge. Preise für die drei
höheren Einsätze stehen in der [Ökonomie](../content/oekonomie.json). Der Wechsel zwischen bezahlten Einsätzen ist frei.

## Rechnung und Grenzen

Die Tabellen enthalten alle 13 Einzelwerte des bisherigen Vergleichs für alle 100 spielbaren Ausführungen.
Quelle ist [fuehrung](../src/spiel/waffenbau.ts) mit [Stabmodell](../src/kampf/baukasten.ts),
[Schwung und Stoß](../src/kampf/gewicht.ts) und den ersten leichten Schlägen aus
[Klinge](../content/waffen/klinge.json), [Axt](../content/waffen/axt.json) und [Speer](../content/waffen/speer.json).
Die Zahlen sind Rechenergebnisse, gerundet auf drei Nachkommastellen wie im früheren Fenster.
Die zusätzlichen Stellen zeigen kleine Unterschiede zwischen den Bauten und belegen keine Messgenauigkeit.

- Die Stufen 0 bis 3 heißen Grundform, Schiene und Schliff, Federstahleinsatz und Härtlingsbesatz.
  Die Zusatzmassen 0, 35, 85 und 150 g und die effektiven Kontaktbreiten 60, 55, 50 und 46 µm vor dem Formbeiwert
  sind Setzungen aus den Werkstattdaten. Beim Hammer gibt es keine Schneide und keinen Gewinn durch feineren Schliff.
- Der Einsatz zählt als Punktmasse Δm im Abstand r des Kopfschwerpunkts von der Hand. Er erhöht das
  Trägheitsmoment um Δm · r². Der Schwerpunkt folgt aus der Summe der Massenmomente geteilt durch die Gesamtmasse.
  Für die waagerechte Waffe gilt M = m · g · |x + a| mit [g = 9,81 m/s²](../content/physik.json),
  Schwerpunkt x ab Hand und a = 0 bei einhändiger Führung. Bei beidhändiger Führung ersetzt für die Ausdauerkosten
  ein Unterarmhebel die tatsächliche Lastverteilung auf beide Arme.
- Schaden, Haltungsschaden und Ausdauerbedarf sind Spielpunkte. Der Schaden folgt der relativen Antriebsarbeit und
  bei Schneiden dem relativen Kontaktdruck bei gleicher Kraft und Kontaktlänge. Die Ausdauerkosten gewichten
  Arbeit und Haltemoment. Diese Näherungen übertragen den Umbau auf die vorhandenen Kampfregeln.
- **Zielhilfe** bezeichnet die maximale Winkelgeschwindigkeit im Vorlauf, **Spitze** den Abstand von der Hand
  und **Breite** die effektive Kontaktbreite unter Last. Kopf und Griff oder Schaft sind über die Kennungen
  der Werkstattdaten angegeben.

## Klinge

| Kopf | Schaft | Stufe | Schaden | Haltungsschaden | Ausdauerbedarf | Vorlauf (s) | Erholung (s) | Reichweite (m) | Zielhilfe (rad/s) | Masse (kg) | Schwerpunkt (m) | Haltemoment (N·m) | Spitze (m) | Trägheit (kg·m²) | Breite (µm) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| gerade | einhand | 0 | 22 | 34 | 18 | 0,18 | 0,32 | 2,4 | 6 | 1,1 | 0,192 | 2,075 | 0,75 | 0,109 | 60 |
| gerade | einhand | 1 | 24,044 | 34,986 | 18,3 | 0,18 | 0,321 | 2,4 | 5,989 | 1,135 | 0,196 | 2,181 | 0,75 | 0,112 | 55 |
| gerade | einhand | 2 | 26,518 | 36,388 | 18,729 | 0,181 | 0,321 | 2,4 | 5,973 | 1,185 | 0,201 | 2,333 | 0,75 | 0,117 | 50 |
| gerade | einhand | 3 | 28,92 | 38,201 | 19,286 | 0,181 | 0,323 | 2,4 | 5,953 | 1,25 | 0,206 | 2,531 | 0,75 | 0,123 | 46 |
| gerade | knaufschwer | 0 | 22,012 | 34,282 | 17,7 | 0,18 | 0,32 | 2,4 | 5,997 | 1,3 | 0,153 | 1,957 | 0,75 | 0,11 | 60 |
| gerade | knaufschwer | 1 | 24,057 | 35,266 | 18 | 0,18 | 0,321 | 2,4 | 5,986 | 1,335 | 0,158 | 2,064 | 0,75 | 0,113 | 55 |
| gerade | knaufschwer | 2 | 26,531 | 36,667 | 18,429 | 0,181 | 0,322 | 2,4 | 5,97 | 1,385 | 0,163 | 2,216 | 0,75 | 0,118 | 50 |
| gerade | knaufschwer | 3 | 28,935 | 38,479 | 18,986 | 0,182 | 0,323 | 2,4 | 5,95 | 1,45 | 0,17 | 2,413 | 0,75 | 0,124 | 46 |
| kurz | einhand | 0 | 21,321 | 22,568 | 15,351 | 0,174 | 0,31 | 2,25 | 6,191 | 0,95 | 0,129 | 1,207 | 0,6 | 0,054 | 60 |
| kurz | einhand | 1 | 23,287 | 23,379 | 15,581 | 0,175 | 0,31 | 2,25 | 6,184 | 0,985 | 0,133 | 1,289 | 0,6 | 0,056 | 55 |
| kurz | einhand | 2 | 25,66 | 24,533 | 15,908 | 0,175 | 0,311 | 2,25 | 6,173 | 1,035 | 0,139 | 1,407 | 0,6 | 0,059 | 50 |
| kurz | einhand | 3 | 27,954 | 26,028 | 16,334 | 0,175 | 0,312 | 2,25 | 6,159 | 1,1 | 0,145 | 1,56 | 0,6 | 0,063 | 46 |
| kurz | knaufschwer | 0 | 21,333 | 22,954 | 15,052 | 0,175 | 0,31 | 2,25 | 6,188 | 1,15 | 0,097 | 1,089 | 0,6 | 0,055 | 60 |
| kurz | knaufschwer | 1 | 23,301 | 23,764 | 15,281 | 0,175 | 0,311 | 2,25 | 6,18 | 1,185 | 0,101 | 1,171 | 0,6 | 0,057 | 55 |
| kurz | knaufschwer | 2 | 25,675 | 24,917 | 15,609 | 0,175 | 0,311 | 2,25 | 6,169 | 1,235 | 0,106 | 1,289 | 0,6 | 0,06 | 50 |
| kurz | knaufschwer | 3 | 27,969 | 26,411 | 16,034 | 0,175 | 0,312 | 2,25 | 6,156 | 1,3 | 0,113 | 1,442 | 0,6 | 0,064 | 46 |
| lang | einhand | 0 | 22,946 | 45,421 | 21,07 | 0,188 | 0,334 | 2,57 | 5,753 | 1,2 | 0,259 | 3,046 | 0,92 | 0,191 | 60 |
| lang | einhand | 1 | 25,097 | 46,569 | 21,452 | 0,188 | 0,335 | 2,57 | 5,738 | 1,235 | 0,262 | 3,18 | 0,92 | 0,196 | 55 |
| lang | einhand | 2 | 27,706 | 48,198 | 21,998 | 0,189 | 0,336 | 2,57 | 5,717 | 1,285 | 0,267 | 3,371 | 0,92 | 0,204 | 50 |
| lang | einhand | 3 | 30,256 | 50,302 | 22,706 | 0,19 | 0,337 | 2,57 | 5,691 | 1,35 | 0,273 | 3,62 | 0,92 | 0,214 | 46 |
| lang | knaufschwer | 0 | 22,957 | 45,629 | 20,769 | 0,188 | 0,334 | 2,57 | 5,75 | 1,4 | 0,213 | 2,928 | 0,92 | 0,192 | 60 |
| lang | knaufschwer | 1 | 25,108 | 46,775 | 21,152 | 0,188 | 0,335 | 2,57 | 5,735 | 1,435 | 0,218 | 3,062 | 0,92 | 0,197 | 55 |
| lang | knaufschwer | 2 | 27,719 | 48,403 | 21,697 | 0,189 | 0,336 | 2,57 | 5,715 | 1,485 | 0,223 | 3,253 | 0,92 | 0,205 | 50 |
| lang | knaufschwer | 3 | 30,269 | 50,505 | 22,406 | 0,19 | 0,338 | 2,57 | 5,688 | 1,55 | 0,23 | 3,502 | 0,92 | 0,215 | 46 |
| wuchtig | einhand | 0 | 22,744 | 43,713 | 21,464 | 0,186 | 0,331 | 2,37 | 5,804 | 1,3 | 0,254 | 3,242 | 0,72 | 0,173 | 60 |
| wuchtig | einhand | 1 | 24,87 | 44,819 | 21,826 | 0,187 | 0,332 | 2,37 | 5,79 | 1,335 | 0,257 | 3,369 | 0,72 | 0,178 | 55 |
| wuchtig | einhand | 2 | 27,449 | 46,391 | 22,342 | 0,187 | 0,333 | 2,37 | 5,771 | 1,385 | 0,261 | 3,551 | 0,72 | 0,184 | 50 |
| wuchtig | einhand | 3 | 29,965 | 48,421 | 23,012 | 0,188 | 0,334 | 2,37 | 5,746 | 1,45 | 0,266 | 3,787 | 0,72 | 0,193 | 46 |
| wuchtig | knaufschwer | 0 | 22,755 | 43,935 | 21,164 | 0,186 | 0,331 | 2,37 | 5,801 | 1,5 | 0,212 | 3,124 | 0,72 | 0,174 | 60 |
| wuchtig | knaufschwer | 1 | 24,882 | 45,04 | 21,526 | 0,187 | 0,332 | 2,37 | 5,787 | 1,535 | 0,216 | 3,252 | 0,72 | 0,179 | 55 |
| wuchtig | knaufschwer | 2 | 27,462 | 46,611 | 22,042 | 0,187 | 0,333 | 2,37 | 5,768 | 1,585 | 0,221 | 3,433 | 0,72 | 0,185 | 50 |
| wuchtig | knaufschwer | 3 | 29,978 | 48,639 | 22,712 | 0,188 | 0,334 | 2,37 | 5,743 | 1,65 | 0,227 | 3,669 | 0,72 | 0,194 | 46 |

## Axt

| Kopf | Schaft | Stufe | Schaden | Haltungsschaden | Ausdauerbedarf | Vorlauf (s) | Erholung (s) | Reichweite (m) | Zielhilfe (rad/s) | Masse (kg) | Schwerpunkt (m) | Haltemoment (N·m) | Spitze (m) | Trägheit (kg·m²) | Breite (µm) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| spaltkopf | mittel | 0 | 36 | 52 | 30 | 0,3 | 0,55 | 2,9 | 3 | 2,1 | 0,527 | 17,03 | 0,73 | 0,684 | 60 |
| spaltkopf | mittel | 1 | 39,436 | 52,905 | 30,259 | 0,301 | 0,552 | 2,9 | 2,988 | 2,135 | 0,529 | 17,356 | 0,73 | 0,699 | 55 |
| spaltkopf | mittel | 2 | 43,632 | 54,188 | 30,629 | 0,303 | 0,556 | 2,9 | 2,97 | 2,185 | 0,531 | 17,822 | 0,73 | 0,72 | 50 |
| spaltkopf | mittel | 3 | 47,78 | 55,839 | 31,107 | 0,305 | 0,56 | 2,9 | 2,948 | 2,25 | 0,535 | 18,428 | 0,73 | 0,747 | 46 |
| spaltkopf | lang | 0 | 39,972 | 60,826 | 34,378 | 0,333 | 0,611 | 3,07 | 2,702 | 2,27 | 0,64 | 20,93 | 0,9 | 1,121 | 60 |
| spaltkopf | lang | 1 | 43,816 | 61,806 | 34,693 | 0,335 | 0,614 | 3,07 | 2,689 | 2,305 | 0,643 | 21,314 | 0,9 | 1,144 | 55 |
| spaltkopf | lang | 2 | 48,524 | 63,194 | 35,142 | 0,337 | 0,618 | 3,07 | 2,671 | 2,355 | 0,646 | 21,864 | 0,9 | 1,178 | 50 |
| spaltkopf | lang | 3 | 53,197 | 64,979 | 35,723 | 0,34 | 0,623 | 3,07 | 2,648 | 2,42 | 0,651 | 22,578 | 0,9 | 1,222 | 46 |
| bartaxt | mittel | 0 | 35,284 | 37,132 | 25,937 | 0,28 | 0,513 | 2,93 | 3,214 | 1,55 | 0,488 | 11,988 | 0,76 | 0,463 | 57,143 |
| bartaxt | mittel | 1 | 38,693 | 38,154 | 26,214 | 0,281 | 0,516 | 2,93 | 3,197 | 1,585 | 0,492 | 12,317 | 0,76 | 0,478 | 52,381 |
| bartaxt | mittel | 2 | 42,876 | 39,6 | 26,608 | 0,284 | 0,52 | 2,93 | 3,174 | 1,635 | 0,497 | 12,788 | 0,76 | 0,5 | 47,619 |
| bartaxt | mittel | 3 | 47,04 | 41,456 | 27,117 | 0,286 | 0,525 | 2,93 | 3,144 | 1,7 | 0,504 | 13,4 | 0,76 | 0,528 | 43,81 |
| bartaxt | lang | 0 | 38,644 | 44,556 | 29,38 | 0,307 | 0,562 | 3,1 | 2,934 | 1,72 | 0,587 | 14,97 | 0,93 | 0,765 | 57,143 |
| bartaxt | lang | 1 | 42,423 | 45,672 | 29,721 | 0,309 | 0,566 | 3,1 | 2,916 | 1,755 | 0,592 | 15,358 | 0,93 | 0,789 | 52,381 |
| bartaxt | lang | 2 | 47,077 | 47,248 | 30,204 | 0,311 | 0,571 | 3,1 | 2,891 | 1,805 | 0,599 | 15,912 | 0,93 | 0,824 | 47,619 |
| bartaxt | lang | 3 | 51,742 | 49,267 | 30,828 | 0,315 | 0,577 | 3,1 | 2,859 | 1,87 | 0,607 | 16,633 | 0,93 | 0,868 | 43,81 |
| hammerkopf | mittel | 0 | 31,31 | 57,087 | 31,472 | 0,307 | 0,563 | 2,88 | 2,932 | 2,3 | 0,537 | 18,894 | 0,71 | 0,768 | stumpf |
| hammerkopf | mittel | 1 | 31,431 | 57,961 | 31,728 | 0,308 | 0,565 | 2,88 | 2,921 | 2,335 | 0,539 | 19,22 | 0,71 | 0,783 | stumpf |
| hammerkopf | mittel | 2 | 31,603 | 59,201 | 32,092 | 0,31 | 0,568 | 2,88 | 2,905 | 2,385 | 0,541 | 19,686 | 0,71 | 0,804 | stumpf |
| hammerkopf | mittel | 3 | 31,823 | 60,799 | 32,563 | 0,312 | 0,572 | 2,88 | 2,885 | 2,45 | 0,544 | 20,292 | 0,71 | 0,832 | stumpf |
| hammerkopf | lang | 0 | 34,89 | 66,332 | 36,166 | 0,342 | 0,627 | 3,05 | 2,631 | 2,47 | 0,654 | 23,127 | 0,88 | 1,255 | stumpf |
| hammerkopf | lang | 1 | 35,045 | 67,276 | 36,476 | 0,344 | 0,63 | 3,05 | 2,619 | 2,505 | 0,657 | 23,512 | 0,88 | 1,279 | stumpf |
| hammerkopf | lang | 2 | 35,265 | 68,616 | 36,917 | 0,346 | 0,634 | 3,05 | 2,603 | 2,555 | 0,66 | 24,061 | 0,88 | 1,312 | stumpf |
| hammerkopf | lang | 3 | 35,546 | 70,34 | 37,487 | 0,348 | 0,639 | 3,05 | 2,583 | 2,62 | 0,664 | 24,775 | 0,88 | 1,356 | stumpf |
| breitbeil | mittel | 0 | 39,522 | 62,041 | 32,926 | 0,314 | 0,575 | 2,91 | 2,869 | 2,5 | 0,546 | 20,758 | 0,74 | 0,853 | 57,143 |
| breitbeil | mittel | 1 | 43,271 | 62,888 | 33,179 | 0,315 | 0,577 | 2,91 | 2,859 | 2,535 | 0,548 | 21,084 | 0,74 | 0,868 | 52,381 |
| breitbeil | mittel | 2 | 47,842 | 64,09 | 33,538 | 0,316 | 0,58 | 2,91 | 2,844 | 2,585 | 0,55 | 21,55 | 0,74 | 0,889 | 47,619 |
| breitbeil | mittel | 3 | 52,342 | 65,64 | 34,003 | 0,318 | 0,584 | 2,91 | 2,826 | 2,65 | 0,552 | 22,156 | 0,74 | 0,917 | 43,81 |
| breitbeil | lang | 0 | 44,176 | 71,67 | 37,926 | 0,351 | 0,643 | 3,08 | 2,567 | 2,67 | 0,667 | 25,325 | 0,91 | 1,39 | 57,143 |
| breitbeil | lang | 1 | 48,392 | 72,584 | 38,23 | 0,352 | 0,645 | 3,08 | 2,556 | 2,705 | 0,669 | 25,709 | 0,91 | 1,413 | 52,381 |
| breitbeil | lang | 2 | 53,541 | 73,88 | 38,664 | 0,354 | 0,649 | 3,08 | 2,542 | 2,755 | 0,672 | 26,258 | 0,91 | 1,447 | 47,619 |
| breitbeil | lang | 3 | 58,629 | 75,55 | 39,226 | 0,357 | 0,654 | 3,08 | 2,523 | 2,82 | 0,675 | 26,973 | 0,91 | 1,491 | 43,81 |

## Speer

| Kopf | Schaft | Stufe | Schaden | Haltungsschaden | Ausdauerbedarf | Vorlauf (s) | Erholung (s) | Reichweite (m) | Zielhilfe (rad/s) | Masse (kg) | Schwerpunkt (m) | Haltemoment (N·m) | Spitze (m) | Trägheit (kg·m²) | Breite (µm) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| saufeder | kurz | 0 | 19,822 | 17,609 | 14,922 | 0,258 | 0,402 | 2,832 | 4,48 | 1,37 | 0,661 | 12,922 | 1,372 | 1,055 | 60 |
| saufeder | kurz | 1 | 21,658 | 18,03 | 15,091 | 0,258 | 0,406 | 2,832 | 4,433 | 1,405 | 0,675 | 13,434 | 1,372 | 1,105 | 55 |
| saufeder | kurz | 2 | 23,878 | 18,63 | 15,333 | 0,259 | 0,412 | 2,832 | 4,37 | 1,455 | 0,692 | 14,166 | 1,372 | 1,176 | 50 |
| saufeder | kurz | 3 | 26,029 | 19,406 | 15,646 | 0,259 | 0,419 | 2,832 | 4,292 | 1,52 | 0,714 | 15,118 | 1,372 | 1,269 | 46 |
| saufeder | mittel | 0 | 20 | 20 | 16 | 0,26 | 0,45 | 3,1 | 4 | 1,57 | 0,754 | 16,23 | 1,64 | 1,685 | 60 |
| saufeder | mittel | 1 | 21,852 | 20,414 | 16,196 | 0,26 | 0,455 | 3,1 | 3,955 | 1,605 | 0,769 | 16,834 | 1,64 | 1,76 | 55 |
| saufeder | mittel | 2 | 24,089 | 21,004 | 16,476 | 0,261 | 0,462 | 3,1 | 3,895 | 1,655 | 0,79 | 17,697 | 1,64 | 1,866 | 50 |
| saufeder | mittel | 3 | 26,258 | 21,768 | 16,839 | 0,262 | 0,471 | 3,1 | 3,822 | 1,72 | 0,815 | 18,82 | 1,64 | 2,005 | 46 |
| saufeder | lang | 0 | 20,175 | 22,353 | 17,155 | 0,262 | 0,5 | 3,368 | 3,597 | 1,77 | 0,841 | 19,804 | 1,908 | 2,506 | 60 |
| saufeder | lang | 1 | 22,042 | 22,761 | 17,378 | 0,263 | 0,506 | 3,368 | 3,556 | 1,805 | 0,858 | 20,5 | 1,908 | 2,61 | 55 |
| saufeder | lang | 2 | 24,297 | 23,341 | 17,696 | 0,263 | 0,514 | 3,368 | 3,501 | 1,855 | 0,881 | 21,495 | 1,908 | 2,759 | 50 |
| saufeder | lang | 3 | 26,483 | 24,093 | 18,11 | 0,264 | 0,524 | 3,368 | 3,434 | 1,92 | 0,91 | 22,788 | 1,908 | 2,953 | 46 |
| nadel | kurz | 0 | 17,96 | 13,573 | 13,311 | 0,254 | 0,355 | 2,782 | 5,072 | 1,04 | 0,488 | 8,043 | 1,322 | 0,572 | 65,217 |
| nadel | kurz | 1 | 19,625 | 14,006 | 13,479 | 0,254 | 0,36 | 2,782 | 4,999 | 1,075 | 0,511 | 8,548 | 1,322 | 0,62 | 59,783 |
| nadel | kurz | 2 | 21,639 | 14,624 | 13,718 | 0,255 | 0,367 | 2,782 | 4,9 | 1,125 | 0,54 | 9,27 | 1,322 | 0,688 | 54,348 |
| nadel | kurz | 3 | 23,592 | 15,422 | 14,029 | 0,256 | 0,376 | 2,782 | 4,783 | 1,19 | 0,575 | 10,209 | 1,322 | 0,778 | 50 |
| nadel | mittel | 0 | 18,129 | 16,033 | 14,135 | 0,256 | 0,394 | 3,05 | 4,571 | 1,24 | 0,562 | 10,483 | 1,59 | 0,964 | 65,217 |
| nadel | mittel | 1 | 19,809 | 16,459 | 14,33 | 0,257 | 0,4 | 3,05 | 4,498 | 1,275 | 0,586 | 11,08 | 1,59 | 1,037 | 59,783 |
| nadel | mittel | 2 | 21,839 | 17,065 | 14,607 | 0,257 | 0,409 | 3,05 | 4,401 | 1,325 | 0,618 | 11,934 | 1,59 | 1,14 | 54,348 |
| nadel | mittel | 3 | 23,808 | 17,85 | 14,968 | 0,258 | 0,42 | 3,05 | 4,287 | 1,39 | 0,657 | 13,043 | 1,59 | 1,275 | 50 |
| nadel | lang | 0 | 18,294 | 18,45 | 15,036 | 0,259 | 0,437 | 3,318 | 4,12 | 1,44 | 0,634 | 13,19 | 1,858 | 1,5 | 65,217 |
| nadel | lang | 1 | 19,988 | 18,869 | 15,258 | 0,259 | 0,444 | 3,318 | 4,052 | 1,475 | 0,659 | 13,879 | 1,858 | 1,602 | 59,783 |
| nadel | lang | 2 | 22,036 | 19,465 | 15,574 | 0,259 | 0,454 | 3,318 | 3,962 | 1,525 | 0,694 | 14,864 | 1,858 | 1,748 | 54,348 |
| nadel | lang | 3 | 24,021 | 20,237 | 15,985 | 0,26 | 0,467 | 3,318 | 3,857 | 1,59 | 0,735 | 16,145 | 1,858 | 1,937 | 50 |
| breitblatt | kurz | 0 | 21,476 | 18,45 | 15,298 | 0,259 | 0,413 | 2,882 | 4,359 | 1,44 | 0,696 | 14,074 | 1,422 | 1,188 | 55,556 |
| breitblatt | kurz | 1 | 23,465 | 18,869 | 15,469 | 0,259 | 0,417 | 2,882 | 4,316 | 1,475 | 0,709 | 14,593 | 1,422 | 1,24 | 50,926 |
| breitblatt | kurz | 2 | 25,869 | 19,465 | 15,713 | 0,259 | 0,423 | 2,882 | 4,257 | 1,525 | 0,725 | 15,335 | 1,422 | 1,313 | 46,296 |
| breitblatt | kurz | 3 | 28,199 | 20,237 | 16,03 | 0,26 | 0,43 | 2,882 | 4,184 | 1,59 | 0,745 | 16,299 | 1,422 | 1,409 | 42,593 |
| breitblatt | mittel | 0 | 21,666 | 20,828 | 16,43 | 0,261 | 0,463 | 3,15 | 3,891 | 1,64 | 0,792 | 17,566 | 1,69 | 1,875 | 55,556 |
| breitblatt | mittel | 1 | 23,672 | 21,24 | 16,627 | 0,261 | 0,468 | 3,15 | 3,85 | 1,675 | 0,806 | 18,177 | 1,69 | 1,952 | 50,926 |
| breitblatt | mittel | 2 | 26,096 | 21,827 | 16,91 | 0,262 | 0,474 | 3,15 | 3,794 | 1,725 | 0,826 | 19,05 | 1,69 | 2,061 | 46,296 |
| breitblatt | mittel | 3 | 28,444 | 22,586 | 17,277 | 0,262 | 0,483 | 3,15 | 3,726 | 1,79 | 0,849 | 20,185 | 1,69 | 2,203 | 42,593 |
| breitblatt | lang | 0 | 21,854 | 23,167 | 17,638 | 0,263 | 0,514 | 3,418 | 3,5 | 1,84 | 0,881 | 21,324 | 1,958 | 2,762 | 55,556 |
| breitblatt | lang | 1 | 23,876 | 23,573 | 17,863 | 0,263 | 0,52 | 3,418 | 3,462 | 1,875 | 0,898 | 22,027 | 1,958 | 2,869 | 50,926 |
| breitblatt | lang | 2 | 26,319 | 24,151 | 18,184 | 0,264 | 0,528 | 3,418 | 3,412 | 1,925 | 0,92 | 23,032 | 1,958 | 3,022 | 46,296 |
| breitblatt | lang | 3 | 28,686 | 24,898 | 18,601 | 0,265 | 0,537 | 3,418 | 3,35 | 1,99 | 0,947 | 24,338 | 1,958 | 3,22 | 42,593 |
