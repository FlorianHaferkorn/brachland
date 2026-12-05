"""Blender-Studie am kartierten Hüttengrundriss (Fahlmoos). Gestaltung des Verfalls als Entwurf.

blender -b -t 2 -P tools/hochrunstbild.py -- tools/ort/hochrunst.json .cache/bilder/D550/hochrunst-terrain neues.jpg
Voraussetzung: lokale Poly-Haven-Scans unter .cache/cc0, wie bei hausframe.py.
Grundfläche und Kamera sind ortsgebunden. Dachaufbau, Bewuchsdichte und Verfall
sind gestalterische Annahmen. Die wiederholten Moorbirken und Seggen dienen
der Ortsansicht; die Studie belegt keine botanischen Nahdetails.
"""
import json
import math
import random
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
import hausframe as hf
import ortkamera

akte, ordner, ausgabe = map(Path, sys.argv[sys.argv.index('--') + 1:])
if ausgabe.exists():
    raise FileExistsError(ausgabe)
daten = json.loads(akte.read_text())
bau = json.loads((Path(hf.REPO) / 'content/hochrunsthuette.json').read_text())
rnd = random.Random(bau['saat'])
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
szene = bpy.context.scene
szene.render.engine = 'CYCLES'
szene.cycles.device = 'CPU'
szene.cycles.samples = 8
szene.cycles.use_denoising = True
szene.cycles.max_bounces = 4
szene.cycles.transparent_max_bounces = 8
szene.render.threads_mode = 'FIXED'
szene.render.threads = 2


def objekt(name, ecken, flaechen, material):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(ecken, [], flaechen)
    mesh.materials.append(material)
    o = bpy.data.objects.new(name, mesh)
    szene.collection.objects.link(o)
    return o


def naturstoff(name, quelle, ton, tiefe):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bs = nt.nodes.get('Principled BSDF')
    # Die UVs sind in echten Metern angelegt. Derselbe Ausschnitt steuert
    # Verfärbung, Mattheit und das feine Relief einer einzelnen Faser.
    def scan(typ, farbe):
        k = nt.nodes.new('ShaderNodeTexImage')
        k.image = hf.bild(hf.scan(quelle, typ), farbe)
        return k.outputs['Color']
    mix = nt.nodes.new('ShaderNodeMixRGB')
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = .64
    mix.inputs[2].default_value = (*ton, 1)
    nt.links.new(scan('diff', True), mix.inputs[1])
    nt.links.new(mix.outputs[0], bs.inputs['Base Color'])
    nt.links.new(scan('rough', False), bs.inputs['Roughness'])
    relief = nt.nodes.new('ShaderNodeBump')
    relief.inputs['Strength'].default_value = .55
    relief.inputs['Distance'].default_value = tiefe
    nt.links.new(scan('disp', False), relief.inputs['Height'])
    nt.links.new(relief.outputs[0], bs.inputs['Normal'])
    return mat


holz = naturstoff('Verwitterte Schalung', 'rough_wood', (.68,.59,.48), .007)
feucht = naturstoff('Feuchtes Schwellenholz', 'moss_wood', (.47,.50,.40), .008)
schindel = naturstoff('Gespaltene Holzschindeln', 'rough_wood', (.42,.44,.40), .012)
stein = naturstoff('Feldsteine', 'old_stone_wall', (.55,.52,.45), .018)
waldgrund = naturstoff('Moorwald mit Laub', 'forest_ground_04', (.58,.56,.47), .036)
dunkel = hf.mat_einfach('Eisen',(.066,.055,.042))
karte = hf.mat_einfach('Vergilbte Dienstkarte', (.55,.49,.36))
fenster = hf.mat_glas()


def obj_lesen(datei):
    punkte, flaechen, linien = [], [], []
    for zeile in datei.read_text().splitlines():
        p = zeile.split()
        if p[:1] == ['v']:
            punkte.append(tuple(map(float, p[1:4])))
        if p[:1] in (['f'], ['l']):
            (flaechen if p[0]=='f' else linien).append([int(k)-1 for k in p[1:]])
    return punkte, flaechen, linien


# Raster und Wege stammen aus derselben Spielregion wie die Messkamera.
punkte, flaech, _ = obj_lesen(ordner/'terrain.obj')
boden = objekt('DGM1 – Hochrunstfilze', punkte, flaech, waldgrund)
uv = boden.data.uv_layers.new()
for l in boden.data.loops:
    x,y,_ = punkte[l.vertex_index]
    uv.data[l.index].uv = (x*.48,y*.48)
