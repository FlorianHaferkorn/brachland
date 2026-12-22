"""Marionette nach Studie 05 auf den vorhandenen Körperclips aus Runde 1103."""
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
HIER = Path(__file__).resolve().parent
sys.path[:0] = [str(HIER), str(HIER.parent / "runde1017")]
import spuerfuchs_pilot as pilot

REGIONEN = ("Schulter", "Becken")
ELTERN = ("Brust", "Becken")
FARBE = "Fellfarbe"
N = 10
FPS = 60

# (Längsachse, Flanke, Höhe, Außenradius). Die Finger bleiben offene
# Haken. Stärkere Ansätze und dünne gekrümmte Enden bestimmen den Umriss.
SCHAFT = (
    ((.150,.036,.346,.016),(.168,.046,.428,.016),(.222,.049,.551,.015),
     (.294,.053,.678,.013),(.372,.053,.708,.010),(.445,.057,.665,.0070),
     (.477,.058,.607,.0048),(.466,.056,.547,.0018),(.447,.055,.528,.0005)),
    ((-.105,-.017,.334,.016),(-.138,-.028,.418,.016),(-.167,-.042,.529,.014),
     (-.217,-.053,.653,.012),(-.292,-.054,.704,.0094),(-.356,-.046,.679,.0074),
     (-.395,-.039,.612,.0052),(-.386,-.031,.561,.0026),(-.360,-.025,.548,.0006)),
)
FINGER = (
    (0,.48,((.274,.052,.654,.011),(.312,.083,.664,.0084),(.351,.115,.621,.0063),
            (.376,.136,.559,.0044),(.362,.139,.528,.0026),(.342,.131,.519,.0006))),
    (0,.29,((.220,.047,.545,.0105),(.237,.020,.611,.0084),(.225,-.021,.651,.0060),
            (.172,-.058,.649,.0049),(.147,-.077,.604,.0029),(.161,-.074,.588,.0005))),
    (0,.55,((.301,.049,.685,.0072),(.288,.026,.713,.0067),(.235,.005,.730,.0044),
            (.181,-.015,.707,.0030),(.165,-.025,.677,.0006))),
    (1,.44,((-.201,-.047,.614,.010),(-.241,-.004,.643,.0087),(-.299,.047,.636,.0070),
            (-.334,.080,.592,.0049),(-.322,.097,.545,.0026),(-.294,.096,.533,.0006))),
    (1,.24,((-.154,-.035,.492,.0098),(-.132,-.068,.546,.0068),(-.117,-.101,.568,.0053),
            (-.135,-.131,.543,.0031),(-.153,-.140,.515,.0005))),
    (1,.56,((-.250,-.052,.681,.0070),(-.239,-.078,.716,.0062),(-.270,-.108,.732,.0042),
            (-.316,-.119,.714,.0025),(-.324,-.116,.681,.0005))),
)


def argumente():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--quelle", type=Path, required=True)
    ap.add_argument("--bewegung", type=Path, required=True)
    ap.add_argument("--ausgabe", type=Path, required=True)
    return ap.parse_args(sys.argv[sys.argv.index("--") + 1:])


def bauchwert(t):
    x = float(np.clip(t, 0, 1))
    return x*x*(3-2*x)


class Netz:
    """Ein Mesh je Material mit unverändertem Hautgewicht an den Übergängen."""
    def __init__(self):
        self.punkte = []
        self.flaechen = []
        self.farben = []
        self.gewichte = []

    def punkt(self, p, farbe, w):
        self.punkte.append(p)
        self.farben.append(farbe)
        self.gewichte.append(w)

    def objekt(self, tier, rig, name, mat):
        o = tier.netz(name, self.punkte, self.flaechen)
        o.data.materials.append(mat)
        pilot.farbwerte(o.data, np.asarray(self.farben))
        namen = sorted({n for w in self.gewichte for n in w})
        gruppen = {n: o.vertex_groups.new(name=n) for n in namen}
        for i, gew in enumerate(self.gewichte):
            top = sorted(gew.items(), key=lambda p: p[1], reverse=True)[:4]
            summe = sum(w for _, w in top)
            for n, w in top:
                if w > 0.00001:
                    gruppen[n].add([i], w/summe, "REPLACE")
        o.parent = rig
        mod = o.modifiers.new("Anatomisch gebunden", "ARMATURE")
        mod.object = rig
        return o


