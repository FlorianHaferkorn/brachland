"""Abgestorbener Endwirt am Spürfuchs-Ort 338:184, aus Zerfall03."""
from __future__ import annotations

import json
import math
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.dont_write_bytecode = True
sys.path.insert(0,str(Path(__file__).resolve().parent))
import zerfall as z

schwer=z.schwer
m=z.m


def vertiefen(tier,objekt,farbwechsel=False):
    matrix=objekt.matrix_local.copy()
    inverse=matrix.inverted()
    p=np.asarray([matrix@v.co for v in objekt.data.vertices])
    x,y,h=p.T
    flanke=z.dellenfeld(tier,p)[0]
    ohr=tier.stufe(h,.431,.508)*tier.stufe(-y,.025,.052)*tier.stufe(x,.305,.371)
    a=p.copy()
    a[:,1]+=.024*flanke+.005*ohr
    a[:,2]-=.005*flanke+.016*ohr
    for v,ort in zip(objekt.data.vertices,a):
        v.co=inverse@Vector(ort)
    if farbwechsel:
        fab=objekt.data.color_attributes.get(m.FARBE)
        farben=np.empty(len(p)*4,dtype=np.float32)
        fab.data.foreach_get("color",farben)
        c=farben.reshape(-1,4)[:,:3]
        matt=np.maximum(tier.stufe(flanke,.14,.53),ohr)
        matt=np.maximum(matt,.36*tier.stufe(x,.300,.445)*tier.stufe(-y,.020,.035))
        gries=tier.rausch(p,103,630)
        tot=np.array([.057,.042,.032])*(.41+.90*gries[:,None])
        farben.reshape(-1,4)[:,:3]=c*(1-matt[:,None])+tot*matt[:,None]
        fab.data.foreach_set("color",farben)
    objekt.data.update()
    assert np.array_equal(a[h<.095],p[h<.095])
    return float((flanke*.024).max()),float((ohr*.016).max())


def schliesslid(tier,rig,auge,haut,mat):
    netz=m.Netz()
    e=sum((auge.matrix_local@v.co for v in auge.data.vertices),Vector())/len(auge.data.vertices)
    q,_,_,_=haut.punkt_seitlich(e+Vector((0,-.015,0)))
    # Zwei trockene Lippen aus eigenen Punkten über der ehemaligen Iris.
    for oben in (False,True):
        daten,gewichte=[],[]
        for i in range(13):
            t=i/12
            x=q.x+.0175*(2*t-1)
            die_linie=q.z-.0033*(t-.5)+.0015*math.sin(math.pi*t)
            h=haut.punkt_seitlich((x,q.y-.009,die_linie+(.0012 if oben else -.0010)))
            p,n,_,_=h
            p+=n*(.0007+.00085*math.sin(math.pi*t))
            r=.0008+.00142*math.sin(math.pi*t)
            daten.append((*p,r))
            gewichte.append(haut.gewichte(h))
        farbe=np.array([.082,.054,.038]) if oben else np.array([.036,.024,.016])
        m.rohr(netz,daten,6,lambda t,a,p:farbe*(.72+.33*math.sin(11*t+a)**2),
               lambda i,t,p:gewichte[i],asymmetrie=.19)
    return netz.objekt(tier,rig,"Geschlossenes glanzloses Augenlid",mat)