for f in boden.data.polygons:
    f.use_smooth = True
raster = np.array(punkte)
n = round(math.sqrt(len(punkte)))
gitter = raster[:,2].reshape((n,n))
x0,y0 = punkte[0][:2]
schritt = punkte[1][0]-x0


def hoehe(x,y):
    i,j = (x-x0)/schritt,(y0-y)/schritt
    ix,iz = min(n-2,max(0,int(i))),min(n-2,max(0,int(j)))
    u,v = i-ix,j-iz
    return (gitter[iz,ix]*(1-u)+gitter[iz,ix+1]*u)*(1-v)+(gitter[iz+1,ix]*(1-u)+gitter[iz+1,ix+1]*u)*v


# haeuser.obj liefert den OSM-Ring in den Achsen der Kamera (x=Ost,y=Nord).
# Die grob geschätzten Dachhöhen aus dem OBJ werden hier nicht übernommen.
ring = [Vector(p[:2]) for p in obj_lesen(ordner/'haeuser.obj')[0][:4]]
a,b = max(zip(ring,ring[1:]+ring[:1]),key=lambda ab:ab[0].y+ab[1].y)
t = (b-a).normalized()
hinten = Vector((t.y,-t.x))
breite = (b-a).length
laenge = max((p-a).dot(hinten) for p in ring)
sockel = max(hoehe(p.x,p.y) for p in ring)-.065
traufe,first = [bau['entwurf'][k] for k in ['traufe','first']]


def P(u,v,h):
    p=a+t*u+hinten*v
    return Vector((p.x,p.y,sockel+h))


def dach(u):
    return first-abs(2*u/breite-1)*(first-traufe)


# Ein Netz für Bauteile mit eigenen Schnittkanten, Faser-UVs und Dicken.
teile, seiten, uvs, stoffen = [], [], [], []
materialien = [holz,feucht,schindel,stein,dunkel,fenster,karte]


def platte(v, mat, dicke, vor, faser=1):
    hinten = [p-Vector(vor)*dicke for p in v]
    zufx,zufy=rnd.random(),rnd.random()
    breite=(v[1]-v[0]).length
    hoch=(v[3]-v[0]).length
    for ringteil in [v, hinten[::-1]]+[[v[i],hinten[i],hinten[(i+1)%4],v[(i+1)%4]] for i in range(4)]:
        k=len(teile)
        teile.extend(ringteil); seiten.append((k,k+1,k+2,k+3)); stoffen.append(materialien.index(mat))
        uvs.extend([(zufx,zufy),(zufx+breite*faser,zufy),(zufx+breite*faser,zufy+hoch*faser),(zufx,zufy+hoch*faser)])


# Sägeraue Bretter mit ausgefaulten Köpfen und einer ausgesparten Tür / Seitenfenster.
mitte=breite*.56
bw=bau['entwurf']['tuerBreite']
links,rechts=mitte-bw/2,mitte+bw/2
grund = [(0,0),(breite,0),(breite,laenge),(0,laenge)]
for wand,(start,ende) in enumerate(zip(grund,grund[1:]+grund[:1])):
    a2,b2 = Vector(start),Vector(ende)
    du=(b2-a2).normalized()
    dist=(b2-a2).length
    innen=Vector((-du.y,du.x))
    nz=t*(-innen.x)+hinten*(-innen.y)
    norm=(nz.x,nz.y,0)
    def W(s,z,v=0):
        q=a2+s*du-v*innen
        return P(q.x,q.y,z)
    def brett(l,r,unten,hl,hr,mat,v=.02):
        abbruch=rnd.uniform(.003,.075) if unten<.3 else .002
        platte([W(l,unten+abbruch,v),W(r,unten+.003,v),W(r,hr,v+.007),W(l,hl,v)],mat,.037,norm,.9)
    platte([W(0,-.17),W(dist,-.17),W(dist,.16),W(0,.16)],stein,.12,norm)
    oeffnung = (links,rechts,.12,.12+bau['entwurf']['tuerHoehe']) if wand==0 else (dist*.41-.37,dist*.41+.37,1.04,1.77) if wand==3 else None
    schnitt=sorted([0,dist/2,dist]+(list(oeffnung[:2]) if oeffnung else []))
    for l,r in zip(schnitt,schnitt[1:]):
        anzahl=math.ceil((r-l)/.179)
        for j in range(anzahl):
            x0b=l+j*(r-l)/anzahl; x1=l+(j+1)*(r-l)/anzahl-.003
            h0=dach((a2+x0b*du).x); h1=dach((a2+x1*du).x)
            stoff=feucht if wand==3 and rnd.random()<.30 else holz
            if oeffnung and l>=oeffnung[0] and r<=oeffnung[1]:
                if wand!=0: brett(x0b,x1,.16,oeffnung[2],oeffnung[2],stoff)
                brett(x0b,x1,oeffnung[3],h0,h1,stoff)
            else: brett(x0b,x1,.16,h0,h1,stoff)
    if oeffnung:
        l,r,unten,oben=oeffnung
        for L,R,U,O in [(l-.085,l,unten,oben+.082),(r,r+.085,unten,oben+.082),(l,r,oben,oben+.082)]:
            brett(L,R,U,O,O,feucht,.075)
        if wand==3:
            platte([W(l,unten,-.04),W(r,unten,-.04),W(r,oben,-.04),W(l,oben,-.04)],fenster,.01,norm)

