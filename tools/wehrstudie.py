"""Schieberhaus: Blender-Materialstudie auf den amtlichen Dachpolygonen, freie Fassade.
    npx tsx tools/terrainexport.ts 1088 848 108 1 .cache/bilder/D503/wehrterrain
    blender -b -t 3 -P tools/wehrstudie.py -- .cache/bilder/D503/wehrterrain .cache/bilder/D503/wehr-zielbild.png
"""
import bpy
import json
import math
from pathlib import Path
import random
import sys
from mathutils import Vector

ordner, ziel = map(Path, sys.argv[sys.argv.index('--')+1:])
repo = Path(__file__).resolve().parents[1]
meta = json.loads((ordner/'terrain.json').read_text())
lage = json.loads((repo/'content/schieberhaus.json').read_text())
haus = json.loads((repo/'public/world/oental-lod2.json').read_text())[lage['gebaeudeIndex']]['koerper'][0]
s,w,n,o = json.loads((repo/'public/world/oental.json').read_text())['welt']['bbox']
rng = random.Random(lage['saat'])
bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name, dunkel, hell, korn):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bs = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexNoise')
    tex.inputs['Scale'].default_value=korn
    tex.inputs['Detail'].default_value=4
    koord=nt.nodes.new('ShaderNodeTexCoord')
    nt.links.new(koord.outputs['Object'],tex.inputs['Vector'])
    rampe=nt.nodes.new('ShaderNodeValToRGB')
    for e,p,c in zip(rampe.color_ramp.elements,[.28,.72],[dunkel,hell]):
        e.position=p
        e.color=(*c,1)
    nt.links.new(tex.outputs['Fac'],rampe.inputs['Fac'])
    nt.links.new(rampe.outputs['Color'],bs.inputs['Base Color'])
    bump=nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value=.17
    bump.inputs['Distance'].default_value=.045
    nt.links.new(tex.outputs['Fac'],bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
    return m
putz=material('Feuchter Kalkputz',(.16,.15,.112),(.48,.46,.37),3)
beton=material('Sockel und Sturz',(.12,.116,.096),(.26,.245,.20),6)
blech=material('Falzblech',(.115,.085,.074),(.27,.19,.15),6)
eisen=material('Stahl',(.045,.039,.031),(.13,.095,.059),8)
glas=material('Drahtglas',(.055,.072,.071),(.16,.21,.188),3)
tor=material('Verwitterter Schutzlack',(.085,.103,.074),(.19,.22,.158),8)
ermoos=material('Dammerde',(.075,.071,.037),(.22,.23,.144),2.4)
nass=material('Sickerfahnen',(.127,.128,.086),(.21,.211,.146),7)
gras=material('Ufersaum',(.086,.095,.047),(.24,.25,.112),4)
kies=material('Ausspülung',(.17,.15,.113),(.32,.29,.232),12)
# Gleiche freien Scanquellen wie beim Referenzhof, auf Meter im Objektraum projiziert.
scans=repo/'.cache/cc0/hausframe'
def scan(m,name,meter):
    gruppe=scans/name
    if not gruppe.exists():return
    nt=m.node_tree;bs=nt.nodes['Principled BSDF']
    coord=nt.nodes.new('ShaderNodeTexCoord')
    skala=nt.nodes.new('ShaderNodeVectorMath');skala.operation='SCALE'
    skala.inputs['Scale'].default_value=1/meter
    nt.links.new(coord.outputs['Object'],skala.inputs[0])
    for feld,eingang in [('diff','Base Color'),('rough','Roughness'),('disp',None)]:
        bild=next(gruppe.glob(f'*_{feld}_*.jpg'),None)
        if not bild:continue
        tex=nt.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(bild),check_existing=True)
        tex.projection='BOX';tex.projection_blend=.16;nt.links.new(skala.outputs[0],tex.inputs['Vector'])
        if feld!='diff':tex.image.colorspace_settings.name='Non-Color'
        if eingang:nt.links.new(tex.outputs['Color'],bs.inputs[eingang])
        else:
            rel=nt.nodes.new('ShaderNodeBump');rel.inputs['Distance'].default_value=.035
            rel.inputs['Strength'].default_value=.5;nt.links.new(tex.outputs['Color'],rel.inputs['Height'])
            nt.links.new(rel.outputs['Normal'],bs.inputs['Normal'])
