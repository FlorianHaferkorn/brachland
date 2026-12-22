"""Schwere Marionette nach Studie 06. Aufbau und CPU-Prüfung auf Runde 1125."""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from bpy_extras.object_utils import world_to_camera_view

sys.dont_write_bytecode = True
HIER = Path(__file__).resolve().parent
sys.path[:0] = [str(HIER), str(HIER.parent / "runde1125")]
import marionette as m

pilot = m.pilot


def argumente():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--quelle", type=Path, required=True)
    ap.add_argument("--bewegung", type=Path, required=True)
    ap.add_argument("--ausgabe", type=Path, required=True)
    return ap.parse_args(sys.argv[sys.argv.index("--") + 1:])


def fenster(tier, v, a, b, sa, sb):
    return tier.stufe(v, a, a+sa) * (1-tier.stufe(v, b-sb, b))


def hautfeld(tier, p):
    x,y,z = p.T
    grob = tier.rausch(p, 28, 1134)
    grenze = tier.rausch(p, 81, 46)
    links = tier.stufe(y, -.011, .026)
    rumpf = fenster(tier,x,-.222,.260,.026,.030)*tier.stufe(z+.016*grob,.185,.238)*links
    brust = fenster(tier,x,.105,.325,.050,.037)*tier.stufe(z,.180,.251)*tier.stufe(y,-.027,.023)
    ruecken = fenster(tier,x,-.224,.323,.039,.043)*tier.stufe(z,.343,.383)*tier.stufe(y,-.058,-.017)
    gesicht = fenster(tier,x,.242,.427,.036,.034)*tier.stufe(z,.354,.438)*tier.stufe(y,.008,.040)
    ohr = fenster(tier,x,.337,.426,.022,.021)*tier.stufe(z,.439,.467)*tier.stufe(y,.014,.032)
    rute = fenster(tier,x,-.375,-.176,.074,.029)*tier.stufe(z,.137,.203)*tier.stufe(y,-.005,.027)
    msk = np.maximum.reduce((rumpf,brust,ruecken,gesicht,ohr,rute))
    inseln = np.zeros(len(x))
    for cx,cy,cz,rx,ry,rz in (
        (.041,.065,.299,.075,.047,.044),
        (-.074,.060,.330,.053,.041,.045),
        (.154,.061,.269,.038,.038,.035),
        (-.161,.060,.270,.036,.038,.028),
        (.238,.046,.344,.022,.018,.019),
    ):
        d=np.sqrt(((x-cx)/rx)**2+((y-cy)/ry)**2+((z-cz)/rz)**2)
        inseln=np.maximum(inseln,1-tier.stufe(d+.38*(grob-.5),.55,1.05))
    msk *= 1-.97*inseln
    msk *= .86+.26*grenze
    schulter=np.exp(-(((x-.165)/.101)**2+((y-.045)/.062)**2+((z-.383)/.093)**2))
    huefte=np.exp(-(((x+.120)/.102)**2+((y-.040)/.062)**2+((z-.350)/.115)**2))
    relief=.002+.007*grob+.0135*schulter+.0108*huefte
    relief*=.74+.45*grenze
    return msk,relief,grob,grenze


def ueberzug(tier,haut,rig,mat):
    p=np.asarray(haut.ruhe)
    masken,relief,grob,grenze=hautfeld(tier,p)
    me=haut.objekt.data
    q=haut.objekt.matrix_local.to_3x3()
    n=np.asarray([q@v.normal for v in me.vertices])
    netz=m.Netz()
    index={}
    for poly in me.polygons:
        ids=tuple(poly.vertices)
        if np.mean(masken[list(ids)])<.43:
            continue
        for i in ids:
            if i in index:
                continue
            index[i]=len(netz.punkte)
            sitz=m.bauchwert((masken[i]-.30)/.42)
            ort=p[i]+n[i]*(.0006+relief[i]*sitz)
            w={haut.objekt.vertex_groups[g.group].name:g.weight for g in me.vertices[i].groups}
            dunkel=np.array([.020,.012,.007])*(.57+1.00*grob[i])
            faser=np.array([.059,.028,.010])*max(0,math.sin(111*p[i,0]+54*p[i,2]+3.1*grenze[i]))**3
            kante=(1-sitz)*.28
            pigment=dunkel+faser+np.array([.12,.044,.014])*kante
            netz.punkt(ort,pigment,w)
        netz.flaechen.append(tuple(index[i] for i in ids))
    objekt=netz.objekt(tier,rig,"Verwachsener Rumpf · zusammenhängende Haut",mat)
    return objekt


