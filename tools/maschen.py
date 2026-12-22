#!/usr/bin/env python3
"""Zählt wiederkehrende Maschen in den Spieltexten (D811). Nur Warnung: Es zeigt Häufung und verbietet keinen Satz.

  python3 tools/maschen.py            Übersicht
  python3 tools/maschen.py --alle     jede Fundstelle mit Satz
  python3 tools/maschen.py --kurz     eine Zeile
  python3 tools/maschen.py <Teilpfad> nur diese Dateien
"""
import glob
import json
import os
import re
import sys

WURZEL = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
QUELLEN = ['content/auftraege/*.json', 'content/fragmente/*.json', 'content/orte/*.json', 'content/stueck/*.json',
           'content/gespraeche/**/*.json', 'content/bewohner/**/*.json', 'content/enden.json']
# Felder, die niemand im Spiel liest.
STUMM = {'id', 'stand', 'quelle', 'kommentar', 'notiz', 'begruendung', 'region', 'fundstelle', 'art', 'innen'}

# Name → (Muster, ab welchem Anteil der Texte es auffällt). Die Schwellen sind gesetzt, nicht gemessen.
MASCHEN = {
    'Nicht X. Y.': (r'(?:^|[.!?] )(?:Nicht|Kein|Keine|Keiner|Nichts)\b[^.!?]{0,60}[.!?]', 0.08),
    'nicht nur … sondern': (r'\bnicht nur\b[^.!?]*\bsondern\b', 0.02),
    'als wäre / als hätte': (r'\bals (?:wäre|hätte|ob|würde)\b|\bwie (?:gemessen|gezählt)\b', 0.08),
    'bedeutungsvolles Schweigen': (r'\b(?:sagt|fragt|erklärt|antwortet) (?:er|sie|es|keiner|niemand)?\s*(?:nicht|nichts)\b|\bwartet die Antwort\b|\bsagt er nicht\b', 0.05),
    'will es nicht wissen': (r'\bwill (?:es |ich )?(?:gar )?nicht wissen\b|\bnicht wissen, was\b', 0.03),
    'Gedankenstrich': (r' [–—] ', 0.10),
    'kurzer Schlusssatz': (None, 0.30),
    'Zählen': (r'\b(?:zählt|gezählt|zählen|elf)\b', 0.08),
    'Freigabe': (r'\bfreigabe|\bfreigegeben', 0.06),
    'Himmelsrichtung in der Rede': (r'\b(?:Nord|Süd|Ost|West)(?:en|ost|west|osten|westen)?\b|\b(?:nördlich|südlich|östlich|westlich)\b', 0.05),
    'ss statt ß': (r'\b\w*(?:grüss|gross(?!eltern)|weiss|heiss|schliess|draussen|aussen|Strasse|Fuss)\w*', 0.0),
}


def texte(knoten, pfad=''):
    if isinstance(knoten, dict):
        for k, v in knoten.items():
            if k not in STUMM and not k.startswith('_'):
                yield from texte(v, f'{pfad}.{k}' if pfad else k)
    elif isinstance(knoten, list):
        for i, v in enumerate(knoten):
            yield from texte(v, f'{pfad}[{i}]')
    elif isinstance(knoten, str) and len(knoten) >= 40 and ' ' in knoten:
        yield pfad, knoten


def saetze(t):
    return [s for s in re.split(r'(?<=[.!?…])["“]?\s+', t.strip()) if s]


def treffer(name, muster, t):
    if name == 'kurzer Schlusssatz':
        s = saetze(t)
        return [s[-1]] if len(s) > 2 and len(s[-1].split()) <= 5 else []
    return [m.group(0).strip() for m in re.finditer(muster, t, re.I if name == 'Freigabe' else 0)]


def main():
    arg = [a for a in sys.argv[1:] if not a.startswith('--')]
    alle, kurz = '--alle' in sys.argv, '--kurz' in sys.argv
    menge = []
    for q in QUELLEN:
        for datei in sorted(glob.glob(os.path.join(WURZEL, q), recursive=True)):
            rel = os.path.relpath(datei, WURZEL)
            if arg and not any(a in rel for a in arg):
                continue
            with open(datei, encoding='utf-8') as f:
                menge += [(rel, p, t) for p, t in texte(json.load(f))]
    if not menge:
        print('[maschen] keine Texte gefunden')
        return
    zeilen, auffaellig = [], []
    for name, (muster, ab) in MASCHEN.items():
        fund = [(d, p, x) for d, p, t in menge if (x := treffer(name, muster, t))]
        anteil = len(fund) / len(menge)
        zuviel = bool(fund) and anteil > ab
        if zuviel:
            auffaellig.append(name)
        zeilen.append((anteil, name, fund, zuviel))
    if kurz:
        print(f'[maschen] {len(menge)} Texte · gehäuft: {", ".join(auffaellig) or "nichts"} (nur Hinweis, tools/maschen.py)')
        return
    print(f'{len(menge)} Texte\n')
    for anteil, name, fund, zuviel in sorted(zeilen, key=lambda z: -z[0]):
        print(f'{"!" if zuviel else " "} {name:30} {len(fund):4} Texte  {anteil:4.0%}')
        if alle:
            for d, p, x in fund:
                print(f'      {d} {p}: {" | ".join(x)[:140]}')
    print('\n! = häufiger als die gesetzte Schwelle. Kein Verbot: einzeln darf jede Form stehen, wenn sie einen Grund hat.')


if __name__ == '__main__':
    main()