scan(putz,'white_rough_plaster',1.0)
scan(ermoos,'forest_ground_04',2.4)
def mesh(name,v,f,m):
    geo=bpy.data.meshes.new(name);geo.from_pydata(v,[],f);geo.update()
    ob=bpy.data.objects.new(name,geo);bpy.context.collection.objects.link(ob);ob.data.materials.append(m)
    return ob
def polygon(name,ring,m):
    return mesh(name,ring,[tuple(range(len(ring)))],m)
def latlon(p):
    return Vector(((p[1]-(o+w)/2)*111320*math.cos(math.radians((s+n)/2))-meta['cx'],(p[0]-(s+n)/2)*111320+meta['cz'],0))
v=[];f=[]
for line in (ordner/'terrain.obj').read_text().splitlines():
    if line.startswith('v '):v.append(tuple(map(float,line.split()[1:4])))
    if line.startswith('f '):f.append(tuple(int(x)-1 for x in line.split()[1:]))
mesh('DGM Gelände',v,f,ermoos)
hoehen={(round(x),round(y)):z for x,y,z in v}
def boden(p):
    return hoehen[(round(p.x),round(p.y))]
ring=[latlon(p) for p in haus['grundriss']]
basis=min(boden(a.lerp(b,j/20)) for a,b in zip(ring,ring[1:]) for j in range(21))
def hebe(p,y):
    return p+Vector((0,0,y))
for r in haus['dachflaechen']:
    polygon('Amtliche Dachhaut',[hebe(latlon(p),p[2]+basis) for p in r[:-1]],blech)
for r in haus['wandabschluesse']:
    oben=[]
    for i,p in enumerate(r[:-1]):
        q=r[i+1];a=hebe(latlon(p),p[2]+basis);b=hebe(latlon(q),q[2]+basis)
        if p[2]>=haus['t']:oben.append(a)
        if (p[2]-haus['t'])*(q[2]-haus['t'])<0:oben.append(a.lerp(b,(haus['t']-p[2])/(q[2]-p[2])))
    if len(oben)>=3:polygon('Amtlicher Wandabschluss',oben,putz)
vorzeichen=1 if sum(a.x*b.y-b.x*a.y for a,b in zip(ring,ring[1:]))>0 else -1
def rohr(name,a,b,r,m):
    achse=b-a
    bpy.ops.mesh.primitive_cylinder_add(vertices=10,radius=r,depth=achse.length,location=(a+b)/2)
    ob=bpy.context.object;ob.name=name;ob.rotation_euler=achse.to_track_quat('Z','Y').to_euler();ob.data.materials.append(m)
