"""D555: Lückige Grasnarbe in 2-m-Kacheln backen. Aufruf: python3 tools/grasnarbe.py (NumPy, Pillow)."""

import hashlib
import json
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image

WURZEL = Path(__file__).resolve().parents[1]
QUELLE = "sparse_grass"
ROH = WURZEL / ".cache" / "cc0" / QUELLE
ZIEL = WURZEL / "public" / "material"
KANTE = 1024


def hole(url):
    with urlopen(Request(url, headers={"User-Agent": "BRACHLAND-Assetwerkstatt/1"}), timeout=60) as antwort:
        return antwort.read()


def lade(art, dateien):
    eintrag = dateien[art]["2k"]["jpg"]
    pfad = ROH / eintrag["url"].rsplit("/", 1)[1]
    daten = pfad.read_bytes() if pfad.exists() else b""
    if hashlib.md5(daten).hexdigest() != eintrag["md5"]:
        daten = hole(eintrag["url"])
        if hashlib.md5(daten).hexdigest() != eintrag["md5"]:
            raise ValueError(f"Unvollständige Quelldatei: {pfad.name}")
        pfad.write_bytes(daten)
    with Image.open(pfad) as bild:
        if bild.size != (2*KANTE, 2*KANTE):
            raise ValueError(f"Unerwartete Größe: {pfad.name} {bild.size}")
        return np.asarray(bild, dtype=np.float32) / 255


def halbiere(kanal):
    return kanal.reshape(KANTE, 2, KANTE, 2, *kanal.shape[2:]).mean(axis=(1, 3))


def bild(kanal):
    return Image.fromarray(np.rint(np.clip(kanal, 0, 1) * 255).astype(np.uint8))


def backe():
    ROH.mkdir(parents=True, exist_ok=True)
    quelle = ROH / "dateien.json"
    if not quelle.exists():
        quelle.write_bytes(hole(f"https://api.polyhaven.com/files/{QUELLE}"))
    dateien = json.loads(quelle.read_bytes())
    farbe = lade("Diffuse", dateien)
    linear = halbiere(np.where(farbe <= .04045, farbe / 12.92, ((farbe + .055) / 1.055)**2.4))
    albedo = bild(np.where(linear <= .0031308, linear * 12.92, 1.055 * linear**(1 / 2.4) - .055))
    albedo.putalpha(bild(halbiere(lade("Displacement", dateien))))
    albedo.save(ZIEL / "grasnarbe-farbe.webp", quality=89, method=6, exact=True)

    normalen = halbiere(lade("nor_gl", dateien) * 2 - 1)
    normalen /= np.maximum(np.linalg.norm(normalen, axis=2, keepdims=True), 1e-6)
    bild(normalen * .5 + .5).save(ZIEL / "grasnarbe-normal.webp", quality=93, method=6)


if __name__ == "__main__":
    backe()
