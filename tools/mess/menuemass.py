#!/usr/bin/env python3
"""D1609 bis D1620. Menüfenster paarweise in einem gemeinsamen Pixelraster prüfen."""
from __future__ import annotations

import argparse
from dataclasses import dataclass
from pathlib import Path
from statistics import median
import subprocess
import sys

WURZEL = Path(__file__).resolve().parents[2]
BREITE, HOEHE = 1536, 864
Kasten = tuple[int, int, int, int]
Farbe = tuple[int, int, int]
# Das vorhandene sharp übernimmt nur Dekodierung, Farbraum und Skalierung.
LESER = """
require('sharp')(process.argv[1]).resize(1536,864,{fit:'fill',kernel:'lanczos3'})
  .toColourspace('srgb').removeAlpha().raw().toBuffer()
  .then(daten=>process.stdout.write(daten))
  .catch(fehler=>{console.error(fehler.message);process.exitCode=1})
"""


def lese(pfad: Path) -> bytes:
    lauf = subprocess.run(['node', '-e', LESER, '--', str(pfad.resolve())],
                          cwd=WURZEL, capture_output=True)
    if lauf.returncode or len(lauf.stdout) != BREITE * HOEHE * 3:
        raise ValueError(f'{pfad}: {lauf.stderr.decode().strip() or "keine RGB-Daten"}')
    return lauf.stdout


@dataclass(frozen=True)
class Suche:
    name: str
    art: str
    feld: Kasten  # Suchgrenzen, rechts und unten exklusiv, keine Messergebnisse
    grund: str = ''


DATEN = 'Spielstand oder Wortlaut prüfen'
MOTIV = 'Eigenes Motiv, Umriss und Licht prüfen'
FOKUS = 'Auswahl und Eingabegerät prüfen'
FESTE_TEXTE = {
    'Karte', 'Beutel', 'Heft', 'Einstellungen', 'Schließen', 'Vorlage', 'Körper',
    'Gesicht', 'Haar', 'Haut', 'Kleidung', 'Name', 'Kiefer', 'Nase', 'Alter', 'Zurück',
    'Weiter', 'Heilmittel', 'Material', 'Fundstücke', 'Trinken', 'Gesamtlautstärke',
    'Effekte', 'Umgebung', 'Untertitel', 'Stumm im Hintergrund', 'Zurücksetzen',
    'Gehen', 'Bleiben', 'Annehmen', 'Rasten', 'Bis Morgen warten', 'Bis Abend warten',
    'Laden', 'Löschen',
}
SCHLUSS = Suche('Schließen', 'Text', (1250, 734, 1520, 820))


def register(aktiv: str) -> list[Suche]:
    namen = ['Karte', 'Beutel', 'Heft', 'Einstellungen']
    grenzen = [235, 515, 727, 925, 1370]
    zeilen = [Suche('Registerzeile', 'Gruppe', (235, 5, 1370, 110)),
              Suche('Klebeband', 'Band', (235, 5, 1370, 110), FOKUS)]
    for i, name in enumerate(namen):
        zeilen.append(Suche(name, 'Druck' if name == aktiv else 'Text',
                            (grenzen[i], 5, grenzen[i+1], 110)))
    return zeilen + [SCHLUSS]


def detail() -> list[Suche]:
    return [
        Suche('Rubrik', 'Text', (1020, 230, 1510, 327), DATEN),
        Suche('Überschrift', 'Text', (1020, 327, 1510, 417), DATEN),
        Suche('Linie rechts', 'Linie', (1020, 338, 1510, 481)),
        Suche('Textblock', 'Block', (1020, 438, 1520, 683), DATEN),
    ]


def regler(anfang: int, ende: int, y: int, name: str) -> list[Suche]:
    feld = (anfang, y-21, ende, y+21)
    return [Suche(name + ' · Linie', 'Linie', feld),
            Suche(name + ' · Griff', 'Griff', feld, DATEN)]