for a,b in zip(ring,ring[1:]):
    l=(b-a).length
    t=(b-a).normalized()
    normal=Vector((t.y,-t.x,0))*vorzeichen
    def p(u,y,d=0): return hebe(a+t*u+normal*d,y)
    def koerper(name,u0,u1,y0,y1,d0,d1,m):
        v=[p(u,y,d) for d in (d0,d1) for y in (y0,y1) for u in (u0,u1)]
        return mesh(name,v,[(0,2,3,1),(4,5,7,6),(0,4,6,2),(1,3,7,5),(2,6,7,3),(0,1,5,4)],m)
    def feld(name,u0,u1,y0,y1,d,m):
        polygon(name,[p(u0,y0,d),p(u1,y0,d),p(u1,y1,d),p(u0,y1,d)],m)
    oben=basis+haus['t'];unten=basis-1
    # Der Regen greift von der Rinnenlücke und vom Boden an. Beide Masken brechen
    # im Kornmaßstab, behalten aber unabhängig von der Wandlänge dieselbe Schwerkraftrichtung.
    wand=putz.copy();nt=wand.node_tree;bs=nt.nodes['Principled BSDF']
    hell=bs.inputs['Base Color'].links[0].from_socket
    texko=nt.nodes.new('ShaderNodeTexCoord').outputs['Object']
    def zahl(op,wert,wert2):
        node=nt.nodes.new('ShaderNodeMath');node.operation=op
        for i,e in enumerate((wert,wert2)):
            if isinstance(e,(int,float)):node.inputs[i].default_value=e
            else:nt.links.new(e,node.inputs[i])
        return node.outputs[0]
    def skalar(achse):
        q=nt.nodes.new('ShaderNodeVectorMath');q.operation='DOT_PRODUCT';nt.links.new(texko,q.inputs[0])
        q.inputs[1].default_value=achse;return q.outputs['Value']
    u=zahl('SUBTRACT',skalar(t),a.dot(t))
    z=zahl('SUBTRACT',skalar((0,0,1)),basis)
    nassband=zahl('ABSOLUTE',zahl('SUBTRACT',u,l*lage['fassade']['ablaufanteil']),0)
    menge=zahl('MINIMUM',zahl('MAXIMUM',zahl('SUBTRACT',1.3,z),0),1)
    if normal.y<-.6 and l>12:
        menge=zahl('MAXIMUM',menge,zahl('SUBTRACT',1,zahl('MULTIPLY',nassband,.74)))
    wolken=nt.nodes.new('ShaderNodeTexNoise');wolken.inputs['Scale'].default_value=2.2
    vektor=nt.nodes.new('ShaderNodeVectorMath');vektor.operation='MULTIPLY';vektor.inputs[1].default_value=(1.7,1.7,.36)
    nt.links.new(texko,vektor.inputs[0]);nt.links.new(vektor.outputs[0],wolken.inputs[0])
    staerke=zahl('MULTIPLY',zahl('MAXIMUM',0,menge),zahl('MULTIPLY',1.8,wolken.outputs['Fac']))
    alter=nt.nodes.new('ShaderNodeTexImage');alter.projection='BOX';alter.projection_blend=.16
    quellen=list((scans/'worn_mossy_plasterwall').glob('*_diff_*.jpg'))
    if quellen:
        alter.image=bpy.data.images.load(str(quellen[0]),check_existing=True)
        nt.links.new(texko,alter.inputs[0]);mix=nt.nodes.new('ShaderNodeMixRGB');nt.links.new(staerke,mix.inputs[0])
        nt.links.new(hell,mix.inputs[1]);nt.links.new(alter.outputs[0],mix.inputs[2]);nt.links.new(mix.outputs[0],bs.inputs['Base Color'])
    feld('Putz',0,l,unten,oben,0,wand)
    vorne=normal.y<-.6 and l>12
    schlitze=[.17,.47,.76] if vorne else ([.22,.51,.78] if l>14 else [.52] if l>5 else [])
    for j,stelle in enumerate(schlitze):
        u=stelle*l;isttor=vorne and j==1
        y=boden(p(u,0))+.06 if isttor else max(basis+1.65,boden(p(u,0))+1.3)
        h=lage['fassade']['torhoehe'] if isttor else 1.34
        halb=lage['fassade']['torbreite']/2 if isttor else .92
        feld('Sturz und Rahmen',u-halb-.09,u+halb+.09,y-.08,y+h+.12,.025,beton)
        feld('Stahltor' if isttor else 'Glas',u-halb,u+halb,y,y+h,.04,tor if isttor else glas)
        for dx in ([0] if isttor else [-.46,0,.46]):
            feld('Profil',u+dx-.025,u+dx+.025,y,y+h,.06,eisen)
        if isttor:
            for seite in (-1,1):
                for hband in (.35,1.65,2.38):
                    mitte=u+seite*(halb-.32)
                    koerper('Aufgesetztes Band',mitte-.30,mitte+.30,y+hband,y+hband+.07,.045,.10,eisen)
                    koerper('Scharnierrolle',u+seite*(halb-.07)-.042,u+seite*(halb-.07)+.042,y+hband-.045,y+hband+.12,.06,.15,eisen)
                koerper('Bügelgriff',u+seite*.16-.035,u+seite*.16+.035,y+1.02,y+1.27,.07,.18,eisen)
                koerper('Stoßblech',u+seite*halb*.5-halb*.46,u+seite*halb*.5+halb*.46,y+.06,y+.28,.057,.073,beton)
            koerper('Tropfblech',u-halb-.13,u+halb+.13,y+h+.09,y+h+.145,.015,.21,eisen)
        else:
            feld('Querband',u-halb,u+halb,y+.58,y+.63,.07,eisen)
            koerper('Fensterbank',u-halb-.09,u+halb+.09,y-.075,y+.015,.015,.20,beton)
    for j in range(max(1,math.ceil(l))):
        u=j*l/math.ceil(l);e=(j+1)*l/math.ceil(l)
        if vorne and abs((u+e)/2-l*.47)<1.29:continue
        polygon('Feuchter Sockel',[p(u,boden(p(u,0))-.13,.022),p(e,boden(p(e,0))-.13,.022),
            p(e,boden(p(e,0))+.44+.09*math.sin(e),.022),p(u,boden(p(u,0))+.44+.09*math.sin(u),.022)],beton)
    if vorne:
        links=l*lage['fassade']['ablaufanteil'];trauf=basis+5.66
        rohr('Rinne',p(.05,trauf,.37),p(links+.10,trauf-.02,.37),.082,eisen)
        rohr('Rinne',p(links+.33,trauf,.37),p(l-.05,trauf+.13,.37),.082,eisen)
        rohr('Einlauf',p(links,trauf,.37),p(links,trauf-.37,.13),.071,eisen)
        rohr('Fallrohr',p(links,trauf-.37,.13),p(links,boden(p(links,0))+.64,.13),.071,eisen)
        for j in range(13):
            u=links+rng.uniform(-.24,.53)
            end=boden(p(u,0))+rng.uniform(.2,2.1)
            polygon('Wasserlauf',[p(u-.04,trauf,.032),p(u+.05,trauf,.032),p(u+.12,end+.28,.032),p(u+.09,end,.032)],nass)
        for j in range(55):
            d=rng.uniform(.18,1.8);u=links+rng.gauss(0,.22+d*.17);ort=p(u,0,d);ort.z=boden(ort)
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=rng.uniform(.035,.11),location=ort)
            bpy.context.object.scale.z=.55;bpy.context.object.data.materials.append(kies)
    # Ein zusammenhängender Ufersaum, lokal am Wartungstor ausgetreten.
    pflanzen=[];seiten=[]
    for j in range(round(l*95)):
        u=rng.uniform(0,l);d=rng.uniform(.04,2.5)
        if vorne and abs(u-l*.47)<1.4:continue
        ort=p(u,0,d);ort.z=boden(ort)
        for k in range(3):
            y=rng.uniform(.09,.52);x=rng.uniform(-.10,.1)
            nr=len(pflanzen);pflanzen.extend([ort+t*x,ort+t*(x+.022),hebe(ort+t*(x+.05)+normal*.035,y)]);seiten.append((nr,nr+1,nr+2))
    if pflanzen:mesh('Ufersaum',pflanzen,seiten,gras)