def schale(tier,haut,netz,c,breite,tiefe,steigung,phase,farbe):
    """Seitlich austretender Pilzhut mit gewelltem Rand und hellen Unterseitenrippen."""
    e=Vector(c)
    segmente,ringe=40,6
    basis=haut.punkt_seitlich(e)
    w=haut.gewichte(basis)
    start=len(netz.punkte)
    for unten in (False,True):
        for j in range(ringe+1):
            r=.055+.945*j/ringe
            for i in range(segmente+1):
                u=i/segmente
                t=.06+math.pi*.88*u
                welle=math.sin(5*t+phase)*.077+math.sin(12*t-1.6*phase)*.046+math.sin(23*t+phase)*.023
                flach=1+welle*r*r
                x=r*breite*math.cos(t)*flach + .15*r*tiefe*math.sin(2*t+phase)
                y=r*tiefe*math.sin(t)*flach
                z=steigung*y+.0086*math.sin(math.pi*r)-.0139*r*r
                z+=.0023*math.sin(9*t+2*r)*r + .0013*math.sin(25*t-r)*r*r
                rippe=max(0,math.cos(36*t+2.6*r+phase))**6
                if unten:
                    z-=.00135+.0060*math.sin(math.pi*r)**2 + rippe*.0021*(1-.28*r)
                p=e+Vector((x,y,z))
                band=.60+.22*math.sin(29*r+2.1*t)+.13*math.sin(15*t+3.1*r)
                if unten:
                    pigment=np.asarray([.30,.205,.117])*(.31+.46*rippe+.30*band)
                else:
                    pigment=np.asarray(farbe)*(.46*band+.085*math.sin(8*t))
                rand=m.bauchwert((r-.94)/.06)*(.20+.52*max(0,math.cos(11*t+phase)))
                pigment=pigment*(1-rand)+np.asarray([.47,.338,.205])*rand
                netz.punkt(p,pigment,w)
    anzahl=(ringe+1)*(segmente+1)
    for seite in (0,1):
        a=start+seite*anzahl
        for j in range(ringe):
            for i in range(segmente):
                f=a+j*(segmente+1)+i
                fl=(f,f+1,f+segmente+2,f+segmente+1)
                netz.flaechen.append(fl if seite==0 else fl[::-1])
    for j in (0,ringe):
        for i in range(segmente):
            f=start+j*(segmente+1)+i
            netz.flaechen.append((f+1,f,f+anzahl,f+1+anzahl))
    for i in (0,segmente):
        for j in range(ringe):
            a=start+j*(segmente+1)+i
            b=a+segmente+1
            netz.flaechen.append((a,b,b+anzahl,a+anzahl))


