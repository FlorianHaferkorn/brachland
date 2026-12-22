"""Lebender, fortgeschrittener Zerfall als getrennte Formprobe auf Studie 06."""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector

sys.dont_write_bytecode = True
HIER=Path(__file__).resolve().parent
sys.path.insert(0,str(HIER))
import schwere_marionette as schwer

m=schwer.m
pilot=schwer.pilot


def argumente():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--quelle",type=Path,required=True)
    ap.add_argument("--ausgabe",type=Path,required=True)
    return ap.parse_args(sys.argv[sys.argv.index("--")+1:])


def dellenfeld(tier,p):
    x,y,z=p.T
    grob=tier.rausch(p,49,116)
    flanke=np.exp(-(((x+.048)/.134)**2+((z-.292)/.067)**2))
    flanke*=tier.stufe(-y,.025,.060)*schwer.fenster(tier,x,-.217,.108,.038,.037)*tier.stufe(z,.202,.243)
    vorarm=np.exp(-(((x-.165)/.064)**2+((z-.237)/.072)**2))
    vorarm*=tier.stufe(-y,.034,.064)*tier.stufe(z,.098,.155)
    schulter=np.exp(-(((x-.205)/.078)**2+((z-.354)/.064)**2))*tier.stufe(-y,.029,.054)
    trocken=np.maximum.reduce((flanke*1.35,vorarm*1.23,schulter*.78))
    trocken*=.77+.38*grob
    return flanke, trocken, grob


def neue_haut(tier,quelle,trocken):
    o=quelle.copy()
    o.data=quelle.data.copy()
    o.name="Körper · lebender Zerfall"
    bpy.context.scene.collection.objects.link(o)
    matrix=o.matrix_local.copy()
    inverse=matrix.inverted()
    p=np.asarray([matrix@v.co for v in o.data.vertices])
    flanke,verfall,grob=dellenfeld(tier,p)
    verschiebung=.030*flanke
    out=p.copy()
    out[:,1]+=verschiebung
    out[:,2]-=verschiebung*.20
    # Vorderballen, Krallen und Zehen behalten ihre Bindepunkte und ihr Volumen.
    for i,v in enumerate(o.data.vertices):
        v.co=inverse@Vector(out[i])
    farbe=o.data.color_attributes.get(m.FARBE)
    daten=np.empty(4*len(p),dtype="f")
    farbe.data.foreach_get("color",daten)
    c=daten.reshape(-1,4)[:,:3]
    x,y,z=p.T
    risse=(np.sin(351*x + 194*z + 5.3*grob)+.48*np.sin(786*x-61*z))**2
    trockenfarb=np.array([.093,.062,.043])*(.57+.56*grob[:,None])
    trockenfarb*= (1-.43*tier.stufe(risse,.82,1.66))[:,None]
    k=tier.stufe(verfall,.22,.93)
    daten.reshape(-1,4)[:,:3]=c*(1-k[:,None])+trockenfarb*k[:,None]
    farbe.data.foreach_set("color",daten)
    o.data.materials.append(trocken)
    idx=len(o.data.materials)-1
    anzahl=0
    for f in o.data.polygons:
        if np.mean(verfall[list(f.vertices)])>.54:
            f.material_index=idx
            anzahl+=1
    o.data.update()
    unberuehrt=p[:,2]<.095
    max_unten=float(np.max(np.abs(out[unberuehrt]-p[unberuehrt])))
    return o,{"max_einsinken_flanke_m":float(verschiebung.max()),
              "trockene_flaechen":anzahl,"max_formabweichung_unter_95mm_m":max_unten}


