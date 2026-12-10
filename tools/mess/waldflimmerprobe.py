"""Prüft die kontinuierliche Sulzberg-Kamerafahrt auf großflächige Helligkeitssprünge.

Je Übergang das vorige Bild mit optischem Fluss auf das aktuelle ausrichten.
Das Vorzeichen bleibt beim Mitteln erhalten. Hell und dunkel zitternde
Blattkanten haben dadurch weniger Gewicht als eine verschwindende Baumgruppe.
Eine Spalte entspricht einem Sechstel der Bildbreite, eine Zeile einem
Fünftel der Höhe. Status 1 ab drei gleichzeitig gleichsinnig springenden
Feldern (je mindestens sechs Graustufen von 255). Benötigt OpenCV und NumPy.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np


def waldflimmern(pfad: Path) -> dict:
    video = cv2.VideoCapture(str(pfad))
    fps = video.get(cv2.CAP_PROP_FPS)
    if not video.isOpened() or not np.isfinite(fps) or fps <= 0:
        raise ValueError(f'Video nicht lesbar: {pfad}')
    alt = None
    bilder = 0
    maximum = 0.0
    sprungbilder = []
    try:
        while True:
            ok, farbe = video.read()
            if not ok:
                break
            bild = cv2.resize(cv2.cvtColor(farbe, cv2.COLOR_BGR2GRAY), (336, 190),
                              interpolation=cv2.INTER_AREA)
            if alt is None:
                yy, xx = np.indices(bild.shape, dtype=np.float32)
            else:
                fluss = cv2.calcOpticalFlowFarneback(bild, alt, None, .5, 3, 17, 3, 5, 1.2, 0)
                vorgaenger = cv2.remap(alt, xx + fluss[:, :, 0], yy + fluss[:, :, 1],
                                       cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
                differenz = bild.astype(np.float32) - vorgaenger
                raster = cv2.resize(differenz, (6, 5), interpolation=cv2.INTER_AREA)
                maximum = max(maximum, float(np.max(np.abs(raster))))
                for vorzeichen in (1, -1):
                    zeilen, spalten = np.where(vorzeichen * raster >= 6)
                    if len(zeilen) >= 3:
                        sprungbilder.append({
                            'bild': bilder, 'sekunde': round(bilder / fps, 3),
                            'richtung': 'heller' if vorzeichen > 0 else 'dunkler',
                            'felder': [[int(x), int(y)] for y, x in zip(zeilen, spalten)],
                            'staerkstesFeld': round(float(vorzeichen * (vorzeichen * raster).max()), 2),
                        })
            bilder += 1
            alt = bild
    finally:
        video.release()
    if bilder < 3:
        raise ValueError('Mindestens drei aufeinanderfolgende Bilder erforderlich.')
    return {'bilder': bilder, 'fps': round(fps, 3), 'maxFeldsprung': round(maximum, 2),
            'spruenge': sprungbilder}


if __name__ == '__main__':
    argumente = argparse.ArgumentParser(description=__doc__)
    argumente.add_argument('video', type=Path)
    ergebnis = waldflimmern(argumente.parse_args().video)
    print(json.dumps(ergebnis, indent=2, ensure_ascii=False))
    raise SystemExit(1 if ergebnis['spruenge'] else 0)
