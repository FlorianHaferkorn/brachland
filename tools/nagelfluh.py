"""Kachelbarer Biberstein aus dem unbeschrifteten Felsrand von Biberklause Brannenburg 2 (CC0).
Aufruf: python tools/nagelfluh.py Biberklause_Brannenburg_2.jpg public/material
"""
from pathlib import Path
import sys
import numpy as np
from PIL import Image, ImageFilter

def backe(quelle: Path, ziel: Path) -> None:
    foto = Image.open(quelle).convert("RGB")
    if foto.size != (4000, 3000):
        raise ValueError("Originalfoto mit 4000 × 3000 Pixeln erforderlich")
    # Links der Tafel liegt über die ganze Höhe derselbe Werkstein. Kein Teil
    # des Gemäldes oder der Beschriftung fließt in die Materialkarten ein.
    roh = np.array(foto.crop((0, 350, 124, 2620)), dtype=float)
    bild = np.zeros((512, 512, 3))
    gewicht = np.zeros((512, 512, 1))
    rng = np.random.default_rng(187009)
    y, x = np.indices((104, 104))
    fenster = np.minimum.reduce([x, y, 103-x, 103-y]).clip(0, 18)/18
    for j in range(6):
        for i in range(6):
            oben = rng.integers(0, len(roh)-104)
            links = rng.integers(0, 20)
            fleck = np.rot90(roh[oben:oben+104, links:links+104], int(rng.integers(4)))
            yy, xx = (y+round(j*512/6)) % 512, (x+round(i*512/6)) % 512
            bild[yy, xx] += fleck*fenster[:,:,None]
            gewicht[yy, xx] += fenster[:,:,None]
    bild /= gewicht
    grau = bild @ np.array([.213, .715, .072])
    # Nur die lokale Ableitung liefert eine Reliefannäherung; das Foto ist keine Höhenmessung.
    def weich(radius):
        gekachelt = Image.fromarray(np.tile(grau.astype('uint8'), (3,3)))
        return np.asarray(gekachelt.filter(ImageFilter.GaussianBlur(radius)), dtype=float)[512:1024,512:1024]
    mittel = weich(18)
    albedo = (bild*(123/(mittel+1))[:,:,None]).clip(0,255).astype('uint8')
    relief = weich(1.4) - mittel
    dx = (np.roll(relief,1,1) - np.roll(relief,-1,1))*.027
    dy = (np.roll(relief,-1,0) - np.roll(relief,1,0))*.027
    normal = np.stack((dx,dy,np.ones_like(dy)), axis=-1)
    normal /= np.linalg.norm(normal,axis=-1,keepdims=True)
    Image.fromarray(albedo).save(ziel/'biberstein-farbe.webp', quality=89)
    Image.fromarray(((normal*.5+.5)*255).astype('uint8')).save(ziel/'biberstein-normal.webp', quality=88)

if __name__ == '__main__':
    backe(Path(sys.argv[1]),Path(sys.argv[2]))
