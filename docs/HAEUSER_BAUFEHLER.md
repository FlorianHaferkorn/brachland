---
last-reviewed: 2026-12-23
shelf-life-days: 60
---
# Häuser und Wasser mit Baufehlern (D893, A-62)

Gemessen am 23.12.2026 am Spielstand (`npm run geometrie -- <region>`), Stand 5cf18d3. Nummer = Stelle in `welt.gebaeude`,
Lage in Spielmetern. „Ohne Verfall“ ist dasselbe Haus mit `weltverfall=0`: Ist es auch dort offen, liegt es nicht am Verfall.
Verfallene Häuser stehen hier nicht. Alle auffälligen Häuser samt Verfall schreibt `npm run geometrie -- oental --liste datei.json`.

Wer einen Fehler behebt, trägt ihn mit `npm run geometrie -- <region> --bestand` aus.

## Œntal

Offen über 2 %: 327 Häuser, davon 310 nur durch Verfall.

### Loch auch ohne Verfall (17)

| Haus | Art | Lage | offen im Spiel | offen ohne Verfall |
|---|---|---|---|---|
| 35 | yes | 1511, 956 | kein Dach über dem Auge | 2,5 % |
| 278 | detached | 1526, 812 | kein Dach über dem Auge | 2,9 % |
| 1644 | yes | 1125, -1652 | kein Dach über dem Auge | 2,5 % |
| 1809 | yes | -650, -1562 | kein Dach über dem Auge | 2,1 % |
| 1851 | yes | 364, -513 | 7,5 % | 3,3 % |
| 36 | yes | 1493, 917 | 7,1 % | 3,3 % |
| 1555 | garage | 1126, -921 | 5,4 % | 2,9 % |
| 106 | yes | -345, -854 | 5,0 % | 3,3 % |
| 261 | detached | 1456, 851 | 4,2 % | 4,2 % |
| 1091 | garage | 1545, -706 | 3,3 % | 2,1 % |
| 413 | yes | 1307, 429 | 2,9 % | 2,9 % |
| 899 | yes | -31, 914 | 2,9 % | 2,9 % |
| 238 | yes | 1827, -24 | 2,5 % | 2,5 % |
| 734 | yes | 913, 295 | 2,5 % | 2,5 % |
| 508 | yes | 1378, 421 | 2,1 % | 2,1 % |
| 981 | yes | 1739, -453 | 2,1 % | 2,1 % |
| 1314 | yes | 1862, -644 | 2,1 % | 2,1 % |

### Umgedrehte Flächen (13)

1069 (yes, 1615/-748, 1 Kanten), 987 (yes, 1671/-514, 4 Kanten), 1523 (yes, 1881/-1404, 8 Kanten), 390 (yes, 646/-426, 4 Kanten), 1290 (house, 1936/-771, 4 Kanten), 1791 (yes, 1175/413, 4 Kanten), 102 (church, -284/-1784, 6 Kanten), 359 (yes, 918/-679, 1 Kanten), 506 (yes, 1368/390, 8 Kanten), 512 (yes, 1403/464, 1 Kanten), 954 (yes, 1512/-436, 4 Kanten), 1223 (yes, 1532/-949, 1 Kanten), 1293 (apartments, 1858/-833, 4 Kanten).

### Sockel mehr als 0,3 m neben dem Boden

Haus 444: 0.38 m.

### Wasser mehr als 0,2 m über seinem Spiegel (26 Stellen)

Die zehn höchsten, Lage auf 40 m genau: 680/1200 (0.51 m), 600/1480 (0.36 m), 1480/880 (0.36 m), 1800/-480 (0.36 m), 1040/880 (0.35 m), 1960/960 (0.35 m), -1640/960 (0.34 m), -1680/680 (0.31 m), 1040/-80 (0.30 m), 1600/-320 (0.28 m). Ob das gewollte Strömung oder ein Fehler ist, ist nicht geklärt.

## Fahlmoos

Offen über 2 %: 98 Häuser, davon 90 nur durch Verfall.

### Loch auch ohne Verfall (8)

| Haus | Art | Lage | offen im Spiel | offen ohne Verfall |
|---|---|---|---|---|
| 112 | yes | 1252, -961 | kein Dach über dem Auge | 2,5 % |
| 298 | yes | 1927, -170 | kein Dach über dem Auge | 2,1 % |
| 81 | yes | -1293, 1505 | 7,1 % | 4,2 % |
| 521 | shed | -1911, 203 | 4,6 % | 2,5 % |
| 341 | yes | -1930, 1214 | 4,2 % | 4,2 % |
| 425 | yes | 1091, 1717 | 2,9 % | 2,9 % |
| 164 | yes | 1549, -245 | 2,1 % | 2,1 % |
| 365 | yes | -1908, 1270 | 2,1 % | 2,1 % |

### Umgedrehte Flächen (2)

453 (cabin, 90/-1081, 4 Kanten), 228 (yes, 1803/-579, 4 Kanten).

### Wasser mehr als 0,2 m über seinem Spiegel (51 Stellen)

Die zehn höchsten, Lage auf 40 m genau: -440/-320 (0.40 m), 1400/1720 (0.35 m), 1880/1560 (0.34 m), 40/-1080 (0.32 m), -120/-1360 (0.32 m), -480/0 (0.31 m), 1080/480 (0.30 m), -280/-1760 (0.28 m), 1680/1440 (0.28 m), 1800/1520 (0.28 m). Ob das gewollte Strömung oder ein Fehler ist, ist nicht geklärt.
