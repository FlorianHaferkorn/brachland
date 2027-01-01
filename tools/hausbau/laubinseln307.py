"""1018 · Gefaltete Blattgruppen auf dem unveränderten Gerüst von 303."""
from __future__ import annotations

import math

from netz import Netz
from ranklaub303 import faecher, holz


def kanten(b: dict) -> list:
    """Bild auf dieselben drei Höhen wie ranklaub303.holz legen."""
    v,f = b['efeu'],b['fenster']
    bank = b['geschoss']+f['bruestung']
    oben = (v['triebeM'][0][-1][1]-bank)/84
    unten = (b['geschoss']-f['hoehe'])/77
    linien = []
    for feld in ('randPx','lueckePx'):
        ring = [((x-232)*b['laenge']/230,bank+(218-y)*(oben if y<=218 else unten))
                for x,y in v['laubinseln307'][feld]]
        for (x,z),(u,h) in zip(ring,ring[1:]+ring[:1]):
            linien.append((x,z,u-x,h-z))
    return linien


def auslauf(q: tuple, dx: float, dz: float, rand: list) -> float:
    """Erster Schnitt des Strahls mit Saum oder Putzauge."""
    x,_,z = q
    t = 1.
    for u,h,a,b in rand:
        det = dx*b-dz*a
        if abs(det)<1e-12:
            continue
        s = ((u-x)*dz-(h-z)*dx)/det
        r = ((u-x)*b-(h-z)*a)/det
        if 0<=s<=1 and 0<r<t:
            t = r
    return t


def ansaetze(aeste: list, breite: float, rand: list) -> list:
    """Knoten zuerst, Restbudget an den am wenigsten besetzten alten Ansätzen."""
    def innen(g):
        x,_,z = g
        # Keine zusammenfallenden Spitzen an Knoten auf der Schnittkante.
        for u,h,a,b in rand:
            t = max(0,min(1,((x-u)*a+(z-h)*b)/(a*a+b*b)))
            if math.hypot(x-u-t*a,z-h-t*b)<.001:
                return False
        return sum((h>z)!=(h+b>z) and x<u+a*(z-h)/b for u,h,a,b in rand)%2
    gruppen = [(p,q) for p,q,_ in aeste if innen(q)]
    alt = [(p,g) for p,q,_ in aeste for g,_ in faecher(p,q,breite)]
    # 303 je Fächer 18/3 Dreiecke, hier höchstens 8+8×6 / 8.
    grenze = min(len(alt)*18//56,len(alt)*3//8)
    if len(gruppen)>grenze:
        raise ValueError('Rankenbudget reicht nicht für die Knoten')
    def abstand(g,h):
        return math.hypot(g[0]-h[0],g[2]-h[2])
    frei = {(p,g):min(abstand(g,q) for _,q in gruppen) for p,g in alt if innen(g)}
    while frei and len(gruppen)<grenze:
        paar = max(frei,key=frei.__getitem__)
        if frei.pop(paar)<breite:
            break
        gruppen.append(paar)
        for k,d in frei.items():
            frei[k] = min(d,abstand(k[1],paar[1]))
    return gruppen


def baue(n: Netz, blatt) -> None:
    v = n.b['efeu']
    a = v['aussenlaub']
    l,b = a['laengeM'],a['breiteM']
    putz = n.b['putz']
    haft = putz['welle']+putz['oberputz']+putz['unterputz']
    befestigt = set()
    rand = kanten(n.b)
    # Innerer Bereich der Lücke x 260–266, y 201–212. Die Stützgerade
    # hält auch die Sehnen zwischen zwei Strahlen aus dem Putzauge.
    auge = rand[len(v['laubinseln307']['randPx']):]
    mx = sum(k[0] for k in auge)/len(auge)
    mz = sum(k[1] for k in auge)/len(auge)
    kern = min(abs((mx-x)*dz-(mz-z)*dx)/math.hypot(dx,dz) for x,z,dx,dz in auge)
    # Halbe Höhe der Ausbuchtungen y 264–288 und 204–228 im Bild.
    radius = 12*n.b['laenge']/230
    f = n.b['fenster']
    bank = n.b['geschoss']+f['bruestung']
    links = n.b['achsen']['obenEingang'][0]-f['breite']/2-f['stock']
    aeste = list(holz(n.b))
    for p,q,heften in aeste:
        n.stab('rinde',p,q,v['trieb']*.17,3)
        if heften and p not in befestigt:
            n.stab('rinde',p,(p[0],haft,p[2]),v['trieb']*.17,3)
            befestigt.add(p)

    for p,q in ansaetze(aeste,b,rand):
        # Zwei gegenläufige Fächer um die Astachse. Die Schulter sitzt
        # kürzer und weiter vorne als die Spitze, wie beim Einzelblatt.
        x,y,z = q
        abstand = math.hypot(mx-x,mz-z)
        # Kurze Seitentriebe tragen bis zur nächsten Blattspitze.
        auslage = min(radius,math.hypot(x-p[0],z-p[2])+l)
        achse = math.atan2(q[0]-p[0],p[2]-q[2])
        ring = []
        for halb in (0,math.pi):
            for w in (-.87,.08,1.04,math.pi/2):
                winkel = achse+halb+w
                schulter = w in (-.87,1.04)
                reichweite = auslage-(.92-.56)*l if schulter else auslage
                dx,dz = reichweite*math.sin(winkel),-reichweite*math.cos(winkel)
                t = auslauf(q,dx,dz,rand)
                zum_auge = (dx*(mx-x)+dz*(mz-z))/abstand
                if zum_auge>0:
                    t = min(t,(abstand-kern)/zum_auge)
                # Auch schräg über der linken Bankecke keine Dreiecke
                # ins Fenster ziehen. Ein Blatt Abstand für den Saum.
                if z<bank and dz>0 and x+radius+l>links:
                    t = min(t,(bank-z-1e-6)/dz)
                if z>=bank and x<links and dx>0 and z-radius-l<bank+f['hoehe']:
                    t = min(t,(links-x-b/2)/dx) if x+b/2<links else min(t,(links-x)/dx)
                if z>bank+f['hoehe'] and x>=links and dz<0:
                    t = min(t,(bank+f['hoehe']+1e-6-z)/dz)
                tiefe = (.52 if schulter else .32)*l*t*auslage/radius
                ring.append((x+t*dx,y-tiefe,z+t*dz))
        for u,h in zip(ring,ring[1:]+ring[:1]):
            n.flaeche('efeu',[q,u,h])
            if n.stufe:
                continue
            # Basis auf der Falte, lange Ausläufer weiter außen besetzen.
            anteil = min(.92,math.dist(q,u)/auslage)
            g = tuple(o+anteil*(r-o) for o,r in zip(q,u))
            if (math.hypot(g[0]-mx,g[2]-mz)<=kern+l or g[0]<=l or g[2]-l<=f['bruestung']+f['hoehe'] or
                    g[2]+l>=n.b['traufe']-n.b['rinne']['radius'] or
                    (g[0]+l>=links and g[2]+l>=bank and g[2]-l<=bank+f['hoehe'])):
                continue
            blatt(n,g,l,math.atan2(u[0]-x,z-u[2]),b)