# Am Wehrufer stehen Gehölze. Dieselben Busch-Scans werden als Instanzen verteilt.
quelle=scans/'shrub_02/shrub_02_1k.gltf'
if quelle.exists():
    bpy.ops.import_scene.gltf(filepath=str(quelle));objekte=list(bpy.context.selected_objects)
    gruppe=bpy.data.collections.new('Ufergehölz')
    for ob in objekte:
        gruppe.objects.link(ob)
        for sammlung in list(ob.users_collection):
            if sammlung!=gruppe:sammlung.objects.unlink(ob)
    for i in range(75):
        x=rng.uniform(-30,40);y=rng.uniform(9,33)
        ort=Vector((x,y,0));ob=bpy.data.objects.new('Gehölz',None);bpy.context.collection.objects.link(ob)
        ob.instance_type='COLLECTION';ob.instance_collection=gruppe
        ob.location=(x,y,boden(ort));ob.scale=(rng.uniform(1.8,3.4),)*3;ob.rotation_euler.z=rng.uniform(0,6.28)
# Ein einzelnes verknüpftes Scan-Netz reicht für die Baumstaffelung im Hintergrund.
baum=scans/'island_tree_01/island_tree_01.blend'
if baum.exists():
    with bpy.data.libraries.load(str(baum)) as (von,nach):
        nach.meshes=sorted(von.meshes)[:1]
    baum_mesh=nach.meshes[0]
    for i in range(16):
        x=rng.uniform(-40,43);y=rng.uniform(18,48);ort=Vector((x,y,0))
        ob=bpy.data.objects.new('Uferbaum',baum_mesh);bpy.context.collection.objects.link(ob)
        ob.location=(x,y,boden(ort));breite=rng.uniform(5,9)
        ob.scale=(breite/max(.1,baum_mesh.get('ausd',8)),)*3;ob.rotation_euler.z=rng.uniform(0,6.28)
