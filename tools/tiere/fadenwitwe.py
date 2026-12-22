"""CPU-Bewegungsprobe für den auf eigenen Pfoten laufenden Spürfuchs."""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

sys.dont_write_bytecode = True
hier = Path(__file__).resolve().parent
sys.path[:0] = [str(hier), str(hier.parents[1] / "runde1017")]
import spuerfuchs_pilot as pilot

FPS = 60
G = 9.81
FADENPUNKTE = 10
FADENRING = 5
ABSTAND_BODEN = 0.0015


def argumente():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--quelle", type=Path, required=True)
    parser.add_argument("--ausgabe", type=Path, required=True)
    return parser.parse_args(sys.argv[sys.argv.index("--") + 1:])


def glatt(w):
    t = min(1.0, max(0.0, w))
    return t*t*(3-2*t)


def dreh(winkel):
    return Matrix.Rotation(winkel, 4, "Z")


def punkt(x=0, y=0, z=0):
    return Vector((x,y,z))


def ausrichtung(knochen, a, b):
    q=(knochen.tail_local-knochen.head_local).rotation_difference(b-a)
    return Matrix.Translation(a)@(q@knochen.matrix_local.to_quaternion()).to_matrix().to_4x4()


def gelenk(a,c,r1,r2,hinweis):
    achse=c-a
    l=achse.length
    richtung=achse.normalized()
    d=max(abs(r1-r2)+1e-6,min(l,r1+r2-1e-6))
    s=(r1*r1-r2*r2+d*d)/(2*d)
    quer=(hinweis-richtung*hinweis.dot(richtung)).normalized()
    return a+richtung*s+quer*math.sqrt(max(0,r1*r1-s*s))


def fussplan(rig):
    plan={}
    for seite in ("L","R"):
        for bezeichnung,namen in (
            ("Vorn",("Oberarm","Unterarm","Vordermittelfuss","Vorderzehen")),
            ("Hinten",("Oberschenkel","Unterschenkel","Hintermittelfuss","Hinterzehen")),
        ):
            nn=[n+"."+seite for n in namen]
            p=[rig.data.bones[n].head_local.copy() for n in nn]
            laengen=[(b-a).length for a,b in zip(p,p[1:])]
            plan[bezeichnung+"."+seite]=(nn,p,laengen)
    return plan


def weg(name,t):
    """Eingang am Fang: lokale Versuche mit Vorschub in Metern."""
    if name=="Schritt":
        return punkt(.46*t),0
    if name=="Trab":
        return punkt(.87*t),0
    if name=="Wende_Gefaelle":
        beginn=.48
        w=.84*glatt((t-beginn)/.90)
        if t<=beginn:
            return punkt(.37*t),0
        # Integration einer Bahn mit stetiger seitlicher Geschwindigkeit.
        n=20
        dt=(t-beginn)/n
        x=.37*beginn
        y=0
        for i in range(n):
            a=.84*glatt(((i+.5)*dt)/.90)
            x+=.37*dt*math.cos(a)
            y+=.37*dt*math.sin(a)
        return punkt(x,y),w
    if name=="Halt":
        a,b=.18,.88
        if t<=a:
            x=.46*t
        elif t<b:
            v=(t-a)/(b-a)
            x=.46*a+.46*(b-a)*(v-v**3+0.5*v**4)
        else:
            x=.46*a+.23*(b-a)
        return punkt(x),0
    if name=="Absprung_Landung_Gefaelle":
        beginn,flug=.26,.48
        if t<beginn:
            x=.038*glatt(t/beginn)
        elif t<beginn+flug:
            x=.038+1.24*(t-beginn)
        else:
            x=.038+1.24*flug+.050*glatt((t-beginn-flug)/.30)
        return punkt(x),0
    raise ValueError(name)


def gefaelle(name):
    return -.115 if name.endswith("_Gefaelle") else 0


def grundlinie(name,p):
    return gefaelle(name)*p.x


def in_bahn(name,t,rest):
    p,yaw=weg(name,t)
    q=p+dreh(yaw)@rest
    q.z=rest.z+grundlinie(name,q)
    return q,yaw