def fellverlust(tier,original):
    o=original.copy()
    o.data=original.data.copy()
    o.name="Grannen · lichte Fellinseln"
    bpy.context.scene.collection.objects.link(o)
    mat=o.matrix_local.copy()
    bm=bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    p=np.asarray([mat@v.co for v in bm.verts])
    lose=dellenfeld(tier,p)[1]>.55
    # Sieben Vertices pro Grannenband. Ganze Bänder entfernen.
    baender=set(j//7 for j,wert in enumerate(lose) if wert)
    geloescht=[v for j,v in enumerate(bm.verts) if j//7 in baender]
    bmesh.ops.delete(bm,geom=geloescht,context="VERTS")
    bm.to_mesh(o.data)
    bm.free()
    return o,len(baender)


def stuetzfasern(tier,rig,haut,mat):
    netz=m.Netz()
    rng=np.random.default_rng(7466)
    stiele=[
        ((.205,-.060,.348),(.164,-.071,.270),(.149,-.065,.205),(.165,-.062,.129),(.174,-.061,.089)),
        ((.180,-.046,.323),(.160,-.061,.269),(.155,-.066,.208),(.172,-.058,.151),(.170,-.058,.102)),
        ((.140,-.068,.319),(.163,-.060,.242),(.149,-.067,.184),(.156,-.064,.139),(.173,-.062,.093)),
        ((.212,-.060,.307),(.182,-.056,.251),(.160,-.058,.197),(.166,-.060,.147),(.171,-.061,.110)),
        ((.148,-.060,.317),(.125,-.060,.234),(.147,-.053,.183),(.160,-.054,.129),(.169,-.054,.106)),
    ]
    for j,daten in enumerate(stiele):
        referenz=tier.catmull(daten,5)
        p,w=[],[]
        for i,k in enumerate(referenz):
            t=i/(len(referenz)-1)
            q,n,_,_=h=haut.punkt_seitlich(k+np.array((0,-.004*math.sin(11*t+j),0)))
            r=(.0031+.0005*math.sin(9*t+j))*(1-.62*t)
            q+=n*(.0007+r*.51)
            p.append((*q,r))
            w.append(haut.gewichte(h))
        m.rohr(netz,p,7,m.faserfarbe,lambda i,t,p:w[i],phase=j*1.57,asymmetrie=.23)
        for k in range(3):
            kern=[]
            for i,(x,y,z,r) in enumerate(p):
                t=i/(len(p)-1)
                u=(k+1)*1.6+10.1*t+j
                kern.append((x+.73*r*math.cos(u),y-.64*r*math.sin(u),z,r*.36+rng.uniform(.00009,.00032)))
            m.rohr(netz,kern,5,m.faserfarbe,lambda i,t,p:w[i],phase=j+rng.random(),asymmetrie=.18)
    return netz.objekt(tier,rig,"Myzelfasern · Stützband am lebenden Vorderbein",mat)


def tote_haut(tier,rig,haut,mat):
    netz=m.Netz()
    flecken=[
        (-.096,.281,.038,.020,1.3),(-.035,.307,.045,.025,2.1),
        (.024,.272,.038,.024,4.0),(.066,.318,.028,.021,1.8),
        (.128,.335,.027,.020,2.7),(.172,.293,.022,.028,.4),
        (.149,.232,.017,.024,5.1),
    ]
    segmente=32
    for x,z,breite,hoehe,phase in flecken:
        start=len(netz.punkte)
        for j,r in enumerate((.05,.32,.61,.82,1.0)):
            for i in range(segmente):
                winkel=2*math.pi*i/segmente
                frans=1+.13*math.cos(5*winkel+phase)+.087*math.sin(11*winkel-2*phase)
                q=(x+r*breite*frans*math.cos(winkel),-.089,
                   z+r*hoehe*frans*math.sin(winkel))
                p,n,_,_=h=haut.punkt_seitlich(q)
                riss=max(0,math.cos(7*winkel+4*r+phase))**10
                relief=.0007+.00155*(1-r*r)*(1-.72*riss)
                pigment=np.array([.078,.057,.044])*(.65+.54*math.sin(11*winkel-3*r)**2)
                if j>=2:
                    pigment*=1+.44*(1-riss)
                if j==4:
                    pigment*=.59
                netz.punkt(p+n*relief,pigment,haut.gewichte(h))
        netz.flaechen.append(tuple(start+i for i in reversed(range(segmente))))
        for j in range(4):
            for i in range(segmente):
                a=start+j*segmente+i
                b=start+j*segmente+(i+1)%segmente
                netz.flaechen.append((a,b,b+segmente,a+segmente))
    return netz.objekt(tier,rig,"Trockene abgestorbene Haut · rissige Säume",mat)


def analyse(rig,aktion,fasern):
    geringste=math.inf
    for bild in range(0,101,2):
        m.aktiv(rig,aktion,bild)
        o=fasern.evaluated_get(bpy.context.evaluated_depsgraph_get())
        for v in o.data.vertices:
            p=o.matrix_local@v.co
            geringste=min(geringste,p.z+.115*p.x)
    m.neutral(rig)
    return geringste


def haupt():
    a=argumente()
    ausgabe=a.ausgabe.resolve()
    ausgabe.mkdir(parents=True,exist_ok=True)
    if any(ausgabe.iterdir()):
        raise SystemExit("Ausgabe enthält bereits eine Probe")
    tier=pilot.laden()
    bpy.ops.wm.open_mainfile(filepath=str(a.quelle.resolve()))
    rig=bpy.data.objects["Spuerfuchs"]
    sz=bpy.context.scene
    basis=[o for o in rig.children if o.type=="MESH" and not o.hide_render]
    original=next(o for o in basis if o.name=="Körper")
    gran=next(o for o in basis if o.name=="Grannen")
    aktionen={s.name:s.strips[0].action for s in rig.animation_data.nla_tracks}
    # Das Studien-Blend enthält das importierte Vergleichsrig von 1125.
    # Dessen Aktionen gehören weder zur Zerfallsprobe noch zum neuen GLB.
    for aktion in list(bpy.data.actions):
        if aktion not in aktionen.values():
            bpy.data.actions.remove(aktion)
    m.neutral(rig)
    mat=m.material("Abgestorbene trockene Hautflecken",.89,.025,.0013)
    mat2=m.material("Trockene Lastfasern im dunklen Myzel",.73,.09,.0008)
    koerper,werte=neue_haut(tier,original,mat)
    fell,verlust=fellverlust(tier,gran)
    haut=m.Haut(koerper)
    fasern=stuetzfasern(tier,rig,haut,mat2)
    trocken=tote_haut(tier,rig,haut,mat)
    neu=[koerper,fell,fasern,trocken]
    stark=[o for o in basis if o not in [original,gran]]+neu
    werte["entfernte_grannenbaender"]=verlust
    werte["geringste_stuetzfasern_bodenfreiheit_m"]=analyse(rig,aktionen["Wende_Gefaelle"],fasern)
    (ausgabe/"zerfallpruefung.json").write_text(json.dumps(werte,ensure_ascii=False,indent=2)+"\n")
    schwer.exportiere(rig,stark,ausgabe/"spuerfuchs-marionette-zerfall.glb")
    m.aktiv(rig,aktionen["Wende_Gefaelle"],26)
    sz.render.engine="CYCLES"
    sz.render.threads_mode="FIXED"
    sz.render.threads=2
    sz.cycles.device="CPU"
    sz.cycles.samples=13
    sz.render.resolution_x=1020
    sz.render.resolution_y=635
    sz.render.resolution_percentage=100
    becken=rig.matrix_world@rig.pose.bones["Becken"].head
    kopf=rig.matrix_world@rig.pose.bones["Kopf"].head
    vorne=kopf-becken
    vorne.z=0
    vorne.normalize()
    rechts=vorne.cross(Vector((0,0,1)))
    ziel=becken.lerp(kopf,.38)
    ziel.z=.355
    kamerapunkt=ziel+1.50*rechts+.66*vorne+Vector((0,0,.24))
    sz.camera=pilot.kamera(ziel,kamerapunkt,1.52,"Lebender Zerfall")
    for name in ("schwer","zerfall"):
        schwer.sichtbar([original,gran],name=="schwer")
        schwer.sichtbar(neu,name=="zerfall")
        sz.render.filepath=str(ausgabe/(name+"-flanke.png"))
        if name=="zerfall":
            bpy.ops.wm.save_as_mainfile(filepath=str(ausgabe/"marionette-zerfall.blend"))
        bpy.ops.render.render(write_still=True)


if __name__=="__main__":
    haupt()