winkel=math.radians(140)
def tuer(u,h,v=0):
    return P(links+u*math.cos(winkel)+v*math.sin(winkel),-.065-u*math.sin(winkel)+v*math.cos(winkel),h)
tn=t*math.sin(winkel)+hinten*math.cos(winkel)
for i in range(6):
    l,r=i*bw/6,(i+1)*bw/6-.003
    platte([tuer(l,.145),tuer(r,.145),tuer(r,2.025),tuer(l,2.025)],holz,.04,(*tn,0))
for w,h,y,v,m in [(.39,.50,1.455,.023,dunkel),(.34,.45,1.455,.03,karte)]+[(.25,.009,1.56-i*.043,.033,dunkel) for i in range(6)]:
    platte([tuer(.49-w/2,y-h/2,v),tuer(.49+w/2,y-h/2,v),tuer(.49+w/2,y+h/2,v),tuer(.49-w/2,y+h/2,v)],m,.006,(*tn,0))
platte([P(0,0,.112),P(breite,0,.112),P(breite,laenge,.112),P(0,laenge,.112)],holz,.05,(0,0,1))
# Überdeckte Reihen; geschädigte Traufe legt Sparren/Lattung wirklich frei.
for seite in [-1,1]:
    def dachpunkt(u,v,h=0): return P(u,v,dach(u)+h)
    mitteD=breite/2; strecke=(breite/2+.24)*seite
    for i in range(8):
        v=-.54+i*(laenge+.73)/7
        platte([dachpunkt(mitteD,v,-.065),dachpunkt(mitteD+strecke,v,-.065),dachpunkt(mitteD+strecke,v+.10,-.065),dachpunkt(mitteD,v+.10,-.065)],feucht,.13,(0,0,1))
    for j in range(8):
        u=mitteD+strecke*j/7
        platte([dachpunkt(u-.035,-.55,-.03),dachpunkt(u+.035,-.55,-.03),dachpunkt(u+.035,laenge+.24,-.03),dachpunkt(u-.035,laenge+.24,-.03)],holz,.035,(0,0,1))
    for j in range(7):
        u=mitteD+strecke*j/7; u1=u+strecke/7
        v=-.57
        while v<laenge+.25:
            w=min(laenge+.25-v,rnd.uniform(.19,.32))
            if not (seite==-1 and .18<v<1.17 and j>=5 and rnd.random()<.78):
                lippe=rnd.uniform(.015,.043)
                platte([dachpunkt(u1+seite*.026,v,lippe),dachpunkt(u1+seite*.017,v+w-.002,lippe),dachpunkt(u,v+w,0),dachpunkt(u,v,0)],schindel,.027,(0,0,1))
            v+=w
haus=objekt('Diensthütte – individuelle Brettkanten',teile,seiten,holz)
for m in materialien[1:]: haus.data.materials.append(m)
uv=haus.data.uv_layers.new()
for p,m in zip(haus.data.polygons,stoffen): p.material_index=m
for l,ko in zip(uv.data,uvs): l.uv=ko