def gangart(name,bein,t,rest):
    trab=name=="Trab"
    dauer=.33 if trab else .55
    anteil=.57 if trab else .66
    if trab:
        versatz=0 if bein in ("Vorn.L","Hinten.R") else .5
    else:
        versatz={"Hinten.L":0,"Vorn.L":.75,"Hinten.R":.50,"Vorn.R":.25}[bein]
    phase=t/dauer+versatz
    u=phase%1
    t0=(math.floor(phase)-versatz)*dauer
    von,yaw0=in_bahn(name,t0+anteil*dauer*.5,rest)
    bis,yaw1=in_bahn(name,t0+dauer+anteil*dauer*.5,rest)
    if u<anteil:
        return von,yaw0,True,0
    f=(u-anteil)/(1-anteil)
    q=glatt(f)
    p=von.lerp(bis,q)
    die_ebene=grundlinie(name,p)
    p.z=rest.z+die_ebene+(.036 if trab else .026)*math.sin(math.pi*f)**2
    return p,yaw0+(yaw1-yaw0)*q,False,math.sin(math.pi*f)**2


def sprungfuss(name,bein,t,rest,hub):
    an,flug=.26,.48
    ende=an+flug
    vorn=bein.startswith("Vorn")
    if t<an:
        platz,yaw=in_bahn(name,0,rest)
        heben=.030*glatt((t-.155)/.105) if vorn else 0
        platz.z+=heben
        return platz,yaw,heben<.0001,heben/.030
    p,_=weg(name,t)
    u=(t-an)/flug
    if t<ende:
        tuck=math.sin(math.pi*u)
        p+=rest
        p.x+=.028*tuck if vorn else -.038*tuck
        p.z+=hub+(.081 if vorn else .072)*tuck
        if vorn:
            p.z+=.030*(1-u)**3
        if not vorn:
            p.z+=.037*glatt((u-.72)/.28)
        return p,0,False,tuck
    # Vorderballen übernehmen die Landung. Die Hinterpfoten folgen und bleiben dann stehen.
    t_land=ende if vorn else ende+.10
    p,yaw=in_bahn(name,t_land,rest)
    if t<t_land:
        p.z+=.037*(1-glatt((t-ende)/(t_land-ende)))
        return p,yaw,False,1-glatt((t-ende)/(t_land-ende))
    return p,yaw,True,0


def fussziel(name,bein,t,rest,hub):
    if name=="Absprung_Landung_Gefaelle":
        return sprungfuss(name,bein,t,rest,hub)
    if name=="Halt" and t>=1.04:
        p,w,steht,_=gangart(name,bein,1.04,rest)
        z=rest.z+grundlinie(name,p)
        p.z=z+(p.z-z)*(1-glatt((t-1.04)/.18))
        return p,w,steht or t>=1.22,0
    return gangart(name,bein,t,rest)


def hoehenschwung(name,t,p):
    ebene=grundlinie(name,p)
    if name=="Absprung_Landung_Gefaelle":
        an,flug=.26,.48
        von=grundlinie(name,weg(name,an)[0])
        bis=grundlinie(name,weg(name,an+flug)[0])
        if t<an:
            return ebene-.032*math.sin(math.pi*t/an)**2
        if t>=an+flug:
            q=min(1,(t-an-flug)/.32)
            return ebene-.037*math.sin(math.pi*q)**2
        u=t-an
        v=(bis-von+.5*G*flug*flug)/flug
        return von+v*u-.5*G*u*u
    aus=.030 if name=="Trab" else .021
    f=(1-glatt((t-.84)/.38)) if name=="Halt" else 1
    frq=2/.33 if name=="Trab" else 2/.55
    return ebene+f*(-aus+.005*math.sin(math.tau*frq*t))


def cue(name,t):
    if name!="Wende_Gefaelle":
        return 0,0
    spannung=glatt((t-.13)/.16)*(1-glatt((t-.50)/.20))
    blick=glatt((t-.25)/.17)*(1-glatt((t-.92)/.24))
    return spannung,blick