def lamellen(tier,haut,rig,mat):
    n=m.Netz()
    parameter=[
        ((.175,.032,.448),.073,.089,-.205,1.10,(.132,.059,.023)),
        ((.217,.037,.428),.057,.069,-.287,2.50,(.094,.043,.018)),
        ((.146,.053,.404),.054,.070,-.290,4.30,(.123,.059,.024)),
        ((.105,.056,.390),.046,.058,-.357,3.55,(.078,.038,.019)),
        ((-.123,.029,.398),.057,.075,-.232,3.25,(.112,.052,.025)),
        ((-.159,.039,.375),.049,.067,-.293,2.15,(.123,.050,.020)),
        ((-.186,.044,.332),.044,.051,-.329,4.72,(.082,.041,.020)),
        ((.350,.035,.480),.037,.048,-.371,2.37,(.104,.044,.015)),
        ((.335,.036,.453),.037,.042,-.318,3.93,(.083,.038,.016)),
    ]
    for p,a,b,s,phase,f in parameter:
        schale(tier,haut,n,p,a,b,s,phase,f)
    o=n.objekt(tier,rig,"Schulter und Hüfte · aufgefächerte Lamellen",mat)
    bm=bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(o.data)
    bm.free()
    return o


def seitenaeder(tier,haut,schale_haut,rig,rng,mat):
    n=m.Netz()
    # Längsadern über Brust/Rippen. Die kurzen Zweige dürfen im Fell enden.
    anker=[
        ((.245,.060,.366),(.178,.072,.260),(.043,.075,.195),(-.113,.069,.302)),
        ((.202,.059,.407),(.122,.083,.349),(-.005,.087,.257),(-.141,.088,.300)),
        ((.272,.056,.352),(.195,.080,.298),(.092,.082,.258),(-.014,.078,.250)),
        ((.125,.068,.397),(.047,.075,.341),(-.049,.079,.304),(-.139,.053,.371)),
        ((-.083,.045,.390),(-.177,.074,.351),(-.233,.058,.282),(-.316,.040,.211)),
        ((-.101,.032,.378),(-.165,.079,.279),(-.226,.075,.239),(-.307,.043,.159)),
        ((.370,.026,.524),(.375,.049,.432),(.327,.060,.376),(.244,.049,.265)),
        ((.327,.055,.438),(.285,.068,.367),(.233,.073,.291),(.198,.060,.221)),
    ]
    lage=[]
    for i,weg in enumerate(anker):
        p=tier.catmull(weg,6)
        daten,gew=[],[]
        for j,a in enumerate(p):
            x,y,z=map(float,a)
            freie=schale_haut.punkt_seitlich((x,y,z))
            ort,norm,_,_=freie
            r=float(.0048*(1-.61*j/len(p))*(.88+.20*math.sin(.88*j+i)))
            a=ort+norm*r*.48
            daten.append((*a,r))
            gew.append(haut.gewichte(haut.punkt_seitlich(a)))
        m.rohr(n,daten,6,m.faserfarbe,lambda j,t,p:gew[j],phase=i*.73,asymmetrie=.24)
        lage.extend(daten[3:-1])
    for i in range(172):
        x,y,z,_=lage[int(rng.integers(len(lage)))]
        a=Vector((x,y,z))
        l=rng.uniform(.012,.050)
        ziel=a+Vector((rng.uniform(-.033,.020),rng.uniform(-.017,.027),rng.uniform(-.037,.006)))
        anschluss=schale_haut.punkt_seitlich(a)
        end=schale_haut.punkt_seitlich(ziel)
        aw,bw=anschluss[0],end[0]
        if (aw-bw).length<.006 or (aw-bw).length>.10:
            continue
        p,w=[],[]
        for t in (0,.28,.59,1):
            ort,norm,_,_=schale_haut.punkt_seitlich(aw.lerp(bw,t))
            r=(.00110+.00042*math.sin(i))*(1-.83*t)
            ort+=norm*(r*.7+.20*l*math.sin(math.pi*t))
            p.append((*ort,r))
            w.append(haut.gewichte(haut.punkt_seitlich(ort)))
        m.rohr(n,p,4,m.faserfarbe,lambda j,t,p:w[j],phase=i*.29)
    return n.objekt(tier,rig,"Myzelzüge · Rippen Brust Schwanzwurzel",mat)


