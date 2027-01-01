#!/usr/bin/env python3
"""Führt die Prüfungen auf festen Plätzen nebeneinander aus, Browser- und Zeittests danach allein.

Quelle der Testliste bleibt `scripts.test` in package.json; jeder Befehl läuft genau einmal. Anders als die
`&&`-Kette zeigt der Lauf alle Fehler auf einmal.

    python3 tools/testlauf.py                     nur die Testkette (`make test`)
    python3 tools/testlauf.py typecheck quality   Testkette und diese npm-Skripte in derselben Warteschlange (`make check`)
    python3 tools/testlauf.py --zeiten            dazu die 15 teuersten Befehle mit CPU-Zeit und Speicher

D880: Die langen Befehle starten zuerst, sonst wartet der ganze Lauf am Ende auf einen einzigen. Die Reihenfolge
kommt aus den Zeiten des letzten Laufs unter .cache in dieser Arbeitskopie. Fehlt die Datei, gilt `LANG`. Sie ändert nur, wann
ein Befehl drankommt, nie ob. `PRUEFPLAETZE=2` hält den Rechner frei für anderes.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path
from typing import NamedTuple

WURZEL = Path(__file__).resolve().parent.parent
ZEITEN = WURZEL / '.cache' / 'testlauf-zeiten.json'
GRENZE_S = 600
ALLEIN = re.compile(r'playwright|chromium|hoftest|createServer|listen\(|4269|performance\.now')
# Startwerte in Sekunden, solange keine eigene Messung vorliegt.
LANG = {'hofbodenintegration': 40, 'kampfbot': 35, 'moorabschluss': 32, 'typecheck': 16, 'wehrkampf': 15, 'geometrie': 42, 'kampfprotokoll': 12}
# Tests, die selbst mehrere Prozesse nebeneinander starten: so viele Plätze belegen sie.
BREIT = {'hofbodenintegration': 2}


class Ergebnis(NamedTuple):
    befehl: str
    code: int | str
    dauer: float
    cpu: float
    speicher_mb: int
    ausgabe: str


def allein(befehl: str) -> bool:
    if 'hofwertung' in befehl:
        return True
    return any(ALLEIN.search((WURZEL / d).read_text(encoding='utf-8')) for d in re.findall(r'tests/\S+', befehl))


def geschaetzt(befehl: str, zeiten: dict[str, float]) -> float:
    return zeiten.get(befehl) or next((s for name, s in LANG.items() if name in befehl), 1.0)


def breite(befehl: str, plaetze: int) -> int:
    return min(plaetze, next((n for name, n in BREIT.items() if name in befehl), 1))


def git_bash() -> str:
    """Die Kette ist sh-Syntax (`DAZU= tsx …`), cmd.exe versteht sie nicht. Ein bloßes `bash` träfe unter Windows WSL."""
    for ordner in Path(shutil.which('git') or '').resolve().parents:
        if (bash := ordner / 'bin' / 'bash.exe').is_file():
            return str(bash)
    raise FileNotFoundError('Git Bash nicht gefunden: Git for Windows installieren')


class Auftragsgruppe:
    """Windows-Gegenstück zu `killpg` und `wait4`: hält den Prozess samt allen Kindern, beendet und misst sie gemeinsam."""

    def __init__(self, prozess: subprocess.Popen[bytes]) -> None:
        import ctypes
        self.k32 = ctypes.WinDLL('kernel32', use_last_error=True)
        self.k32.CreateJobObjectW.restype = ctypes.c_void_p
        self.griff = ctypes.c_void_p(self.k32.CreateJobObjectW(None, None))
        if not self.griff or not self.k32.AssignProcessToJobObject(self.griff, ctypes.c_void_p(int(prozess._handle))):
            fehler = ctypes.WinError(ctypes.get_last_error())
            prozess.kill()
            raise fehler

    def beende(self) -> None:
        self.k32.TerminateJobObject(self.griff, 1)

    def schliesse(self) -> tuple[float, int]:
        """CPU-Sekunden und Spitze des größten Prozesses in MB, wie `ru_utime + ru_stime` und `ru_maxrss`."""
        import ctypes
        zeiten, grenzen = (ctypes.c_int64 * 6)(), (ctypes.c_size_t * 18)()   # Basic (48 Byte) und Extended (144 Byte), 64 Bit
        self.k32.QueryInformationJobObject(self.griff, 1, zeiten, ctypes.sizeof(zeiten), None)
        self.k32.QueryInformationJobObject(self.griff, 9, grenzen, ctypes.sizeof(grenzen), None)
        self.k32.CloseHandle(self.griff)
        return (zeiten[0] + zeiten[1]) / 1e7, grenzen[16] // (1024 * 1024)


def lauf_windows(befehl: str, direkt: str, umgebung: dict[str, str]) -> Ergebnis:
    start, abgelaufen = time.time(), threading.Event()
    with tempfile.TemporaryFile() as ziel:
        p = subprocess.Popen([git_bash(), '-c', direkt], cwd=WURZEL, env=umgebung, stdout=ziel, stderr=subprocess.STDOUT)
        gruppe = Auftragsgruppe(p)

        def beende() -> None:
            abgelaufen.set()
            gruppe.beende()

        uhr = threading.Timer(GRENZE_S, beende)
        uhr.start()
        p.wait()
        uhr.cancel()
        uhr.join()
        cpu, speicher = gruppe.schliesse()
        ziel.seek(0)
        ausgabe = ziel.read().decode('utf-8', 'replace')
    return Ergebnis(befehl, f'Zeitgrenze {GRENZE_S} s' if abgelaufen.is_set() else p.returncode, time.time() - start,
                    cpu, speicher, ausgabe)


def lauf(befehl: str, plaetze: int) -> Ergebnis:
    # `tsx datei` startet erst sich selbst und dann Node; direkt spart das je Befehl einen Prozess.
    direkt = re.sub(r'^tsx (?=tests/)', 'node --import tsx ', befehl)
    umgebung = dict(os.environ, TEST_PLAETZE=str(plaetze),
                    PATH=str(WURZEL / 'node_modules' / '.bin') + os.pathsep + os.environ['PATH'])
    if sys.platform == 'win32':
        return lauf_windows(befehl, direkt, dict(umgebung, PYTHONUTF8='1'))
    start = time.time()
    abgelaufen = threading.Event()
    with tempfile.TemporaryFile() as ziel:
        p = subprocess.Popen(direkt, shell=True, cwd=WURZEL, env=umgebung, stdout=ziel, stderr=subprocess.STDOUT,
                             start_new_session=True)

        def beende() -> None:
            abgelaufen.set()
            try:
                os.killpg(p.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass

        uhr = threading.Timer(GRENZE_S, beende)
        uhr.start()
        _, status, nutzung = os.wait4(p.pid, 0)
        uhr.cancel()
        p.returncode = os.waitstatus_to_exitcode(status)
        ziel.seek(0)
        ausgabe = ziel.read().decode('utf-8', 'replace')
    teiler = 1024 * 1024 if sys.platform == 'darwin' else 1024
    return Ergebnis(befehl, f'Zeitgrenze {GRENZE_S} s' if abgelaufen.is_set() else p.returncode, time.time() - start,
                    nutzung.ru_utime + nutzung.ru_stime, nutzung.ru_maxrss // teiler, ausgabe)


def fuehre_aus(befehle: list[str], plaetze: int) -> list[Ergebnis]:
    """Arbeitet die Liste in dieser Reihenfolge ab; belegt sind nie mehr als `plaetze`."""
    offen, frei, ergebnisse = list(befehle), plaetze, []
    wache = threading.Condition()

    def arbeite(befehl: str, belegt: int) -> None:
        nonlocal frei
        try:
            ergebnis = lauf(befehl, belegt)
        except Exception as fehler:  # Ein gescheiterter Start ist ein roter Test, kein stiller Ausfall.
            ergebnis = Ergebnis(befehl, 'nicht gestartet', 0, 0, 0, repr(fehler))
        with wache:
            ergebnisse.append(ergebnis)
            frei += belegt
            wache.notify()

    faeden = []
    with wache:
        while offen:
            passt = next((b for b in offen if breite(b, plaetze) <= frei), None)
            if passt is None:
                wache.wait()
                continue
            offen.remove(passt)
            belegt = breite(passt, plaetze)
            frei -= belegt
            faden = threading.Thread(target=arbeite, args=(passt, belegt))
            faden.start()
            faeden.append(faden)
    for faden in faeden:
        faden.join()
    return ergebnisse


def vergessene(tests: list[str]) -> list[str]:
    """Testdateien, die kein Befehl der Kette nennt (D892). Zwei liefen so tagelang nie mit."""
    genannt = {wort for befehl in tests for wort in befehl.split()}
    ordner = WURZEL / 'tests'
    dateien = {d.relative_to(WURZEL).as_posix() for muster in ('*.test.*', '*_test.py') for d in ordner.rglob(muster)}
    return sorted(dateien - genannt)


def uebergangene(tests: list[str]) -> list[str]:
    """Befehle mit mehreren Testdateien ohne `--test`: Node startet nur die erste, der Rest ist bloß ein Argument."""
    return [b for b in tests if '--test' not in b.split() and len(re.findall(r'tests/\S+\.test\.\w+', b)) > 1]


def main() -> int:
    skripte = json.loads((WURZEL / 'package.json').read_text(encoding='utf-8'))['scripts']
    zusatz = [a for a in sys.argv[1:] if not a.startswith('--')]
    unbekannt = [z for z in zusatz if z not in skripte]
    if unbekannt:
        print(f'Unbekannte npm-Skripte: {", ".join(unbekannt)}')
        return 2
    tests = [b.strip() for b in skripte['test'].split('&&')]
    tore = {skripte[z]: z for z in zusatz}
    befehle = [*tests, *tore]
    if len(set(befehle)) != len(befehle):
        print('Ein Befehl steht doppelt in der Kette:', *sorted({b for b in befehle if befehle.count(b) > 1}), sep='\n  ')
        return 1
    if fehlend := vergessene(tests):
        print('Testdateien ohne Platz in der Kette (package.json, scripts.test):', *fehlend, sep='\n  ')
        return 1
    if halb := uebergangene(tests):
        print('Mehrere Testdateien ohne --test, nur die erste liefe (package.json, scripts.test):', *halb, sep='\n  ')
        return 1
    try:
        zeiten = json.loads(ZEITEN.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        zeiten = {}
    plaetze = max(1, int(os.environ.get('PRUEFPLAETZE') or min(4, os.cpu_count() or 4)))

    start = time.time()
    # tsc hält den ganzen Typgraphen im Speicher. Keine Weltaufbauten parallel dazu starten.
    einzeln = [b for b in tests if allein(b)] + [b for b in tore if tore[b] == 'typecheck']
    zugleich = sorted((b for b in befehle if b not in einzeln), key=lambda b: -geschaetzt(b, zeiten))
    ergebnisse = fuehre_aus(zugleich, plaetze) + [lauf(b, 1) for b in einzeln]

    fehler = [e for e in ergebnisse if e.code != 0]
    for e in ergebnisse:  # Berichte der Tore samt Warnungen, wie beim Einzelaufruf.
        if e.befehl in tore and e.code == 0 and e.ausgabe.strip():
            print(f'── {tore[e.befehl]}\n{e.ausgabe.strip()}\n')
    for e in fehler:
        zeilen = e.ausgabe.strip().split('\n')
        print(f'✗ {e.befehl} ({e.code}, {e.dauer:.0f} s)')
        print('\n'.join(zeilen if e.befehl in tore else zeilen[-25:]))
    if '--zeiten' in sys.argv:
        for e in sorted(ergebnisse, key=lambda e: -e.cpu)[:15]:
            print(f'{e.cpu:6.1f} s CPU {e.dauer:6.1f} s {e.speicher_mb:5d} MB  {e.befehl[:100]}')
    if not fehler:
        ZEITEN.parent.mkdir(parents=True, exist_ok=True)
        ZEITEN.write_text(json.dumps({**zeiten, **{e.befehl: round(e.dauer, 2) for e in ergebnisse}}), encoding='utf-8')
    rot = sum(e.befehl in tore for e in fehler)
    print(f'{len(tests) - len(fehler) + rot} von {len(tests)} Testbefehlen bestanden'
          + (f', {len(tore) - rot} von {len(tore)} Toren grün' if tore else '')
          + f', {time.time() - start:.0f} s ({sum(e.cpu for e in ergebnisse):.0f} s CPU, {plaetze} Plätze)')
    return 1 if fehler or len(ergebnisse) != len(befehle) else 0


if __name__ == '__main__':
    if sys.platform == 'win32':  # cp1252 kennt weder ✗ noch ──
        sys.stdout.reconfigure(encoding='utf-8')
    sys.exit(main())