def bewegung(rig,name,t,rest,fuss):
    p,yaw=weg(name,t)
    hub=hoehenschwung(name,t,p)
    spannung,blick=cue(name,t)
    # Der Kopf führt die Blickwendung an. Die Pfoten folgen ausschließlich der Gangbahn.
    gang=dreh(yaw)
    seit=.008*math.sin(t*math.tau/(.33 if name=="Trab" else .55))
    if name=="Absprung_Landung_Gefaelle":
        seit=0
    if name=="Halt":
        seit*=1-glatt((t-.65)/.55)
    drift=gang@punkt(0,seit,0)
    versatz=Matrix.Translation(p+drift+punkt(0,0,hub))
    rumpf=versatz@Matrix.Rotation(-math.atan(gefaelle(name)),4,"Y")@gang
    pose={name:rumpf@mat for name,mat in rest.items()}
    for n,faktor in (("Hals",.105),("Kopf",.30),("Kiefer",.30),("Ohr.L",.30),("Ohr.R",.30)):
        pivot=rig.data.bones["Hals"].head_local
        pose[n]=rumpf@Matrix.Translation(pivot)@dreh(faktor*blick)@Matrix.Translation(-pivot)@rest[n]
    # Die Lunte folgt der Körperwendung, mit abnehmender Phasenlage Richtung Spitze.
    for i in range(1,6):
        welle=.050*math.sin(5.5*t-.35*i)*i/5
        a=rig.data.bones["Lunte1"].head_local
        pose[f"Lunte{i}"]=rumpf@Matrix.Translation(a)@dreh(welle)@Matrix.Translation(-a)@rest[f"Lunte{i}"]

    auflagen={}
    for name_bein,(namen,r,L) in fuss.items():
        toe,winkel,steht,schwung=fussziel(name,name_bein,t,r[-1],hub)
        wurzel=rumpf@r[0]
        if name_bein.startswith("Hinten"):
            # Der Hintermittelfuß bleibt in Stützphasen nahezu senkrecht.
            richtung=(dreh(winkel)@((r[2]-r[3]).normalized()))+dreh(winkel)@punkt(-.29*schwung,0,0)
            a3=toe+richtung.normalized()*L[2]
            a2=gelenk(wurzel,a3,L[0],L[1],gang@punkt(1,.17 if name_bein.endswith("L") else -.17,0))
        else:
            a2=gelenk(wurzel,toe,L[0],L[1]+L[2],gang@(r[1]-r[0]))
            a3=a2.lerp(toe,L[1]/(L[1]+L[2]))
        a=[wurzel,a2,a3,toe]
        for j,n in enumerate(namen[:3]):
            pose[n]=ausrichtung(rig.data.bones[n],a[j],a[j+1])
        neigung=Matrix.Rotation(-math.atan(gefaelle(name)),4,"Y")
        pose[namen[-1]]=Matrix.Translation(toe)@neigung@dreh(winkel)@Matrix.Translation(-r[-1])@rest[namen[-1]]
        auflagen[name_bein]=(toe,steht,max(abs((b-a).length-l) for a,b,l in zip(a,a[1:],L)))
    return pose,auflagen,spannung,blick,hub


def bogen(tier,rig,material):
    form=[
        ("Schulterbogen","Brust",[(.263,.030,.382,.006,.007),(.246,.066,.452,.009,.009),(.190,.074,.539,.009,.008),
                 (.137,.066,.569,.007,.006),(.078,.046,.510,.004,.004),(.048,.028,.368,.005,.006)]),
        ("Beckenbogen","Becken",[(.014,-.027,.362,.006,.006),(-.035,-.054,.442,.008,.009),(-.103,-.063,.531,.008,.006),
                (-.167,-.060,.536,.007,.007),(-.199,-.041,.491,.004,.005),(-.205,-.023,.345,.005,.006)]),
    ]
    objekte=[]
    for name,eltern,daten in form:
        o=tier.netz(name,*tier.rohr(daten,ringe=12,unter=5,ref=(0,1,.1)))
        p=np.array([v.co[:] for v in o.data.vertices])
        n=tier.rausch(p,113,1103)
        f=np.array([.055,.019,.012])*(.42+.95*n[:,None])
        pilot.farbwerte(o.data,f)
        o.data.materials.append(material)
        pilot.fest_binden(o,rig,eltern)
        objekte.append(o)
    return objekte