# Setzungen für die Suchräume nach der Anordnung der gelieferten Vorlagen.
# Derselbe Raum gilt für beide Bilder. Angeschnittene Funde sind keine Freigabe.
FENSTER = {
    'figureneditor': ('editor-gesicht', [
        Suche('Überschrift', 'Text', (635, 20, 1510, 107)),
        Suche('Linie', 'Linie', (645, 100, 1525, 134)),
        Suche('Registerzeile', 'Gruppe', (645, 135, 1520, 211)),
        Suche('Klebeband', 'Band', (645, 135, 1520, 211)),
        Suche('Vorlage', 'Text', (652, 135, 806, 211)),
        Suche('Körper', 'Text', (806, 135, 922, 211)),
        Suche('Gesicht', 'Druck', (909, 135, 1082, 211)),
        Suche('Haar', 'Text', (1070, 135, 1167, 211)),
        Suche('Haut', 'Text', (1167, 135, 1260, 211)),
        Suche('Kleidung', 'Text', (1260, 135, 1408, 211)),
        Suche('Name', 'Text', (1408, 135, 1520, 211)),
        Suche('Porträtreihe', 'Bild', (664, 213, 1525, 442), MOTIV),
        Suche('Kiefer', 'Text', (655, 467, 875, 517)),
        Suche('Nase', 'Text', (655, 517, 875, 568)),
        Suche('Alter', 'Text', (655, 568, 875, 621)),
        *regler(878, 1430, 492, 'Kiefer'),
        *regler(878, 1430, 543, 'Nase'),
        *regler(878, 1430, 594, 'Alter'),
        Suche('Zurück', 'Text', (1160, 737, 1352, 825)),
        Suche('Weiter', 'Text', (1352, 737, 1520, 825)),
    ]),
    'beutel': ('beutel', [
        *register('Beutel'),
        Suche('Kategorien', 'Block', (30, 130, 467, 373)),
        *[Suche(name, 'Text', (35, y-22, 370, y+22)) for y, name in
          zip((205, 254, 301, 347), ('Heilmittel', 'Material', 'Kleidung', 'Fundstücke'))],
        Suche('Linie links', 'Linie', (33, 330, 480, 405)),
        Suche('Bildraster', 'Raster', (37, 396, 485, 738), DATEN),
        Suche('Auswahl', 'Band', (38, 396, 208, 566), FOKUS),
        Suche('Kleine Bügelflasche', 'Druckbild', (38, 396, 208, 566), MOTIV),
        Suche('Bügelflasche', 'Bild', (485, 89, 1015, 824), MOTIV),
        *detail(),
        Suche('Trinken', 'Text', (1000, 732, 1253, 813), DATEN),
    ]),
    'einstellungen': ('einstellungen', [
        *register('Einstellungen'),
        Suche('Kategorien', 'Block', (38, 127, 310, 460), DATEN),
        Suche('Klebeband Gesamtlautstärke', 'Band', (310, 186, 703, 296), FOKUS),
        Suche('Gesamtlautstärke', 'Druck', (310, 186, 703, 296), FOKUS),
        *[Suche(name, 'Text', (310, y-35, 742, y+35)) for y, name in
          zip((343, 428, 514, 597), ('Effekte', 'Umgebung', 'Untertitel', 'Stumm im Hintergrund'))],
        *[suche for y, name in zip((257, 344, 429), ('Gesamt', 'Effekte', 'Umgebung'))
          for suche in regler(746, 1092, y, name)],
        *[Suche(f'Linie {i+1}', 'Linie', (320, y-22, 1240, y+22))
          for i, y in enumerate((302, 388, 473, 558, 640))],
        Suche('Werte', 'Block', (1094, 195, 1242, 630), DATEN),
        Suche('Zurücksetzen', 'Text', (941, 731, 1250, 817)),
    ]),
    'frage': ('frage', [
        Suche('Überschrift', 'Text', (220, 200, 1320, 367), DATEN),
        Suche('Linie', 'Linie', (311, 358, 1257, 404)),
        Suche('Textblock', 'Block', (210, 405, 1330, 502), DATEN),
        Suche('Klebeband', 'Band', (385, 507, 1160, 643), FOKUS),
        Suche('Gehen', 'Druck', (396, 507, 774, 643), FOKUS),
        Suche('Bleiben', 'Text', (775, 507, 1170, 643)),
    ]),
    'gespraech': ('wirt', [
        Suche('Überschrift', 'Text', (956, 49, 1510, 157), DATEN),
        Suche('Linie', 'Linie', (957, 135, 1516, 196)),
        Suche('Gespräch', 'Block', (985, 179, 1520, 285), DATEN),
        Suche('Klebeband', 'Band', (980, 201, 1515, 374), FOKUS),
        Suche('Auftrag', 'Druck', (980, 201, 1515, 374), DATEN),
        Suche('Hinweis', 'Text', (986, 348, 1515, 396), DATEN),
        Suche('Weitere Themen', 'Block', (986, 396, 1515, 588), DATEN),
        Suche('Annehmen', 'Text', (1100, 729, 1355, 822)),
        Suche('Gehen', 'Text', (1365, 729, 1512, 822)),
    ]),
    'heft': ('heft', [
        *register('Heft'),
        Suche('Klebeband links', 'Band', (15, 127, 316, 393), DATEN),
        Suche('Kapitel', 'Druck', (15, 127, 316, 393), DATEN),
        Suche('Weitere Kapitel', 'Block', (16, 231, 316, 369), DATEN),
        Suche('Linie links', 'Linie', (15, 364, 320, 420), DATEN),
        Suche('Ringheft', 'Bild', (309, 116, 1037, 775), MOTIV),
        *detail(),
    ]),
    'karte': ('karte', [
        *register('Karte'),
        Suche('Kartenblatt', 'Bild', (38, 86, 1080, 846), 'Gelände und Faltung prüfen'),
        Suche('Rubrik', 'Text', (1064, 148, 1515, 251), DATEN),
        Suche('Überschrift', 'Text', (1064, 252, 1520, 336), DATEN),
        Suche('Linie', 'Linie', (1059, 306, 1510, 378)),
        Suche('Legende', 'Block', (1065, 380, 1512, 650), DATEN),
    ]),
    'laden': ('laden', [
        Suche('Pegelstab', 'Dunkel', (555, 10, 975, 800), MOTIV),
        Suche('Überschrift', 'Text', (14, 578, 548, 748), DATEN),
        Suche('Ladephase', 'Text', (14, 749, 661, 803), DATEN),
        Suche('Fortschrittslinie', 'Linie', (10, 806, 1520, 847), DATEN),
    ]),
    'rast': ('stadel', [
        Suche('Rubrik', 'Text', (969, 57, 1508, 151), DATEN),
        Suche('Überschrift', 'Text', (969, 154, 1508, 228), DATEN),
        Suche('Linie', 'Linie', (969, 208, 1525, 267)),
        Suche('Klebeband', 'Band', (980, 273, 1515, 377), FOKUS),
        Suche('Rasten', 'Druck', (980, 273, 1515, 377)),
        Suche('Bis Morgen warten', 'Text', (990, 352, 1510, 407)),
        Suche('Bis Abend warten', 'Text', (990, 408, 1510, 469)),
        Suche('Hinweis', 'Block', (990, 470, 1510, 580), DATEN),
        Suche('Gehen', 'Text', (1280, 728, 1520, 823)),
    ]),
    'staende': ('staende', [
        *register('Einstellungen'),
        Suche('Überschrift', 'Text', (27, 119, 1472, 228)),
        Suche('Linie', 'Linie', (31, 211, 1508, 273)),
        *[Suche(f'Bild {i+1}', 'Bild', (a, 278, b, 607), DATEN)
          for i, (a, b) in enumerate(((45, 535), (536, 1000), (1001, 1505)))],
        Suche('Klebeband Platz', 'Band', (38, 602, 505, 670), FOKUS),
        Suche('Platz 1', 'Druck', (38, 602, 505, 670), DATEN),
        Suche('Platz 2', 'Text', (536, 602, 1000, 665), DATEN),
        Suche('Platz 3', 'Text', (1001, 602, 1500, 665), DATEN),
        Suche('Spielzeiten', 'Block', (33, 666, 1508, 735), DATEN),
        Suche('Laden', 'Text', (895, 730, 1082, 825), DATEN),
        Suche('Löschen', 'Text', (1083, 730, 1250, 825), DATEN),
    ]),
}


