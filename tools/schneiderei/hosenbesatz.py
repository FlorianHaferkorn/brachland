"""D1686–D1687. Auflagen der Försterhose in den ebenen Bahnen, Maße in m.

Die Masse folgt den Teilflächen beim Fall. Auf der gesetzten Hose teilen
sich Träger und Besatz die gleiche Biegung. Die Eingriffe sind optisch.
"""
from __future__ import annotations

from random import Random

import figur
from schnitt import Schnitt
from westenbesatz import Auflage, RAPPORT, ausschnitt, bahn, stoffprobe

WOLLE, DICKE = .400, .0012  # kg/m² und m, Setzung innerhalb der Vorgabe


def zuschnitte(eigene=None) -> list[Auflage]:
    if eigene is not None:
        # Auflagen der Figur, je [Name, Seite, Mitte, Breite, Höhe, Winkel, Lagen] (D1767).
        return [Auflage(n,k,tuple(m),b,h,w,lagen*DICKE,lagen*WOLLE) for n,k,m,b,h,w,lagen in eigene]
    # Alle Maße und Winkel (rad) nach der Vorlage gesetzt. +X ist Träger-links.
    teile = [
        Auflage('Knieflicken rechts', -1, (.094, .501), .078, .104, .076, DICKE, WOLLE),
        Auflage('Knieflicken links', 1, (.110, .504), .036, .034, -.155, DICKE, WOLLE),
        # Leiste und Paspeln aus umgelegtem Tuch, beide Lagen zählen.
        Auflage('Schlitzleiste', 1, (.014, .085), .028, .170, 0., 2*DICKE, 2*WOLLE),
    ]
    for seite, name in ((-1, 'rechts'), (1, 'links')):
        teile.append(Auflage('Eingriff '+name, seite, (.175, .073), .010, .137, -.38, 2*DICKE, 2*WOLLE))
        teile.append(Auflage('Gesäßtasche '+name, seite, (.105, .112), .126, .139, .04, DICKE, WOLLE))
    return teile


AUFLAGEN = zuschnitte(figur.tafel('hose')['auflagen'])


def traeger(s: Schnitt, teil: Auflage) -> Schnitt:
    """Der Rechteckzuschnitt der Weste arbeitet jeweils auf einer Vorderbahn.

    Nur die Zuordnung der Bahnen ändern. Die Schlitzleiste läuft entlang
    der vorderen Schrittnaht. In jeder Querreihe die Naht als Nullpunkt
    nehmen. Die Scherung erhält die Dreiecksfläche bei waagerechten Reihen.
    """
    seite = '+' if teil.seite > 0 else '-'
    vorn = 'Vorderteil'+seite
    if teil.name == 'Schlitzleiste':
        naht = next(n.links for n in s.naehte if n.name == 'Schritt vorn')
        null = {s.flach[i][1]: s.flach[i][0] for i in naht}
        bezug = Schnitt()
        bezug.flach = [(x-null.get(y, 0.), y) for x,y in s.flach]
        bezug.teile[vorn] = s.teile[vorn]
    elif teil.name.startswith('Gesäßtasche'):
        bezug = Schnitt()
        bezug.flach = s.flach
        bezug.teile[vorn] = s.teile['Hinterteil'+seite]
    else:
        return s
    bezug.flaechen = s.flaechen
    return bezug


def gewicht() -> float:
    return sum(t.breite*t.hoehe*t.gewicht for t in AUFLAGEN)


def zusatzlast(s: Schnitt) -> dict[int, float]:
    """Schwerpunkt jedes ausgeschnittenen Dreiecks auf die Maschen verteilen."""
    last = {}
    for teil in AUFLAGEN:
        for f, dreieck, flaeche in ausschnitt(traeger(s, teil), teil):
            for k, i in enumerate(f):
                anteil = sum(p[2+k] for p in dreieck)/3
                last[i] = last.get(i, 0.)+anteil*flaeche*teil.gewicht
    return last


def farbkarte(flicken: bool):
    """Melierte Wolle mit schwachem Köpergrat, heller gewebtes Stopftuch."""
    import numpy as np
    if flicken:
        return stoffprobe(True)
    bild = stoffprobe(False)
    # Die Westenvorlage trägt 160 mm Rapport. Setzung für diese Probe
    # sind 200 Garne je Richtung mit Bindungswechsel nach zwei Kreuzungen.
    achse = np.arange(len(bild), dtype=np.float32)*(100*np.pi/len(bild))
    ton = bild[:,:,0]/.128 + .089*np.cos(achse[:,None]+achse)
    bild[:,:,:3] = ton[:,:,None]*(.245, .207, .171)
    return bild


def gewebe(flicken: bool = False):
    import bpy
    import atelier
    name = 'Stopftuch am Knie' if flicken else 'Brauner Wollköper'
    pixel = farbkarte(flicken)
    bild = bpy.data.images.new(name, pixel.shape[1], pixel.shape[0], alpha=False)
    bild.pixels.foreach_set(pixel.ravel())
    bild.update()
    bild.pack()
    material = atelier._material(name, (.097,.069,.044) if flicken else (.049,.035,.025), .91)
    baum = material.node_tree
    bsdf = baum.nodes.get('Principled BSDF')
    bsdf.inputs['Sheen Weight'].default_value = .044
    bsdf.inputs['Specular IOR Level'].default_value = .24
    stoff = baum.nodes.new('ShaderNodeTexImage')
    stoff.image = bild
    relief = baum.nodes.new('ShaderNodeBump')
    relief.inputs['Distance'].default_value = .00022
    hoehe = baum.nodes.new('ShaderNodeMath')
    hoehe.operation = 'MULTIPLY'
    hoehe.inputs[1].default_value = 5. if flicken else 8.
    baum.links.new(stoff.outputs['Color'], bsdf.inputs['Base Color'])
    baum.links.new(stoff.outputs['Color'], hoehe.inputs[0])
    baum.links.new(hoehe.outputs[0], relief.inputs['Height'])
    baum.links.new(relief.outputs['Normal'], bsdf.inputs['Normal'])
    return material