def seilplan():
    return [
        ("Brust",punkt(.150,.068,.546),"Hals",punkt(.281,.034,.449)),
        ("Brust",punkt(.114,.063,.550),"Hals",punkt(.274,.032,.433)),
        ("Brust",punkt(.199,.073,.540),"Hals",punkt(.267,.028,.434)),
        ("Becken",punkt(-.114,-.065,.531),"Hals",punkt(.227,-.035,.417)),
        ("Becken",punkt(-.151,-.061,.533),"Hals",punkt(.255,-.026,.452)),
        ("Becken",punkt(-.085,-.063,.516),"Hals",punkt(.249,-.041,.411)),
    ]


def seilbahn(von,bis,spannung,i):
    p=[]
    for j in range(FADENPUNKTE):
        t=j/(FADENPUNKTE-1)
        x=von.lerp(bis,t)
        x.z-=math.sin(math.pi*t)*(.017-.017*spannung)
        x.y+=math.sin(math.pi*t)*(.0065+.003*math.sin(i))*(1 if i<3 else -1)*(1-.28*spannung)
        p.append(x)
    return p


def draehte(tier,rig,material,plan):
    hilfen=[]
    pilot.auswahl([rig])
    bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode="EDIT")
    for nr,(_,a,_,b) in enumerate(plan):
        for j,p in enumerate(seilbahn(a,b,0,nr)):
            name=f"Faden{nr+1}.{j+1}"
            k=rig.data.edit_bones.new(name)
            k.head,k.tail=p,p+punkt(0,0,.009)
            k.parent=rig.data.edit_bones["Becken"]
            hilfen.append(name)
    bpy.ops.object.mode_set(mode="OBJECT")
    vert,faces=[],[]
    for i,(_,a,_,b) in enumerate(plan):
        p=seilbahn(a,b,0,i)
        for k,pos in enumerate(p):
            richtung=p[min(k+1,len(p)-1)]-p[max(k-1,0)]
            u=richtung.cross(punkt(0,0,1)).normalized()
            v=richtung.normalized().cross(u).normalized()
            r=.00115+.00028*math.sin(i*1.35+.41*k)
            off=len(vert)
            for x in range(FADENRING):
                w=math.tau*x/FADENRING
                vert.append(pos+(u*math.cos(w)+v*math.sin(w))*r)
            if k:
                for x in range(FADENRING):
                    j=(x+1)%FADENRING
                    faces.append((off-FADENRING+x,off-FADENRING+j,off+j,off+x))
    o=tier.netz("Fäden · Zug zum Nacken",vert,faces)
    o.data.materials.append(material)
    farbe=np.array([.068,.022,.012])
    pilot.farbwerte(o.data,np.tile(farbe,(len(vert),1)))
    for i,name in enumerate(hilfen):
        g=o.vertex_groups.new(name=name)
        g.add(list(range(i*FADENRING,(i+1)*FADENRING)),1,"REPLACE")
    m=o.modifiers.new("Fadenspannung","ARMATURE")
    m.object=rig
    o.parent=rig
    return o,hilfen


def pose_setzen(rig,pose,rest,frame=None):
    for name,b in rig.pose.bones.items():
        eltern=b.parent
        basis=b.bone.convert_local_to_pose(pose[name],rest[name],invert=True,
                                          parent_matrix=pose[eltern.name] if eltern else Matrix.Identity(4),
                                          parent_matrix_local=rest[eltern.name] if eltern else Matrix.Identity(4))
        b.rotation_mode="QUATERNION"
        b.matrix_basis=basis
        if frame is not None:
            for feld in ("location","rotation_quaternion","scale"):
                b.keyframe_insert(data_path=feld,frame=frame,group=name)