@dataclass(frozen=True)
class Mass:
    kasten: Kasten
    farbe: Farbe
    hoehe: float = 0
    lauf: float = 0
    rand: bool = False

    def ausgabe(self) -> str:
        x, y, b, h = self.kasten
        r, g, blau = self.farbe
        schrift = f'{self.hoehe:g} / {self.lauf:.2f}' if self.hoehe else '–'
        return f'{x},{y} {b}×{h} · {r},{g},{blau} · {schrift}'


def abschnitte(werte: list[int], luecke: int = 0) -> list[tuple[int, int]]:
    gruppen = []
    for i, wert in enumerate(werte):
        if not i or wert - werte[i-1] > 1 + luecke:
            gruppen.append((wert, wert))
        else:
            gruppen[-1] = (gruppen[-1][0], wert)
    return gruppen


def zeile(rgb: bytes, art: str, links: int, rechts: int, y: int) -> list[int]:
    o = 3 * BREITE * y
    xs = range(links, rechts)
    if art in ('Band', 'Druck', 'Druckbild'):
        papier = [x for x in xs if rgb[o+3*x+1] > 115 and
                  rgb[o+3*x] - rgb[o+3*x+2] > 21]
        if len(papier) < 30:
            return []
        if art != 'Band':
            grenze = 126 if art == 'Druckbild' else 93
            return [x for x in range(papier[0]+4, papier[-1]-3) if rgb[o+3*x+1] < grenze]
        return papier
    # Grün als Helligkeitsnäherung für die weitgehend neutralen Bildteile.
    schwelle = {'Bild': 42, 'Dunkel': 32, 'Raster': 35, 'Linie': 48,
                'Griff': 119}.get(art, 97)
    treffer = [x for x in xs if rgb[o+3*x+1] >= schwelle]
    if art == 'Linie':
        if not treffer:
            return []
        a, b = max(abschnitte(treffer, 3), key=lambda paar: paar[1]-paar[0])
        return list(range(a, b+1)) if b-a > (rechts-links)*0.4 else []
    if art == 'Griff' and len(treffer) > 40:
        return []
    if art in ('Block', 'Text') and len(treffer) > 50:
        # Keine lange Trennlinie als Schrift zählen.
        if any(b-a > 60 for a, b in abschnitte(treffer)):
            return []
    return treffer


