# BRACHLAND spielen

## Arbeitsstand vom 20. Dezember 2026

Der Desktop-Browser ist das Zielgerät. Der lokale Teststand D712 startet über `.cache/koordination/spieltest-2012/BRACHLAND.command` auf Port 4195. Jeder Port hat einen eigenen Browserspeicher. Ein auf 4189 vorhandener Spielstand bleibt dort. Der ältere Nachtbuild vom 17. Dezember enthält die freie Kampfsteuerung noch nicht. Das Terminalfenster während des Spielens geöffnet lassen.

Für einen eigenen Build mit installierten Abhängigkeiten `npm run build` ausführen und danach `./node_modules/.bin/vite preview --host 127.0.0.1 --port 4189 --strictPort --open`. Immer nur einen Server auf diesem Port starten.

### Einstieg

1. Figur wählen und am Talweg dem Fahrweg an den Höfen vorbei folgen. An der Halle über die Furt zur Magd. Abends ist sie beim Wirtshaus gegenüber der Saalzufahrt.
2. Am Pfahl mit dem Querholz auf der Terrasse beim Saal rasten. Bei den Bewohnern Aufträge annehmen und nach dem Fund zur Abgabe zurückkehren. Die Karte im Menü zeigt den jeweils nächsten Weg.
3. Am Westufer südwärts zum Stauwehr. Wer den Flussvater direkt reinigen will, braucht die drei Reinkulturen von der Magd, dem Wart und dem Wirt. Für den Kampf über „Stellen“ lässt sich vor Ort ein Team vorbereiten. Nach einem Sieg bleibt die spätere Reinigung möglich.
4. Zum Saal zurückkehren und rasten, damit sich der Wasserstand ändert. Bei einem Speicherfehler auf die Meldung achten und die Rast wiederholen. Zum nächsten Auftrag am Werkstor weitergehen.
5. Über die Kirche am Nordhang zum Nordrand. „Hinüber ins Fahlmoos“ wählen und die Reise bestätigen. Im Moor über die Straße auf den Wirtschaftsweg nach Norden. An der Gabel den nördlichen Ast zum Torfstadel nehmen.
6. Bei Hinterauer mit „Die Karte hinter Glas“ beginnen. Für die Eiprobe zwei befallene Myzelmolche mit der Marke reinigen und am Leben lassen. Bei leerer Marke rasten. Die Karte hilft bei knappem Bestand. Sind alle Quellen verloren, kann die Eiprobe unerreichbar sein.
7. Am Gelege die Brutmutter stellen. Für den Torfkern zu Hinterauer zurückkehren, am Gelege die Reinkulturen einsetzen und bei Hinterauer berichten. Der Rückweg ins Œntal führt über den Südrand.

### Standardbelegung

| Aktion | Eingabe |
| --- | --- |
| Gehen, rennen, springen | W A S D, Umschalt, Leertaste |
| Kamera drehen und neigen | In der rechten Bildhälfte ziehen oder Q und E, T und G |
| Kamera hinter der Figur zentrieren | L oder rechter Stickklick, im Kampf zugleich Ziel erfassen oder lösen |
| Ansprechen, im Kampf reinigen | F |
| Menü mit Karte öffnen, zurück | Esc |
| Leichter und schwerer Angriff | J und I |
| Blocken, ausweichen | U oder rechte Maustaste, K |
| Ziel erfassen, Ziel wechseln | L, dann Q oder E |
| Klinge, Axt, Speer | 1, 2, 3 |

Angriff, Deckung und Rolle funktionieren auch ohne Gegner auf festem Boden. Dieselbe Waffentaste steckt die Waffe wieder weg. Im Menü, beim Schwimmen und beim Reiten bleiben freie Angriffe gesperrt. Auf ebenem Boden verbraucht Sprint keine Ausdauer. Leben gehört zum jeweiligen Echtzeitzustand. Die KP der Mannschaft und der Kräutersud im Rundenkampf sind davon getrennt.

### Optionaler Kampftipp

<details>
<summary>Die Brutmutter mit der Mannschaft vom Wehr besiegen</summary>

Erprobte Ausgangslage nach der Rast in dieser Reihenfolge

| Kämpfer | Stufe | KP |
| --- | ---: | ---: |
| Grathorn | 3 | 135 |
| Witterfuchs | 26 | 154 |
| Dickichtbrecher | 20 | 200 |

