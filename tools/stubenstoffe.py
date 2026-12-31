"""D1762. Decken und Lappen der eingerichteten Räume, in Blender als Stoff fallen gelassen.

  blender --background --factory-startup --python tools/stubenstoffe.py -- <ziel> [name …]

Jedes Stück ist eine ebene Bahn mit ausgefranstem Rand, die unter Schwerkraft auf einfache Körper fällt oder an einem Haken hängt.
Fein gerechnet (rund 1,5 cm Masche), danach auf wenige tausend Dreiecke verringert; die Normalen der feinen Bahn bleiben an den Ecken.
Die Kartenlage läuft in Metern entlang der Fäden. Werkstoff 0 ist das Tuch, Werkstoff 1 sind aufgenähte Flicken 2,5 mm darüber.
Ausgabe: <ziel>/<name>.glb, im Spiel `public/stuben/tuch/`, Ursprung wie im Kommentar des Stücks, Maße in m, y nach oben.
"""
import math
import random
import sys

import bmesh
import bpy
from mathutils import Vector, noise

ziel, *wahl = sys.argv[sys.argv.index('--') + 1:]


def leere():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.fps = 25
    return s


def koerper(name, mitte, mass, dreh=(0, 0, 0), rund=.012):
    """Kasten als Unterlage; Blender-Achsen: x quer, y tief (zur Rückwand positiv), z hoch."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=mitte, rotation=dreh)
    o = bpy.context.object
    o.name = name
    o.scale = mass
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    r = o.modifiers.new('rund', 'BEVEL')
    r.width, r.segments = rund, 2
    k = o.modifiers.new('stoss', 'COLLISION')
    k.settings.thickness_outer = .004
    k.settings.cloth_friction = 12
    k.settings.damping = .4
    return o


def bahn(breit, lang, masche, form, saat):
    """Ebene Bahn, `form(u, v, x, y)` legt sie im Raum an. Randmaschen fehlen unregelmäßig: verschlissen, nicht zerrissen."""
    zufall = random.Random(saat)
    nx, ny = round(breit / masche), round(lang / masche)
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('faden')
    ecken = {}
    lage = {}
    for j in range(ny + 1):
        for i in range(nx + 1):
            x, y = (i / nx - .5) * breit, (j / ny - .5) * lang
            # Rand schwingt um bis zu 2,5 cm, kein Lineal.
            rand = .025 * noise.noise(Vector((x * 4 + saat, y * 4, 1)))
            q = Vector((x + rand * (2 * i / nx - 1) ** 9, y + rand * (2 * j / ny - 1) ** 9))
            ecken[i, j] = bm.verts.new(form(q.x, q.y))
            lage[ecken[i, j]] = (q.x + breit / 2, q.y + lang / 2)
    for j in range(ny):
        for i in range(nx):
            innen = min(i, j, nx - 1 - i, ny - 1 - j)
            if innen == 0 and noise.noise(Vector((i * .23 + saat, j * .23, 5))) > .12:
                continue
            f = bm.faces.new([ecken[i, j], ecken[i + 1, j], ecken[i + 1, j + 1], ecken[i, j + 1]])
            for l in f.loops:
                l[uv].uv = lage[l.vert]
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    netz = bpy.data.meshes.new('tuch')
    bm.to_mesh(netz)
    bm.free()
    o = bpy.data.objects.new('tuch', netz)
    bpy.context.collection.objects.link(o)
    return o


def falle(o, bilder, halt=None, masse=.25, steif=6., biegung=.6, wind=None):
    if halt:
        g = o.vertex_groups.new(name='halt')
        g.add([v.index for v in o.data.vertices if halt(v.co)], 1, 'REPLACE')
    c = o.modifiers.new('stoff', 'CLOTH')
    s = c.settings
    # Blender rechnet je Ecke; kleiner als .1 schwebt die Bahn im Luftwiderstand.
    s.quality, s.mass = 8, masse
    s.tension_stiffness = s.compression_stiffness = 18
    s.shear_stiffness = steif
    s.bending_stiffness = biegung
    s.tension_damping = s.compression_damping = 8
    s.bending_damping = .8
    s.air_damping = 1
    if halt:
        s.vertex_group_mass = 'halt'
    k = c.collision_settings
    k.collision_quality = 4
    k.distance_min = .004
    k.use_self_collision = True
    k.self_distance_min = .004
    k.self_friction = 8
    c.point_cache.frame_end = bilder
    sz = bpy.context.scene
    sz.frame_end = bilder
    for i in range(1, bilder + 1):
        sz.frame_set(i)
    d = bpy.context.evaluated_depsgraph_get()
    netz = bpy.data.meshes.new_from_object(o.evaluated_get(d))
    o.modifiers.clear()
    o.data = netz


def fertig(o, name, dreiecke, flicken, saat, fransen=()):
    zufall = random.Random(saat)
    g = o.modifiers.new('glatt', 'SMOOTH')
    g.factor, g.iterations = .4, 2
    bpy.context.view_layer.objects.active = o
    o.select_set(True)
    bpy.ops.object.modifier_apply(modifier='glatt')
    for p in o.data.polygons:
        p.use_smooth = True
    fein = o.copy()
    fein.data = o.data.copy()
    bpy.context.collection.objects.link(fein)
    ist = sum(len(p.vertices) - 2 for p in o.data.polygons)
    m = o.modifiers.new('weniger', 'DECIMATE')
    m.ratio = min(1, dreiecke / ist)
    bpy.ops.object.modifier_apply(modifier='weniger')
    n = o.modifiers.new('normalen', 'DATA_TRANSFER')
    n.object, n.use_loop_data = fein, True
    n.data_types_loops, n.loop_mapping = {'CUSTOM_NORMAL'}, 'POLYINTERP_NEAREST'
    bpy.ops.object.modifier_apply(modifier='normalen')
    for w in ('Tuch', 'Flicken'):
        o.data.materials.append(bpy.data.materials.new(w))
    bm = bmesh.new()
    bm.from_mesh(fein.data)
    uv = bm.loops.layers.uv.active
    neu = bmesh.new()
    nuv = neu.loops.layers.uv.new('faden')
    zahl = 0
    # Flicken aus der feinen Bahn, damit sie jeder Falte folgen.
    for (u, v, bu, bv) in flicken:
        karte = {}
        for f in bm.faces:
            m0 = sum((l[uv].uv for l in f.loops), Vector((0, 0))) / len(f.loops)
            if abs(m0.x - u) < bu / 2 and abs(m0.y - v) < bv / 2:
                vs = []
                for l in f.loops:
                    if l.vert not in karte:
                        karte[l.vert] = neu.verts.new(l.vert.co + l.vert.normal * .0025)
                    vs.append(karte[l.vert])
                q = neu.faces.new(vs)
                q.smooth, q.material_index = True, 1
                for a, l in zip(q.loops, f.loops):
                    a[nuv].uv = l[uv].uv + Vector((.37, .11))
                zahl += 2
        karte.clear()
    # Rückseite der Flicken braucht es nicht; Fransen: einzelne Kettfäden am freien Rand, je ein schmales Dreieck.
    rand = [e for e in bm.edges if e.is_boundary]
    zufall.shuffle(rand)
    for e in rand[:round(len(rand) * .75)]:
        a, b = e.verts
        f = e.link_faces[0]
        innen = f.calc_center_median()
        mitte = a.co.lerp(b.co, zufall.random())
        aus = (mitte - innen).normalized()
        lang = .008 + .022 * zufall.random() ** 2
        quer = (b.co - a.co).normalized() * .0014
        spitze = mitte + aus * lang + Vector((0, 0, -.35 * lang)) + quer * zufall.uniform(-3, 3)
        q = neu.faces.new([neu.verts.new(mitte - quer), neu.verts.new(mitte + quer), neu.verts.new(spitze)])
        q.smooth = True
        for l in q.loops:
            l[nuv].uv = f.loops[0][uv].uv
        zahl += 1
    zusatz = bpy.data.meshes.new('zusatz')
    neu.to_mesh(zusatz)
    z = bpy.data.objects.new('zusatz', zusatz)
    for w in o.data.materials:
        zusatz.materials.append(w)
    bpy.context.collection.objects.link(z)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    z.select_set(True)
    bpy.context.view_layer.objects.active = o
    # Beide Teile in einem Netz; die eigenen Normalen der Bahn bleiben erhalten.
    bpy.ops.object.join()
    o.name = o.data.name = 'tuch-' + name
    pfad = f'{ziel}/{name}.glb'
    bpy.ops.export_scene.gltf(filepath=pfad, use_selection=True, export_format='GLB', export_normals=True, export_texcoords=True, export_materials='EXPORT', export_yup=True)
    v = [tuple(o.matrix_world @ p.co) for p in o.data.vertices]
    print('TUCH', name, 'Dreiecke', sum(len(p.vertices) - 2 for p in o.data.polygons), 'x/y/z', [tuple(round(f(c[i] for c in v), 3) for f in (min, max)) for i in range(3)])


def fleck(o, punkt, breit, hoch):
    """Flicken an der Stelle der gefallenen Bahn, die `punkt` am nächsten liegt."""
    uv = o.data.uv_layers.active.data
    p = min(o.data.polygons, key=lambda p: (p.center - Vector(punkt)).length)
    u = sum((uv[i].uv for i in p.loop_indices), Vector((0, 0))) / len(p.loop_indices)
    return (u.x, u.y, breit, hoch)


def schlitten():
    """Raue Decke über Eck auf dem Schlitten aus `stubenmodelle.py`. Ursprung: Mitte des Kastens am Boden; ein Zipfel hängt über die rechte Bordwand."""
    leere()
    koerper('bord', (.29, -.195, .27), (.05, .75, .54))
    koerper('bordtief', (.29, .3, .1), (.05, .6, .19))
    koerper('bord2', (-.29, 0, .41), (.05, 1.16, .80))
    koerper('kopf', (0, .557, .36), (.56, .05, .68))
    koerper('stirn', (0, -.575, .3), (.56, .05, .56))
    koerper('boden', (0, 0, .1), (.56, 1.1, .05))
    for x in (-.284, .284):
        koerper('saeule', (x, -.61, .39), (.09, .12, .78))
        koerper('horn', (x, .61, .4), (.09, .15, .8))
    koerper('sack', (-.10, -.04, .50), (.32, .58, .78), (.05, .10, .15), .13)
    koerper('sack2', (.12, .08, .40), (.27, .50, .48), (-.05, .25, -.2), .10)
    koerper('rest', (.06, -.33, .42), (.10, .115, .44), (.42, .18, 0))
    koerper('grund', (0, 0, -.05), (3, 3, .1))
    w = .72

    def form(x, y):
        # Über Eck geworfen und schon gestaucht, damit Falten entstehen.
        a, b = x * math.cos(w) - y * math.sin(w), x * math.sin(w) + y * math.cos(w)
        return (-.045 + a * .79, -.04 + b * .75, 1.02 - .30 * max(0, abs(a) - .3) + .05 * math.sin(7 * a + 3 * b) + .05 * math.sin(9 * b - 4 * a) + .03 * noise.noise(Vector((a * 9, b * 9, 2))))
    o = bahn(1.24, 1.24, .0145, form, 11)
    falle(o, 60, biegung=.14)
    fertig(o, 'schlitten', 4600, [fleck(o, (.20, -.02, .70), .14, .13), fleck(o, (.31, .14, .50), .12, .17)], 11)


def lappen():
    """Quadratisches grobes Tuch, an einer Ecke über den Haken gehängt: Falten laufen vom Haken weg und werden nach unten weiter. Ursprung: Haken."""
    leere()
    seite = 1.12

    def form(x, y):
        a, b = seite / 2 - x, seite / 2 - y
        r, w = math.hypot(a, b), (math.atan2(b, a) - math.pi / 4) / (math.pi / 4)
        breit = r * (.215 * w + .05) + .012 * math.sin(3 * w + 4 * r)
        welle = 3.8 * math.pi * w + 1.1 * math.sin(2.2 * w) + .5 * math.sin(5 * r)
        tief = r * .078 * math.sin(welle) * (.75 + .4 * noise.noise(Vector((w * 2.3, r * 1.4, 3))))
        return (breit, tief, -math.sqrt(max(0, r * r - breit * breit)) * .985)
    o = bahn(seite, seite, .0135, form, 23)
    falle(o, 6, halt=lambda c: c.z > -.10, steif=20., biegung=40)
    fertig(o, 'lappen', 4200, [fleck(o, (.17, -.1, -.92), .14, .17)], 23)


STUECKE = {'schlitten': schlitten, 'lappen': lappen}
for n in wahl or STUECKE:
    STUECKE[n]()
