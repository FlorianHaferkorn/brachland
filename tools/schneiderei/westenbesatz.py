"""D1682. Zuschnitte im Fadenlauf des Vorderteils. Alle Maße in m, Massen in kg.

Der Flicken und die beiden Taschen folgen den Dreiecken der Weste. Die Lage
im Flachschnitt bestimmt sowohl die Gewichtsverteilung als auch die Kontur.
"""
from __future__ import annotations

from dataclasses import dataclass
from math import cos, sin

import figur
from schnitt import Schnitt, zwischen

KNOPFMASSE = .00028  # Setzung je Hornknopf, 11,6 mm Durchmesser
RAPPORT = .160  # Kantenlänge der quadratischen Stoffprobe


@dataclass(frozen=True)
class Auflage:
    name: str
    seite: int
    mitte: tuple[float, float]
    breite: float
    hoehe: float
    winkel: float
    dicke: float
    gewicht: float  # kg/m²
    unterbau: float = 0.

    def lokal(self, punkt):
        x = self.seite*punkt[0]-self.mitte[0]
        y = punkt[1]-self.mitte[1]
        c, s = cos(self.winkel), sin(self.winkel)
        return x*c+y*s+self.breite/2, y*c-x*s+self.hoehe/2


def zuschnitte(loden: float, dicke: float, eigene=None) -> list[Auflage]:
    if eigene is not None:
        # Leisten der Figur, je [Name, Seite, Mitte, Breite, Höhe, Winkel] (D1767).
        return [Auflage(n,k,tuple(m),b,h,w,dicke,loden) for n,k,m,b,h,w in eigene]
    # Setzungen nach der Vorlage. Die Leiste deckt die oberen 21 mm
    # der Tasche. Der linke Brustflicken ist um rund 12 Grad gedreht.
    teile = [Auflage('Brustflicken',1,(.123,.164),.039,.046,-.21,.0011,.245)]
    for seite,z in ((1,'+'),(-1,'-')):
        winkel = -.065
        mitte = (.154,.467)
        teile.append(Auflage('Hüfttasche'+z,seite,mitte,.105,.132,winkel,dicke,loden))
        weg = (.132-.021)/2
        oben = mitte[0]+weg*sin(winkel),mitte[1]-weg*cos(winkel)
        teile.append(Auflage('Leiste'+z,seite,oben,.105,.021,winkel,dicke,loden,dicke))
    return teile


def knopfmarken(s: Schnitt, z: str):
    """Feste Nähstellen im Schnitt. Die Last folgt der jeweiligen Marke."""
    zahl, anfang, rand = figur.tafel('weste')['knoepfe']
    spur = s.wege['Knöpfe'+z]
    laenge = s.mass(spur)
    for j in range(zahl):
        rest = anfang+j*(laenge-rand)/(zahl-1)
        for a,b in zip(spur,spur[1:]):
            d = s.abstand(a,b)
            if rest <= d:
                yield a,b,rest/d
                break
            rest -= d


def ausschnitt(s: Schnitt, teil: Auflage):
    """Dreiecke an vier Geraden abschneiden. Baryzentrische Anteile mitführen."""
    punkte = s.teile['Vorderteil'+('+' if teil.seite>0 else '-')]
    ort = {i:teil.lokal(s.flach[i]) for i in punkte}
    grenzen = ((0,0.,1),(0,teil.breite,-1),(1,0.,1),(1,teil.hoehe,-1))
    for f in s.flaechen:
        if f[0] not in ort:
            continue
        polygon = [(*ort[i],float(k==0),float(k==1),float(k==2)) for k,i in enumerate(f)]
        for achse,grenze,richtung in grenzen:
            neu = []
            a = polygon[-1]
            for b in polygon:
                da,db = ((p[achse]-grenze)*richtung for p in (a,b))
                if da*db < 0:
                    neu.append(zwischen(a,b,da/(da-db)))
                if db >= 0:
                    neu.append(b)
                a = b
            polygon = neu
            if len(polygon)<3:
                break
        for k in range(2,len(polygon)):
            a,b,c = polygon[0],polygon[k-1],polygon[k]
            flaeche = abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/2
            if flaeche > 1e-14:
                yield f,(a,b,c),flaeche