class Haut:
    def __init__(self, objekt):
        self.objekt = objekt
        objekt.data.calc_loop_triangles()
        self.dreiecke = [tuple(f.vertices) for f in objekt.data.loop_triangles]
        self.ruhe = [objekt.matrix_local @ v.co for v in objekt.data.vertices]
        self.baum = BVHTree.FromPolygons(self.ruhe, self.dreiecke, all_triangles=True)

    def punkt_seitlich(self, anker):
        ort, n, index, _ = self.baum.find_nearest(Vector(anker))
        ids = self.dreiecke[index]
        a, b, c = [self.ruhe[i] for i in ids]
        u, v, p = b-a, c-a, ort-a
        d = u.dot(u)*v.dot(v)-u.dot(v)**2
        w2 = (v.dot(v)*u.dot(p)-u.dot(v)*v.dot(p))/d
        w3 = (u.dot(u)*v.dot(p)-u.dot(v)*u.dot(p))/d
        return ort, n, ids, (1-w2-w3,w2,w3)

    def nacken(self, x, y):
        p, n, _, _ = self.baum.ray_cast(Vector((x,y,.78)),Vector((0,0,-1)))
        if p is None:
            raise ValueError(f"Nackenansatz außerhalb der Haut bei {x}, {y}")
        return self.punkt_seitlich(p + .0002*n)

    def folgt(self, dg, anker):
        _, n, ids, w = anker
        ev = self.objekt.evaluated_get(dg)
        punkt = sum((ev.matrix_local@ev.data.vertices[i].co * k for i,k in zip(ids,w)),Vector())
        return punkt + n*.0010

    def gewichte(self, anker):
        _, _, ids, w = anker
        result = {}
        for i, k in zip(ids,w):
            for g in self.objekt.data.vertices[i].groups:
                n = self.objekt.vertex_groups[g.group].name
                result[n] = result.get(n,0) + max(k,0)*g.weight
        return result


def material(name, rauheit, feucht, relief):
    m = pilot.material(name,(.06,.029,.015),rauheit,True)
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Coat Weight"].default_value=feucht
    p.inputs["Coat Roughness"].default_value=.32
    if relief:
        nt=m.node_tree
        k=nt.nodes.new("ShaderNodeTexNoise")
        k.inputs["Scale"].default_value=670
        k.inputs["Detail"].default_value=3.0
        tex=nt.nodes.new("ShaderNodeTexCoord")
        n=nt.nodes.new("ShaderNodeBump")
        n.inputs["Distance"].default_value=relief
        n.inputs["Strength"].default_value=.38
        raum=nt.nodes.new("ShaderNodeMapRange")
        raum.inputs["To Min"].default_value=rauheit*.75
        raum.inputs["To Max"].default_value=min(.98,rauheit+.18)
        nt.links.new(tex.outputs["Object"],k.inputs["Vector"])
        nt.links.new(k.outputs["Fac"],raum.inputs["Value"])
        nt.links.new(raum.outputs["Result"],p.inputs["Roughness"])
        nt.links.new(k.outputs["Fac"],n.inputs["Height"])
        nt.links.new(n.outputs["Normal"],p.inputs["Normal"])
    return m


def linienrolle(weg, j, phase):
    vorn = (Vector(weg[min(j+1,len(weg)-1)][:3])-Vector(weg[max(j-1,0)][:3])).normalized()
    u = vorn.cross(Vector((0,1,.05))).normalized()
    if u.length < .1:
        u = vorn.cross(Vector((1,0,0))).normalized()
    v = vorn.cross(u).normalized()
    return u*math.cos(phase)+v*math.sin(phase),v*math.cos(phase)-u*math.sin(phase)


def rohr(netz, weg, kante, farbe, gewicht, phase=0, asymmetrie=0):
    """Geschlossenes gewundenes Rohr mit abgeflachtem, unruhigem Querschnitt."""
    anfang=len(netz.punkte)
    for j in range(len(weg)):
        x,y,z,r=weg[j]
        p=Vector((x,y,z))
        t=j/(len(weg)-1)
        u,v=linienrolle(weg,j,phase+2.35*t)
        w=gewicht(j,t,p)
        for k in range(kante):
            a=math.tau*k/kante
            ritze=1+asymmetrie*(.67*math.sin(4*a+11*t+phase)+.33*math.sin(7*a-19*t))
            ort=p+(u*math.cos(a)+.77*v*math.sin(a))*r*ritze
            netz.punkt(ort,farbe(t,a,p),w)
        if j==0:
            netz.flaechen.append(tuple(anfang+k for k in range(kante))[::-1])
        else:
            q=anfang+j*kante
            for k in range(kante):
                m=(k+1)%kante
                netz.flaechen.append((q-kante+k,q-kante+m,q+m,q+k))
    q=len(netz.punkte)-kante
    netz.flaechen.append(tuple(q+k for k in range(kante)))