def dicke_haken(tier,rig,mat):
    quelle=m.SCHAFT
    finger=m.FINGER
    try:
        m.SCHAFT=tuple(tuple((x,y,z,r*(1.55-.33*(j/(len(b)-1))**2))
                            for j,(x,y,z,r) in enumerate(b)) for b in quelle)
        m.FINGER=tuple((nr,ansatz,tuple((x,y,z,r*(1.38-.26*j/(len(d)-1)))
                                       for j,(x,y,z,r) in enumerate(d))) for nr,ansatz,d in finger)
        n,schaefte,prüf=m.aeste(tier)
    finally:
        m.SCHAFT=quelle
        m.FINGER=finger
    return n.objekt(tier,rig,"Kräftige aus dem Rumpf wachsende Haken",mat),schaefte,prüf


def steuerplan(schaefte,haut,schalenhaut):
    paare=(
        (0,.82,(.337,.011)),(0,.68,(.316,.027)),(0,.57,(.302,-.024)),
        (1,.53,(.285,-.029)),(1,.70,(.266,.024)),(1,.86,(.252,-.026)),
    )
    plan=[]
    for i,t,(x,y) in paare:
        v=Vector(schaefte[i][round(t*(len(schaefte[i])-1))][:3])
        kandidaten=[]
        for netz in (haut,schalenhaut):
            p,_,_,_=netz.baum.ray_cast(Vector((x,y,.78)),Vector((0,0,-1)))
            if p is not None:
                kandidaten.append((p.z,netz.nacken(x,y),netz))
        if not kandidaten:
            raise ValueError(f"Nackenansatz außerhalb beider Netze bei {x}, {y}")
        _,anker,netz=max(kandidaten,key=lambda q:q[0])
        plan.append((v,m.mischgew(i,t),anker,netz))
    return plan


def steuerlinie(von,bis,zug,nr):
    res=m.steuerlinie(von,bis,zug,nr)
    # Der hervorgehobene Zug läuft vor der dunklen Rumpfschicht.
    for i,p in enumerate(res):
        t=i/(len(res)-1)
        p.z+=.028*math.sin(math.pi*t)
        p.y+=.004*math.sin(math.pi*t)*(1 if nr in {0,1,4} else -1)
    return res


def seilnetz(tier,rig,mat,plan):
    n=m.Netz()
    for j,(a,w,h,haut) in enumerate(plan):
        p=steuerlinie(a,h[0],0,j)
        r=.00220 if j<3 else .00192
        m.rohr(n,[(*q,r*(.67+.33*math.sin(math.pi*i/(m.N-1)))) for i,q in enumerate(p)],
               5,lambda t,a,p:np.array([.146,.079,.032])*(.67+.49*math.sin(15*t+2*a)**2),
               lambda k,t,p:{f"Zugfaden{j+1}.{k+1}":1},phase=j*.79)
    return n.objekt(tier,rig,"Steuerfäden · sechs Leselinien",mat)

def archiv_faeden(rig,steuer):
    pilot.auswahl([rig])
    bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode="EDIT")
    for j,(von,_,h,haut) in enumerate(steuer):
        for i,p in enumerate(steuerlinie(von,h[0],0,j)):
            k=rig.data.edit_bones[f"Zugfaden{j+1}.{i+1}"]
            k.head=p
            k.tail=p+Vector((0,0,.009))
    bpy.ops.object.mode_set(mode="OBJECT")


def exportiere(rig,teile,pfad):
    pilot.auswahl([rig,*teile])
    bpy.context.view_layer.objects.active=rig
    alt=[b for b in rig.data.bones if b.name.startswith("Faden")]
    for b in alt:
        b.use_deform=False
    for spur in rig.animation_data.nla_tracks:
        spur.mute=False
    ok=bpy.ops.export_scene.gltf(
        filepath=str(pfad),export_format="GLB",use_selection=True,
        export_def_bones=True,export_animations=True,export_animation_mode="ACTIONS",
        export_force_sampling=True,export_vertex_color="NAME",
        export_vertex_color_name=m.FARBE,export_all_vertex_colors=False,
    )
    for b in alt:
        b.use_deform=True
    if ok!={"FINISHED"}:
        raise RuntimeError("GLB fehlgeschlagen")
    m.neutral(rig)