def messen(rgb: bytes, suche: Suche) -> Mass | None:
    links, oben, rechts, unten = suche.feld
    art = suche.art
    zeilen = {}
    for y in range(oben, unten):
        treffer = zeile(rgb, art, links, rechts, y)
        if len(treffer) >= (1 if art == 'Griff' else 3):
            zeilen[y] = treffer
    schrift = art in ('Text', 'Druck', 'Block')
    gruppen = [(a, b) for a, b in abschnitte(list(zeilen), 3)
               if b-a >= (5 if schrift or art == 'Griff' else 0)]
    if not gruppen:
        return None
    if art in ('Text', 'Linie', 'Druck', 'Band'):
        gruppen = [max(gruppen, key=lambda g: sum(
            len(zeilen.get(y, ())) for y in range(g[0], g[1]+1)))]
    hoehen, laeufe = [], []
    haeufigkeit = [[0] * 256 for _ in range(3)]
    x1, x2 = rechts, links
    for a, b in gruppen:
        spalten = set()
        for y in range(a, b+1):
            xs = zeilen.get(y)
            if not xs:
                continue
            x1, x2 = min(x1, xs[0]), max(x2, xs[-1])
            if schrift:
                spalten.update(xs)
            for x in xs:
                offset = 3 * (y * BREITE + x)
                for k in range(3):
                    haeufigkeit[k][rgb[offset+k]] += 1
        if schrift:
            hoehen.append(b-a+1)
            # Bei festem Wortlaut ist die Zahl einschließlich Leerzeichen bekannt.
            # Bei variablen Spieltexten bleibt die Schätzung aus den Projektionen.
            if suche.name in FESTE_TEXTE:
                anzahl = len(suche.name.upper())
            else:
                anzahl = len(abschnitte(sorted(spalten)))
            laeufe.append((max(spalten)-min(spalten)+1) / anzahl)
    y1, y2 = gruppen[0][0], gruppen[-1][1]
    # Bei dünner Schrift die Kernfarbe vor den geglätteten Kanten gewichten.
    anteil = 0.15 if art == 'Druck' else 0.85 if schrift else 0.5
    def quantil(anzahl: list[int]) -> int:
        rest = sum(anzahl) * anteil
        for kanal, n in enumerate(anzahl):
            rest -= n
            if rest <= 0:
                return kanal
        raise AssertionError('leere Farbmaske')

    r, g, blau = map(quantil, haeufigkeit)
    rand = x1 == links or x2 == rechts-1 or y1 == oben or y2 == unten-1
    return Mass((x1, y1, x2-x1+1, y2-y1+1), (r, g, blau),
                median(hoehen) if schrift else 0, median(laeufe) if schrift else 0, rand)


