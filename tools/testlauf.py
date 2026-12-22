#!/usr/bin/env python3
"""Führt die Testkette aus package.json aus: unabhängige Tests zu viert, Browser- und Zeittests danach allein.

Quelle der Liste bleibt `scripts.test`; jeder Befehl läuft genau einmal. Anders als die `&&`-Kette zeigt der Lauf
alle Fehler auf einmal. Aufruf: `python3 tools/testlauf.py` (über `make test`).
"""
import json, os, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor

WURZEL = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ALLEIN = re.compile(r'playwright|chromium|hoftest|createServer|listen\(|4269|performance\.now')
umgebung = dict(os.environ, PATH=os.path.join(WURZEL, 'node_modules', '.bin') + os.pathsep + os.environ['PATH'])
with open(os.path.join(WURZEL, 'package.json')) as f:
    befehle = [b.strip() for b in json.load(f)['scripts']['test'].split('&&')]


def allein(befehl):
    if 'hofwertung' in befehl:
        return True
    for datei in re.findall(r'tests/\S+', befehl):
        with open(os.path.join(WURZEL, datei)) as f:
            if ALLEIN.search(f.read()):
                return True
    return False


def lauf(befehl):
    start = time.time()
    try:
        r = subprocess.run(befehl, shell=True, cwd=WURZEL, env=umgebung, capture_output=True, text=True, timeout=600)
        return befehl, r.returncode, time.time() - start, r.stdout + r.stderr
    except subprocess.TimeoutExpired:
        return befehl, 'Zeitgrenze 600 s', time.time() - start, ''


start = time.time()
einzeln = [b for b in befehle if allein(b)]
with ThreadPoolExecutor(4) as pool:
    ergebnisse = list(pool.map(lauf, [b for b in befehle if b not in einzeln]))
ergebnisse += [lauf(b) for b in einzeln]
fehler = [e for e in ergebnisse if e[1] != 0]
for befehl, code, dauer, ausgabe in fehler:
    print(f'✗ {befehl} ({code}, {dauer:.0f} s)')
    print('\n'.join(ausgabe.strip().split('\n')[-25:]))
print(f'{len(ergebnisse) - len(fehler)} von {len(ergebnisse)} Testbefehlen bestanden, {time.time() - start:.0f} s')
sys.exit(1 if fehler else 0)