def barriere(objekte,dg):
    punkte,flaechen=[],[]
    for objekt in objekte:
        ev=objekt.evaluated_get(dg)
        an=len(punkte)
        punkte.extend(ev.matrix_world@v.co for v in ev.data.vertices)
        flaechen.extend(tuple(an+j for j in f.vertices) for f in ev.data.polygons)
    return BVHTree.FromPolygons(punkte,flaechen)


def parse_pose(rig,aktionen,bewegung,schutz,steuer,zugnetz,hauptkontrollen):
    rest={b.name:b.matrix_local.copy() for b in rig.data.bones}
    inv={n:mat.inverted() for n,mat in rest.items()}
    result={}
    for name,a in aktionen.items():
        frames=bewegung[name]["bilderwerte"]
        fa,ha,bo=math.inf,math.inf,math.inf
        endfehler=0
        kreuzungen=0
        stich=3 if name in {"Wende_Gefaelle","Absprung_Landung_Gefaelle"} else 6
        for i,f in enumerate(frames):
            m.aktiv(rig,a,i)
            dg=bpy.context.evaluated_depsgraph_get()
            enden=[]
            for j,(v,w,h,haut) in enumerate(steuer):
                start=m.mat_skin(rig,w,inv)@v
                ende=haut.folgt(dg,h)
                linie=steuerlinie(start,ende,f["zug"],j)
                for k,p in enumerate(linie):
                    n=f"Zugfaden{j+1}.{k+1}"
                    m.setze(rig,n,Matrix.Translation(p-rest[n].translation)@rest[n],rest,i)
                enden.append(ende)
            bpy.context.view_layer.update()
            if i%stich and i!=len(frames)-1:
                continue
            dg=bpy.context.evaluated_depsgraph_get()
            baum=barriere(schutz,dg)
            ev=zugnetz.evaluated_get(dg)
            for j,ende in enumerate(enden):
                vor=None
                for k in range(m.N):
                    idx=(j*m.N+k)*5
                    p=sum((ev.matrix_local@ev.data.vertices[idx+l].co for l in range(5)),Vector())/5
                    if k==m.N-1:
                        endfehler=max(endfehler,(p-ende).length)
                    if 1<=k<m.N-2:
                        q=rig.matrix_world@p
                        _,_,_,abstand=baum.find_nearest(q)
                        radius = (.00220 if j<3 else .00192)*(.67+.33*math.sin(math.pi*k/(m.N-1)))
                        fa=min(fa,abstand-radius)
                        bo=min(bo,p.z-bewegung[name]["gefaelle"]*p.x-radius)
                        if vor is not None:
                            strecke=q-vor
                            if baum.ray_cast(vor,strecke.normalized(),strecke.length)[0] is not None:
                                kreuzungen+=1
                        vor=q
            # Augenhöhle, Rippen und Oberschenkel bleiben unterhalb der freien Haken.
            # Die Wurzeln selbst dürfen in der seitlichen Haut sitzen.
            for ort,r,w in hauptkontrollen:
                p=m.mat_skin(rig,w,inv)@ort
                q=rig.matrix_world@p
                if ort.z<.495:
                    continue
                _,_,_,d=baum.find_nearest(q)
                ha=min(ha,d-r)
        result[name]={"bilder":len(frames),"stichprobe_je_bild":stich,"faden_zur_haut_m":fa,
                      "haken_zur_haut_ohne_wurzel_m":ha,"faden_zum_boden_m":bo,
                      "max_fadenendfehler_m":endfehler,"durchtritt_fadensegmente":kreuzungen}
    m.neutral(rig)
    return result


