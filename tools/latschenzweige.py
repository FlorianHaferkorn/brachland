"""Pinus-mugo-Triebe aus Nadelpaaren für den Moorwald. Eigenes Bildmaterial.
Aufruf: python3 tools/latschenzweige.py <ausgabe.webp> (Pillow).
Ein Feld zeigt einen etwa hand- bis unterarmlangen Abschnitt mit Seitenknospen.
"""
from math import cos, sin, pi
from pathlib import Path
from random import Random
import sys
from PIL import Image, ImageDraw


def zweig(saat: int) -> Image.Image:
    r = Random(saat)
    seite = 768
    bild = Image.new("RGBA", (seite, seite))
    stift = ImageDraw.Draw(bild)

    def xy(x: float, y: float) -> tuple[int, int]:
        return round(x * seite), round(y * seite)

    def farbe(hell: int) -> tuple[int, int, int]:
        return 63 + hell, 80 + hell, 46 + hell

    def trieb(x0: float, y0: float, winkel: float, lang: float, alt: float) -> None:
        dx, dy = sin(winkel), -cos(winkel)
        links = (cos(winkel), sin(winkel))
        def ort(t: float, seit: float = 0) -> tuple[int, int]:
            return xy(x0 + t*lang*dx + seit*links[0], y0 + t*lang*dy + seit*links[1])
        stift.line([ort(0), ort(1)], fill=(108, 91, 62), width=max(2,round(lang*14)))
        # Nadeln aus den gemeinsamen Scheiden, spiralig um den dies- und vorjährigen Trieb.
        paare = round(200*lang)
        start = r.random()*2*pi
        for n in range(paare):
            t = alt + (1-alt)*(n + .5)/paare
            az = start + n*2.400 + r.uniform(-.24,.24)
            radius = r.uniform(.065,.124) * (1 - .39*t*t)
            for spreiz in (-.11, .13):
                seite_ = radius * sin(az + spreiz)
                vor = radius * (.40 + .38 * t + .26 * cos(az))
                breite = max(1, round(r.uniform(.0028,.0048) * seite))
                hell = round(7 + 15*cos(az) + 10*t + r.uniform(-8,8))
                stift.line([ort(t), ort(t+vor*.39/lang, seite_*.63),
                            ort(t+vor/lang, seite_)], fill=farbe(hell), width=breite)
        # Kleine rotbraune Endknospe mit hellen Schuppenrändern.
        stift.line([ort(.98),ort(1.025)],fill=(144,111,70),width=4)

    x0 = r.uniform(.46,.54)
    a = r.uniform(-.18,.18)
    for se in (-1,1):
        for i in range(2):
            t = .16 + .34*i + r.uniform(-.06,.06)
            trieb(x0+sin(a)*t,.955-cos(a)*t, se*r.uniform(.51,.91), (.54-.16*i)*r.uniform(.82,1.10),.17)
    trieb(x0,.955,a,.82,.22)
    return bild.resize((128,128), Image.Resampling.LANCZOS)


def main(ziel: Path) -> None:
    atlas = Image.new("RGBA", (512,512))
    for k in range(16):
        atlas.paste(zweig(15671+k*31), ((k%4)*128, (k//4)*128))
    atlas.save(ziel,format="WEBP",quality=91,alpha_quality=100,method=6)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
