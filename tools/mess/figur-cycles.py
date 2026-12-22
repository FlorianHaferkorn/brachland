"""GLB in derselben Standpose und Kamera wie im BRACHLAND-Renderer vergleichen."""
import json
import math
from pathlib import Path
import sys
import bpy
from mathutils import Vector

def achse(position):
    x,y,z = position
    return Vector((x,-z,y))

def lichtfenster(baum, glas, breit):
    # Gleiche winkelabhängige Spiegelung wie in der Figurenstudie in Three.js.
    geo = baum.nodes.new('ShaderNodeNewGeometry')
    def vektor(operation, a, b):
        knoten = baum.nodes.new('ShaderNodeVectorMath')
        knoten.operation = operation
        baum.links.new(a, knoten.inputs[0])
        if isinstance(b, (tuple, Vector)):
            knoten.inputs[1].default_value = b
        else:
            baum.links.new(b, knoten.inputs[1])
        return knoten.outputs['Value' if operation == 'DOT_PRODUCT' else 'Vector']
    einfall = vektor('MULTIPLY', geo.outputs['Incoming'], (-1, -1, -1))
    spiegelung = vektor('REFLECT', einfall, geo.outputs['Normal'])
    if breit:
        # Gleiche breite Reflexionsfläche wie in der Engine, Z zeigt nach oben.
        skaliert = vektor('MULTIPLY', spiegelung, (.69, 1, 1.4))
        norm = baum.nodes.new('ShaderNodeVectorMath')
        norm.operation = 'NORMALIZE'
        baum.links.new(skaliert, norm.inputs[0])
        spiegelung = norm.outputs['Vector']
    winkel = vektor('DOT_PRODUCT', spiegelung, achse((-.02, .65, -1) if breit else (-.08, .54, -1)).normalized())
    saum = baum.nodes.new('ShaderNodeMapRange')
    saum.interpolation_type = 'SMOOTHSTEP'
    saum.inputs['From Min'].default_value = .899 if breit else .923
    saum.inputs['From Max'].default_value = .998
    saum.inputs['To Max'].default_value = .21 if breit else .248
    baum.links.new(winkel, saum.inputs['Value'])
    glas.inputs['Emission Color'].default_value = (1, .98, .93, 1)
    baum.links.new(saum.outputs['Result'], glas.inputs['Emission Strength'])

def buendelschatten(objekt):
    # Ein modelliertes Bündel steht für viele Haare mit Zwischenräumen.
    # Nur für Schattenstrahlen den freien Lichtweg anteilig berücksichtigen.
    mat = objekt.active_material.copy()
    objekt.active_material = mat
    baum = mat.node_tree
    ausgang = next(n for n in baum.nodes if n.type == 'OUTPUT_MATERIAL')
    oberflaeche = ausgang.inputs['Surface']
    pfad = baum.nodes.new('ShaderNodeLightPath')
    luecke = baum.nodes.new('ShaderNodeBsdfTransparent')
    luecke.inputs['Color'].default_value = (.935, .925, .913, 1)
    mischer = baum.nodes.new('ShaderNodeMixShader')
    baum.links.new(pfad.outputs['Is Shadow Ray'], mischer.inputs[0])
    baum.links.new(oberflaeche.links[0].from_socket, mischer.inputs[1])
    baum.links.new(luecke.outputs[0], mischer.inputs[2])
    baum.links.new(mischer.outputs[0], oberflaeche)