def rueckansicht(basis,oberzug,rig,dg):
    # Orthografischer Rasterblick aus anatomisch links auf die Rumpf-Seitenfläche.
    # X/Z-Fenster schließt Gliedmaßen, Kopf und den größten Teil der Lunte aus.
    alt=barriere([basis],dg)
    neu=barriere([oberzug],dg)
    inverse=rig.matrix_world
    rv=(inverse.to_3x3()@Vector((0,-1,0))).normalized()
    innen,aussen=0,0
    for x in np.linspace(-.20,.245,154):
        for z in np.linspace(.212,.414,92):
            start=inverse@Vector((x,.36,z))
            _,_,_,a=alt.ray_cast(start,rv,1)
            if a is None:
                continue
            innen+=1
            _,_,_,b=neu.ray_cast(start,rv,1)
            if b is not None and b<=a+.0011:
                aussen+=1
    return {"raster_koerper":innen,"raster_befall":aussen,"anteil":aussen/innen,
            "roi_x_m":[-.20,.245],"roi_z_m":[.212,.414]}


def sichtbar(objekte,wert):
    for o in objekte:
        o.hide_render=not wert


def kameramaske(szene,cam,objekte):
    dg=bpy.context.evaluated_depsgraph_get()
    bvh=barriere(objekte,dg)
    w,h=szene.render.resolution_x,szene.render.resolution_y
    proje=[]
    for o in objekte:
        ev=o.evaluated_get(dg)
        for p in (Vector(c) for c in ev.bound_box):
            proje.append(world_to_camera_view(szene,cam,ev.matrix_world@p))
    x0=max(0,math.floor(min(p.x for p in proje)*w)-2)
    x1=min(w,math.ceil(max(p.x for p in proje)*w)+2)
    y0=max(0,math.floor(min(p.y for p in proje)*h)-2)
    y1=min(h,math.ceil(max(p.y for p in proje)*h)+2)
    xy=cam.data.view_frame(scene=szene)
    xlo,xhi=min(p.x for p in xy),max(p.x for p in xy)
    ylo,yhi=min(p.y for p in xy),max(p.y for p in xy)
    tiefe=xy[0].z
    M=cam.matrix_world.to_3x3()
    ort=cam.matrix_world.translation
    idx=[]
    for y in range(y0,y1):
        for x in range(x0,x1):
            rv=Vector((xlo+(xhi-xlo)*(x+.5)/w,ylo+(yhi-ylo)*(y+.5)/h,tiefe))
            if bvh.ray_cast(ort,(M@rv).normalized(),25)[0] is not None:
                idx.append(y*w+x)
    if not idx:
        raise RuntimeError("Kamera ohne sichtbaren Körper")
    return np.asarray(idx)


def ansicht_messen(szene,cam,objekte,datei):
    idx=kameramaske(szene,cam,objekte)
    im=bpy.data.images.load(str(datei),check_existing=False)
    p=np.empty(len(im.pixels),dtype="f")
    im.pixels.foreach_get(p)
    rgb=p.reshape(-1,4)[:,:3]
    y=rgb@np.array([.2126,.7152,.0722])
    w,h=im.size
    maske=np.zeros(w*h,dtype=bool)
    maske[idx]=True
    bx=idx%w
    by=idx//w
    r=14
    y0=max(0,min(by)-r);y1=min(h,max(by)+r)
    x0=max(0,min(bx)-r);x1=min(w,max(bx)+r)
    umfeld=y.reshape(h,w)[y0:y1,x0:x1][~maske.reshape(h,w)[y0:y1,x0:x1]]
    result={"pixel_silhouette":len(idx),"breite_px":int(max(bx)-min(bx)+1),"hoehe_px":int(max(by)-min(by)+1),
            "modell_luma_median":float(np.median(y[idx])),"umfeld_luma_median":float(np.median(umfeld))}
    bpy.data.images.remove(im)
    return result


