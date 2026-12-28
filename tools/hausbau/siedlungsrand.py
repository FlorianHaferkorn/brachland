"""D1721. Umgebung der Blender-Probe, separat vom Hausbudget. Maße in Metern.

Vorlage siedlung-1.png: Pioniergehölze hinter der Traufe, offene Sicht auf den
Eingang, Farn und Jungwuchs an den Rändern, unterbrochener Weg vor der Tür.
Die Standorte sind Bildübertragungen, keine vermessenen Baumpositionen.
"""
from __future__ import annotations

import json
import math
import random
from pathlib import Path

import bpy
import numpy as np

import stoffe
from stoffe import Graph

# Reihenende rechts, Bäume links der Tür, im Durchblick rechts und dahinter.
# Maßstab und Altersklassen wie in props/baeume.json. Keine Skalierung der Bäume.
BAEUME = {
    'moorbirke-0': [(-3,-8),(-7,8),(10,7),(-10,1),(9,14),(-6,-6),(15,5),(21,7),(-8,4),(14,-1),(-9,-12),(17,-11),(0,14),(1,-18)],
    'jungmoorbirke-0': [(-1,-7),(8,4),(12,-4),(11,6),(15,3),(-4,-10),(13,-11)],
    'jungbuche-0': [(-6,-9),(-3,10),(10,10),(13,1),(12,6),(15,6),(-3,-1),(10,12),(-7,1),(8,9),(-7,-3),(17,-8),(-7,-16)],
    'buche-1': [(-11,14),(6,16),(23,-13)],
    'buche-2': [(-14,-14),(16,17),(-18,10)],
}

def lade(datei):
    pfad = stoffe.ORDNER.parent/datei
    bpy.ops.import_scene.gltf(filepath=str(pfad))
    teile = [o for o in bpy.context.selected_objects if o.type == 'MESH']
    if not teile:
        raise ValueError(f'Kein Netz in {pfad}')
    for o in teile:
        o.hide_render = True
        o.data.materials.clear()
    return teile


def pflanze(vorlage, x, y, z, winkel, skala=1.):
    o = vorlage.copy()
    o.hide_render = False
    o.location = (x,y,z)
    o.rotation_euler.z = winkel
    o.scale = (skala,)*3
    bpy.context.scene.collection.objects.link(o)


def laub(name, bild, ton):
    g = Graph(name,{})
    scan = g.bild(bild,g.uv)
    farbe = g.mische(1,scan,ton,'MULTIPLY')
    haut = g.neu('BsdfDiffuse',Color=farbe)
    durch = g.neu('BsdfTranslucent',Color=farbe)
    blatt = g.neu('MixShader',.29,haut.outputs[0],durch.outputs[0])
    frei = g.neu('BsdfTransparent')
    maske = g.rampe(scan.node.outputs['Alpha'],.25,.58)
    g.neu('OutputMaterial',Surface=g.neu('MixShader',maske,frei.outputs[0],blatt.outputs[0]).outputs[0])
    return g.material


def stamm(birke):
    g = Graph('Birkenstamm' if birke else 'Buchenstamm',{})
    ort = g.neu('TexCoord').outputs['Object']
    scan = g.bild('rinde-buche-farbe',g.skala(ort,(1.,1.,.5)))
    scan.node.projection = 'BOX'
    scan.node.projection_blend = .25
    # Bei der Moorbirke nur die hellere Borkenfarbe nach der Bildvorlage.
    ton = (3.3,3.2,3.05) if birke else (.94,.87,.79)
    relief = g.neu('Bump',Height=scan.node.outputs['Alpha'],Strength=.6,Distance=.015)
    g.fertig(g.mische(1,scan,ton,'MULTIPLY'),.89,relief.outputs[0])
    return g.material


def wald(rng):
    rinde = [stamm(False),stamm(True)]
    krone = [laub('Buchenlaub','laub-bueschel',(1.46,1.22,.77)),
             laub('Birkenlaub','laub-bueschel',(1.9,1.5,.92))]
    for art,orte in BAEUME.items():
        baum, = lade('props/baum-'+art+'-nah.glb')
        m = baum.data
        birke = 'birke' in art
        m.materials.append(rinde[birke])
        m.materials.append(krone[birke])
        # baumbau.py legt die Blattmaske im Alphakanal des Eckattributs ab.
        farbe = m.color_attributes['Color']
        if farbe.domain != 'CORNER':
            raise ValueError('Blattmaske nicht an den Flächenecken')
        for p in m.polygons:
            p.material_index = int(farbe.data[p.loop_start].color[3]>.5)
        for x,y in orte:
            pflanze(baum,x,y,0,rng.uniform(0,math.tau))