# Vegetationslücken folgen dem kartierten Grasweg. Die letzten Schritte bis
# zur Tür sind eine Trittspur der Spielgestaltung.
wp,_,linien=obj_lesen(ordner/'wege.obj')
kanten=[(Vector(wp[i][:2]),Vector(wp[j][:2])) for linie in linien for i,j in zip(linie,linie[1:])]
tuerort=a+t*mitte
wegrand=min((p for p in wp),key=lambda p:(Vector(p[:2])-tuerort).length)
kanten.append((Vector(wegrand[:2]),tuerort))
def wegabstand(p):
    def abstand(k):
        a,b=k; ab=b-a
        u=max(0,min(1,(p-a).dot(ab)/max(.0001,ab.length_squared)))
        return (a+u*ab-p).length
    return min(abstand(k) for k in kanten)

def grundrissabstand(p):
    u,v=(p-a).dot(t),(p-a).dot(hinten)
    return math.hypot(max(0,-u,u-breite),max(0,-v,v-laenge))

# Krumme Jungbirken und unregelmäßige Fichten aus dem regionalen Baumkatalog.
# Der GLB speichert die Laubmaske in COLOR_0.a und die Triebtafel in TEXCOORD_0.
def regionalbaum(art, variante):
    vorher = set(bpy.data.objects)
    wurzel = Path(hf.REPO) / 'public'
    pfad = wurzel/'props'/f'baum-{art}-{variante}-nah.glb'
    bpy.ops.import_scene.gltf(filepath=str(pfad))
    neu = [o for o in bpy.data.objects if o not in vorher]
    o = next(o for o in neu if o.type == 'MESH')
    me = o.data
    me.transform(o.matrix_world)
    me['hoehe'] = max(v.co.z for v in me.vertices) - min(v.co.z for v in me.vertices)
    rinde = hf.mat_einfach('Birkenborke' if art=='moorbirke' else 'Fichtenborke',
                           (.47,.43,.37) if art=='moorbirke' else (.10,.067,.041))
    trieb = hf.mat_einfach('Moorwaldtriebe',(.14,.20,.07))
    nt = trieb.node_tree
    tex = nt.nodes.new('ShaderNodeTexImage')
    atlas = 'laub-bueschel.webp' if art == 'moorbirke' else 'wald-fichtentrieb.webp'
    tex.image = hf.bild(str(wurzel/'material'/atlas), True)
    bs = nt.nodes.get('Principled BSDF')
    nt.links.new(tex.outputs['Color'],bs.inputs['Base Color'])
    nt.links.new(tex.outputs['Alpha'],bs.inputs['Alpha'])
    me.materials.clear()
    me.materials.append(rinde)
    me.materials.append(trieb)
    attr=me.color_attributes[0]
    for f in me.polygons:
        index=f.vertices[0] if attr.domain=='POINT' else f.loop_start
        f.material_index=int(attr.data[index].color[3]>.5)
    for o in neu: bpy.data.objects.remove(o,do_unlink=True)
    return me


# Poly-Haven-Pflanzenscans werden instanziert. Die Lichtung umfasst Haus,
# Zugang und Grasweg; dichtes Gehölz schließt erst dahinter an.
gras=hf.scan_modelle('grass_medium_01')+hf.scan_modelle('grass_medium_02')
farn=hf.scan_modelle('fern_02')
unterholz=hf.scan_modelle('shrub_02')
gebuesch=hf.scan_modelle('fir_sapling')
laub=[regionalbaum('moorbirke',0)]
fichten=[regionalbaum('fichte',v) for v in (0,2)]
auge=Vector(daten['kameras'][0]['ort'][:2]); blick=Vector((0,0))-auge
def blickabstand(p):
    u=(p-auge).dot(blick)/blick.length_squared
    return (p-(auge+max(0,min(1,u))*blick)).length
for i in range(6400):
    x,y=rnd.uniform(-25,22),rnd.uniform(-24,22); p=Vector((x,y))
    if grundrissabstand(p)<.12: continue
    spur=wegabstand(p)
    if spur<.58 and rnd.random()<.97: continue
    nass=.5+.24*math.sin(.55*x+.26*y)+.21*math.cos(.33*y-.41*x)
    art=gras if rnd.random()<(.97 if spur<1.6 else .76) else farn
    h=(rnd.uniform(.13,.47) if art is gras else rnd.uniform(.21,.56))*(.67+.55*nass)
    if spur<.73: h*=.34
    hf.setze(rnd.choice(art),'Gras und Farn',(x,y,hoehe(x,y)-.025),hoehe=h,rnd=rnd,kipp=.12)