# Boden zwischen Bildvorderkante und Ufer bleibt bewachsen; lichte Schneise auf dem Wartungszugang.
a,b=ring[2],ring[3];t=(b-a).normalized();qu=Vector((t.y,-t.x,0))*vorzeichen
torort=a.lerp(b,.47);v,f=[],[]
for j in range(9000):
    x=rng.uniform(-26,20);y=rng.uniform(-24,12);ort=Vector((x,y,0));abstand=ort-torort
    if abs(abstand.dot(t))<2.05 and -.7<abstand.dot(qu)<5.3:continue
    ort.z=boden(ort)
    for k in range(3):
        d=Vector((rng.uniform(-.11,.11),rng.uniform(-.11,.11),0))
        h=rng.uniform(.16,.42);nr=len(v);v.extend([ort,ort+Vector((.027,0,0)),hebe(ort+d,h)]);f.append((nr,nr+1,nr+2))
mesh('Raue Uferwiese',v,f,gras)
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=12;sc.cycles.use_denoising=True
sc.world=bpy.data.worlds.new('Gebrochenes Tageslicht');sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.54,.62,.66,1)
sc.world.node_tree.nodes['Background'].inputs[1].default_value=.48
himmel=next((scans/'evening_road_01_puresky').glob('*.hdr'),None)
if himmel:
    tex=sc.world.node_tree.nodes.new('ShaderNodeTexEnvironment');tex.image=bpy.data.images.load(str(himmel))
    sc.world.node_tree.links.new(tex.outputs[0],sc.world.node_tree.nodes['Background'].inputs[0])
bpy.ops.object.light_add(type='SUN');licht=bpy.context.object;licht.rotation_euler=(.59,-.62,-.54)
licht.data.energy=2.3;licht.data.angle=.18
def kamera(x,y,z):return Vector((x-meta['cx'],meta['cz']-z,y-meta['h0']))
auge=kamera(1071,45.35,861);blick=kamera(1086.5,46,849.5)
bpy.ops.object.camera_add(location=auge);cam=bpy.context.object;cam.rotation_euler=(blick-auge).to_track_quat('-Z','Y').to_euler();cam.data.lens=36*(540/960)/(2*math.tan(math.radians(58)/2))
sc.camera=cam;sc.render.resolution_x=960;sc.render.resolution_y=540;sc.render.resolution_percentage=100
sc.render.filepath=str(ziel.resolve());bpy.ops.render.render(write_still=True)
