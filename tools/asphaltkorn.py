"""Packt vier deckungsgleiche 1K-Karten von Poly Havens worn_asphalt (CC0).
Aufruf: python3 tools/asphaltkorn.py .cache/cc0/worn_asphalt public/material/asphalt-korn.webp
R: Kornhelligkeit relativ zur mittleren Albedo, G: AO, B: Rauheit, A: Höhe.
"""
import argparse
from pathlib import Path

from PIL import Image, ImageStat


def packe(ordner: Path, ausgabe: Path) -> None:
    def kanal(art: str) -> Image.Image:
        with Image.open(ordner / f'worn_asphalt_{art}_1k.jpg') as bild:
            return bild.convert('L')

    hell = kanal('diff')
    mittel = ImageStat.Stat(hell).mean[0]
    hell = hell.point(lambda wert: 128 * wert / mittel)
    # Feinere Helligkeits- und Höhenabstufung als für Rauheit und Porenschatten.
    def stufen(band: Image.Image, schritt: int) -> Image.Image:
        return band.point(lambda wert: min(255, schritt * round(wert / schritt)))

    bild = Image.merge('RGBA', (stufen(hell, 3), stufen(kanal('ao'), 8),
                                stufen(kanal('rough'), 4), stufen(kanal('disp'), 4)))
    # Verlustfrei erhält unabhängige Datenkanäle ohne Farbunterabtastung.
    bild.save(ausgabe, lossless=True, method=6, exact=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('quellen', type=Path)
    parser.add_argument('ausgabe', type=Path)
    args = parser.parse_args()
    packe(args.quellen, args.ausgabe)
