---
last-reviewed: 2026-11-22
shelf-life-days: 180
owns: *.json
---
# content/fragmente — Fundstücke (_INDEX)

> Die Story-Bibel legt „Fragmente statt Cutscenes" fest. Hier liegt die Umsetzung:
> Die Geschichte steht an Orten, nicht in Dialogen. Wer sucht, findet sie; wer nicht
> sucht, geht daran vorbei. Genau das ist gewollt.

## „Lies-wenn"-Routing

| Deine Aufgabe ist … | Lies |
|---|---|
| Ein Fundstück anlegen | eine bestehende `.json` → `../../src/data/schema.ts` (`Fragment`) |
| Den Ton treffen | `../../docs/design/BRACHLAND_Story-Bibel_v2.md` (Ton: v1 §8) |
| Verstehen, wie die Story aufgebaut ist | `../../docs/design/BRACHLAND_Story-Struktur_v1.md` |
| Sehen, wie ein Fund im Spiel wirkt | `../../src/scenes/RegionsSzene.tsx` (`Fundstellen`) |

## Was dort liegt (D915)

`fund` nennt Gegenstand und Menge, die man nach dem Lesen mitnimmt (`?funde=1`, `../../src/spiel/funde.ts`). Die Summen je Sorte
stehen in `../oekonomie.json` (`regionen.oental.einmalig`), `npm run validate` hält beides gegeneinander.

## Wo sie liegen

Alle Orte kommen aus den OSM-Daten der Region — Ruinen, Bunker-Silos, Steinbrüche,
Felsgrate. Die Welt liefert die Orte umsonst; sie mussten nur belegt werden.