def mischgew(index, t):
    x=np.clip(t,0,1)*3
    a=min(int(x),2)
    b=a+1
    w=float(x-a)
    return {f"Haken{REGIONEN[index]}{a+1}":1-w,f"Haken{REGIONEN[index]}{b+1}":w}


def faserfarbe(t,a,p):
    ton=.65+.35*math.sin(8*t+2*a)**2 + .25*math.sin(41*t+4*a)**2
    kante=.95+max(0,math.cos(a+2.7*t))*.33
    return np.array([.014,.008,.005])*ton*kante + np.array([.049,.021,.010])*max(0,math.sin(17*t-3*a))**10


def schlinge(weg,j,r,phase,abstand=.87):
    u,v=linienrolle(weg,j,phase*.14)
    d=u*math.cos(phase)+v*math.sin(phase)
    p=Vector(weg[j][:3])+d*weg[j][3]*abstand
    return (*p,r)


def aeste(tier):
    netz = Netz()
    prüf = []
    schaefte=[tier.catmull(w,4) for w in SCHAFT]
    schichten=[(i,0,1,w) for i,w in enumerate(schaefte)]
    for i,ansatz,weg in FINGER:
        schichten.append((i,ansatz,min(1,ansatz+.47),tier.catmull(weg,3)))
    for nr,(i,von,bis,weg) in enumerate(schichten):
        def gew(j,t,p):
            return mischgew(i,von+(bis-von)*t)
        kern=weg.copy()
        q=np.linspace(0,1,len(weg))
        kern[:,3]*=.71 + .14*np.sin(23*q+nr*.6) + .09*np.sin(51*q-.8*nr)
        rohr(netz,kern,9 if nr<2 else 7,faserfarbe,gew,phase=nr*.91,asymmetrie=.27)
        prüf.extend((Vector(p[:3]),float(p[3]),gew(j,j/(len(weg)-1),None))
                     for j,p in enumerate(weg) if j>=2 and p[2]>.435)
        for i2 in range(4 if nr<2 else 2):
            streifen=[]
            for j in range(len(weg)):
                t=j/(len(weg)-1)
                fase = i2*(math.pi/2 if nr<2 else 2.48)+nr*.97+t*(6.3+1.7*i2)+.55*math.sin(12*t+i2)
                r=weg[j,3]*(.29+.077*math.sin(18*t+i2))+.00052
                streifen.append(schlinge(weg,j,r,fase,.77+.15*math.sin(15*t+i2)))
            rohr(netz,streifen,5,faserfarbe,gew,phase=i2*.6,asymmetrie=.13)
    return netz,schaefte,prüf


