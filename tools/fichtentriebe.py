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
    seite = 1536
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
    # D1090: Gerade, parallele Triebe wurden ab etwa 8 m zu Stäben mit Schlitzen, wie ausgestanzt. Echte Seitentriebe sind
    # gebogen, stehen verschieden steil und tragen selbst Zweige, die in die Lücke zum Nachbartrieb reichen.
    basis=(.50,.985)
    spitz=(.50+rnd.uniform(-.07,.07),.075)
    teile=[]
    quirle=rnd.randint(12,15)
    for i in range(quirle):
        u=.04+.88*(i+rnd.uniform(-.40,.40)+.3)/quirle
        n=punkt(basis,spitz,max(.02,u))
        for s in (-1,1):
            if rnd.random()<.09 and i>1:
                continue   # abgebrochener Trieb
            breit=(.095+.385*(1-u)**.72)*rnd.uniform(.45,1.08)
            steil=rnd.uniform(.28,1.05)
            m=(n[0]+s*breit*.52, n[1]-breit*steil*.36-.008)
            e=(n[0]+s*breit, n[1]-breit*steil*rnd.uniform(.80,1.25)-.015)
            e=(min(.985,max(.015,e[0])),max(.02,e[1]))
            teile.append((n,m,e,rnd.randint(-17,9)))
    for n,m,e,fg in sorted(teile,key=lambda v:v[3]):
        l=math.hypot(m[0]-n[0],m[1]-n[1])+math.hypot(e[0]-m[0],e[1]-m[1])
        zahl=max(2,round(l*19))
        for j in range(zahl):
            t=min((j+rnd.uniform(.2,1.))/zahl,.95)
            v,w=(n,m) if t<.5 else (m,e)
            a=punkt(v,w,(t%.5)*2)
            ll=max(1e-6,math.hypot(w[0]-v[0],w[1]-v[1])); rx,ry=(w[0]-v[0])/ll,(w[1]-v[1])/ll
            q=-1 if j%2 else 1
            spanne=rnd.uniform(.040,.125)*(1.-.45*t)*min(1,l/.2)
            auf=rnd.uniform(.45,.85)
            b=(a[0]+spanne*(rx*.72-q*ry*auf),a[1]+spanne*(ry*.72+q*rx*auf))
            if .01<b[0]<.99 and .01<b[1]<.99:
                nadeln(a,b,fg+rnd.randint(-8,6)+round(9*t),True)   # innen dunkel, aussen jüngere Nadeln
        nadeln(n,m,fg,False); nadeln(m,e,fg+4,False)
    strich(basis,spitz,(94,83,56,255),.010)
    nadeln(punkt(basis,spitz,.40),spitz,8,False)
    # D1090: 512 statt 256 Bildpunkte je Zweig. Mit 3,5 mm je Bildpunkt verschmolzen die 2 mm dicken Nadeln zu gelochten Platten.
    return bild.resize((512,512), Image.Resampling.LANCZOS)


def main(ziel):
    atlas=Image.new("RGBA",(2048,2048))
    for k in range(16):
        atlas.paste(feld(874+k*23),(k%4*512,k//4*512))
    atlas.save(ziel,format="WEBP",quality=85,alpha_quality=100,method=6)


if __name__ == "__main__":
    main(Path(sys.argv[1]))
