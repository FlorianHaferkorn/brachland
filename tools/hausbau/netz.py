"""Ortsunabhängige Bauteilnetze. Meter, rechtshändig, Faser in UV-Richtung V."""
from __future__ import annotations

import math
import random
from dataclasses import dataclass

Punkt = tuple[float, float, float]
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)


def plus(a, b):
    return tuple(x+y for x, y in zip(a, b))


def minus(a, b):
    return tuple(x-y for x, y in zip(a, b))


def mal(a, k):
    return tuple(x*k for x in a)


def kreuz(a, b):
    x, y, z = a
    u, v, w = b
    return y*w-z*v, z*u-x*w, x*v-y*u


def einheit(a):
    return mal(a, 1 / math.hypot(*a))


def drehe_y(w):
    c, s = math.cos(w), math.sin(w)
    return (c, 0, -s), Y, (s, 0, c)


@dataclass(frozen=True)
class Lage:
    ort: Punkt = (0, 0, 0)
    achsen: tuple[Punkt, Punkt, Punkt] = (X, Y, Z)

    def punkt(self, p):
        a, b, c = self.achsen
        x, y, z = p
        return tuple(v + x*i + y*j + z*k for v, i, j, k in zip(self.ort, a, b, c))

    def lokal(self, p):
        """Orthogonale Achsen, daher genügt die transponierte Drehung."""
        d = minus(p,self.ort)
        return tuple(sum(u*v for u,v in zip(d,achse)) for achse in self.achsen)


class Netz:
    def __init__(self, blatt: dict, stufe: int, fassung: str, saat: str):
        self.b = blatt
        self.stufe = stufe
        self.rng = random.Random(saat)
        self.flick = fassung == 'geflickt'
        self.bruch = fassung == 'kaputt'
        self.fase = blatt['holz']['fase'] if stufe == 0 else 0
        self.fugen = blatt['holz']['fuge']
        self.flaechen = []
        # Teilflächen eines längs unterteilten Bretts teilen Los und UV-Maße.
        self.brettteile = {}
        self.werkstueck = {}
        self.lage = Lage()
        self.brettlage = Lage()

    @property
    def dreiecke(self):
        return sum(len(p)-2 for _, p, _ in self.flaechen)

    def flaeche(self, stoff, punkte, uv=None):
        if uv is None:
            v = kreuz(minus(punkte[1], punkte[0]), minus(punkte[2], punkte[0]))
            achse = max(range(3), key=lambda i: abs(v[i]))
            uv = [(p[int(achse == 0)], p[1 if achse == 2 else 2]) for p in punkte]
        self.flaechen.append((stoff, [self.lage.punkt(p) for p in punkte], uv))

    def box(self, stoff, mitte, mass, fase=False, achse=None, hirn=False, nur_vorne=False):
        """Prisma mit wahlweise vier gebrochenen Längskanten und eigenem Hirnschnitt."""
        if min(mass) <= 0:
            raise ValueError(f'{stoff}: ungültiger Querschnitt {mass}')
        i = achse if achse is not None else max(range(3), key=mass.__getitem__)
        j, k = (i+1) % 3, (i+2) % 3
        a, b, h = mass[j]/2, mass[k]/2, mass[i]/2
        f = min(self.fase, a*0.42, b*0.42) if fase else 0
        ring = ([(-a+f,-b),(a-f,-b),(a,-b+f),(a,b-f),(a-f,b),(-a+f,b),(-a,b-f),(-a,-b+f)]
                if f else [(-a,-b),(a,-b),(a,b),(-a,b)])
        if f and nur_vorne:
            # Die Rückseite bekommt die kleinere Cycles-Fase.
            ring = [*ring[:3],(a,b),(-a,b),ring[-1]]
        def ende(z):
            e = []
            for u, v in ring:
                p = list(mitte)
                p[i] += z
                p[j] += u
                p[k] += v
                e.append(tuple(p))
            return e
        unten, oben = ende(-h), ende(h)
        kappe = 'hirn' if hirn else stoff
        anfang = len(self.flaechen)
        self.flaeche(kappe, unten[::-1], ring[::-1])
        self.flaeche(kappe, oben, ring)
        u, v = self.rng.random(), self.rng.random()
        for t in range(len(ring)):
            s = t-1
            r = u + math.dist(ring[s], ring[t])
            self.flaeche(stoff, [unten[s], unten[t], oben[t], oben[s]],
                         [(u,v),(r,v),(r,v+2*h),(u,v+2*h)])
            u = r
        for nr in range(anfang,len(self.flaechen)):
            self.werkstueck[nr] = anfang

    def stab(self, stoff, start, ende, radius, zahl=8, hirn=False):
        """Zylinder zwischen zwei Punkten, etwa für Kloben, Nägel und Fallrohr."""
        d = einheit(minus(ende, start))
        a = einheit(kreuz(d, X if abs(d[0]) < 0.9 else Z))
        b = kreuz(d, a)
        profil = [(radius*math.cos(math.tau*i/zahl), radius*math.sin(math.tau*i/zahl))
                  for i in range(zahl)]
        ring = [plus(mal(a,u), mal(b,v)) for u,v in profil]
        p, q = [[plus(o,r) for r in ring] for o in (start, ende)]
        self.flaeche('hirn' if hirn else stoff, p[::-1], profil[::-1])
        self.flaeche('hirn' if hirn else stoff, q, profil)
        for i in range(zahl):
            breite = math.tau*radius/zahl
            laenge = math.dist(start,ende)
            u = i*breite
            self.flaeche(stoff, [p[i-1], p[i], q[i], q[i-1]],
                         [(u,0),(u+breite,0),(u+breite,laenge),(u,laenge)])

    def brett_uv(self, index):
        """Stücknummer und Breitenanteil auch über gebogene Teilflächen."""
        _, _, uv = self.flaechen[index]
        us, vs = zip(*uv)
        nummer = self.werkstueck.get(index,index)
        if index in self.brettteile:
            nummer, breite, hoehe = self.brettteile[index]
            us, vs = (0,breite), (0,hoehe)
        # Am gebogenen Holm kann das Rückrechnen um wenige ULP über
        # das Ende hinausragen. Nur Rundungsreste am Rand entfernen.
        def quer(u):
            wert = (u-min(us))/max(1e-8,max(us)-min(us))
            if not -1e-12 <= wert <= 1+1e-12:
                raise ValueError(f'Brettbreite überschritten: {wert}')
            return max(0,min(1,wert))
        return nummer, [(quer(u),v,
                         (v-min(vs))/max(1e-8,max(vs)-min(vs))) for u,v in uv]
