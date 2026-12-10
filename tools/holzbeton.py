"""Bündelt die CC0-Scans rough_wood und concrete_layers für die Hausoberflächen.
python3 tools/holzbeton.py .cache/cc0 public/material/haus-werkstoff.webp
R = Helligkeitskontrast, GB = Tangenten-Normale XY, A = Rauheit (linear).
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image

KANTE = 512


def lese(datei: Path, modus: str) -> np.ndarray:
    with Image.open(datei) as bild:
        return np.asarray(bild.convert(modus).resize((KANTE, KANTE), Image.Resampling.LANCZOS), dtype=float) / 255


def kachel(basis: Path, name: str, groesse: str) -> Image.Image:
    def kanal(art: str, modus: str = 'L') -> np.ndarray:
        return lese(basis / name / f'{name}_{art}_{groesse}.jpg', modus)

    farbe = kanal('diff')
    farbe = np.clip(.50 + (farbe - np.median(farbe)) * 1.65, .04, .98)
    if name == 'rough_wood':
        hoehe = kanal('disp')
        # 18 mm Nutztiefe über die 2 m breite Aufnahme. Die Bild-y-Achse läuft abwärts.
        faktor = .018 * KANTE / 2
        dx = (np.roll(hoehe, -1, 1) - np.roll(hoehe, 1, 1)) * -.5 * faktor
        dy = (np.roll(hoehe, -1, 0) - np.roll(hoehe, 1, 0)) * .5 * faktor
        norm = np.sqrt(1 + dx * dx + dy * dy)
        nx, ny = dx / norm * .5 + .5, dy / norm * .5 + .5
    else:
        normal = kanal('nor_gl', 'RGB')
        nx, ny = normal[:, :, 0], normal[:, :, 1]
    daten = np.stack((farbe, nx, ny, kanal('rough')), axis=-1)
    return Image.fromarray(np.uint8(np.clip(daten, 0, 1) * 255 + .5))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('quellen', type=Path)
    parser.add_argument('ausgabe', type=Path)
    args = parser.parse_args()
    atlas = Image.new('RGBA', (2 * KANTE, KANTE))
    for i, (name, groesse) in enumerate([('rough_wood', '2k'), ('concrete_layers', '1k')]):
        atlas.paste(kachel(args.quellen, name, groesse), (i * KANTE, 0))
    atlas.save(args.ausgabe, quality=86, method=6, exact=True)