| Datei | Fundstelle | lat, lon | Titel |
|---|---|---|---|
| `altes-gehoeft.json` | hof | 47.72695, 12.10626 | **Altes Gehöft** |
| `bruchkante.json` | steinbruch | 47.72790, 12.10688 | **An der Bruchkante** |
| `bruchsohle.json` | steinbruch | 47.72960, 12.10727 | **Auf der Bruchsohle** |
| `felsband.json` | grat | 47.72874, 12.07103 | **Unter dem Felsband** |
| `grat-hoch.json` | grat | 47.73297, 12.06503 | **Über der Waldgrenze** |
| `grat-nord.json` | grat | 47.73377, 12.07900 | **Nordgrat** |
| `grat-ost.json` | grat | 47.73261, 12.10288 | **Ostwand** |
| `kalkbruch.json` | steinbruch | 47.72712, 12.10734 | **Im Kalkbruch** |
| `silo-drei.json` | bunker | 47.73816, 12.09540 | **Silo drei** |
| `silo-hof.json` | bunker | 47.73032, 12.08282 | **Am Hofsilo** |
| `gespraeche/flussvater-protokoll.json` | Gespräch | am Regentenort | **Protokoll des Flussvaters** nach der Heilung, ohne automatischen Fund. |
| `stauwehr.json` | bach | 47.72518, 12.09582 | **Am Stauwehr** |
| `absetzbecken.json` | **weiher** | 47.74678, 12.08377 | **Auf dem Grund** — liegt auf der Sohle des größten Weihers (62 × 71 m, 2,40 m tief), rund 30 m vom Ufer. Der Auslöser misst waagerecht 9 m; erreichbar ist das nur schwimmend. Das erste Fundstück, das eine Fähigkeit voraussetzt |
| `diensthuette-hochrunst.json` | **hof** | 47.79671, 12.05471 | **Dienstvorschrift, dritte Fassung** — Fahlmoos (D248), an der realen Diensthütte Hochrunstfilze (1910). Die Brutanlage hinter der Brutmutter; Ziel von `die-karte-hinter-glas` |
| `schoepfwerk.json` | bach | 47.789246, 12.060987 | **Pumpentagebuch, letzte Seite** — Fahlmoos (D800). Pumpentagebuch vom Schöpfwerk; Ziel von `der-graben-zieht-nicht` |
| `leere-schalen.json` | bach | 47.793827, 12.047885 | **Elf Schalen, nach Größe gelegt** — Fahlmoos (D800). Elf Schalen auf dem Brett der Eizählerin; Ziel von `was-schon-geschluepft-ist` |
| `brutkasten-zwei.json` | bunker | 47.775052, 12.039595 | **Anlage zwei, Abnahmeprotokoll** — Fahlmoos (D800). Abnahmeprotokoll der zweiten Brutanlage; Ziel von `die-zweite-anlage` |
| `stechuhr.json` | bunker | 47.795631, 12.123247 | **Stechuhr, Tor 1** — **Aschefeld** (D886, hinter `?aschefeld=1`) |
| `kesselbuch.json` | bunker | 47.79927, 12.119225 | **Kesselbuch, Kessel 2** — **Aschefeld** (D886, hinter `?aschefeld=1`) |
| `dachsbau.json` | steinbruch | 47.797405, 12.122335 | **Röhre am Fuß der Halde** — **Aschefeld** (D886, hinter `?aschefeld=1`) |
| `stammkarte.json` | bunker | 47.794333, 12.123784 | **Stammkarte, Fassung null** — **Aschefeld** (D886, hinter `?aschefeld=1`) |
| `wiegezettel.json` | steinbruch | 47.773784, 12.129294 | **Wiegezettel am Förderband** — **Aschefeld** (D886, hinter `?aschefeld=1`) |
| `sterbebuch.json` | ruine | 47.804351, 12.116476 | **Sterbebuch, vorletzte Seite** — **Aschefeld** (D886, hinter `?aschefeld=1`) |
| `messstab.json` | steinbruch | 47.797739, 12.124655 | **Messstab in der Halde** — **Aschefeld** (D886, hinter `?aschefeld=1`); **verborgener Ort** |
| `zulauf.json` | bach | 47.80218, 12.125527 | **Zulauf am Pumpwerk** — **Aschefeld** (D886, hinter `?aschefeld=1`); **verborgener Ort** |
| `zugmeldebuch.json` | hof | 47.784054, 12.107197 | **Zugmeldebuch** — **Aschefeld** (D886, hinter `?aschefeld=1`); **verborgener Ort** |
| `stollenmund.json` | ruine | 47.73038, 12.07810 | **Am Stollenmund** |
| `oberstollen.json` | ruine | 47.73342, 12.06773 | **Am oberen Mundloch** — D375, Reinkultur West: 963 m hoch unter dem Grat, Ziel von `was-am-stollen-steht` |
| `saatkammer.json` | hof | 47.72308, 12.08712 | **In der Saatkammer** — D375, Reinkultur Süd: Hof am Südhang, Ziel von `nach-vorher-schmecken` |
| `kirchturm.json` | ruine | 47.73585, 12.10339 | **Im Glockenstuhl** — D375, **verborgener Ort**: Kirche der versunkenen Stadt, 15,6 m unter der Flutlinie |
| `jagdhuette.json` | hof | 47.73883, 12.07153 | **Hütte im Bannwald** — D375, **verborgener Ort** im Westwald |
| `quelltopf.json` | bach | 47.72716, 12.05902 | **Am Quelltopf** — D375, **verborgener Ort**: Bachquelle auf 971 m |
| `alter-tresen.json` | hof | 47.72839, 12.09938 | **Am alten Tresen** — D375: das geräumte Dorf, 493 m, unter der Flutlinie |
| `hoftor-fahrweg.json` | hof | 47.73280, 12.08381 | **Am Hoftor** — D390, Lehrstrecke Station 2: Hofpaar am Fahrweg, 222 Wegmeter vom Start |
| `halle-gabelung.json` | ruine | 47.73462, 12.08791 | **Am Rolltor** — D390, Lehrstrecke Station 6: Halle an der Gabelung von Fahrweg und Fussweg; die Kreide nennt den Weg |
| `steg-an-der-furt.json` | bach | 47.73641, 12.08902 | **Am Steg** — D390, Lehrstrecke Station 7: Bachquerung des Fussweges, 313 m vor der Enklave |
| `erstes-haus.json` | hof | 47.73713, 12.08845 | **Am ersten Haus** — D390, Lehrstrecke Station 8: das erste Haus der Terrasse am Fussweg |
| `pegellatte.json` | bach | 47.73872, 12.09362 | **An der Pegellatte** — D392, Linie F1: neunzehn Kerben auf derselben Höhe. Ziel von `die-letzte-kerbe` |
| `mulde-im-heu.json` | hof | 47.73203, 12.09243 | **Im Heu** — D392, Linie F4, im Stadel am Hangweg: Mulde, durchgebissener Spieß, vier Fuchsfährten. Ziel von `wer-wirklich-kommt` |
| `boot-kieloben.json` | hof | 47.74414, 12.08741 | **Unter dem Boot** — D392, Rätsel zum Tauchzeug (Traversal v2 §5): Spind mit vier Zahlenrädern im Schuppen am Nordufer; die Zahl steht auf `absetzbecken`. Kein Auftrag zeigt darauf, das Schloss selbst ist nicht gebaut |
| `opferstock.json` | ruine | 47.74906, 12.07765 | **Das Heft im Opferstock** — D392, Linien F2/F5, Kirche am Nordhang: die Zählung der Mönche in einem Satz. Ziel von `was-im-heft-steht` |
| `huettenbuch.json` | hof | 47.74568, 12.06186 | **Hüttenbuch** — D392, Almhütte: Spur zum verborgenen Ort Quelltopf (Gleiter, Traversal v2 §5). Kein Auftrag zeigt darauf |
| `werkstor-aushang.json` | ruine | 47.72228, 12.09905 | **Aushang am Werkstor** — D392, Linien F3/F6: Ausgabeliste Armklammer Typ B, elf aus, zehn zurück. Ziel von `was-am-werkstor-haengt` |
| `tuer-im-schlamm.json` | hof | 47.72950, 12.09940 | **An der Haustür** — D392, Linie F1, altes Dorf unter der Flutlinie: Der Mann der Pegelwartin ist geblieben. Vor dem Wandel nur mit Tauchzeug gedacht; solange die Flut nicht gebaut ist, liegt es offen |

## Regeln

- **Höchstens 400 Zeichen.** Ein Fundstück, das man im Stehen nicht zu Ende liest,
  ist keins.
- **Kein Sprecher.** Wer das geschrieben hat, steht nie dabei. Das ist der Ton.
- **Keine Erklärung.** Ein Fragment stellt fest, es deutet nicht.
- **Auf ein Fundstück an einem verborgenen Ort zeigt kein Auftrag** (D375, `verborgeneOrte` in der Region) —
  `npm run validate` lehnt das ab.
- **Zeiten folgen der lokalen Linie** (D375): Kollaps vor 40–60 Jahren, Befall im Tal seit achtzehn Jahren,
  Flut seit dem Frühjahr. Beleg: `../../docs/design/BRACHLAND_Enklave_Lage_v2.md` §6.
- **Nicht zwei am selben Ort** — `npm run validate` prüft das, weil der zweite
  Auslöser sonst nie feuern würde.

## Definition of Done

- **Input:** neue `.json` in diesem Ordner
- **Output:** `npm run validate` grün, Ort mindestens 20 m von jedem anderen entfernt
- **Fehlerfall:** Schemafehler → Datei korrigieren; zu lang → kürzen, nicht das Limit heben
- **Rollback:** Datei löschen; gelesene IDs im Spielstand werden ignoriert