def streu():
    g = Graph('Laub und Moos',{})
    uv = g.skala(g.ort,(1/3,1/3,1))
    boden = g.bild('waldboden-farbe',uv)
    normal = g.bild('waldboden-normal',uv,True)
    n = g.neu('NormalMap',Strength=1.,Color=normal)
    g.fertig(g.mische(1,boden,(.34,.32,.21),'MULTIPLY'),.94,n.outputs[0])
    bpy.ops.mesh.primitive_plane_add(size=110, location=(0,0,-.004))
    bpy.context.object.data.materials.append(g.material)


def staffel(vorlage, stellen, stoff):
    """Einen Satz verknüpfter Pflanzen aus demselben Scan in einem Netz ablegen."""
    if not stellen:
        return
    m = vorlage.data
    xyz = np.array([v.co[:] for v in m.vertices])
    x,y,z = xyz.T
    orte = np.array(stellen)
    a = orte[:,3,None]
    h = orte[:,4,None]
    punkte = np.stack((orte[:,0,None]+h*(np.cos(a)*x-np.sin(a)*y),
                       orte[:,1,None]+h*(np.sin(a)*x+np.cos(a)*y),
                       orte[:,2,None]+h*z),axis=-1).reshape(-1,3)
    dreiecke = np.array([p.vertices[:] for p in m.polygons])
    flaechen = (dreiecke[None,:,:]+np.arange(len(stellen))[:,None,None]*len(x)).reshape(-1,3)
    netz = bpy.data.meshes.new(vorlage.name)
    netz.from_pydata(punkte.tolist(),[],flaechen.tolist())
    netz.materials.append(stoff)
    uv = np.array([l.uv[:] for l in m.uv_layers[0].data],dtype=np.float32)
    netz.uv_layers.new().data.foreach_set('uv',np.tile(uv,(len(stellen),1)).ravel())
    netz.update()
    bpy.context.scene.collection.objects.link(bpy.data.objects.new(vorlage.name,netz))


def saum(b,rng):
    # Die Durchgänge im Zielbild bleiben schmal. Hohe Stauden und Farne
    # stehen neben dem Pfad und entlang des Hauses, Rasenkräuter dazwischen.
    w,l = b['breite']/2,b['laenge']
    def abstand(x,y):
        return max(x-l,abs(y)-w)
    def pfad(x,y):
        return abs(x-b['tuer']['x']-max(0,-y-w-1)*.52)
    saetze = {o.name:o for o in lade('material/dorf11/wiese.glb') if not o.name.endswith('Fern')}
    gruppen = {k:[] for k in saetze}
    gras = laub('Wiesensaum','dorf11/wiese-diff',(1.18,1.,.73))
    for _ in range(b['spiel']['umfeld']['horste']*4):
        x,y = rng.uniform(-4,16),rng.uniform(-20,6)
        d = abstand(x,y)
        if d<.08 or (pfad(x,y)<.52 and y<0 and rng.random()<.95):
            continue
        art = rng.choices(list(saetze),weights=[{'mittel1':5,'mittel2':7,'bermuda':2,
            'loewenzahn':.13,'scharbock':1,'sauerampfer':.55,'kraut':.6}[k] for k in saetze])[0]
        groesse = 'sockel' if d<1.6 else 'aussen'
        h = rng.uniform(*b['spiel']['umfeld']['wuchshoeheM'][groesse])
        if art in ('loewenzahn','scharbock','bermuda'):
            h *= .43
        gruppen[art].append((x,y,-.008,rng.uniform(0,math.tau),min(h,d)))
    for art,v in saetze.items():
        staffel(v,gruppen[art],gras)
    farn = stoffe.blattkarte('Waldfarn','hof-farn-farbe')
    arten = [lade('props/farn_scan_'+name+'.glb')[0] for name in 'abcd']
    for v in arten:
        v.data.materials.append(farn)
    for x,y in [(.15,-7.2),(1.6,-7.35),(5.45,-7.1),(7.7,-5.9),(7.8,-1.7),
                (8.5,3),(10,-7),(12,-10),(6.1,-12),(1,-12.8),(8,-16),(13,-15),(-2,-9)]:
        for i in range(9):
            u,v = x+rng.uniform(-1,1),y+rng.uniform(-1,1)
            if abstand(u,v) > .84 and pfad(u,v)>.98:
                pflanze(rng.choice(arten),u,v,0,rng.uniform(0,math.tau),rng.uniform(.8,1.26))


def aufbau(b):
    rng = random.Random(b['saat'])
    streu()
    wald(rng)
    saum(b,rng)
    quelle = Path(__file__).resolve().parents[2]/'.cache/hausbau/saum.json'
    if not quelle.exists():
        raise FileNotFoundError('Zuerst node --import tsx tools/hausbau/strauchprobe.mjs')
    daten = json.loads(quelle.read_text(encoding='utf8'))
    gebuesch(rng,daten['netze'])
    zugang(b,daten['paare'])
    totholz()
    bpy.context.scene.cycles.transparent_max_bounces = 24