def rippenbruecke(tier,rig,haut,mat):
    netz=m.Netz()
    rille=[]
    for i in range(41):
        t=i/40
        x=.177-.333*t
        z=.328-.071*math.sin(math.pi*t)**1.07
        p,n,_,_=h=haut.punkt_seitlich((x,-.100,z))
        gew=haut.gewichte(h)
        p+=n*(.003+.013*math.sin(math.pi*t)**1.4)
        rille.append((p,n,gew))
    tangent=(rille[-1][0]-rille[0][0]).normalized()
    for f in range(5):
        phase=f*math.tau/5
        rohr=[]
        for i,(p,n,w) in enumerate(rille):
            t=i/40
            k=phase+math.tau*(3.25*t+.15*t*t)
            b=tangent.cross(n).normalized()
            a=.0078*(.76+.24*math.sin(math.pi*t))
            q=p+a*(math.cos(k)*b+math.sin(k)*n)
            r=(.0036+.00055*math.sin(5.52*t+phase))*(.86+.14*math.sin(math.pi*t))
            rohr.append((*q,r))
        farbe=np.array([.053,.035,.021])*(.62+f*.23)
        m.rohr(netz,rohr,7,lambda t,a,p:farbe*(.69+.38*math.sin(43*t+a)**2),
               lambda i,t,p:rille[i][2],phase=phase,asymmetrie=.21)
    # Aus dem Hauptstrang flechten sich ungleiche Seitentriebe in die abgestorbene Haut.
    for j,k in enumerate((2,6,12,17,23,29,34,38)):
        ursprung,_,_=rille[k]
        punkte,gew=[],[]
        for i in range(9):
            t=i/8
            x=ursprung.x+.037*t*((-1)**j)
            h=ursprung.z+(.050+.009*math.sin(j))*t*(-1 if j in (2,4,5) else 1)
            p,n,_,_=anker=haut.punkt_seitlich((x,-.095,h))
            q=ursprung.lerp(p,t)+n*(.006*math.sin(math.pi*t))
            r=(.0035+.0009*math.sin(j))*(1-.83*t)
            punkte.append((*q,r))
            gew.append(haut.gewichte(anker))
        m.rohr(netz,punkte,6,m.faserfarbe,lambda i,t,p:gew[i],phase=j*.71,asymmetrie=.28)
    return netz.objekt(tier,rig,"Geflochtene Rippenbrücke des Endwirts",mat)


def haupt():
    a=z.argumente()
    ausgabe=a.ausgabe.resolve()
    ausgabe.mkdir(parents=True,exist_ok=True)
    if any(ausgabe.iterdir()):
        raise SystemExit("Ausgabe enthält bereits eine Probe")
    tier=z.pilot.laden()
    bpy.ops.wm.open_mainfile(filepath=str(a.quelle.resolve()))
    rig=bpy.data.objects["Spuerfuchs"]
    sz=bpy.context.scene
    teile=[o for o in rig.children if o.type=="MESH" and not o.hide_render]
    koerper=next(o for o in teile if o.name=="Körper · lebender Zerfall")
    schorf=next(o for o in teile if o.name.startswith("Trockene abgestorbene Haut"))
    auge=next(o for o in teile if o.name.startswith("Auge"))
    aktionen={s.name:s.strips[0].action for s in rig.animation_data.nla_tracks}
    m.neutral(rig)
    verschiebung,ohr=vertiefen(tier,koerper,True)
    vertiefen(tier,schorf)
    haut=m.Haut(koerper)
    lid=schliesslid(tier,rig,auge,haut,m.material("Aschiges Lid · trocken",.98,0,0))
    bruecke=rippenbruecke(tier,rig,haut,m.material("Geflochtenes totes Rippenmyzel",.85,.02,.0008))
    stuetze=next(o for o in teile if o.name.startswith("Myzelfasern · Stützband"))
    farbe=stuetze.data.color_attributes[m.FARBE]
    c=np.empty(len(farbe.data)*4,dtype=np.float32)
    farbe.data.foreach_get("color",c)
    c.reshape(-1,4)[:,:3]*=.57
    farbe.data.foreach_set("color",c)
    auge.hide_render=True
    exporte=[o for o in teile if o is not auge]+[lid,bruecke]
    schwer.exportiere(rig,exporte,ausgabe/"spuerfuchs-endwirt-338-184.glb")
    m.aktiv(rig,aktionen["Wende_Gefaelle"],26)
    sz.render.engine="CYCLES"
    sz.render.threads_mode="FIXED"
    sz.render.threads=2
    sz.cycles.device="CPU"
    sz.cycles.samples=10
    sz.render.filepath=str(ausgabe/"endwirt-flanke.png")
    zahlen={"ort":"spuerfuchs:338:184","zusaetzliche_flankenvertiefung_m":verschiebung,
            "ohrsenkung_m":ohr,"urspruengliche_augen_im_export":0,"clips":sorted(aktionen)}
    (ausgabe/"bauwerte.json").write_text(json.dumps(zahlen,ensure_ascii=False,indent=2)+"\n")
    bpy.ops.wm.save_as_mainfile(filepath=str(ausgabe/"marionette-endwirt.blend"))
    bpy.ops.render.render(write_still=True)


if __name__=="__main__":
    haupt()
