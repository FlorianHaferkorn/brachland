"""D1690 · Die getrennt gefallenen Kleidungsstücke in der Standhaltung verbinden.

Alle Maße in m. Die Einstecktiefe und der Überwurf sind Schnittsetzungen.
Kein zweiter Stofffall: Die Steifigkeit des Gürtels und die Reibung im Bund
werden durch die feste Lage des unteren Hemdrands zum Becken angenähert.
"""
from __future__ import annotations

from bisect import bisect_right
from collections import Counter
from math import atan2, hypot, tau


def weich(x: float) -> float:
    x = max(0., min(1., x))
    return x*x*(3-2*x)


class Bund:
    """Oberkante des echten Formbunds einschließlich des tieferen Vorderbogens."""

    def __init__(self, p: list, f: list):
        # Naht an der UV-Trennung wieder zusammenlegen.
        kanten = Counter(tuple(sorted((p[i], p[j]))) for a,b,c in f
                         for i,j in ((a,b),(b,c),(c,a)))
        mitte = (max(z for _,_,z in p)+min(z for _,_,z in p))*.5
        rand = sorted({v for k,n in kanten.items() if n==1 for v in k if v[2]>mitte})
        if not rand:
            raise ValueError('Formbund ohne freie Oberkante')
        self.x, self.y = (sum(v[i] for v in rand)/len(rand) for i in (0,1))
        ring = sorted((atan2(y-self.y,x-self.x),hypot(x-self.x,y-self.y),z)
                      for x,y,z in rand)
        self.werte = [(ring[-1][0]-tau,*ring[-1][1:]),*ring,(ring[0][0]+tau,*ring[0][1:])]
        self.winkel = [w for w,_,_ in self.werte]
        if max(b-a for a,b in zip(self.winkel,self.winkel[1:])) > .3:
            raise ValueError('Formbund ohne durchgehende Oberkante')

    def profil(self, x: float, y: float):
        w = atan2(y-self.y,x-self.x)
        i = bisect_right(self.winkel,w)
        a,r,z = self.werte[i-1]
        b,s,h = self.werte[i]
        t = (w-a)/(b-a)
        return r+t*(s-r), z+t*(h-z)

    def einstecken(self, punkt: tuple):
        x,y,z = punkt
        radius, oben = self.profil(x,y)
        h = z-oben
        r = hypot(x-self.x,y-self.y)
        # 18 mm Reserve unter dem Rand. Bei groben Dreiecken die letzte
        # Reihe stetig in die oberen 32 mm des 40-mm-Bunds einziehen.
        if h < -.018:
            z = oben-.018-.014*(-.018-h)/(-.004-h)
        # Nach dem Einziehen bleibt etwas von den Falten stehen. Die
        # kleine Zugabe über dem Riemen läuft nach 100 mm in den Fall aus.
        # Streng monoton, damit bei starker Raffung die Außenlage auch
        # am Rücken vor der inneren liegt.
        falte = r-radius-.012
        ziel = radius-.009+.015*weich(h/.040)+.003*falte/hypot(.027,falte)
        hub = (ziel-r)*(1-weich((h-.040)/.060))
        # Die Leiste und der unterste sichtbare Knopf behalten ihre Dicke.
        # 13 mm Einzug an der Leiste (Setzung für den Abstand zur Innenlage).
        anteil = 1-weich((abs(x-self.x)-.017)/.025) if y < self.y else 0.
        einzug = anteil*.013*(1-weich((h-.020)/.027))
        f = (1-anteil)*hub/r
        return x+(x-self.x)*f, y+(y-self.y)*f+einzug, z

    def zuschnitt(self, p: list, f: list):
        """Arm und Leib unter dem Armloch nach zusammenhängenden Bahnen trennen."""
        wurzel = list(range(len(p)))

        def finde(i):
            while i != wurzel[i]:
                wurzel[i] = wurzel[wurzel[i]]
                i = wurzel[i]
            return i

        for a,b,c in f:
            if max(p[a][2],p[b][2],p[c][2]) < 1.225:
                wurzel[finde(b)] = wurzel[finde(a)] = finde(c)
        # Ärmel und Rumpf bilden hier getrennte Komponenten. Trennlinie aus
        # Hemd R8 im Stand (Setzung): 167 mm von der Mitte, unter 1,11 m
        # dem abstehenden Unterarm folgend. Weitester Punkt entscheidet
        # auch bei kleinen, einzeln liegenden Steppstichen.
        seite = {}
        for i,(x,_,z) in enumerate(p):
            if z < 1.225:
                d = abs(x-self.x)-.167-.17*max(0.,1.110-z)
                j = finde(i)
                seite[j] = max(seite.get(j,d),d,key=abs)
        neu,weg = list(p),set()
        for i,(x,y,z) in enumerate(p):
            if z >= 1.195 or seite[finde(i)]>0:
                continue
            if z < self.profil(x,y)[1]-.018:
                weg.add(i)
            neu[i] = self.einstecken(p[i])
        return neu,[i for i,(a,b,c) in enumerate(f) if not (a in weg and b in weg and c in weg)]


