"""1018 · Putz, Unterputz und Ziegel als eine zusammenhängende Wandhaut."""
from __future__ import annotations

import math
from functools import lru_cache

import bruch
from netz import Netz
from wand import Knoten, _raster, _rueckwand


def abstand(x: float, z: float, rand: list) -> float:
    """Vorzeichenwechsel auf der aus siedlung-1 übertragenen Schichtgrenze."""
    innen, d = False, math.inf
    for i, (a, c) in enumerate(rand):
        u, v = rand[i-1]
        if (c>z)!=(v>z) and x<a+(u-a)*(z-c)/(v-c):
            innen = not innen
        dx, dz = u-a, v-c
        t = min(1,max(0,((x-a)*dx+(z-c)*dz)/(dx*dx+dz*dz)))
        d = min(d,math.hypot(x-a-t*dx,z-c-t*dz))
    return d if innen else -d


def suedwand(n: Netz, b: dict, laenge: float, oeffnungen: list, seite: str) -> None:
    """Raster und Schnitt aus Runde 7, Höhen und Mörtelfugen aus den beiden Scans.
    Das umgebende Wandfeld hat keine eigene rechteckige Einsatzkante.
    """
    n.seite = seite
    p, fig = b['putz'], b['reihenlicht']['bruchPx']
    fein, grob = p['oberputz'], p['unterputz']
    # Das Wandblatt reicht bis unter die Dachschalung. Vom rechten Rand
    # des oberen Stocks bis ans Rohr bleibt volle Breite für den Unterputz.
    x0,_,z0,_ = b['bruch']['rahmenM']
    x1,z1 = b['dachbruch']['fallrohrM'], b['geschoss']
    links,rechts,unten,oben = fig['rahmen']
    def umriss(grenze):
        return [(x0+(x-links)*(x1-x0)/(rechts-links),
                 z0+(unten-y)*(z1-z0)/(unten-oben)) for x,y in fig[grenze]]

    aussen, innen = umriss('aussen'), umriss('kern')
    verteilung = b['oberflaechen']['verteilung']
    du,dv = verteilung['versatzM']
    feld = verteilung['feldM']
    # 1,64 m wie uKern im Spiel. Höhenkarte hvr, Rot, OpenGL-V.
    ziegel = bruch.karte('dorf11/red_brick_plaster_patch_02-hvr',1024,3)[::3]
    maximum = max(ziegel)
    fuge = min(p['fugeM'],.04-fein-grob)

    @lru_cache(None)
    def profil(x,z):
        h = bruch.hoehe(x+du,z+dv)
        # 99 mm je normierter Höheneinheit wie die erste Oktave in
        # siedlung.ausbruch. Vertiefungen erweitern die abgeplatzte Fläche.
        rand = (.49-h)*.099
        da,di = abstand(x,z,aussen)+rand,abstand(x,z,innen)+rand
        # 0 und 1 sind die zwei Schnittwerte für bruch.schnitt.
        return da/max(.001,da-di),h

    def punkt(x,z,wert,lage):
        _,h = profil(x,z)
        if lage==0:
            # Abstehende Scholle aus bruch.schale, nur direkt auf der Lippe.
            y = -(.005+.010*min(1,(h-.63)/.24)) if wert==0 and h>.63 else 0
        elif lage==1:
            y = fein+.55*grob*(1-h)
        else:
            i,j = int(x/1.64%1*1024),int(-z/1.64%1*1024)
            y = fein+grob+fuge*(1-ziegel[j*1024+i]/maximum)
        return x,y,z

    rand = {}
    def haut(teil,lage):
        vorn = [punkt(x,z,w,lage) for x,z,w,_ in teil]
        k = math.floor(sum(x for x,_,_ in vorn)/len(vorn)/feld)
        uv = [(x+k*du,z+k*dv) for x,_,z in vorn]
        n.flaeche(('putz','unterputz','ziegelkern')[lage],vorn,uv)
        for i,knoten in enumerate(teil):
            a,c = teil[i-1][:2],knoten[:2]
            u,v = vorn[i-1],vorn[i]
            nachbar = rand.pop((c,a),None)
            if nachbar is None:
                rand[a,c] = u,v
            elif nachbar!=(v,u):
                stoff = 'bruchkante' if knoten[2]==0 else 'grobschnitt'
                n.flaeche(stoff,[v,u,*reversed(nachbar)])

    achsen = sorted({0,laenge,*(x for a,b0,_,_ in oeffnungen for x in (a,b0))})
    lagen = sorted({0,b['geschoss'],*(z for _,_,c,d in oeffnungen for z in (c,d))})
    # Fern bleiben außerhalb des Schadens nur die Rohbau- und Scanachsen.
    # Vier Unterteilungen des 32-cm-Rasters für das gemeinsame Kantenprofil.
    # Ein Grobfeld Reserve hält selbst bei 51 mm Scanversatz alle Schnitte
    # auf demselben Gitter, auch an den konkaven Stellen über dem Ziegel.
    def achsraster(werte,a,c):
        return [x for x in _raster(werte,p['raster'])
                if n.stufe<2 or x in werte or a-p['raster']<=x<=c+p['raster']]
    xs = sorted(set(achsraster(achsen,x0,x1)) | {feld})
    zs = achsraster(lagen,z0,z1)
    feinraster = schritt = p['raster']/4
    bereich = []
    for randlinie in (aussen,innen):
        for i,(x,z) in enumerate(randlinie):
            a,c = randlinie[i-1]
            zahl = math.ceil(math.hypot(x-a,z-c)/schritt)
            for j in range(zahl):
                ort = x+(a-x)*j/zahl,z+(c-z)*j/zahl
                bereich.append((ort,(2*schritt,2*schritt),1))
    def relief(teil,lage,teilung):
        # Die Bruchkanten selbst bleiben unangetastet. Beide Grenzwerte
        # des Unterputzes als geschützte Punkte für steinraster markieren.
        # Nennweite am Ziegel fern / mittel / nah 80 / 40 / 10 mm.
        if not teilung:
            haut(teil,lage)
            return
        if lage==1:
            markiert = [(x,z,1 if w==0 else w,w) for x,z,w,_ in teil]
            for klein in bruch.steinraster(markiert,1):
                haut([(x,z,w,x) for x,z,_,w in klein],lage)
            return
        for klein in bruch.steinraster(teil,1):
            relief(klein,lage,teilung-1)
    for dreieck in bruch.raster(xs,zs,bereich,feinraster,oeffnungen):
        ring = [(x,z,profil(x,z)[0],x) for x,z in dreieck]
        for lage,schwelle in enumerate((0,1,math.inf)):
            teil,ring = bruch.schnitt(ring,schwelle)
            if teil:
                teilung = (3,1,0)[n.stufe] if lage==2 else int(lage==1 and not n.stufe)
                relief(teil,lage,teilung)
            if not ring:
                break
    profil.cache_clear()
    kanten = {(Knoten(*a,0),Knoten(*c,0)) for a,c in rand}
    _rueckwand(n,achsen,lagen,kanten,b['mauer'],oeffnungen)
    for u,v in rand.values():
        n.flaeche('kalk',[v,u,(u[0],b['mauer'],u[2]),(v[0],b['mauer'],v[2])])


def brocken(n: Netz) -> None:
    """Drei Fundorte aus dem Hausblatt mit unskalierten Bruchstücken aus Runde 8."""
    frei = list(bruch.splitter())
    for x,d,mass in n.b['bruch']['abplatzungenM']:
        teil = min(frei,key=lambda t: abs(2*t[1]-mass))
        frei.remove(teil)
        _,_,h,u,v,ring = teil
        unten = [(x+(a-u)*bruch.TEXEL,-d+(c-v)*bruch.TEXEL,0) for a,c in ring]
        oben = [(a,b,h) for a,b,_ in unten]
        n.flaeche('brocken',unten[::-1])
        n.flaeche('brocken',oben)
        for i in range(len(ring)):
            n.flaeche('brocken',[unten[i-1],unten[i],oben[i],oben[i-1]])