def rendern():
    glb,studio,ziel,anzahl,*namen = sys.argv[sys.argv.index('--')+1:]
    werte = json.loads(Path(studio).read_text())
    ordner = Path(ziel).resolve()
    ordner.mkdir(exist_ok=True, parents=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    film = werte.get('film')
    if film:
        bpy.context.scene.render.fps = film['fps']
    bpy.ops.import_scene.gltf(filepath=str(Path(glb).resolve()), import_shading='NORMALS')
    szene = bpy.context.scene
    for material in bpy.data.materials:
        if material.get('feuchtfilm'):
            # Transparenter Tränenfilm mit eigener spiegelnder Grenzfläche.
            baum = material.node_tree
            glas = next(n for n in baum.nodes if n.type == 'BSDF_PRINCIPLED')
            ausgabe = next(n for n in baum.nodes if n.type == 'OUTPUT_MATERIAL')
            glas.inputs['Alpha'].default_value = 1
            glas.inputs['Base Color'].default_value = (0,0,0,1)
            glas.inputs['IOR'].default_value = 1.376
            if material.get('lichtfenster'):
                # Die großflächige, gleichmäßige Studioaufhellung würde
                # die Iris selbst unter dem Oberlid grau überlagern.
                glas.inputs['Specular IOR Level'].default_value = .18
                lichtfenster(baum, glas, material.get('breit'))
            klar = baum.nodes.new('ShaderNodeBsdfTransparent')
            klar.inputs[0].default_value = (0.945,0.945,0.945,1)
            schicht = baum.nodes.new('ShaderNodeAddShader')
            baum.links.new(klar.outputs[0], schicht.inputs[0])
            baum.links.new(glas.outputs[0], schicht.inputs[1])
            baum.links.new(schicht.outputs[0], ausgabe.inputs['Surface'])
        if material.get('haarlicht'):
            haar = next(n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            haar.inputs['Sheen Weight'].default_value = .37
            haar.inputs['Sheen Roughness'].default_value = .54
            haar.inputs['Sheen Tint'].default_value = (.32, .21, .145, 1)
        if material.get('hautstreuung'):
            haut = next(n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            haut.inputs['Subsurface Weight'].default_value = 0.32
            haut.inputs['Subsurface Radius'].default_value = (1.0, 0.44, 0.23)
            haut.inputs['Subsurface Scale'].default_value = 0.003
            print('Hautstreuung aktiv', material.name)
    for o in szene.objects:
        if o.type == 'MESH' and o.active_material and (o.name == 'Deckhaar' or (o.active_material.get('haarlicht') and o.name != 'Haargrund')) and 'Seitenhaare' in szene.objects:
            buendelschatten(o)
        if o.type == 'MESH' and o.active_material and (o.active_material.get('feuchtfilm') or o.active_material.get('feinhaar')):
            o.visible_shadow = False
        if film:
            continue
        o.animation_data_clear()
        if o.type == 'ARMATURE':
            o.data.pose_position = 'REST'
        if o.type == 'MESH' and o.data.shape_keys:
            o.data.shape_keys.animation_data_clear()
    szene.render.engine = 'CYCLES'
    szene.cycles.samples = int(anzahl)
    szene.cycles.device = 'CPU'
    szene.cycles.max_bounces = 5
    if film:
        szene.render.use_persistent_data = True
        szene.cycles.max_bounces = 2
        szene.cycles.use_adaptive_sampling = False
        if film.get('metal') and sys.platform == 'darwin':
            prefs = bpy.context.preferences.addons['cycles'].preferences
            prefs.compute_device_type = 'METAL'
            prefs.refresh_devices()
            if any(d.use and d.type == 'METAL' for d in prefs.devices):
                szene.cycles.device = 'GPU'
        formen = next(o.data.shape_keys for o in szene.objects if o.name.startswith('HeadMesh'))
        print('Aktive Spur',formen.animation_data.action.name,flush=True)
        if not formen.animation_data.action.name.startswith(film['clip']):
            raise ValueError('Falsche Mimikspur')
        szene.frame_start = 0
        szene.frame_end = film['bilder'] - 1
    szene.cycles.use_denoising = True
    szene.cycles.denoiser = 'OPENIMAGEDENOISE'
    szene.cycles.denoising_use_gpu = False
    szene.render.resolution_percentage = 100
    szene.render.film_transparent = True
    szene.render.image_settings.file_format = 'PNG'
    szene.render.image_settings.color_mode = 'RGBA'
    szene.view_settings.view_transform = 'AgX'
    szene.view_settings.look = 'AgX - Medium High Contrast'
    szene.view_settings.exposure = werte['belichtung']
    szene.world = bpy.data.worlds.new('Umlicht')
    szene.world.use_nodes = True
    szene.world.node_tree.nodes['Background'].inputs[0].default_value = (*werte['welt'],1)
    for position,staerke,farbe in werte['licht']:
        bpy.ops.object.light_add(type='SUN', location=achse(position))
        licht = bpy.context.object
        licht.rotation_euler = (-licht.location).to_track_quat('-Z','Y').to_euler()
        licht.data.energy = staerke
        licht.data.angle = math.radians(4)
        licht.data.color = farbe
    bpy.ops.object.camera_add()
    kamera = szene.camera = bpy.context.object
    kamera.data.sensor_fit = 'VERTICAL'
    kamera.data.sensor_height = 32
    kamera.data.clip_start = 0.01
    for name in namen or werte['ansichten']:
        mitte,richtung,hoehe,b,h = werte['ansichten'][name]
        kamera.location = achse(mitte)+achse(richtung)
        kamera.rotation_euler = (-achse(richtung)).to_track_quat('-Z','Y').to_euler()
        kamera.data.lens = 32*achse(richtung).length/hoehe
        szene.render.resolution_x = b
        szene.render.resolution_y = h
        if film and 'auswahl' not in film:
            szene.render.filepath = str(ordner/'Blender-####')
            szene.render.use_overwrite = False
            bpy.ops.render.render(animation=True)
        else:
            for i in film['auswahl'] if film else [0]:
                if film:
                    szene.frame_set(i)
                suffix = f'{i:04}' if film else name
                szene.render.filepath = str(ordner/('Blender-'+suffix+'.png'))
                bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    rendern()