# Gebogene Seggen wachsen in zusammenhängenden Bändern entlang der Trittspur.
halme, halmflaechen, farbwahl = [], [], []
halmfarben=[hf.mat_einfach('Seggenblatt',c) for c in
            ((.095,.12,.038),(.18,.21,.066),(.23,.20,.087),(.12,.16,.053))]
for i in range(5500):
    x,y=rnd.uniform(-17,9),rnd.uniform(-8,18)
    p=Vector((x,y))
    if grundrissabstand(p)<.12: continue
    spur=wegabstand(p)
    band=.64+.18*math.sin(1.3*x+.67*y)+.11*math.cos(1.6*y)
    if spur<band or rnd.random()<.30+.24*math.sin(.53*x+.41*y): continue
    z=hoehe(x,y)-.018
    gross=rnd.uniform(.16,.43)*min(1,(spur-band)*2+.22)
    for j in range(16):
        w=rnd.uniform(.004,.012); phi=rnd.random()*math.tau
        dx,dy=math.cos(phi),math.sin(phi)
        sx,sy=x+dx*rnd.random()*.09,y+dy*rnd.random()*.09
        h=gross*rnd.uniform(.45,1.3); b=h*rnd.uniform(.26,.94); f=len(halme)
        halme.extend(((sx-dy*w,sy+dx*w,z),(sx+dy*w,sy-dx*w,z),
                      (sx+b*dx*.36+dy*w*.7,sy+b*dy*.36-dx*w*.7,z+h*.66),
                      (sx+b*dx*.36-dy*w*.7,sy+b*dy*.36+dx*w*.7,z+h*.66),
                      (sx+b*dx,sy+b*dy,z+h)))
        halmflaechen.extend(((f,f+1,f+2,f+3),(f+3,f+2,f+4)))
        farbwahl.extend([rnd.randrange(4)]*2)
seggen=objekt('Seggen und Altgras am Wegrand',halme,halmflaechen,halmfarben[0])
for m in halmfarben[1:]: seggen.data.materials.append(m)
seggen.data.polygons.foreach_set('material_index',farbwahl)
for i in range(650):
    x,y=rnd.uniform(-43,44),rnd.uniform(-57,33); p=Vector((x,y))
    ab=grundrissabstand(p)
    if ab<.18 or (wegabstand(p)<1.9 and (p-auge).length<35): continue
    if blickabstand(p)<2.1: continue
    h=rnd.uniform(.33,1.9)*min(1,.4+ab/6)
    hf.setze(rnd.choice(unterholz if rnd.random()<.62 else gebuesch),'Moorwaldrand',
             (x,y,hoehe(x,y)-.045),hoehe=h,rnd=rnd,kipp=.09)
for i in range(950):
    x,y=rnd.uniform(-74,85),rnd.uniform(-96,65); p=Vector((x,y))
    if grundrissabstand(p)<4.3 or blickabstand(p)<6 or wegabstand(p)<2.5: continue
    art=laub if rnd.random()<.66 else fichten
    h=rnd.uniform(7,15) if art is laub else rnd.uniform(5.5,16)
    hf.setze(rnd.choice(art),'Moorwald',(x,y,hoehe(x,y)-.12),hoehe=h,rnd=rnd,kipp=.065)

# Kühle diffuse Himmelshelligkeit, tiefes gerichtetes Sonnenlicht der Ortsakte.
welt=bpy.data.worlds.new('Bedeckter Waldhimmel')
szene.world=welt; welt.use_nodes=True
nt=welt.node_tree; bg=nt.nodes.get('Background')
env=nt.nodes.new('ShaderNodeTexEnvironment')
env.image=hf.bild(str(Path(hf.scan_ordner('evening_road_01_puresky'))/'evening_road_01_puresky_4k.hdr'))
nt.links.new(env.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=.48
bpy.ops.object.light_add(type='SUN')
sonne=bpy.context.object
az,el=[math.radians(daten['sonne'][k]) for k in ('azimut','hoehe')]
quelle=Vector((math.sin(az)*math.cos(el),math.cos(az)*math.cos(el),math.sin(el)))
sonne.rotation_euler=(-quelle).to_track_quat('-Z','Y').to_euler()
sonne.data.energy=2.3; sonne.data.angle=math.radians(7); sonne.data.color=(1,.87,.71)
szene.view_settings.view_transform='AgX'
szene.view_settings.exposure=.3
bpy.ops.object.camera_add()
szene.camera=bpy.context.object
sys.argv=['blender','--',str(akte),'giebel',str(ausgabe)]
ortkamera.main()