def vergleich(ausgabe,rig,aktionen,basis,alt,schwer,auge_links):
    sz=bpy.context.scene
    sz.render.engine="CYCLES"
    sz.render.threads_mode="FIXED"
    sz.render.threads=2
    sz.cycles.device="CPU"
    sz.cycles.samples=10
    sz.cycles.use_denoising=True
    sz.render.resolution_x=960
    sz.render.resolution_y=540
    sz.render.resolution_percentage=100
    cam=pilot.kamera((0,.24,.31),(-2.,1.4,.74),1.33,"Prüfkamera")
    cam.data.type="PERSP"
    cam.data.lens=50
    cam.data.clip_end=30
    sz.camera=cam
    ergebnisse={}
    # Gleicher Frame, Bildwinkel, Boden, Beleuchtung und Entfernung pro Paar.
    m.aktiv(rig,aktionen["Wende_Gefaelle"],26)
    ziel=Vector((-.006,.198,.355))
    richtung=Vector((-.93,.35,.13)).normalized()
    for dist in (6,12):
        cam.location=ziel+richtung*dist
        cam.rotation_euler=(ziel-cam.location).to_track_quat("-Z","Y").to_euler()
        bpy.context.view_layer.update()
        for name,objekte in (("1125",alt),("1134",schwer)):
            sichtbar(alt,name=="1125")
            sichtbar(schwer,name=="1134")
            sichtbar(basis,name=="1134")
            auge_links.hide_render=True
            datei=ausgabe/f"wende-{dist}m-{name}.png"
            sz.render.filepath=str(datei)
            bpy.ops.render.render(write_still=True)
            liste=[o for o in (objekte if name=="1125" else basis+objekte) if not o.hide_render]
            ergebnisse[f"{dist}m_{name}"]=ansicht_messen(sz,cam,liste,datei)
    sichtbar(alt,False)
    sichtbar(schwer,True)
    sichtbar(basis,True)
    auge_links.hide_render=True
    sz.render.resolution_x=1100
    sz.render.resolution_y=670
    sz.cycles.samples=13
    cam.data.type="ORTHO"
    cam.data.ortho_scale=1.48
    cam.location=(-1.72,.92,.79)
    cam.rotation_euler=(ziel-cam.location).to_track_quat("-Z","Y").to_euler()
    sz.render.filepath=str(ausgabe/"wende-nah-1134.png")
    bpy.ops.wm.save_as_mainfile(filepath=str(ausgabe/"marionette-schwer.blend"))
    bpy.ops.render.render(write_still=True)
    return ergebnisse


