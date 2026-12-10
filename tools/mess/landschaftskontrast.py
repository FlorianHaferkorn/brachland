"""Vergleicht die mittleren Spielbilder gleich gefahrener D552-Kameras, Ausgabe als JSON.
Aufruf: python landschaftskontrast.py <Kameraordner> … (Pillow und NumPy).
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image


def messung(ordner: Path) -> dict:
    with Image.open(ordner / 'blick-18.jpg') as bild:
        if bild.size != (1120, 630):
            raise ValueError(f'{ordner}: Originalbild 1120 × 630 erforderlich')
        rgb = np.asarray(bild.convert('RGB'), dtype=np.float64) / 255
    linear = np.where(rgb <= .04045, rgb / 12.92, ((rgb + .055) / 1.055) ** 2.4)
    gewicht = [.2126, .7152, .0722]
    dunkel, hell = np.percentile(linear[330:602, 53:1067] @ gewicht, [10, 90])
    return {
        'ort': str(ordner),
        'vordergrundBlenden': round(float(np.log2(hell / dunkel)), 2) if dunkel > 0 else None,
        'vordergrundMedian255': round(float(np.median(rgb[345:588, 90:1030] @ gewicht) * 255), 2),
        'schwarzProzent': round(float(np.mean(np.max(rgb, axis=2) <= 2 / 255) * 100), 4),
        'weissProzent': round(float(np.mean(np.min(rgb, axis=2) >= 253 / 255) * 100), 4),
    }


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('kamera', type=Path, nargs='+')
    print(json.dumps([messung(p) for p in parser.parse_args().kamera], ensure_ascii=False, indent=2))