def posen(rig,fuss,faeden,druecke,haut):
    liste=(("Schritt",96),("Trab",90),("Wende_Gefaelle",100),("Halt",85),("Absprung_Landung_Gefaelle",76))
    rest={b.name:b.matrix_local.copy() for b in rig.data.bones}
    invert={n:m.inverted() for n,m in rest.items()}
    analyse={}
    clips=[]
    szene=bpy.context.scene
    rig.animation_data_clear()
    for alt in list(bpy.data.actions):
        bpy.data.actions.remove(alt)
    rig.animation_data_create()
    for name,n in liste:
        action=bpy.data.actions.new(name)
        rig.animation_data.action=action
        frame_logs=[]
        fadenfreiheit=math.inf
        hautabstand=math.inf
        max_hat=0
        min_huelle=math.inf
        huelle_tiefster=None
        faden_engstelle=None
        max_laufversatz=0
        vorpfoten={}
        for i in range(n+1):
            t=i/FPS
            pose,fuesse,spannung,blick,hub=bewegung(rig,name,t,rest,fuss)
            faeden_xyz=[]
            for j,(a,x,b,y) in enumerate(faeden):
                v=pose[a]@invert[a]@x
                w=pose[b]@invert[b]@y
                seil=seilbahn(v,w,spannung,j)
                for k,p in enumerate(seil):
                    kn=druecke[j*FADENPUNKTE+k]
                    pose[kn]=Matrix.Translation(p-rig.data.bones[kn].head_local)@rest[kn]
                faeden_xyz.append(seil)
            pose_setzen(rig,pose,rest,i)
            fuessestand={n:list(p) for n,(p,steht,_) in fuesse.items() if steht}
            max_hat=max(max_hat,max(err for _,_,err in fuesse.values()))
            max_laufversatz=max(max_laufversatz,max(((Vector(p)-Vector(vorpfoten[k])).length
                                            for k,p in fuessestand.items() if k in vorpfoten),default=0))
            vorpfoten=fuessestand
            for p in (q for seil in faeden_xyz for q in seil):
                fadenfreiheit=min(fadenfreiheit,p.z-grundlinie(name,p))
            if i%6==0 or i==n:
                szene.frame_set(i)
                dg=bpy.context.evaluated_depsgraph_get()
                bvh=BVHTree.FromObject(haut,dg)
                local=haut.matrix_local.inverted()
                for nr,seil in enumerate(faeden_xyz):
                    for j,p in enumerate(seil[1:-2],1):
                        q=local@p
                        treffer,norm,_,dist=bvh.find_nearest(q)
                        vorzeichen=1 if (q-treffer).dot(norm)>=0 else -1
                        if vorzeichen*dist<hautabstand:
                            hautabstand=vorzeichen*dist
                            faden_engstelle=[i,nr,j,list(p)]
                ev=haut.evaluated_get(dg)
                for j in range(0,len(ev.data.vertices),7):
                    q=haut.matrix_local@ev.data.vertices[j].co
                    niveau=q.z-grundlinie(name,q)
                    if niveau<min_huelle:
                        min_huelle=niveau
                        huelle_tiefster=[i,j,list(q)]
            frame_logs.append({"t_s":t,"bodenstand":fuessestand,"zug":spannung,"blick":blick,
                               "körperhub_m":hub,"segmentfehler_m":{n:err for n,(_,_,err) in fuesse.items()}})
        spur=rig.animation_data.nla_tracks.new()
        spur.name=name
        spur.strips.new(name,0,action)
        spur.mute=True
        rig.animation_data.action=None
        clips.append(spur)
        analyse[name]={
            "bilder":n+1,"gefaelle":gefaelle(name),"min_standpfoten":min(len(f["bodenstand"]) for f in frame_logs),
            "max_standdrift_m_pro_bild":max_laufversatz,"groesste_beinlaengenaenderung_m":max_hat,
            "min_faden_bodenfreiheit_m":fadenfreiheit,"min_faden_zur_haut_ohne_ansatz_m":hautabstand,
            "min_huellenfreiheit_m_stichproben":min_huelle,"tiefster_hautpunkt":huelle_tiefster,"faden_engstelle":faden_engstelle,"max_zug":max(f["zug"] for f in frame_logs),
            "max_blick":max(f["blick"] for f in frame_logs),"bilderwerte":frame_logs,
        }
    for p in rig.pose.bones:
        p.matrix_basis=Matrix.Identity(4)
    szene.frame_set(0)
    return analyse,clips


