"""1018 · Mittlere Fächer nach den Nahschnitten der Ortungsprobe 321."""
from __future__ import annotations

import math
from collections import defaultdict

import blattkarte312
from laubinseln307 import auslauf, kanten
from netz import Netz


def profil(b: dict, zeilen: list) -> list:
    """Wie 321 erst in Wandmetern schneiden. Alle Höhen sind Zeilenmitten."""
    v = b['efeu']
    ys = [y for _,y in v['blattkarte312']['randPx']]
    if [r['y'] for r in zeilen] != [y+.5 for y in range(min(ys),max(ys))]:
        raise ValueError('Unvollständiges Nahprofil 321')
    bank = b['geschoss']+b['fenster']['bruestung']
    oben = (v['triebeM'][0][-1][1]-bank)/84
    unten = (b['geschoss']-b['fenster']['hoehe'])/77
    return [(bank+(218-r['y'])*(oben if r['y']<=218 else unten),
             list(r['nah']['belegt'])) for r in zeilen]


def schnitte(ring: list, reihen: list, breite: float) -> list:
    teile = []
    tief,hoch = min(p[2] for p in ring),max(p[2] for p in ring)
    for h,frei in reihen:
        if tief<=h<hoch:
            a,b = sorted(232+230*(x+(u-x)*(h-z)/(k-z))/breite
                         for (x,_,z),(u,_,k) in zip(ring,ring[1:]+ring[:1])
                         if (z>h)!=(k>h))
            teile.append((a,b,frei))
    return teile


def gewinn(teile: list) -> float:
    return sum(max(0,min(b,r)-max(a,l)) for a,b,frei in teile for l,r in frei)


def belege(teile: list) -> None:
    for a,b,frei in teile:
        frei[:] = [(u,v) for l,r in frei for u,v in ((l,min(a,r)),(max(b,l),r)) if u<v]


def faecher(grund: tuple, spitzen: set, rand: list, b: dict):
    """Nur Nachbarspitzen am selben Ansatz. Die Mittelader folgt einer Spitze."""
    x,_,z = grund
    f = b['fenster']
    links = b['achsen']['obenEingang'][0]-f['breite']/2-f['stock']
    bank = b['geschoss']+f['bruestung']
    folge = sorted(spitzen,key=lambda p: math.atan2(p[2]-z,p[0]-x))
    for p,q in zip(folge,folge[1:]+folge[:1]):
        if (p[0]-x)*(q[2]-z)<=(q[0]-x)*(p[2]-z) or math.dist(p,q)>=.12:
            continue
        if auslauf(p,q[0]-p[0],q[2]-p[2],rand)<1:
            continue
        ring = [grund,p,q]
        xs,_,zs = zip(*ring)
        if max(xs)>=links and max(zs)>=bank and min(zs)<=bank+f['hoehe']:
            continue
        yield 'efeu',ring,[(.5,1.),(.5,.08),(.93,.44)]


def verdichte(haus, blatt, zeilen: list) -> None:
    """Ersetze nur Plätze der mittleren Blattdreiecke. Rindenindizes bleiben fest."""
    if haus.stufe!=1 or haus.b['gebaeude']!=1018:
        raise ValueError('Nur Mittelstufe 1018')
    b = haus.b
    reihen = profil(b,zeilen)
    v = b['efeu']
    rand = kanten(dict(b,efeu=dict(v,laubinseln307=v['blattkarte312'])))
    nah,alt = (Netz(b,i,'heil','') for i in (0,1))
    for n in (nah,alt):
        blattkarte312.baue(n,blatt)
    flaechen = next(t.netz.flaechen for t in haus.teile if t.art=='Efeu')
    start = len(flaechen)-len(alt.flaechen)
    if flaechen[start:]!=alt.flaechen:
        raise ValueError('Blattkarte312 am Reihenende nicht eindeutig')
    spitzen = defaultdict(set)
    for stoff,ring,uv in nah.flaechen:
        if stoff=='efeu' and uv[0]==(.5,1.):
            for p,(_,vwert) in zip(ring,uv):
                if vwert<.1:
                    spitzen[ring[0]].add(p)
    plaetze = defaultdict(list)
    for i,(stoff,ring,_) in enumerate(alt.flaechen,start):
        if stoff=='efeu':
            plaetze[ring[0]].append(i)
    for g,ids in plaetze.items():
        formen = list(faecher(g,spitzen[g],rand,b))
        formen.extend(flaechen[i] for i in ids)
        kandidaten = [(form,schnitte(form[1],reihen,b['laenge'])) for form in formen]
        # Unbelegte Nahintervalle nur einmal vergüten. Bei Gleichstand
        # gewinnt die kleinere Fläche außerhalb des gemessenen Profils.
        def wert(paar):
            teile = paar[1]
            return gewinn(teile),-sum(r-l for l,r,_ in teile)

        frei = ids.copy()
        neu = []
        for _ in ids:
            beste = max(kandidaten,key=wert)
            kandidaten.remove(beste)
            form,teile = beste
            belege(teile)
            platz = next((i for i in frei if flaechen[i] is form),None)
            if platz is None:
                neu.append(form)
            else:
                frei.remove(platz)
        for i,form in zip(frei,neu):
            flaechen[i] = form