def vergleich(suche: Suche, soll: Mass | None, ist: Mass | None) -> tuple[str, str]:
    if not soll or not ist:
        fehlt = 'Soll und Ist' if not soll and not ist else 'Soll' if not soll else 'Ist'
        return '–', fehlt + ' nicht erkannt, ' + (suche.grund or 'Suchfeld und Kontrast prüfen')
    lage = [i-s for s, i in zip(soll.kasten, ist.kasten)]
    farbe = [i-s for s, i in zip(soll.farbe, ist.farbe)]
    grenzwerte = []
    if soll.rand or ist.rand:
        grenzwerte.append('Suchfeldrand berührt')
    if max(map(abs, lage)) > 6:
        grenzwerte.append('Geometrie')
    if max(map(abs, farbe)) > 8:
        grenzwerte.append('Farbe')
    delta = ','.join(map(str, lage)) + ' · ' + ','.join(map(str, farbe))
    if soll.hoehe:
        for name, vor, nach in [('Höhe', soll.hoehe, ist.hoehe), ('Lauf', soll.lauf, ist.lauf)]:
            prozent = (nach-vor)*100/vor
            delta += f' · {prozent:+.2f}%'
            if abs(prozent) > 5:
                grenzwerte.append(name)
    grund = suche.grund or 'Abstand, Schrift oder Farbe prüfen'
    return delta, ', '.join(grenzwerte) + ' – ' + grund if grenzwerte else ''


