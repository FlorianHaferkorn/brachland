"""D1635. Blender -b --factory-startup -P tools/musterblick.py -- r3"""
from pathlib import Path
import json
import math
import sys
import bpy
from mathutils import Vector

ordner = Path('.cache/muster') / sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str((ordner / 'halle.glb').resolve()), merge_vertices=False)
szene = bpy.context.scene
szene.render.engine = 'CYCLES'
szene.cycles.device = 'CPU'
szene.cycles.samples = 4
szene.cycles.time_limit = 65
szene.cycles.use_denoising = True
szene.render.resolution_x = 900
szene.render.resolution_y = 600
szene.render.resolution_percentage = 100
szene.render.image_settings.file_format = 'PNG'
szene.view_settings.view_transform = 'AgX'
szene.view_settings.look = 'AgX - Medium High Contrast'
himmel = bpy.data.worlds.new('Spätsommer')
szene.world = himmel
himmel.use_nodes = True
knoten = himmel.node_tree.nodes
licht = knoten.get('Background')
licht.inputs[0].default_value = (.77, .83, 1, 1)
licht.inputs[1].default_value = .64
bpy.ops.object.light_add(type='SUN')
sonne = bpy.context.object
sonne.rotation_euler = Vector((.9, .18, -1)).to_track_quat('-Z','Y').to_euler()
sonne.data.energy = 3.2
sonne.data.angle = math.radians(4)
sonne.data.color = (1, .81, .58)
for x,y,z,staerke,r,g,b in json.loads((ordner/'licht.json').read_text()):
    bpy.ops.object.light_add(type='POINT',location=(x,-z,y))
    lampe = bpy.context.object
    lampe.data.energy = 4*math.pi*staerke
    lampe.data.color = (r,g,b)
    lampe.data.shadow_soft_size = .056
# Neutrale Schattenfläche nur im Prüfbild, ohne diese Geometrie im GLB.
daten = json.loads((ordner/'boden.json').read_text())
punkte = [(695+j*.125,680-i*.125,y) for i,reihe in enumerate(daten) for j,y in enumerate(reihe)]
n = len(daten)
felder = [(i,i+n,i+n+1,i+1) for i in range(n*(n-1)) if i%n<n-1]
netz = bpy.data.meshes.new('Bodenprobe')
netz.from_pydata(punkte,[],felder)
flaeche = bpy.data.objects.new('Bodenprobe',netz)
szene.collection.objects.link(flaeche)
grund = bpy.data.materials.new('Prüfboden')
grund.use_nodes=True
grund.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.083,.062,.032,1)
flaeche.data.materials.append(grund)
bpy.ops.object.camera_add()
kamera = bpy.context.object
szene.camera = kamera
kamera.data.sensor_fit = 'VERTICAL'
kamera.data.angle_y = math.radians(55)
for name,x,y,z,tx,ty,tz in [
    ('nah-tor',699.4,60.9,-662.3,703.2,60.4,-666.4),
    ('nah-fenster',698.4,60.9,-666,700.8,60.8,-668.55),
    ('nah-dach',697.7,63.4,-660.5,704.2,62.9,-667.5),
    ('holzstoss',692.9,60.68,-668.2,698.65,60.18,-670.39)]:
    kamera.location = (x,-z,y)
    kamera.rotation_euler = (Vector((tx,-tz,ty))-kamera.location).to_track_quat('-Z','Y').to_euler()
    szene.render.filepath=str((ordner/(name+'.png')).resolve())
    bpy.ops.render.render(write_still=True)