def stichmarken(teil: Auflage, punkte, rand):
    """Ungleichmäßige Handstiche alle rund 6 mm, Steppstiche alle 4 mm."""
    hand = teil.name.startswith('Knieflicken')
    zufall = Random(1686+teil.seite)
    marken = {}
    for a,b in rand:
        p,q = punkte[a][0],punkte[b][0]
        achse = 0 if p[1] == q[1] else 1
        if teil.name.startswith('Gesäßtasche') and max(p[1],q[1]) == 0.:
            continue
        kante = achse, p[1-achse]
        if kante not in marken:
            laenge = (teil.breite, teil.hoehe)[achse]
            zahl = max(1, round(laenge/(.006 if hand else .004)))
            marken[kante] = [(k+.5+(zufall.uniform(-.17,.17) if hand else 0.))*laenge/zahl
                             for k in range(zahl)]
        for ort in marken[kante]:
            if min(p[achse],q[achse]) <= ort < max(p[achse],q[achse]):
                yield a,b,(ort-p[achse])/(q[achse]-p[achse])


def aufnaehen(o, s: Schnitt, v, radius, teil: Auflage, material, garn, wolle):
    """Jede Unterseite liegt auf den Dreiecken der äußeren Wollschicht."""
    import besatz
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    punkte,flaechen,rand = bahn(traeger(s, teil), teil)
    netz = besatz.Netz()
    innen, aussen, normalen = [], [], []
    for uv,f,anteile in punkte:
        p,n = Vector((0,0,0)),Vector((0,0,0))
        for i,t in zip(f,anteile):
            j = int(v[i])
            ecke = o.data.vertices[j]
            p += t*(ecke.co+ecke.normal*float(radius[j]))
            n += t*ecke.normal
        innen.append(p)
        aussen.append(p+n*teil.dicke)
        normalen.append(n.normalized())
        netz.punkt(aussen[-1])
        netz.uv.append((teil.seite*uv[0]/RAPPORT, uv[1]/RAPPORT))
    zahl = len(punkte)
    for p in innen:
        netz.punkt(p)
    netz.uv *= 2
    netz.flaechen.extend(flaechen)
    netz.flaechen.extend((c+zahl,b+zahl,a+zahl) for a,b,c in flaechen)
    netz.flaechen.extend((b,a,a+zahl,b+zahl) for a,b in rand)
    objekt = netz.objekt(teil.name, 0)
    objekt.data.materials.append(material)
    for poly in objekt.data.polygons:
        if len(poly.vertices) == 4:
            poly.use_smooth = False

    # Beide Einstiche auf die örtliche Oberfläche ziehen, auch über einer Falte.
    oben = BVHTree.FromPolygons(aussen, flaechen, all_triangles=True)
    zufall = Random(1690+teil.seite)
    for a,b,t in stichmarken(teil,punkte,rand):
        ort = aussen[a].lerp(aussen[b],t)
        n = normalen[a].lerp(normalen[b],t).normalized()
        entlang = (aussen[b]-aussen[a]).normalized()
        quer = n.cross(entlang).normalized()
        if teil.name.startswith('Knieflicken'):
            # Grober Stopfzwirn, je 3–4,5 mm Einstechtiefe neben der Kante.
            quer *= zufall.uniform(.003,.0045)
            quer += zufall.uniform(-.0018,.0006)*entlang
            start = wolle.find_nearest(ort-quer-teil.dicke*n)[0]
            ende = oben.find_nearest(ort+quer)[0]
            garn.faden(start-.0001*n, ende-.0001*n, n, .00060, .00136)
        else:
            ort += .0028*quer
            start = oben.find_nearest(ort-.0017*entlang)[0]
            ende = oben.find_nearest(ort+.0017*entlang)[0]
            garn.faden(start-.0001*n, ende-.0001*n, n, .00029, .00037)
    return objekt


def ausstatten(o, s: Schnitt, v, radius, log) -> list:
    import atelier
    import besatz
    from mathutils.bvhtree import BVHTree
    wolle = BVHTree.FromPolygons([p.co+p.normal*float(r) for p,r in zip(o.data.vertices,radius)],
                                   v[s.flaechen].tolist(), all_triangles=True)
    stopftuch = gewebe(True)
    zwirn,garn = besatz.Netz(),besatz.Netz()
    teile = []
    for teil in AUFLAGEN:
        hand = teil.name.startswith('Knieflicken')
        material = stopftuch if hand else o.data.materials[0]
        teile.append(aufnaehen(o,s,v,radius,teil,material,zwirn if hand else garn,wolle))
    for netz,name,farbe in ((zwirn,'Handstiche',(.32,.23,.145)), (garn,'Steppgarn',(.087,.057,.032))):
        objekt = netz.objekt(name,0)
        objekt.data.materials.append(atelier._material(name,farbe,.85))
        teile.append(objekt)
    log(f'{1000*gewicht():.2f} g aufgenäht, ohne eigene Biegung. Garn masselos. '
        'Schlitz und Tascheneingriffe optisch.')
    return teile
