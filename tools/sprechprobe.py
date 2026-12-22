#!/usr/bin/env python3
"""Sprechprobe (D890): vergleicht Sätze mit echten Dialogzeilen und zeigt Wortfolgen, die dort nie vorkommen.

  python3 tools/sprechprobe.py --bauen              Korpus holen und Index bauen (einmal, 476 MB Download, nur .cache)
  python3 tools/sprechprobe.py --wie "tür zu"       echte Zeilen mit diesen Wörtern hintereinander, als Vorlage
  python3 tools/sprechprobe.py "Satz." ["Satz."]    Sätze prüfen
  python3 tools/sprechprobe.py --datei <pfad>       eine Zeile je Text; `-` liest von der Eingabe

Grundlage: OpenSubtitles v2018 (OPUS), deutsche Filmuntertitel, größtenteils Übersetzungen. Das ist gesprochenes
Hochdeutsch aus Drehbüchern, kein Bairisch. Der Korpus bleibt im Cache und kommt weder ins Repo noch ins Spiel.
Das Werkzeug blockt nichts. Es sieht Wortfolgen, keinen Sinn und keine Figur; das Urteil bleibt beim Menschen.
"""
from __future__ import annotations

import gzip
import re
import sqlite3
import sys
import urllib.request
from pathlib import Path

CACHE = Path(__file__).resolve().parent.parent / '.cache' / 'sprechprobe'
INDEX = CACHE / 'zeilen.db'
QUELLE = 'https://object.pouta.csc.fi/OPUS-OpenSubtitles/v2018/mono/de.txt.gz'
JEDE = 8          # jede achte Zeile reicht für die Häufigkeit
WORT = re.compile(r"[a-zäöüß]+", re.I)


def woerter(t: str) -> list[str]:
    return [w.lower() for w in WORT.findall(t)]


def baue() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    teil = INDEX.with_suffix('.teil')
    teil.unlink(missing_ok=True)
    db = sqlite3.connect(teil)
    db.execute("PRAGMA journal_mode=OFF")
    db.execute("CREATE VIRTUAL TABLE z USING fts5(t, tokenize='unicode61 remove_diacritics 0')")
    with urllib.request.urlopen(QUELLE) as antwort, gzip.open(antwort, 'rt', encoding='utf-8', errors='ignore') as f:
        zeilen = ((z.strip(' -\n"'),) for i, z in enumerate(f) if i % JEDE == 0 and 8 < len(z) < 200)
        db.executemany('INSERT INTO z VALUES (?)', zeilen)
    db.commit()
    print(db.execute('SELECT count(*) FROM z').fetchone()[0], 'Zeilen')
    db.close()
    teil.rename(INDEX)


def oeffne() -> sqlite3.Connection:
    if not INDEX.exists():
        raise SystemExit('Kein Index. Erst: python3 tools/sprechprobe.py --bauen')
    return sqlite3.connect(INDEX)


def anzahl(db: sqlite3.Connection, folge: list[str], bis: int = 50) -> int:
    frage = '"' + ' '.join(folge) + '"'
    return db.execute('SELECT count(*) FROM (SELECT 1 FROM z WHERE z MATCH ? LIMIT ?)', (frage, bis)).fetchone()[0]


def pruefe(db: sqlite3.Connection, text: str) -> tuple[float, list[str]]:
    """Anteil belegter Dreierfolgen und die Folgen, die nie vorkommen, obwohl jedes Wort geläufig ist."""
    belegt = gesamt = 0
    fremd: list[str] = []
    for teil in re.split(r'[.!?…:;,„“"]+', text):
        w = woerter(teil)
        for i in range(len(w) - 2):
            folge = w[i:i + 3]
            if any(anzahl(db, [x]) < 50 for x in folge):
                continue
            gesamt += 1
            if anzahl(db, folge, 1):
                belegt += 1
            else:
                fremd.append(' '.join(folge))
    return (belegt / gesamt if gesamt else 1.0), fremd


def main() -> None:
    a = sys.argv[1:]
    if not a:
        raise SystemExit(__doc__)
    if a[0] == '--bauen':
        return baue()
    db = oeffne()
    if a[0] == '--wie':
        for wort in a[1:]:
            print(f'— {wort}')
            for (z,) in db.execute('SELECT t FROM z WHERE z MATCH ? LIMIT 12', ('"' + ' '.join(woerter(wort)) + '"',)):
                print('   ', z)
        return
    if a[0] == '--datei':
        texte = (sys.stdin if a[1] == '-' else open(a[1], encoding='utf-8')).read().splitlines()
    else:
        texte = a
    for t in filter(None, texte):
        anteil, fremd = pruefe(db, t)
        print(f'{anteil:4.0%}  {t[:110]}')
        if fremd:
            print('      nicht belegt:', ' | '.join(fremd[:8]))


if __name__ == '__main__':
    main()
