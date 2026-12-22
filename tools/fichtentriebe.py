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
                lang = rnd.uniform(.011,.023) * (.65 + .35*math.sin(math.pi*t)) * (1 if klein else 1.12)
                r = rnd.uniform(.62, 1.0)*s
                ende = (n[0]+lang*(rx*.55-ry*r), n[1]+lang*(ry*.55+rx*r))
                hell = farbgang + rnd.randint(-12,14) + round(7*t)
                strich(n, ende, (61+hell,76+hell,50+hell,255), rnd.uniform(.0024,.0050))

    # D748: Seitentriebe stehen fast gegenständig in Scheinquirlen mit Luft dazwischen, ihre Längen schwanken stark und
    # die Spitze bleibt ganz im Bild. Der geschlossene, oben abgeschnittene Kegel davor las sich nah als Papierfächer.
    basis=(.50,.985)
    spitz=(.50+rnd.uniform(-.07,.07),.075)
    teile=[]
    quirle=rnd.randint(10,13)
    for i in range(quirle):
        u=.05+.86*(i+rnd.uniform(-.22,.22)+.3)/quirle
        n=punkt(basis,spitz,u)
        for s in (-1,1):
            if rnd.random()<.07 and i>1:
                continue   # abgebrochener Trieb
            breit=(.095+.385*(1-u)**.72)*rnd.uniform(.62,1.08)
            e=(n[0]+s*breit, n[1]-breit*rnd.uniform(.42,.78)-.015)
            e=(min(.985,max(.015,e[0])),max(.02,e[1]))
            teile.append((n,e,rnd.randint(-17,9),s))
    for n,e,fg,s in sorted(teile,key=lambda v:v[2]):
        l=math.hypot(e[0]-n[0],e[1]-n[1])
        rx,ry=(e[0]-n[0])/l,(e[1]-n[1])/l
        for j in range(max(2,round(l*17))):
            t=(j+rnd.uniform(.35,.95))/max(2,round(l*17))
            a=punkt(n,e,min(t,.94))
            q=-1 if j%2 else 1
            spanne=rnd.uniform(.045,.085)*(1.-.50*t)*min(1,l/.2)
            b=(a[0]+spanne*(rx*.78-q*ry*.60),a[1]+spanne*(ry*.78+q*rx*.60))
            nadeln(a,b,fg+rnd.randint(-6,5)+round(9*t),True)   # innen dunkel, aussen jüngere Nadeln
        nadeln(n,e,fg,False)
    strich(basis,spitz,(94,83,56,255),.010)
    nadeln(punkt(basis,spitz,.40),spitz,8,False)
    return bild.resize((256,256), Image.Resampling.LANCZOS)


def main(ziel):
    atlas=Image.new("RGBA",(1024,1024))
    for k in range(16):
        atlas.paste(feld(874+k*23),(k%4*256,k//4*256))
    atlas.save(ziel,format="WEBP",quality=90,alpha_quality=100,method=6)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