def netzdaten(o):
    return [tuple(v.co) for v in o.data.vertices],[tuple(t.vertices) for t in o.data.polygons]


def uebernehmen(o, p, f, bleiben):
    """Schnitt und UV an den verbliebenen Dreiecken unverändert übernehmen."""
    import bpy
    import numpy as np
    alt = o.data
    neu = bpy.data.meshes.new(alt.name+' eingesteckt')
    ecken, lokal = np.unique(np.asarray(f)[bleiben], return_inverse=True)
    neu.from_pydata(np.asarray(p)[ecken].tolist(),[],lokal.reshape((-1,3)).tolist())
    for m in alt.materials:
        neu.materials.append(m)
    for name,typ in (('use_smooth',bool),('material_index',np.int32)):
        werte = np.empty(len(f),dtype=typ)
        alt.polygons.foreach_get(name,werte)
        neu.polygons.foreach_set(name,werte[bleiben])
    if 'bahn' in alt.attributes:
        werte = np.empty(len(f),dtype=np.int32)
        alt.attributes['bahn'].data.foreach_get('value',werte)
        neu.attributes.new('bahn','INT','FACE').data.foreach_set('value',werte[bleiben])
    for uv in alt.uv_layers:
        werte = np.empty(len(f)*6,dtype=np.float32)
        uv.data.foreach_get('uv',werte)
        lage = neu.uv_layers.new(name=uv.name)
        lage.data.foreach_set('uv',werte.reshape((-1,6))[bleiben].ravel())
    if alt.uv_layers:
        neu.uv_layers.active_index = alt.uv_layers.active_index
        for uv in alt.uv_layers:
            if uv.active_render:
                neu.uv_layers[uv.name].active_render = True
    neu.update()
    o.data = neu


def kontakte(bund, teile, log):
    """Dreiecksschnitte am Bund. Eindringtiefe radial in der horizontalen Ebene."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree

    def bereich(gruppe):
        punkte,flaechen = [],[]
        for o in teile:
            if gruppe=='guertel':
                if not any(w in o.name.lower() for w in ('gürtel','guertel','schnalle')):
                    continue
            elif o['gruppe']!=gruppe:
                continue
            start = len(punkte)
            p,f = netzdaten(o)
            punkte.extend(p)
            flaechen.extend((a+start,b+start,c+start) for a,b,c in f)
        if not flaechen:
            raise ValueError(f'{gruppe} ohne Geometrie im Taillenbereich')
        return BVHTree.FromPolygons(punkte,flaechen,all_triangles=True),punkte,flaechen

    fehler = 0
    for lage,gegen in (('hemd','hose'),('weste','guertel')):
        a,p,f = bereich(lage)
        b,_,_ = bereich(gegen)
        paare = a.overlap(b)
        tiefe = 0.
        for i in {i for i,j in paare}:
            ecken = [Vector(p[k]) for k in f[i]]
            for v in [*ecken,sum(ecken,Vector((0.,0.,0.)))/3]:
                mitte = Vector((bund.x,bund.y,v.z))
                # Von innen zum Hemd, für Weste und Ärmel von außen.
                innen = lage=='hemd' and abs(v.x-bund.x)<.16
                start = mitte if innen else mitte+(v-mitte).normalized()*.40
                strahl = v-start
                treffer,_,_,_ = b.ray_cast(start,strahl.normalized(),strahl.length)
                if treffer is not None:
                    tiefe = max(tiefe,(treffer-v).length)
        log(f"{teile[0]['stand']} Taille {lage} gegen {gegen}: {len(paare)} Schnittpaare, "
            f"größte radiale Tiefe an Ecken und Schwerpunkten {1000*tiefe:.3f} mm")
        fehler += len(paare)
    return fehler


def anpassen(leicht, hoch, log):
    bund = Bund(*netzdaten(next(o for o in leicht if o.name=='hose-bund')))
    fehler = 0
    for teile in (leicht,hoch):
        zahl = 0
        for o in list(teile):
            if o['gruppe']!='hemd':
                continue
            p,f = netzdaten(o)
            neu,bleiben = bund.zuschnitt(p,f)
            zahl += len(f)-len(bleiben)
            if not bleiben:
                o.hide_render = True
                o['stand'] = 'entfaellt'
                teile.remove(o)
            elif p!=neu or len(f)!=len(bleiben):
                uebernehmen(o,neu,f,bleiben)
        log(f"{teile[0]['stand']}: {zahl} Hemddreiecke unter dem Bund entfallen")
        fehler += kontakte(bund,teile,log)
    if fehler:
        raise ValueError(f'{fehler} verbliebene Schnittpaare an der Taille')