Zuerst auf Dickichtbrecher wechseln, danach auf Witterfuchs. Viermal Sensorsprung einsetzen. Zurück auf Grathorn wechseln und zweimal Plattenstoß wählen. Nach den automatischen Wechseln mit Sensorsprung und Dickichtsturm abschließen. Für andere Stufen, Reihenfolgen oder verletzte Teams kann der Kampf anders verlaufen.

</details>

Die Tests und die Grenzen der einzelnen Spielläufe stehen im [Messprotokoll](MESSLAUF.md). Die beiden spielbaren Regionen enthalten provisorische Darstellungen. Weitere Kapitel sind in Arbeit.

---

## Archiv vom 16. August 2026

Die folgenden Angaben dokumentieren ausschließlich den damaligen Prototyp. Für den aktuellen Einstieg gilt die Anleitung oben.

### Erste Startprobe

Ziel dieses Schritts: **selbst hinschauen.** Alle bisherigen Bilder stammen aus einem
selbstgebauten Software-Renderer und sind ein schlechter Stellvertreter für das, was
three.js auf echter Hardware zeigt.

## Einmalig

```bash
npm install --legacy-peer-deps
```

(`--legacy-peer-deps`, weil `@vitejs/plugin-react` v6 Vite 8 verlangt, wir aber
bei Vite 5 bleiben.)

## Starten

```bash
npm run dev
```

Vite läuft mit `host: true`, gibt also eine Netzwerk-Adresse aus. **Diese Adresse auf
dem Handy im selben WLAN öffnen** — das ist der eigentliche Test, nicht der Laptop.

Die Weltdaten für das Œntal liegen bereits unter `public/world/oental.json` (1,1 MB).
Neu erzeugen ginge mit `npm run world oental 96`, dauert wegen der Höhendaten-API
etwa 2 Minuten.

## Was funktioniert

- Terrain aus OSM + EU-DEM mit LOD-Kacheln und prozeduralem Mikrorelief
- Wege, Gewässer, Gebäude mit Dächern
- ~30.000 Props als Instanzen mit Entfernungs-Culling
- Drei Stimmungen umschaltbar (Knöpfe oben links)
- Third-Person-Kamera im 1:1-Maßstab

## Was noch nicht

- **Keine Spielerfigur, keine Bewegung.** Die Kamera steht am Ursprung.
- **Props sind Primitive** — Kegel, Ikosaeder, Zylinder. Keine echten Modelle.
- **Keine Texturen**, nur Vertex-Farben.
- **Keine Kreaturen in der Welt.** Kampf-Engine und Kampf-UI existieren, sind aber
  noch nicht mit der Szene verbunden.

## Prüfen

```bash
npm run typecheck   # TypeScript über alles
npm run test        # 16 Tests der Kampf-Engine
npm run validate    # Inhalte gegen Schema + Matrix-Selbsttest
npm run quality     # Qualitätstor (Blocker verhindern den Merge)
npm run lod         # LOD-Budget je Standort
npm run masstab     # Größenverhältnisse Spieler/Kreatur/Umgebung
```

## Build-Kennzahlen

```
dist/assets/index.js   968 kB  (269 kB gzip)
Service-Worker-Cache   1,98 MB inkl. Weltdaten
```

Beide gemessen, nicht geschätzt. Das Paket bleibt weit unter dem 60-MB-Budget aus
QUALITY.md — auch mit 200 Kreaturen (~16 MB) bleibt Luft.

---

## Assets: Stand

**Props: erledigt.** 23 Modelle aus dem **Kenney Nature Kit 2.1 (CC0)** liegen unter
`public/props/`, reduziert und auf reale Meter normiert:

```
23 Modelle · 2.778 Dreiecke gesamt · 130 KB
Varianten je Art: 4 (Totholz 3) — ein Baummodell 25.000-mal geklont fällt als Muster auf
Skalierung: Kenney modelliert in Blockeinheiten (Baum = 2), im Spiel ist eine Fichte 22 m
```

Build danach: **2.180 KB Precache** statt 1.977 — 200 KB für den kompletten Ersatz
aller Platzhalter-Primitive.

**Kreaturen: offen.** Der eigentliche Engpass. Nächste Schritte in dieser Reihenfolge:
1. Stil-Referenz festzurren (ein gutes 2D-Bild definiert den Look für alle 200)
2. Eine Kreatur komplett durch die Kette: generieren → `reduce.mjs` → `autorig.py` → Szene
3. Erst danach Stapelproduktion
