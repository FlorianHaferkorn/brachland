---
last-reviewed: 2026-12-22
shelf-life-days: 30
---
# Übergabe des Cloud-Strangs (Branch `claude/cloud-spiel`)

Neuestes Paket oben. Basis ist `leitung/gemeinsam`, zusammengeführt wird am Mac. Die Cloud hat keine Grafikkarte:
Bildrate, Aussehen, Bewegung und Spielgefühl gelten hier immer als **nicht geprüft**. Entscheidungen und offene
Punkte stehen im Ledger ([_INDEX](_INDEX.md), D880–D919, A ab A-80, G ab G-200), nicht hier.

## Paket 1 — Prüflauf schneller (D880, 22.12.2026)

**Commit:** Betreff „D880: Prüflauf schneller“, Basis ae44774a.

**Was sich ändert**
- `make check` führt Tests und Tore in einer gemeinsamen Warteschlange aus, die längsten zuerst, höchstens vier
  Plätze. `PRUEFPLAETZE=2 make check` belegt höchstens zwei.
- Tests auf derselben gebauten Welt (Moor, Tal) teilen sich einen Prozess und damit den Aufbau.
- Das Geometrie-Tor baut jedes Haus einmal statt zweimal und rechnet seine Strahlen selbst.
- Neun Testdateien liefen doppelt, sie laufen jetzt einmal. Sechs vorhandene liefen nie, sie sind jetzt in der Kette.

**Geprüft** (Container, 4 Kerne, 22.12.2026)

| | vorher | nachher |
|---|---|---|
| `make check` | rund 193 s | 121 s |
| Testdateien in der Kette | 220 | 227 |
| Testbefehle | 211 von 211 | 206 von 206 |
| Tore | 5 von 5 | 5 von 5 |

- Keine der 220 Testdateien fehlt (Mengenvergleich der alten und neuen Kette).
- Einzelprüfungen gleich: Moor 33, Tal 16, Kampfbot 348, Hofboden 118.
- Kampfbot: 2.808 Kämpfe vor und nach dem Umbau mit gleichem Hash.
- Geometrie-Tor: Bericht zeilengleich; `--raycaster` rechnet jeden Strahl mit three.js nach und fand keine Abweichung.
- Der Läufer hat einen eigenen Test: roter Test, rotes Tor, Hänger, Absturz und doppelter Befehl ergeben Rot.

**Nicht geprüft:** Laufzeit und Speicher auf dem M1.

**Berührte fremde Dateien:** keine in `src/`. `tools/kampfbot.ts`, `tools/geometrie.ts`, `tools/testlauf.py`,
`tools/mess/moorweg-probe.ts`, `tools/mess/oental-antritt-probe.ts`, `tests/kampfbot.test.ts`,
`tests/hofbodenintegration.test.ts`, `package.json` und `Makefile` können mit Mac-Strängen kollidieren. Bei einem
Konflikt in `scripts.test` gilt: neue Testbefehle übernehmen, doppelte weglassen (der Läufer meldet gleiche Befehle).

**Am M1 zu prüfen**
1. `time make check` auf dem alten Stand, dann zweimal auf diesem (der erste Lauf legt die Zeiten an).
2. Läuft daneben das Spiel oder ein Render: `PRUEFPLAETZE=2 make check`.
3. `python3 tools/testlauf.py --zeiten` nennt die 15 teuersten Befehle mit CPU-Zeit und Speicher.

**Bewusst nicht gemacht:** CI bleibt bei der einfachen Kette, damit ein zweiter Weg dieselben Tests ausführt.