KOPF = """---
last-reviewed: 2026-12-27
shelf-life-days: 90
---
# Menümaße zu D1609 bis D1620

Die Leitung nimmt jedes Fenster bei gleicher Kamera, gleichem Ladezeitpunkt und gleicher Auswahl auf.
Zum Vergleich dienen die PNG-Dateien unter `docs/bilder/zielbild/` und die unten genannten
Spielbilder. D162 zeigt einen Steg und hat kein entsprechendes Menüfenster.
Zur Schmiede liegt nur ein Spielbild vor. Für Frage und Laden fehlen in `zu-oberflaeche4` die Spielbilder.
Die zehn Tabellen gehören zu den Menüvorlagen. Die Schmiede teilt die Gesprächsspalte mit dem Wirt.

## Aufnahme

- Menü mit `/?oberflaeche=1` über Esc öffnen. Register anklicken, für die Spielstände unter
  Einstellungen weitergehen. Zum Prüfen des Hefts einen Stand mit angenommenem Auftrag wählen.
- Für die Figurenansicht `/?figureneditor=1&held=editor` und Gesicht wählen. Für die Räume
  `/?oberflaeche=1&stube=dorf-wirt`, `/?oberflaeche=1&stube=dorf-schmied` und `/?oberflaeche=1&region=fahlmoos&stube=torfstadel` verwenden.
- Mauszeiger außerhalb der Auswahl ablegen. Bei der Reise Gehen mit der Maus hervorheben, ohne
  zu bestätigen. Die Ladeseite in derselben Phase aufnehmen. Tastenführung und Zusatzzeilen
  anschließend separat prüfen.

## Konstruktive Unterschiede vor der Messung

| Fenster | Unterschied | Grund |
|---|---|---|
| Alle | Jost, gestreckte Versalien und eigene Kulisse | Lokaler Schriftbestand und eigene Zeichnung. Umrisse und Licht bleiben zu prüfen. |
| Beutel | Vorrat, Wirkung und Verfügbarkeit | Tatsächlicher Bestand und Gesundheitszustand. Die Bügelflasche ist eine Sachzeichnung ohne Weltmaßstab, die Masse bleibt aus den Inhaltsdaten. |
| Heft | Kapitel, Textlänge und Status | Bei leerer Seite stehen dort Notizen zu Wetter, Weg und Pegel. Die 14 Blattlagen sind eine grafische Setzung. |
| Karte | Gelände, Höhen, Weg und Markierungen | Maßstäbliche Karte aus Spieldaten. Die Legende erklärt auch Standort und Zuflucht. |
| Ton und Spielstände | Gruppen, Reglerwerte, Platzbilder und Aktionen | Nur wirksame Einstellungen und echte Spielstände. Leere Plätze zeigen die Kulisse ohne fingierte Zeiten. |
| Gespräch und Rast | Raum, Figur, Name, Text und Aktionen | Spielszene und verfügbare Themen. Der Ortszusatz steht bei der Rubrik. |
| Reise und Laden | Reisebedingung, Auswahl und Fortschritt | Keine erfundene Reisedauer. Bleiben behält den sicheren Anfangsfokus. Der Balken folgt den gezählten Arbeitsschritten. |
| Figureneditor | Figurenmodell und weitere Werkzeuge | Die Figur bleibt editierbar. Nahansicht und Feinheiten ergänzen die drei Hauptregler. |

Alle Layoutzahlen sind Setzungen nach den Vorlagen. Eine Einheit entspricht bei 16 zu 9
einem 864stel der Fensterhöhe. Die Breite begrenzt das Raster, kleine Fenster behalten die
kompakte Anordnung. Der Porträtstreifen nutzt einen vertikalen Kamerawinkel von 16° (Setzung).
Die Zeichnungen ändern weder Weltgeometrie noch Kräfte, Kampfwerte oder Inventargewichte.

## Messlauf

```sh
python3 tools/mess/menuemass.py .cache/bilder/menue/zu-oberflaeche4
python3 tools/mess/menuemass.py .cache/bilder/menue/neu --ausgabe docs/MENUEMASS.md
```

Der erste Aufruf schreibt nach stdout. Der zweite erzeugt den Bericht mit allen verfügbaren Paaren neu.
Bei einer Teilprobe etwa `--fenster beutel` anhängen und eine eigene Ausgabedatei wählen.
`--vorlage` baut die leeren Tabellen ohne Bildzugriff. Benötigt werden Python 3 und das lokale Node-Paket
`sharp` aus package.json. Fehlende Bilder bleiben als Lücke sichtbar. Rückgabewert 1 bedeutet fehlende
Eingaben, unklare Masken oder Grenzüberschreitungen. Defekte Dateien brechen den Lauf vor Ausgabe ab.

## Leseschlüssel

- Beide Bilder werden separat mit Lanczos auf 1536 × 864 sRGB gebracht. Nur Aufnahmen im Format 16 zu 9
  verwenden. Die Fenstergeometrie anderer Formate im Original separat prüfen.
- Pro Zelle stehen x,y ab links oben, Breite × Höhe in px, RGB je 0 bis 255 sowie Buchstabenhöhe / Lauf
  in px. Δ ist Ist minus Soll in der Reihenfolge x,y,Breite,Höhe · R,G,B · Höhe in % · Lauf in %.
  Flo setzt am 27.12.2026 höchstens 6 px je Kastenwert, 8 je Kanal und 5 % je Schriftmaß.
- Die Suchräume im [Werkzeug](../tools/mess/menuemass.py) sind Setzungen für beide Bilder.
  Der Kasten folgt den erkannten Pixeln. Die Tonwertgrenzen, vier Pixel Einzug auf dem Band und
  drei Pixel Lückenschluss zwischen Zeilenanteilen sind Setzungen. Band und dunkler Aufdruck
  haben getrennte Masken. Die Registerzeile schließt das Band ein. Die Farbe ist der Kanalmedian,
  bei heller Schrift das 85. und bei dunkler Schrift das 15. Perzentil gegen Kantenglättung.
- Die sichtbare Buchstabenhöhe schließt Umlautpunkte ein. Der Lauf ist die sichtbare Zeilenbreite
  geteilt durch die Zeichenzahl. Für feste Beschriftungen gilt die im Werkzeug geführte Schreibweise
  in Großbuchstaben mitsamt Leerzeichen. Bei variablen Texten dient die Zahl getrennter Gruppen
  der Spaltenprojektion als Näherung. Bei mehreren Zeilen gilt der Median. Zusammenhängende Zeichen,
  abweichende Texte und Umbrüche am Original gegenprüfen. Die Methode ermittelt keine CSS-Abstände.
- Beim Wirt die bildlinke Gesichtshälfte vom Haaransatz bis zum Kinn einschließlich Bart in
  beiden Bildern separat abgrenzen. Die mittlere Helligkeit darf nach Flo höchstens 15 % vom
  Zielwert abweichen. Die Lichtwegprüfung im Raum kann diesen Bildvergleich nicht ersetzen.
- Helligkeitsmasken für Motive erfassen deren sichtbare Fläche. Dunkle Kanten, Glas und Schatten
  erfordern Sichtkontrolle. Bühnen und Personen ohne abgrenzbaren Hintergrund separat im Spiel
  prüfen. Grenzverletzungen bleiben auch bei abweichenden Spieldaten in der Tabelle. Prüfhinweise
  benennen mögliche Gründe, die endgültige Zuordnung erfolgt am Bildpaar.
"""


