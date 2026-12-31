"""D1730/D1765. Himmelsöffnung über dem Bestand messen, für die Pflanzen im Spiel."""
from __future__ import annotations

import math
import random

STRAHLEN = 72
HOEHEN = [.06,.35,.9,1.8,3.6,7.2,12.6]
LAUB = ('laub','hasel','waldfarn','wiesensaum','halme','weed','nettle')


def raster(saat, von=(-18.,-22.5), spalten=29, zeilen=32, schritt=1.5):
    """Reihenfolge Höhe, v, u. `von` in Hausmetern des Spiels, v zeigt gegen Blender-y."""
    import bpy
    from mathutils import Vector
    from mathutils.interpolate import poly_3d_calc
    szene = bpy.context.scene
    for o in szene.objects:
        if o.type=='MESH' and o.hide_render:
            o.hide_viewport = True
    bpy.context.view_layer.update()
    tiefe = bpy.context.evaluated_depsgraph_get()
    zufall = random.Random(saat)
    karten: dict = {}

    def karte(m):
        if m.name not in karten:
            karten[m.name] = None
            if any(k in m.name.lower() for k in LAUB):
                bild = next((k.image for k in m.node_tree.nodes if k.type=='TEX_IMAGE' and k.image),None)
                if bild:
                    karten[m.name] = (*bild.size,bild.pixels[:][3::4])
        return karten[m.name]

    def deckung(o,q,i):
        netz = o.data
        if i>=len(netz.polygons):
            return 1
        f = netz.polygons[i]
        if f.material_index>=len(o.material_slots) or not netz.uv_layers.active:
            return 1
        stoff = o.material_slots[f.material_index].material
        k = stoff and karte(stoff)
        if not k:
            return 1
        gewicht = poly_3d_calc([netz.vertices[v].co for v in f.vertices],o.matrix_world.inverted()@q)
        uv = netz.uv_layers.active.data
        u,v = (sum(uv[l].uv[a]*w for l,w in zip(f.loop_indices,gewicht))%1 for a in (0,1))
        wert = k[2][min(k[1]-1,int(v*k[1]))*k[0]+min(k[0]-1,int(u*k[0]))]
        # Weiche Deckung .25 bis .58 wie in siedlungsrand.laub.
        return max(0,min(1,(wert-.25)/.33))

    def offen(p,r):
        for _ in range(80):
            trifft,q,_,i,o,_ = szene.ray_cast(tiefe,p,r)
            if not trifft:
                return True
            if zufall.random()<deckung(o,q,i):
                return False
            p = q+r*.003
        return False

    richtung = []
    for i in range(STRAHLEN):
        u,f = (i+.5)/STRAHLEN,i*2.39996323
        richtung.append((math.sqrt(u),f,math.sqrt(1-u)))
    prozent = []
    for z in HOEHEN:
        ebene = []
        for j in range(zeilen):
            for i in range(spalten):
                p,d = Vector((von[0]+schritt*i,-(von[1]+schritt*j),z)),zufall.random()*math.tau
                ebene.append(sum(offen(p,Vector((s*math.cos(f+d),s*math.sin(f+d),c))) for s,f,c in richtung)/STRAHLEN)
        prozent += glatt(ebene,spalten,zeilen)
        print('Himmel',z,round(sum(ebene)/len(ebene),3),flush=True)
    return dict(quelle=f'Blender-Szene des Försterhauses, kosinusgewichtete Himmelsöffnung in Prozent, {STRAHLEN} Strahlen '
                'je Punkt durch die Deckung der Blattkarten, einmal 1-2-1 geglättet. Reihenfolge Höhe, v, u.',
                von=list(von),schrittM=schritt,spalten=spalten,zeilen=zeilen,hoehenM=HOEHEN,
                prozent=[round(100*w) for w in prozent])


def glatt(a, spalten, zeilen):
    """1-2-1 in beide Richtungen, ohne Punkte im Haus (dort sieht nichts den Himmel)."""
    aus = []
    for j in range(zeilen):
        for i in range(spalten):
            summe = gewicht = 0.
            for dj in (-1,0,1):
                for di in (-1,0,1):
                    x,y = i+di,j+dj
                    if 0<=x<spalten and 0<=y<zeilen and (a[y*spalten+x]>0 or not a[j*spalten+i]):
                        w = (2-abs(di))*(2-abs(dj))
                        summe += w*a[y*spalten+x]
                        gewicht += w
            aus.append(summe/gewicht)
    return aus
