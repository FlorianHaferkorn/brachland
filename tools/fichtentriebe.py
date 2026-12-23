"""Eigenes Fichten-Zweigbild für nahe und mittlere Waldmodelle sowie deren Fernbake.
Aufruf: python tools/fichtentriebe.py public/material/wald-fichtentrieb.webp
Die 16 Felder zeigen 0,6–0,9 m benadeltes Zweigende. Die Ausgabe benutzt Pillow.
"""
import math
import random
import sys
from pathlib import Path
from PIL import Image, ImageDraw


def feld(saat):
    rnd = random.Random(saat)
    seite = 768
    bild = Image.new("RGBA", (seite, seite))
    stift = ImageDraw.Draw(bild)

    def xy(p):
        return tuple(round(w * seite) for w in p)

    def punkt(a, b, t):
        return (a[0]*(1-t)+b[0]*t, a[1]*(1-t)+b[1]*t)

    def strich(a, b, farbe, dicke):
        stift.line([xy(a), xy(b)], fill=farbe, width=max(1, round(dicke*seite)))

    def nadeln(a, b, farbgang, klein):
        dx, dy = b[0]-a[0], b[1]-a[1]
        l = math.hypot(dx, dy)
        if l < .006:
            return
        rx, ry = dx/l, dy/l
        strich(a, b, (70+farbgang, 66+farbgang, 41+farbgang, 255), .005 if klein else .007)
        for k in range(max(3, round(l*170))):
            t = (k+rnd.random())/max(3, round(l*170))
            n = punkt(a,b,t)
            for s in (-1, 1):
                lang = rnd.uniform(.015,.033) * (.65 + .35*math.sin(math.pi*t)) * (1 if klein else 1.12)
                r = rnd.uniform(.62, 1.0)*s
                ende = (n[0]+lang*(rx*.55-ry*r), n[1]+lang*(ry*.55+rx*r))
                hell = farbgang + rnd.randint(-12,14) + round(7*t)
                strich(n, ende, (61+hell,76+hell,50+hell,255), rnd.uniform(.0028,.0066))

    basis=(.51,.97)
    spitz=(.49+rnd.uniform(-.13,.13),.04)
    teile=[]
    for i in range(19):
        u=(i+rnd.uniform(.07,.55))/20
        n=punkt(basis,spitz,u)
        for s in (-1,1):
            breit=(.055+.325*(1-u)**.68)*rnd.uniform(.73,1.08)
            e=(n[0]+s*breit, n[1]-(.064+.15*(1-u))*rnd.uniform(.72,1.25))
            teile.append((n,e,rnd.randint(-13,15),s))
    # Tief liegende Triebe zuerst, helle Neutriebe und der Leittrieb zuletzt.
    for n,e,fg,s in sorted(teile,key=lambda v:v[2]):
        for j in range(6):
            t=(j+rnd.uniform(.12,.85))/6
            a=punkt(n,e,t)
            q=(-1 if j%2 else 1)
            spanne=rnd.uniform(.041,.094)*(1.-.41*t)
            b=(a[0]+s*spanne*.69+q*spanne*.60,a[1]-spanne*.90+q*spanne*.24)
            nadeln(a,b,fg+rnd.randint(-7,6),True)
        nadeln(n,e,fg,False)
    strich(basis,spitz,(94,83,56,255),.009)
    nadeln(punkt(basis,spitz,.55),spitz,13,False)
    return bild.resize((256,256), Image.Resampling.LANCZOS)


def main(ziel):
    atlas=Image.new("RGBA",(1024,1024))
    for k in range(16):
        atlas.paste(feld(874+k*23),(k%4*256,k//4*256))
    atlas.save(ziel,format="WEBP",quality=90,alpha_quality=100,method=6)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