def gebuesch(rng,daten):
    # Dieselben Netze und UV wie im Spiel. Keine Kugeln, keine Kameradrehung.
    holz = stamm(False)
    gruen = laub('Hartriegel und Hasel','strauchzweige',(1.51,1.33,.86))
    pflanzen = []
    for i,d in enumerate(daten):
        netz = bpy.data.meshes.new(f'Unterholz {i}')
        p = np.array(d['position']).reshape(-1,3)
        stellen = p[:,[0,2,1]]*d['hoehe']
        stellen[:,1] *= -1
        dreiecke = np.array(d['index']).reshape(-1,3)
        netz.from_pydata(stellen.tolist(),[],dreiecke.tolist())
        netz.materials.append(holz)
        netz.materials.append(gruen)
        netz.polygons.foreach_set('material_index',np.array(d['blatt'],dtype=np.int32)[dreiecke[:,0]])
        uv = np.array(d['uv'],dtype=np.float32).reshape(-1,2)[dreiecke]
        netz.uv_layers.new().data.foreach_set('uv',uv.ravel())
        netz.update()
        pflanzen.append(bpy.data.objects.new(netz.name,netz))
    # Hoher Saum hinter der Häuserzeile, Jungwuchs dicht am Sockel,
    # Lücken vor dem Eingang wie auf der Siedlungsvorlage.
    for i,x,y in [(2,-2.8,-8),(1,-1.7,-8),(4,-.9,-8.6),(0,.3,-6.8),(6,2,-6.7),
                  (4,7.8,-5.7),(7,8.4,.4),(4,7.2,2),(0,10,-8),(6,6,-7),
                  (3,2,-12),(3,3,-14),(0,14,-13),(3,10,-17),(0,4,-8),
                  (7,-2,-10),(3,7,-9),(6,7.2,-4),(4,8,-3),(0,6.8,-2)]:
        pflanze(pflanzen[i],x,y,0,rng.uniform(0,math.tau))
    for j in range(420):
        x,y = rng.uniform(-18,24),rng.uniform(-14,22)
        if y>10 or x<-5 or x>14 and y>-8:
            i = rng.choice([1,2,4,5,7,8])
            pflanze(pflanzen[i],x,y,0,rng.uniform(0,math.tau))


def stein_oder_holz(name,uv,ton):
    g = Graph(name,{})
    ort = g.uv if uv else g.skala(g.ort,(1/.74,)*3)
    scan = g.bild(name+'-farbe',ort)
    normal = g.bild(name+'-normal',ort,True)
    g.fertig(g.mische(1,scan,ton,'MULTIPLY'),.93,g.neu('NormalMap',Color=normal).outputs[0])
    return g.material


def zugang(b,paare):
    # Tritte aus hoftrittplatten.ts entlang der lückigen Plattenfolge im Bild.
    # Koordinaten ab der Schwelle, Böschung und fehlende Platten nur im Aufbau.
    stein = stein_oder_holz('biberstein',False,(.46,.425,.37))
    for j,ringe in enumerate(paare):
        for k in range(2):
            i = 2*j+k
            if i in (4,9,10,14):
                continue
            hoehe = (.0,-.013,-.009,-.021)[i%4]
            winkel = (0,.025,.42,.52,.4,.46,.49,.59)[j]
            c,s = math.cos(winkel),math.sin(winkel)
            x = b['tuer']['x']+max(0,i*.56-.24)*.52
            y = -b['breite']/2-.76-i*.56
            def punkt(p):
                u,z,v = p
                v -= .76+.54*k
                return x+u*c+v*s,y+u*s-v*c,z+hoehe
            punkte = [punkt(p) for ring in ringe[16*k:16*k+16] for p in ring]
            netz = bpy.data.meshes.new('Tritt')
            netz.from_pydata(punkte,[],[list(range(jj,jj+4)) for jj in range(0,len(punkte),4)])
            netz.materials.append(stein)
            netz.uv_layers.new().data.foreach_set('uv',np.array(punkte,dtype=np.float32)[:,:2].ravel())
            netz.update()
            bpy.context.scene.collection.objects.link(bpy.data.objects.new('Tritt',netz))


def totholz():
    # Modernder Stamm links des Wegs und quer liegende Zweige wie im Vordergrund
    # von siedlung-1.png. Die GLB aus props.ts sind bereits in Metern.
    for datei,karte,orte in [
        ('moderstamm','moderholz',[(2.04,-10.65,.43),(12,-4,.56),(-1.5,-8.7,1.3)]),
        ('scan_ast','ast',[(5.6,-10.9,.45),(9.2,-7.2,-.54),(.87,-9.6,.33),(8.3,-13.6,-.8)]),
    ]:
        o, = lade('props/totholz_'+datei+'.glb')
        o.data.materials.append(stein_oder_holz(karte,True,(.16,.135,.087)))
        for x,y,a in orte:
            pflanze(o,x,y,0,a)