def main():
    args=argumente()
    ausgabe=args.ausgabe.resolve()
    ausgabe.mkdir(parents=True,exist_ok=True)
    if any(ausgabe.iterdir()):
        raise SystemExit("Ausgabe enthält bereits eine Probe")
    tier=pilot.laden()
    bpy.ops.wm.open_mainfile(filepath=str(args.quelle.resolve()))
    rig=bpy.data.objects["Spuerfuchs"]
    alt=[o for o in rig.children if o.name.startswith(
         ("Geflochtene","Haftwurzeln","Verwachsener Fellsaum","Kurze freie","Feuchte Moospolster","Steuerfäden"))]
    basis=[o for o in rig.children if o.type=="MESH" and o not in alt and not o.name.startswith(
           ("Sensorfell","Schulterbogen","Beckenbogen","Fäden"))]
    augen=[o for o in basis if o.name.startswith("Auge")]
    auge_links=max(augen,key=lambda a:a.location.y)
    aktionen={s.name:s.strips[0].action for s in rig.animation_data.nla_tracks}
    bewegung=json.loads(args.bewegung.read_text())
    m.neutral(rig)
    rumpf=next(o for o in basis if o.name=="Körper")
    haut=m.Haut(rumpf)
    myzel=m.material("Schwerer schwarzer Myzelfilz",.62,.08,.0017)
    hutmat=m.material("Feuchte Lamellen · dunkle Rinde und helle Falten",.52,.14,.0010)
    seid=m.material("Dunkelrostfarbene Steuerseide",.51,.21,0)
    schaleobj=ueberzug(tier,haut,rig,myzel)
    schalenhaut=m.Haut(schaleobj)
    lam=lamellen(tier,haut,rig,hutmat)
    haken,schaft,hauptkontrollen=dicke_haken(tier,rig,myzel)
    rng=np.random.default_rng(1134)
    adern=seitenaeder(tier,haut,schalenhaut,rig,rng,myzel)
    steuer=steuerplan(schaft,haut,schalenhaut)
    archiv_faeden(rig,steuer)
    faden=seilnetz(tier,rig,seid,steuer)
    altfaden=next(o for o in alt if o.name.startswith("Steuerfäden"))
    # Referenzfäden aus dem separaten 1125-GLB werden unten für den Vergleich importiert.
    # Im Arbeitsblend trägt nur der neue Fadensatz die umgestellten Knochen.
    alt.remove(altfaden)
    altfaden.hide_render=True
    moosmaterial=m.material("Feuchtes Moos im Geflecht",.78,.13,.0003)
    _,_,drapierung,moos=m.uebergaenge(tier,haut,rng, schaft)
    mehr=[
        moos.objekt(tier,rig,"Moospolster am schweren Haken",moosmaterial),
        drapierung.objekt(tier,rig,"Dunkle tropfende Myzelfasern",myzel),
    ]
    schwer=[schaleobj,lam,haken,adern,faden,*mehr]
    kontakt=parse_pose(rig,aktionen,bewegung,[rumpf,schaleobj,lam],steuer,faden,hauptkontrollen)
    qa={"kontakte":kontakt,"rumpfueberformung":rueckansicht(rumpf,schaleobj,rig,bpy.context.evaluated_depsgraph_get()),
        "dreiecke_neu":{o.name:sum(len(f.vertices)-2 for f in o.data.polygons) for o in schwer}}
    (ausgabe/"kontaktpruefung.json").write_text(json.dumps(qa,indent=2,ensure_ascii=False)+"\n")
    sichtbar(alt,False)
    sichtbar(schwer,True)
    auge_links.hide_render=True
    exportiere(rig,[o for o in basis if o is not auge_links]+schwer,ausgabe/"spuerfuchs-marionette-1134.glb")

    # Für den direkten 6-/12-m-Vergleich bleiben auch die 1125-Fadenkurven exakt erhalten.
    # Die importierte Pose wird am gleichen Zeitpunkt aktiviert und ersetzt temporär den Vergleichskörper.
    vorher=set(bpy.context.scene.objects)
    bpy.ops.import_scene.gltf(filepath=str(args.quelle.parent/"spuerfuchs-marionette-1125.glb"))
    referenz=[o for o in bpy.context.scene.objects if o not in vorher]
    rr=next(o for o in referenz if o.type=="ARMATURE")
    for spur in rr.animation_data.nla_tracks:
        spur.mute=True
    tr=next(s for s in rr.animation_data.nla_tracks if s.name=="Wende_Gefaelle")
    rr.animation_data.action=tr.strips[0].action
    rr.animation_data.action_slot=tr.strips[0].action_slot
    alt=[o for o in referenz if o.type=="MESH" and any(v.type=="ARMATURE" for v in o.modifiers)]
    # Referenz enthält den vollständigen Körper. Sie wird beim Rendering allein sichtbar.
    ergebnisse=vergleich(ausgabe,rig,aktionen,basis,alt,schwer,auge_links)
    (ausgabe/"entfernungspruefung.json").write_text(json.dumps(ergebnisse,indent=2)+"\n")


if __name__=="__main__":
    main()
