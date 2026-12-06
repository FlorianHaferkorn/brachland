"""Prüft die beiden geraden Nässekanten im mittleren Bild der festen Grabenkamera.

Aufruf: python tools/mess/mooruferprobe.py <Ausgabe von ortsblick.mjs für hochrunst.json#grabenfahrt>
Benötigt Pillow. Das Ergebnis gilt für diese Tageslichtfahrt in Fahlmoos.
"""
import argparse
import json
from pathlib import Path
from statistics import median

from PIL import Image


def pruefe(ordner: Path) -> dict:
    akte = Path(__file__).resolve().parents[1] / 'ort' / 'hochrunst.json'
    soll = json.loads(akte.read_text())['grabenfahrt']
    bericht = json.loads((ordner / 'bericht.json').read_text())
    if bericht['probe'] != soll or bericht['fehler']:
        raise ValueError('Erforderlich ist die fehlerfreie, unveränderte Hochrunst-Grabenkamera.')
    ergebnisse = []
    with Image.open(ordner / 'blick-35.jpg') as bild:
        if bild.size != (1120, 630):
            raise ValueError('Die Grabenkamera benötigt 1120 × 630 Pixel.')
        pixel = bild.convert('L').load()
        for links, rechts, kante in [(299, 373, 366), (402, 458, 295)]:
            spruenge = []
            for x in range(links, rechts + 1):
                oben = sum(pixel[x, y] for y in range(kante - 4, kante)) / 4
                unten = sum(pixel[x, y] for y in range(kante, kante + 4)) / 4
                spruenge.append(abs(oben - unten))
            ergebnisse.append(median(spruenge))
    # D550 liegt unter 14 Graustufen, die sichtbare Rasterstufe des ersten D551-Baus über 22.
    return {'spruenge': ergebnisse, 'grenze': 18, 'bestanden': max(ergebnisse) <= 18}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ordner', type=Path)
    ergebnis = pruefe(parser.parse_args().ordner)
    print(json.dumps(ergebnis, ensure_ascii=False))
    raise SystemExit(0 if ergebnis['bestanden'] else 1)
