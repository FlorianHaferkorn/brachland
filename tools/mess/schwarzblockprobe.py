"""Prüft kurze, nahezu schwarze Rechtecke in einer ungeschnittenen Spielaufnahme.

Aufruf: python tools/mess/schwarzblockprobe.py fahrt.mp4
Ausgabe als JSON, Status 1 bei Fund. Kamera, Vegetation und Bewegtbild bleiben
unverändert. Andere Formen von Flimmern brauchen eine getrennte Prüfung.
"""
import argparse
from collections import deque
import json
from pathlib import Path

import cv2
import numpy as np


def schwarzbloecke(video: Path) -> dict:
    quelle = cv2.VideoCapture(str(video))
    fps = quelle.get(cv2.CAP_PROP_FPS)
    if not quelle.isOpened() or not np.isfinite(fps) or fps <= 0:
        raise ValueError(f'Video nicht lesbar: {video}')
    # Mehrfach ausgegebene Aufnahmeframes können denselben Fehler zeigen.
    abstand = max(1, round(fps * 0.12))
    fenster = deque(maxlen=2 * abstand + 1)
    bilder = 0
    funde = []
    try:
        while True:
            ok, farbe = quelle.read()
            if not ok:
                break
            grau = cv2.cvtColor(farbe, cv2.COLOR_BGR2GRAY)
            bilder += 1
            fenster.append(grau)
            if len(fenster) < fenster.maxlen:
                continue
            mitte = fenster[abstand]
            # Nahezu kein Licht in allen Pixeln einer kompakten Fläche.
            dunkel = cv2.inRange(mitte, 0, 8)
            umrisse, _ = cv2.findContours(dunkel, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            for umriss in umrisse:
                x, y, b, h = cv2.boundingRect(umriss)
                if min(b, h) < 8 or min(b, h) < 0.63 * max(b, h):
                    continue
                if cv2.contourArea(umriss) < 0.83 * (b - 1) * (h - 1):
                    continue
                feld = np.s_[y:y+h, x:x+b]
                schwarz = dunkel[feld] != 0
                if schwarz.mean() < 0.85:
                    continue
                # Ein Fenster oder ein Schatten darf dunkel bleiben. Beide
                # Nachbarzeiten müssen am Ort des Blocks deutlich heller sein.
                vorher = fenster[0][feld]
                nachher = fenster[-1][feld]
                if min(np.mean(vorher[schwarz] > 20), np.mean(nachher[schwarz] > 20)) < 0.68:
                    continue
                # Bei einem Kameraschwenk wandert auch ein schwarzes Fenster.
                # Suche seine Kontur mitsamt dem schmalen Rahmen im Nachbarbild.
                bildh, bildb = mitte.shape
                rand = 4
                if x < rand or y < rand or x+b+rand > bildb or y+h+rand > bildh:
                    continue
                muster = mitte[y-rand:y+h+rand, x-rand:x+b+rand]
                suchweite = max(64, bildb // 6)
                suche = np.s_[max(0, y-rand-suchweite):y+h+rand+suchweite,
                              max(0, x-rand-suchweite):x+b+rand+suchweite]
                def wandert_mit(bild):
                    feld = bild[suche]
                    _, aehnlich, _, (mx, my) = cv2.minMaxLoc(
                        cv2.matchTemplate(feld, muster, cv2.TM_CCOEFF_NORMED))
                    innen = feld[my+rand:my+rand+h, mx+rand:mx+rand+b]
                    return aehnlich > 0.7 and np.mean(innen[schwarz] < 16) > 0.65
                if wandert_mit(fenster[0]) or wandert_mit(fenster[-1]):
                    continue
                index = bilder - 1 - abstand
                funde.append({'bild': index, 'sekunde': round(index / fps, 4),
                              'x': x, 'y': y, 'breite': b, 'hoehe': h})
    finally:
        quelle.release()
    if bilder < 2 * abstand + 1:
        raise ValueError('Zu wenige Bilder für den zeitlichen Vergleich.')
    return {'video': video.name, 'bilder': bilder, 'fps': fps, 'abstandBilder': abstand,
            'betroffeneBilder': len({f['bild'] for f in funde}), 'funde': funde}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('video', type=Path)
    ergebnis = schwarzbloecke(parser.parse_args().video)
    print(json.dumps(ergebnis, ensure_ascii=False, indent=2))
    raise SystemExit(1 if ergebnis['funde'] else 0)
