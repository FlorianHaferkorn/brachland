"""1018 · Einzelblätter am Holz von 303 innerhalb der Bildkontur von 307."""
from __future__ import annotations

import math

from laubinseln307 import auslauf, kanten
from netz import Netz
from ranklaub303 import faecher, holz


def baue(n: Netz, blatt) -> None:
    v = n.b['efeu']
    a = v['aussenlaub']
    l,b = a['laengeM'],a['breiteM']
    rand = kanten(dict(n.b,efeu=dict(v,laubinseln307=v['blattkarte312'])))
    putz = n.b['putz']
    haft = putz['welle']+putz['oberputz']+putz['unterputz']
    befestigt = set()
    f = n.b['fenster']
    bank = n.b['geschoss']+f['bruestung']
    links = n.b['achsen']['obenEingang'][0]-f['breite']/2-f['stock']
    grenze = n.b['traufe']-n.b['rinne']['radius']

    def passt(ring: list) -> bool:
        # Keine Sehne über Einzüge oder das Putzauge. Ganze Blätter
        # weglassen, damit Adern und Blattmaße am Saum erhalten bleiben.
        xs,_,zs = zip(*ring)
        if min(zs)<=f['bruestung']+f['hoehe'] or max(zs)>=grenze:
            return False
        if max(xs)>=links and max(zs)>=bank and min(zs)<=bank+f['hoehe']:
            return False
        return all(auslauf(g,x-g[0],z-g[2],rand)==1
                   for g,(x,_,z) in zip(ring,ring[1:]+ring[:1]))

    falte = Netz(n.b,1,'heil','')
    lappen = Netz(n.b,0,'heil','')
    for p,q,heften in holz(n.b):
        n.stab('rinde',p,q,v['trieb']*.17,3)
        if heften and p not in befestigt:
            n.stab('rinde',p,(p[0],haft,p[2]),v['trieb']*.17,3)
            befestigt.add(p)

        # Gegenläufige Dreierfächer von 307, jetzt je Blatt mit eigener
        # Mittelader. Quer zum Trieb zuerst, die Seite wechselt am Holz.
        achse = math.atan2(q[0]-p[0],p[2]-q[2])
        for j,(g,winkel) in enumerate(faecher(p,q,b)):
            x,_,z = g
            if sum((h>z)!=(h+d>z) and x<u+c*(z-h)/d for u,h,c,d in rand)%2==0:
                continue
            # Mittel ein Blatt je Ansatz, nur am vierten ein Gegenblatt.
            # So kosten vier Ansätze 10 statt 12 Dreiecke bei 303.
            maximum = (2 if j==3 else 1) if n.stufe else 6
            zahl = 0
            for w in (winkel[2],winkel[0],winkel[1]):
                for seite in (j%2,1-j%2):
                    richtung = achse+w+seite*math.pi
                    falte.flaechen.clear()
                    blatt(falte,g,l,richtung,b)
                    if not all(passt(r) for _,r,_ in falte.flaechen):
                        continue
                    # Nah höchstens 6+5×2 Dreiecke je Ansatz.
                    form = falte
                    if not n.stufe and not zahl:
                        lappen.flaechen.clear()
                        blatt(lappen,g,l,richtung,b)
                        if all(passt(r) for _,r,_ in lappen.flaechen):
                            form = lappen
                    for stoff,ring,uv in form.flaechen:
                        n.flaeche(stoff,ring,uv)
                    zahl += 1
                    if zahl==maximum:
                        break
                if zahl==maximum:
                    break