def zusatzlast(s: Schnitt, teile: list[Auflage]) -> dict[int,float]:
    """Flächenlast je Dreieck auf die ursprünglichen drei Stoffpunkte verteilen."""
    last = {}
    for teil in teile:
        for f,dreieck,flaeche in ausschnitt(s,teil):
            for k,i in enumerate(f):
                anteil = sum(p[2+k] for p in dreieck)/3
                last[i] = last.get(i,0.)+anteil*flaeche*teil.gewicht
    for a,b,t in knopfmarken(s,'-'):
        last[a] = last.get(a,0.)+(1-t)*KNOPFMASSE
        last[b] = last.get(b,0.)+t*KNOPFMASSE
    return last


def stoffprobe(flicken: bool):
    """Kachelbare sRGB-Farbkarte. Melierung und Faserverlauf, keine Falten."""
    import numpy as np
    zufall = np.random.default_rng(1682)
    n = 1024
    achse = np.arange(n,dtype=np.float32)/n

    def melierung(zahl):
        # Periodische bilineare Abtastung, unabhängig vom Rand der Kachel.
        feld = zufall.standard_normal((zahl,zahl)).astype(np.float32)
        i = (achse*zahl).astype(np.int32)
        t = achse*zahl-i.astype(np.float32)
        j = (i+1)%zahl
        x = feld[:,i]*(1-t)+feld[:,j]*t
        return x[i,:]*(1-t[:,None])+x[j,:]*t[:,None]

    ton = 1+.067*melierung(13)+.087*melierung(48)+.115*melierung(164)
    ton += .085*zufall.standard_normal((n,n))
    if flicken:
        # Leinwandbindung mit 0,8 mm Fadenabstand, je Kreuzung abwechselnd oben.
        welle = np.cos(200*np.pi*achse)
        ton += .30*(welle[:,None]*welle[None,:])+.12*np.cos(400*np.pi*achse)
        grund = (.348,.290,.233)
    else:
        # Kurze gekräuselte Wollfasern, 0,7 bis 4,5 mm lang. Die Helligkeit
        # steht für die vom Pixel erfasste Teilfläche der Faser.
        zahl = 31000
        x,y = zufall.uniform(0,n,(2,zahl))
        w = zufall.uniform(0,2*np.pi,zahl)
        bogen = zufall.uniform(-2.6,2.6,zahl)
        laenge = zufall.uniform(.0007,.0045,zahl)*n/RAPPORT
        farbe = zufall.choice([-.19,.20,.63],zahl,p=[.49,.41,.10])
        for k in range(30):
            aktiv = k<laenge
            np.add.at(ton,(y[aktiv].astype(int)%n,x[aktiv].astype(int)%n),farbe[aktiv])
            w += bogen/laenge
            x += np.cos(w)
            y += np.sin(w)
        grund = (.128,.142,.109)
    rgba = np.ones((n,n,4),dtype=np.float32)
    rgba[:,:,:3] = np.clip(ton,.32,2.5)[:,:,None]*grund
    return rgba


def bahn(s: Schnitt, teil: Auflage):
    """Gemeinsame Punkte entlang der Schnittlinien, gerichteter Außenrand."""
    index, punkte, flaechen, rand = {}, [], [], {}
    for f,dreieck,_ in ausschnitt(s,teil):
        ecken = []
        for x,y,*anteile in dreieck:
            ort = round(x,10),round(y,10)
            if ort not in index:
                index[ort] = len(punkte)
                punkte.append((ort,f,anteile))
            ecken.append(index[ort])
        flaechen.append(tuple(ecken))
        for a,b in zip(ecken,ecken[1:]+ecken[:1]):
            if (b,a) in rand:
                del rand[b,a]
            else:
                rand[a,b] = True
    return punkte,flaechen,list(rand)


def stichmarken(teil: Auflage, punkte, rand):
    """Stichabstand im Zuschnitt unabhängig von den angeschnittenen Dreiecken."""
    flicken = teil.name == 'Brustflicken'
    for a,b in rand:
        p,q = punkte[a][0],punkte[b][0]
        if teil.name.startswith('Hüfttasche') and max(p[1],q[1]) == 0:
            continue
        achse = 0 if p[1]==q[1] else 1
        laenge = (teil.breite,teil.hoehe)[achse]
        zahl = round(laenge/(.0065 if flicken else .004))
        for k in range(zahl):
            punkt = (k+.5)*laenge/zahl
            if min(p[achse],q[achse]) <= punkt < max(p[achse],q[achse]):
                yield a,b,(punkt-p[achse])/(q[achse]-p[achse])