def uebergaenge(tier, haut, rng, schaefte):
    wurzeln=Netz()
    fell=Netz()
    drapierung=Netz()
    moos=Netz()
    for i,schaft in enumerate(schaefte):
        x,y,z,_=schaft[0]
        for j in range(26):
            tip=Vector((x+rng.uniform(-.090,.110), rng.uniform(-.058,.076), .32+rng.uniform(-.024,.080)))
            # Die Wurzeln bleiben auf der Flanke und laufen faserig ins Fell.
            p=[]
            gew=[]
            a=haut.punkt_seitlich((x,y,z))
            for k in range(8):
                u=k/7
                kandidat=(Vector((x,y,z))*(1-u)+tip*u)
                kandidat.y+=.007*math.sin(j*.77+u*5.2)*math.sin(math.pi*u)
                ort,n,_,_=h=haut.punkt_seitlich(kandidat)
                r=(.0037-.0034*u)*rng.uniform(.74,1.26)
                p.append((*(ort+n*(.44*r+.0004)),r))
                gew.append(haut.gewichte(h))
            rohr(wurzeln,p,5,faserfarbe,lambda j,t,p:gew[j],phase=j*.24,asymmetrie=.16)

        for j in range(250):
            q=Vector((x+rng.normal(0,.040),y+rng.normal(0,.027),.38+rng.normal(0,.018)))
            a,n,_,_=h=haut.punkt_seitlich(q)
            if a.z<.302 or a.x>.374:
                continue
            w=haut.gewichte(h)
            strich=(Vector((-.9, .18*np.sign(a.y), -.20))-n*n.dot(Vector((-.9,.18*np.sign(a.y),-.20)))).normalized()
            l=rng.uniform(.005,.021)
            u=strich.cross(n).normalized()*rng.uniform(.00034,.00069)
            k=len(fell.punkte)
            ruf=a+n*.0006
            band=(ruf+u,ruf-u,ruf+strich*l*.54+n*l*.20+u*.58,ruf+strich*l*.54+n*l*.20-u*.58,ruf+strich*l+n*l*.17)
            rost=np.array([.115,.046,.018])*rng.uniform(.52,1.37)
            if j%5==0:
                rost=np.array([.043,.026,.013])
            for z,p in enumerate(band):
                fell.punkt(p,rost*(.68+.13*z),w)
            fell.flaechen.extend([(k,k+1,k+3,k+2),(k+2,k+3,k+4)])

        for j in range(28):
            k=int(rng.integers(len(schaft)//3,len(schaft)-4))
            t=k/(len(schaft)-1)
            w=mischgew(i,t)
            p=Vector(schlinge(schaft,k,.0007,rng.uniform(0,math.tau))[:3])
            l=rng.uniform(.009,.051)
            kurve=[(*p,.00065),
                   (*(p+Vector((rng.uniform(-.004,.005),rng.uniform(-.005,.005),-.46*l))),.00048),
                   (*(p+Vector((rng.uniform(-.008,.009),rng.uniform(-.008,.008),-l))),.00014)]
            rohr(drapierung,kurve,4,faserfarbe,lambda j,t,p:w,phase=j*.29)

        # Moos sitzt zur Oberseite hin in kleinen Spalten. Farbe und Länge streuen pro Polster.
        for j in range(31):
            k=int(rng.integers(len(schaft)//4,len(schaft)-5))
            w=mischgew(i,k/(len(schaft)-1))
            p=Vector(schaft[k][:3])+Vector((rng.uniform(-.003,.003),rng.uniform(-.005,.005),
                                            0))
            p.z+=schaft[k][3]*.79
            for n in range(6):
                a=p+Vector(tuple(rng.uniform(-.003,.003,3)))
                l=rng.uniform(.0018,.0073)
                seit=Vector((rng.uniform(-.002,.002),rng.uniform(-.002,.002),l))
                quer=Vector((-.00075,.00065,0))*rng.uniform(.57,1.14)
                f=np.array([.07,.080,.018])*rng.uniform(.49,1.33)
                k0=len(moos.punkte)
                for q,m in ((a+quer,.47),(a-quer,.55),(a+seit*.54+quer*.41,1.03),(a+seit,.82)):
                    moos.punkt(q,f*m,w)
                moos.flaechen.extend([(k0,k0+1,k0+2),(k0+1,k0+3,k0+2)])
    return wurzeln,fell,drapierung,moos


def mat_skin(rig, w, invers):
    m=Matrix()
    for r in range(4):
        for c in range(4):
            m[r][c]=0
    for name,g in w.items():
        m+= (rig.pose.bones[name].matrix@invers[name])*g
    return m


def aktiv(rig, action, frame):
    rig.animation_data.action=action
    bpy.context.scene.frame_set(frame)
    bpy.context.view_layer.update()


def neutral(rig):
    for spur in rig.animation_data.nla_tracks:
        spur.mute=True
    rig.animation_data.action=None
    for p in rig.pose.bones:
        p.matrix_basis=Matrix.Identity(4)
    bpy.context.scene.frame_set(0)
    bpy.context.view_layer.update()


def fingerkontrollen(rig,schaefte,steuer):
    pilot.auswahl([rig])
    bpy.context.view_layer.objects.active=rig
    bpy.ops.object.mode_set(mode="EDIT")
    for nr,s in enumerate(schaefte):
        for i,t in enumerate((0,.333,.666,1)):
            k=rig.data.edit_bones.new(f"Haken{REGIONEN[nr]}{i+1}")
            k.head=Vector(s[round(t*(len(s)-1))][:3])
            k.tail=k.head+Vector((0,0,.045))
            k.parent=rig.data.edit_bones[ELTERN[nr]]
    for j,(von,_,h) in enumerate(steuer):
        for i,p in enumerate(steuerlinie(von,h[0],0,j)):
            k=rig.data.edit_bones.new(f"Zugfaden{j+1}.{i+1}")
            k.head=p
            k.tail=p+Vector((0,0,.009))
            k.parent=rig.data.edit_bones["Becken"]
    bpy.ops.object.mode_set(mode="OBJECT")


def steuerplan(schaefte,haut):
    paare=(
        (0,.82,(.337,.011)),(0,.68,(.316,.027)),(0,.57,(.302,-.024)),
        (1,.53,(.285,-.029)),(1,.70,(.266,.024)),(1,.86,(.252,-.026)),
    )
    plan=[]
    for i,t,ort in paare:
        v=Vector(schaefte[i][round(t*(len(schaefte[i])-1))][:3])
        plan.append((v,mischgew(i,t),haut.nacken(*ort)))
    return plan


def steuerlinie(von,bis,zug,nr):
    res=[]
    for i in range(N):
        t=i/(N-1)
        p=von.lerp(bis,t)
        p.z+=math.sin(math.pi*t)*(.010*zug-.017*(1-zug))
        p.y+= (1-zug)*math.sin(math.pi*t)*.007*(1 if nr%2 else -1)
        res.append(p)
    return res


def seilnetz(tier,rig,mat,plan):
    netz=Netz()
    for j,(a,w,h) in enumerate(plan):
        b=h[0]
        f=steuerlinie(a,b,0,j)
        r=.00162 if j<3 else .00132
        rohr(netz,[(*p,r*(.62+.38*math.sin(math.pi*i/(N-1)))) for i,p in enumerate(f)],
             5,lambda t,a,p:np.array([.060,.032,.018])*(.67+.55*math.sin(15*t+2*a)**2),
             lambda k,t,p:{f"Zugfaden{j+1}.{k+1}":1},phase=j*.79)
    return netz.objekt(tier,rig,"Steuerfäden · sechs Zuglinien",mat)


def setze(rig,name,matrix,rest,frame):
    b=rig.pose.bones[name]
    b.rotation_mode="QUATERNION"
    b.matrix_basis=b.bone.convert_local_to_pose(matrix,rest[name],invert=True,
        parent_matrix=b.parent.matrix,parent_matrix_local=rest[b.parent.name])
    for pfad in ("location","rotation_quaternion","scale"):
        b.keyframe_insert(data_path=pfad,frame=frame,group=name)


def nachschwingen(name,t,zug,region):
    # Die Landung treibt ein kurzes abklingendes Nachgeben. Ohne Reiz ruht der Aufbau.
    s=0
    if name=="Absprung_Landung_Gefaelle":
        q=t-.74-(.09 if region==1 else 0)
        if q>0:
            s=math.sin(q*24)*math.exp(-8*q)*.100
    return (.072 if region==0 else -.066)*zug+s


def animiere(rig,aktionen,bewegung,haut,steuer,bot,zugnetz):
    rest={b.name:b.matrix_local.copy() for b in rig.data.bones}
    inv={n:m.inverted() for n,m in rest.items()}
    ergebnis={}
    for name,a in aktionen.items():
        szene=bpy.context.scene
        max_def=0
        faden_haut=math.inf
        faden_boden=math.inf
        haken_haut=math.inf
        ankerfehler=0
        ger=bewegung[name]["gefaelle"]
        frames=bewegung[name]["bilderwerte"]
        for i,f in enumerate(frames):
            aktiv(rig,a,i)
            t,z=f["t_s"],f["zug"]
            for nr,region in enumerate(REGIONEN):
                eltern=ELTERN[nr]
                koerper=rig.pose.bones[eltern].matrix@inv[eltern]
                wurzel=rest[f"Haken{region}1"].translation
                for j in range(4):
                    n=f"Haken{region}{j+1}"
                    grad=nachschwingen(name,t,z,nr)*(j/3)**1.4
                    faltung=Matrix.Translation(wurzel)@Matrix.Rotation(grad,4,"Y")@Matrix.Translation(-wurzel)
                    ziel=koerper@faltung@rest[n]
                    max_def=max(max_def,(ziel.translation-(koerper@rest[n]).translation).length)
                    setze(rig,n,ziel,rest,i)
            bpy.context.view_layer.update()
            dg=bpy.context.evaluated_depsgraph_get()
            enden=[]
            for j,(v,w,h) in enumerate(steuer):
                start=mat_skin(rig,w,inv)@v
                ende=haut.folgt(dg,h)
                punkte=steuerlinie(start,ende,z,j)
                for k,p in enumerate(punkte):
                    n=f"Zugfaden{j+1}.{k+1}"
                    ziel=Matrix.Translation(p-rest[n].translation)@rest[n]
                    setze(rig,n,ziel,rest,i)
                enden.append((j, punkte, ende))
            bpy.context.view_layer.update()
            schritt = 2 if name in {"Wende_Gefaelle","Absprung_Landung_Gefaelle"} else 6
            if i%schritt==0 or i==len(frames)-1:
                dg=bpy.context.evaluated_depsgraph_get()
                bvh=BVHTree.FromObject(haut.objekt,dg)
                hautlokal=haut.objekt.matrix_local.inverted()
                fadenev=zugnetz.evaluated_get(dg)
                for j,punkte,ende in enden:
                    # Geprüft werden die echten deformierten Netzringe, nicht die Gelenkmarker.
                    for k in range(N):
                        index=(j*N+k)*5
                        p=sum((fadenev.matrix_local@fadenev.data.vertices[index+l].co for l in range(5)),Vector())/5
                        if k==N-1:
                            ankerfehler=max(ankerfehler,(p-ende).length)
                        if not 1<=k<N-2:
                            continue
                        q=hautlokal@p
                        ort,n,_,d=bvh.find_nearest(q)
                        faden_haut=min(faden_haut,(1 if (q-ort).dot(n)>=0 else -1)*d-.0017)
                        faden_boden=min(faden_boden,p.z-ger*p.x-.0017)
                for alt,r,w in bot:
                    p=mat_skin(rig,w,inv)@alt
                    q=hautlokal@p
                    ort,n,_,d=bvh.find_nearest(q)
                    haken_haut=min(haken_haut,(1 if (q-ort).dot(n)>=0 else -1)*d-r)
        ergebnis[name]={
            "bilder":len(frames),"stichprobe_je_bild":schritt,"max_haken_eigenbewegung_m":max_def,
            "min_faden_haut_m":faden_haut,"min_haken_haut_m_ohne_wurzel":haken_haut,
            "min_faden_boden_m":faden_boden,"max_ankerfehler_m":ankerfehler,
        }
    neutral(rig)
    return ergebnis


def ansichten(ausgabe,rig,aktionen,alt,neu):
    szene=bpy.context.scene
    szene.render.engine="CYCLES"
    szene.render.threads_mode="FIXED"
    szene.render.threads=2
    szene.cycles.device="CPU"
    szene.cycles.samples=14
    szene.cycles.use_denoising=True
    szene.render.resolution_x=1010
    szene.render.resolution_y=630
    szene.render.resolution_percentage=100
    for licht in [o for o in szene.objects if o.type=="LIGHT"]:
        licht.hide_render=True
    for name,ort,energie,groesse,farbe in (
        ("Streiflicht",(-1.5,1.5,1.6),135,1.18,(1,.86,.72)),
        ("Kantenlicht",(0.5,-1.7,1.42),105,.86,(.74,.84,1)),
        ("Schattenlicht",(-.10,1.30,1.15),27,1.4,(.85,.89,1)),
    ):
        d=bpy.data.lights.new(name,"AREA")
        d.energy,d.size,d.color=energie,groesse,farbe
        o=bpy.data.objects.new(name,d)
        szene.collection.objects.link(o)
        o.location=ort
        o.rotation_euler=(Vector((0,.30,.34))-o.location).to_track_quat("-Z","Y").to_euler()
    szene.world.color=(.20,.20,.20)
    boden=next(o for o in szene.objects if o.name=="Studiosohle")
    boden.rotation_euler.x=math.atan(-.115)
    for sz,name,frame,ziel,ort in (
        ("wende","Wende_Gefaelle",26,(-.01,.167,.35),(-1.73,1.08,.75)),
        ("landung","Absprung_Landung_Gefaelle",49,(-.03,.640,.34),(-1.83,1.48,.66)),
    ):
        szene.camera=pilot.kamera(ziel,ort,1.33,"Prüfkamera "+sz)
        aktiv(rig,aktionen[name],frame)
        for var in ("gesund","1103","1125"):
            for o in alt:
                o.hide_render=var!="1103"
            for o in neu:
                o.hide_render=var!="1125"
            szene.render.filepath=str(ausgabe/f"{sz}-{var}.png")
            if sz=="wende" and var=="1125":
                bpy.ops.wm.save_as_mainfile(filepath=str(ausgabe/"marionette.blend"))
            bpy.ops.render.render(write_still=True)


def main():
    args=argumente()
    ausgabe=args.ausgabe.resolve()
    ausgabe.mkdir(parents=True,exist_ok=True)
    if any(ausgabe.iterdir()):
        raise SystemExit("Ausgabe enthält bereits eine Probe")
    tier=pilot.laden()
    bpy.ops.wm.open_mainfile(filepath=str(args.quelle.resolve()))
    rig=bpy.data.objects["Spuerfuchs"]
    alt=[o for o in rig.children if o.name.startswith(("Schulterbogen","Beckenbogen","Fäden"))]
    basis=[o for o in rig.children if o.type=="MESH" and o not in alt and not o.name.startswith("Sensorfell")]
    haut=Haut(next(o for o in basis if o.name=="Körper"))
    aktionen={s.name:s.strips[0].action for s in rig.animation_data.nla_tracks}
    bewegung=json.loads(args.bewegung.read_text())
    if set(aktionen)!=set(bewegung):
        raise ValueError("Ausgangsklips passen nicht zum Prüfprotokoll")
    neutral(rig)
    netz,schaefte,prüf=aeste(tier)
    steuer=steuerplan(schaefte,haut)
    fingerkontrollen(rig,schaefte,steuer)
    mat=material("Feuchte tiefschwarze Myzelstränge",.48,.24,.0008)
    moos=material("Gedämpftes feuchtes Moos",.77,.12,.0003)
    fellmat=material("Verwachsene rostige Fellsaumfasern",.67,.07,.0)
    seil=material("Dunkelrote feuchte Steuerfäden",.51,.21,0)
    w,f,d,m=uebergaenge(tier,haut,np.random.default_rng(1125),schaefte)
    neu=[
        netz.objekt(tier,rig,"Geflochtene Fingerhaken",mat),
        w.objekt(tier,rig,"Haftwurzeln im Fell",mat),f.objekt(tier,rig,"Verwachsener Fellsaum",fellmat),
        d.objekt(tier,rig,"Kurze freie Myzelfäden",mat),m.objekt(tier,rig,"Feuchte Moospolster",moos),
        seilnetz(tier,rig,seil,steuer),
    ]
    werte=animiere(rig,aktionen,bewegung,haut,steuer,prüf,neu[-1])
    werte["dreiecke"]={o.name:sum(len(f.vertices)-2 for f in o.data.polygons) for o in neu}
    werte["phase_1103"]={"zug_s":.167,"blick_s":.283,"wende_s":.48}
    (ausgabe/"kontaktpruefung.json").write_text(json.dumps(werte,ensure_ascii=False,indent=2)+"\n")
    pilot.auswahl([rig,*basis,*neu])
    bpy.context.view_layer.objects.active=rig
    altfaden=[b for b in rig.data.bones if b.name.startswith("Faden")]
    for b in altfaden:
        b.use_deform=False
    for spur in rig.animation_data.nla_tracks:
        spur.mute=False
    ergebnis=bpy.ops.export_scene.gltf(
        filepath=str(ausgabe/"spuerfuchs-marionette-1125.glb"),export_format="GLB",
        use_selection=True,export_def_bones=True,export_animation_mode="ACTIONS",
        export_animations=True,export_force_sampling=True,
        export_vertex_color="NAME",export_vertex_color_name=FARBE,export_all_vertex_colors=False,
    )
    if ergebnis!={"FINISHED"}:
        raise RuntimeError("GLB-Export fehlgeschlagen")
    for b in altfaden:
        b.use_deform=True
    neutral(rig)
    ansichten(ausgabe,rig,aktionen,alt,neu)


if __name__=="__main__":
    main()