def bericht(ordner: Path | None, auswahl: list[str]) -> tuple[str, bool]:
    teile = [KOPF]
    if ordner:
        teile.append(f'\nSpielbildordner für diesen Lauf ist `{ordner.name}`.\n')
    befunde = []
    for name in auswahl:
        spiel, elemente = FENSTER[name]
        ziel = ('d1601-' if name == 'figureneditor' else 'd1609-') + name + '.png'
        datei = 'spiel-' + spiel + '.png'
        teile.append(f'\n## {name.capitalize()}\n\n`{ziel}` und `{datei}`\n')
        bilder = []
        if ordner:
            for pfad in [WURZEL/'docs/bilder/zielbild'/ziel, ordner/datei]:
                if pfad.is_file():
                    bilder.append(lese(pfad))
                else:
                    bilder.append(None)
                    befunde.append((name, pfad.name, 'Datei fehlt'))
        teile.extend(['| Element | Soll | Ist | Δ |', '|---|---|---|---|'])
        for suche in elemente:
            if not bilder:
                teile.append(f'| {suche.name} | offen | offen | – |')
                continue
            soll, ist = [messen(bild, suche) if bild else None for bild in bilder]
            delta, grund = vergleich(suche, soll, ist)
            if grund and all(bilder):
                befunde.append((name, suche.name, grund))
            teile.append(f'| {suche.name} | {soll.ausgabe() if soll else "–"} | '
                         f'{ist.ausgabe() if ist else "–"} | {delta} |')
    teile.extend(['\n## Verbliebene Abweichungen\n', '| Fenster | Element | Grund oder Prüfhinweis |',
                  '|---|---|---|'])
    if not ordner:
        teile.append('| Alle | – | Keine Bildmessung in der Sandbox. Messung und Abnahme bei der Leitung. |')
    elif not befunde:
        teile.append('| Ausgewählte Fenster | – | Keine Grenzüberschreitung in den erkannten Masken. |')
    for fenster, element, grund in befunde:
        teile.append(f'| {fenster} | {element} | {grund} |')
    return '\n'.join(teile)+'\n', bool(befunde)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ordner', nargs='?', type=Path, help='Ordner der spiel-*.png')
    parser.add_argument('--vorlage', action='store_true', help='Tabellen ohne Bildzugriff')
    parser.add_argument('--ausgabe', type=Path, help='Markdown-Datei statt stdout')
    parser.add_argument('--fenster', choices=FENSTER, action='append')
    args = parser.parse_args()
    if args.vorlage == bool(args.ordner):
        parser.error('Bildordner oder --vorlage angeben')
    try:
        text, befund = bericht(args.ordner, args.fenster or list(FENSTER))
        if args.ausgabe:
            args.ausgabe.write_text(text, encoding='utf-8')
        else:
            print(text, end='')
        return int(befund)
    except (OSError, ValueError) as fehler:
        print(f'Menüvergleich fehlgeschlagen: {fehler}', file=sys.stderr)
        return 2


if __name__ == '__main__':
    sys.exit(main())