def blend_vorbereiten(szene):
    szene.render.engine="CYCLES"
    szene.render.threads_mode="FIXED"
    szene.render.threads=2
    szene.cycles.device="CPU"
    szene.cycles.samples=10
    szene.render.resolution_x=850
    szene.render.resolution_y=480
    szene.render.resolution_percentage=100
    cam = pilot.kamera((0,.22,.31),(-2.10,1.56,1.02),2.15,"Bewegungsprobe")
    szene.camera=cam


def main():
    args=argumente()
    ausgabe=args.ausgabe.resolve()
    ausgabe.mkdir(parents=True,exist_ok=True)
    if any(ausgabe.iterdir()):
        raise SystemExit("Ausgabe enthält bereits eine Probe")
    tier=pilot.laden()
    bpy.ops.wm.open_mainfile(filepath=str(args.quelle.resolve()))
    rig=bpy.data.objects["Spuerfuchs"]
    szene=bpy.context.scene
    szene.render.fps=FPS
    basis=[o for o in rig.children if o.type=="MESH" and not o.name.startswith("Sensorfell")]
    haut=next(o for o in basis if o.name=="Körper")
    for o in [rig,*basis]:
        o.hide_set(False)
        o.hide_render=False
    for o in [*basis,rig]:
        o.select_set(False)
    mat=pilot.material("Dunkler organischer Zug",(.055,.016,.010),.61,True)
    kontur=bogen(tier,rig,mat)
    faeden=seilplan()
    draht,hilfen=draehte(tier,rig,mat,faeden)
    zusatz=[*kontur,draht]
    sichtbar={rig,*basis,*zusatz}
    for objekt in szene.objects:
        if objekt.type in {"MESH","CURVES","CURVE","ARMATURE","EMPTY"} and objekt.name!="Studiosohle":
            objekt.hide_set(objekt not in sichtbar)
            objekt.hide_render=objekt not in sichtbar
    analyse,clips=posen(rig,fussplan(rig),faeden,hilfen,haut)
    (ausgabe/"bewegungsmessung.json").write_text(json.dumps(analyse,ensure_ascii=False,indent=2)+"\n")
    pilot.exportiere(rig,basis,ausgabe/"spuerfuchs-gesund-bewegung.glb")
    pilot.exportiere(rig,[*basis,*zusatz],ausgabe/"spuerfuchs-marionette-bewegung.glb")
    blend_vorbereiten(szene)
    spur=next(s for s in clips if s.name=="Wende_Gefaelle")
    rig.animation_data.action=spur.strips[0].action
    rig.animation_data.action_slot=spur.strips[0].action_slot
    szene.frame_set(26)
    boden=next(o for o in szene.objects if o.name=="Studiosohle")
    boden.rotation_euler.x=math.atan(gefaelle("Wende_Gefaelle"))
    szene.render.filepath=str(ausgabe/"wende-zug.png")
    bpy.ops.wm.save_as_mainfile(filepath=str(ausgabe/"fadenwitwe-bewegung.blend"))
    bpy.ops.render.render(write_still=True)
    for objekt in zusatz:
        objekt.hide_render=True
    szene.render.filepath=str(ausgabe/"wende-gesund.png")
    bpy.ops.render.render(write_still=True)
    for objekt in zusatz:
        objekt.hide_render=False
    spur=next(s for s in clips if s.name=="Absprung_Landung_Gefaelle")
    rig.animation_data.action=spur.strips[0].action
    rig.animation_data.action_slot=spur.strips[0].action_slot
    szene.frame_set(49)
    szene.render.filepath=str(ausgabe/"landung.png")
    bpy.ops.render.render(write_still=True)


if __name__=="__main__":
    main()
