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
from mathutils import Vector, geometry, noise
from mathutils.bvhtree import BVHTree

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


def bahn(breit, lang, masche, form, saat, heil=False):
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
            rand = (0 if heil else .025) * noise.noise(Vector((x * 4 + saat, y * 4, 1)))
            q = Vector((x + rand * (2 * i / nx - 1) ** 9, y + rand * (2 * j / ny - 1) ** 9))
            ecken[i, j] = bm.verts.new(form(q.x, q.y))
            lage[ecken[i, j]] = (q.x + breit / 2, q.y + lang / 2)
    for j in range(ny):
        for i in range(nx):
            innen = min(i, j, nx - 1 - i, ny - 1 - j)
            if not heil and innen == 0 and noise.noise(Vector((i * .23 + saat, j * .23, 5))) > .12:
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


def runzeln(o, hoehe, saat, weit=1., wolle=False):
    """Schiebt das gefallene Tuch entlang seiner Normalen zu Wülsten auf, nur nach außen. Verläuft zum Rand hin.
    `wolle`: Schwerer Stoff knickt nicht, seine Falten sind rund und breit. Sonst laufen die Wülste oben spitz zu."""
    netz = o.data
    uv = netz.uv_layers.active.data
    ort = {}
    for p in netz.polygons:
        for i in p.loop_indices:
            ort[netz.loops[i].vertex_index] = uv[i].uv
    u1, v1 = max(q.x for q in ort.values()), max(q.y for q in ort.values())
    normale = [v.normal.copy() for v in netz.vertices]

    def wulst(x, y, k, s):
        a = x + .08 * noise.noise(Vector((x * 4, y * 4, s)))
        b = y + .08 * noise.noise(Vector((x * 4, y * 4, s + 9)))
        n = noise.noise(Vector((a * k + saat, b * k * .55, s)))
        return math.exp(-(4.2 * n) ** 2) if wolle else max(0, 1 - 3.2 * abs(n)) ** 1.4
    for i, q in ort.items():
        x, y = q.x * weit, q.y * weit
        rand = min(1, min(q.x, q.y, u1 - q.x, v1 - q.y) / .10)
        h = .75 * wulst(x, y, 2.3, 1) + .5 * wulst(y + 3, x, 2.9, 2) + (0 if wolle else .10 * wulst(x, y, 7, 3))
        netz.vertices[i].co += normale[i] * hoehe * h * (.15 + .85 * rand)
    netz.update()


def fertig(o, name, dreiecke, flicken, saat, fransen=.75, glatt=2, faden=1, stiche=False, saum=()):
    zufall = random.Random(saat)
    g = o.modifiers.new('glatt', 'SMOOTH')
    g.factor, g.iterations = .4, glatt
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
    for w in ('Tuch', 'Flicken', 'Naht') if stiche else ('Tuch', 'Flicken'):
        o.data.materials.append(bpy.data.materials.new(w))
    bm = bmesh.new()
    bm.from_mesh(fein.data)
    uv = bm.loops.layers.uv.active
    neu = bmesh.new()
    nuv = neu.loops.layers.uv.new('faden')
    zahl = 0
    # Flicken aus der feinen Bahn, damit sie jeder Falte folgen.
    for (u, v, bu, bv, dreh) in flicken:
        if dreh:
            zahl += schraeg(bm, uv, neu, nuv, u, v, bu, bv, dreh)
            if stiche:
                zahl += naht(bm, uv, neu, nuv, u, v, bu, bv, dreh, zufall)
            continue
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
    for (u, v, laenge) in saum:
        zahl += naht(bm, uv, neu, nuv, u, v, laenge, 0, 0, zufall, steppen=True)
    # Rückseite der Flicken braucht es nicht; Fransen: einzelne Kettfäden am freien Rand, je ein schmales Dreieck.
    rand = [e for e in bm.edges if e.is_boundary]
    zufall.shuffle(rand)
    for e in rand[:round(len(rand) * fransen)]:
        a, b = e.verts
        f = e.link_faces[0]
        innen = f.calc_center_median()
        mitte = a.co.lerp(b.co, zufall.random())
        aus = (mitte - innen).normalized()
        lang = faden * (.008 + .022 * zufall.random() ** 2)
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


def fleck(o, punkt, breit, hoch, dreh=0, vorn=0):
    """Flicken an der Stelle der gefallenen Bahn, die `punkt` am nächsten liegt. `dreh` = Winkel gegen die Fäden; `vorn` zieht Stellen vor, die in den Raum zeigen."""
    uv = o.data.uv_layers.active.data
    p = min(o.data.polygons, key=lambda p: (p.center - Vector(punkt)).length + vorn * (1 - abs(p.normal.y)))
    u = sum((uv[i].uv for i in p.loop_indices), Vector((0, 0))) / len(p.loop_indices)
    return (u.x, u.y, breit, hoch, dreh)


def schraeg(bm, uv, neu, nuv, u, v, breit, hoch, dreh):
    """Flicken schräg zu den Fäden: eigenes Netz im Fadenmaß, jede Ecke auf die gefallene Bahn übertragen."""
    netz = bm.copy()
    bmesh.ops.triangulate(netz, faces=netz.faces)
    lage = netz.loops.layers.uv.active
    ort, orte, faden, ecken = [], [], [], []
    for f in netz.faces:
        ecken.append((len(ort), len(ort) + 1, len(ort) + 2))
        for l in f.loops:
            ort.append(Vector((*l[lage].uv, 0)))
            orte.append(l.vert.co.copy())
            faden.append(l.vert.normal.copy())
    baum = BVHTree.FromPolygons(ort, ecken)
    nx, ny = round(breit / .02), round(hoch / .02)
    c, s = math.cos(dreh), math.sin(dreh)
    punkte = {}
    for j in range(ny + 1):
        for i in range(nx + 1):
            a, b = (i / nx - .5) * breit, (j / ny - .5) * hoch
            q, _, k, _ = baum.find_nearest(Vector((u + a * c - b * s, v + a * s + b * c, 0)))
            e = ecken[k]
            p = geometry.barycentric_transform(q, *(ort[n] for n in e), *(orte[n] for n in e))
            punkte[i, j] = (neu.verts.new(p + sum((faden[n] for n in e), Vector()).normalized() * .004), Vector((a, b)))
    netz.free()
    for j in range(ny):
        for i in range(nx):
            vier = [punkte[i, j], punkte[i + 1, j], punkte[i + 1, j + 1], punkte[i, j + 1]]
            q = neu.faces.new([p[0] for p in vier])
            q.smooth, q.material_index = True, 1
            for l, p in zip(q.loops, vier):
                l[nuv].uv = p[1] + Vector((.37, .11))
    return 2 * nx * ny


def naht(bm, uv, neu, nuv, u, v, breit, hoch, dreh, zufall, steppen=False):
    """Werkstoff 2: grobe Überwendlichstiche um einen Flicken, heller Faden, je ein schmales Viereck quer über die Kante. Ungleich lang und schief, von Hand genäht.
    `steppen`: eine Reihe Vorstiche längs eines Saums, 2,2 cm auseinander."""
    netz = bm.copy()
    bmesh.ops.triangulate(netz, faces=netz.faces)
    lage = netz.loops.layers.uv.active
    ort, orte, faden, ecken = [], [], [], []
    for f in netz.faces:
        ecken.append((len(ort), len(ort) + 1, len(ort) + 2))
        for l in f.loops:
            ort.append(Vector((*l[lage].uv, 0)))
            orte.append(l.vert.co.copy())
            faden.append(l.vert.normal.copy())
    baum = BVHTree.FromPolygons(ort, ecken)
    c, s = math.cos(dreh), math.sin(dreh)

    def punkt(a, b):
        q, _, k, _ = baum.find_nearest(Vector((u + a * c - b * s, v + a * s + b * c, 0)))
        e = ecken[k]
        return geometry.barycentric_transform(q, *(ort[n] for n in e), *(orte[n] for n in e)) + sum((faden[n] for n in e), Vector()).normalized() * .0065
    zahl = 0
    for laenge, fest, laengs in ((breit, 0, 1),) if steppen else ((breit, hoch / 2, 1), (breit, -hoch / 2, 1), (hoch, breit / 2, 0), (hoch, -breit / 2, 0)):
        n = round(laenge / (.022 if steppen else .019))
        for i in range(n):
            t = ((i + .5) / n - .5) * laenge + zufall.uniform(-.003, .003)
            halb, schief, d = zufall.uniform(.0055, .0095), zufall.uniform(-.004, .004), .0013
            if steppen:
                halb, schief, d = .0015, zufall.uniform(-.0012, .0012), zufall.uniform(.0055, .0075)
            vier = [(t - d - schief, fest - halb), (t + d - schief, fest - halb), (t + d + schief, fest + halb), (t - d + schief, fest + halb)]
            q = neu.faces.new([neu.verts.new(punkt(*(p if laengs else p[::-1]))) for p in (vier if laengs else vier[::-1])])
            q.smooth, q.material_index = True, 2
            for l, p in zip(q.loops, vier):
                l[nuv].uv = Vector(p)
            zahl += 2
    netz.free()
    return zahl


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
    koerper('sack', (-.13, .02, .46), (.24, .40, .74), (.05, .16, .15), .07)
    koerper('sack2', (.10, .16, .36), (.20, .34, .44), (-.05, .25, -.2), .06)
    koerper('rest', (.06, -.33, .42), (.10, .115, .44), (.42, .18, 0))
    koerper('grund', (0, 0, -.05), (3, 3, .1))
    w = .72

    def form(x, y):
        # Über Eck geworfen und schon gestaucht, damit Falten entstehen.
        a, b = x * math.cos(w) - y * math.sin(w), x * math.sin(w) + y * math.cos(w)
        return (-.045 + a * .66, -.04 + b * .64, 1.04 - .24 * max(0, abs(a) - .3) + .085 * math.sin(8 * a + 3 * b) + .07 * math.sin(10 * b - 4 * a) + .03 * noise.noise(Vector((a * 9, b * 9, 2))))
    o = bahn(1.24, 1.24, .0145, form, 11)
    falle(o, 60, biegung=1.6, masse=.45)
    runzeln(o, .010, 11, wolle=True)
    fertig(o, 'schlitten', 4600, [fleck(o, (.20, -.02, .70), .14, .13), fleck(o, (.31, .14, .50), .12, .17)], 11, faden=2.2)


def lappen():
    """Quadratisches grobes Tuch, an einer Ecke über den Haken gehängt: Falten laufen vom Haken weg und werden nach unten weiter. Ursprung: Haken."""
    leere()
    seite = 1.02

    def form(x, y):
        a, b = seite / 2 - x, seite / 2 - y
        r, w = math.hypot(a, b), (math.atan2(b, a) - math.pi / 4) / (math.pi / 4)
        breit = r * (.215 * w + .05) + .012 * math.sin(3 * w + 4 * r)
        welle = 3.8 * math.pi * w + 1.1 * math.sin(2.2 * w) + .5 * math.sin(5 * r)
        tief = r * .078 * math.sin(welle) * (.75 + .4 * noise.noise(Vector((w * 2.3, r * 1.4, 3))))
        return (breit, tief, -math.sqrt(max(0, r * r - breit * breit)) * .985)
    o = bahn(seite, seite, .0135, form, 23)
    falle(o, 6, halt=lambda c: c.z > -.10, steif=20., biegung=40)
    fertig(o, 'lappen', 4200, [fleck(o, (.155, -.1, -.84), .14, .17)], 23)


# --- Saal auf der Terrasse. Bett wie `pritsche` in `stubenmodelle.py`: Kopf −x, Fuß +x, Ursprung Mitte am Boden -----------------------

def verbinde(teile):
    bpy.ops.object.select_all(action='DESELECT')
    for o in teile:
        o.select_set(True)
    bpy.context.view_layer.objects.active = teile[0]
    bpy.ops.object.join()
    return bpy.context.object


def bett(kissen=True):
    koerper('sack', (0, 0, .39), (1.76, .69, .165), rund=.04)
    for y in (-.352, .352):
        koerper('bord', (0, y, .305), (1.76, .034, .135))
    for x in (-.915, .915):
        for y in (-.345, .345):
            koerper('pfosten', (x, y, .26), (.074, .074, .52))
        koerper('brett', (x, 0, .345), (.03, .62, .15))
    if kissen:
        koerper('kissen', (-.64, 0, .52), (.36, .50, .13), rund=.05)
    koerper('grund', (0, 0, -.05), (4, 4, .1))


def decke_hang():
    """Schräg übers Bett geworfen, eine Ecke hängt vorn fast bis zum Boden."""
    leere()
    bett()
    w = -.42

    def form(x, y):
        a, b = x * math.cos(w) - y * math.sin(w), x * math.sin(w) + y * math.cos(w)
        falte = .075 * math.sin(7.5 * a + 3.2 * b + .6) + .05 * math.sin(4 * a - 7 * b) + .06 * noise.noise(Vector((a * 4, b * 4, 7)))
        return (.16 + a * .70, -.03 + b * .76, .77 + 1.3 * falte + .05 * abs(b))
    o = bahn(1.62, 1.32, .0175, form, 31, heil=True)
    falle(o, 60, biegung=6, masse=.5)
    runzeln(o, .022, 31, wolle=True)
    fertig(o, 'decke-hang', 4600, [fleck(o, (.40, -.40, .30), .17, .16, .72)], 31, glatt=5, faden=2)


def decke_wirr(name='decke-wirr', dreiecke=2800, saat=37, falten=1., fransen=.3):
    """Zurückgeschlagen und zerwühlt, bleibt auf dem Bett. Seitenwände halten sie beim Fallen.
    `falten` kleiner 1: weniger, breitere Falten. So bleibt die Decke auch mit wenigen Dreiecken weich, statt beim Verringern zu knicken (D1801)."""
    leere()
    bett(False)
    for s in (-1, 1):
        koerper('halt', (0, s * .435, .8), (2.2, .05, 1.2))
    koerper('halt', (.98, 0, .8), (.05, 1.2, 1.2))
    koerper('knie', (.05, .06, .50), (.34, .22, .13), (0, 0, .5), .06)

    def form(x, y):
        a, b = x * falten + (saat - 37) * .31, y * falten
        falte = .11 * math.sin(7.5 * a + 4 * b + 1.5 * math.sin(4 * b)) + .06 * math.sin(4 * a - 8 * b + 1) + .07 * noise.noise(Vector((a * 5, b * 5, 3)))
        return (.18 + x * .74 + .05 * math.sin(4 * y), y * .55 + .04 * math.sin(6 * x), .84 + .7 * falte)
    o = bahn(1.72, 1.36, .0185, form, saat, heil=True)
    falle(o, 60, biegung=6 / falten ** 2, masse=.5)
    runzeln(o, .07, saat, weit=falten, wolle=True)
    fertig(o, name, dreiecke, [], saat, fransen, round(10 / falten ** 2))


def gefaltet():
    """Decke in vier Lagen gelegt, der Umschlag rollt links vorn auf. Ursprung: Mitte der Unterseite."""
    leere()
    lang, lagen, dick = .66, 4, .036
    weg = []
    for k in range(lagen):
        for i in range(25):
            t = i / 24
            x = (t - .5) * (lang - .03 * k)
            weg.append((x if k % 2 == 0 else -x, dick * (k + .5)))
        if k < lagen - 1:
            r = dick / 2
            for i in range(1, 8):
                w = math.pi * i / 8
                e = (lang - .03 * k) / 2 * (1 if k % 2 == 0 else -1)
                weg.append((e + math.copysign(r * 1.5 * math.sin(w), e), dick * (k + .5) + r - r * math.cos(w)))
    strecke = [0]
    for a, b in zip(weg, weg[1:]):
        strecke.append(strecke[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    ganz = strecke[-1]

    def form(x, y):
        s = max(0, min(ganz, x + ganz / 2))
        i = max(0, min(len(weg) - 2, next((j for j, q in enumerate(strecke) if q >= s), 1) - 1))
        u = (s - strecke[i]) / max(1e-6, strecke[i + 1] - strecke[i])
        a, h = (weg[i][k] + (weg[i + 1][k] - weg[i][k]) * u for k in (0, 1))
        rand = (abs(y) / .23) ** 6
        h = h * (1 - .22 * rand) + .010 * (h / .14) * noise.noise(Vector((a * 6, y * 6, h * 9)))
        return (a + .012 * noise.noise(Vector((y * 5, h * 20, 1))), y + .012 * noise.noise(Vector((a * 5, h * 25, 5))), max(.012, h))
    o = bahn(ganz, .46, .0165, form, 41, True)
    # Lodenstärke: Die Lagen liegen satt aufeinander.
    m = o.modifiers.new('dick', 'SOLIDIFY')
    m.thickness, m.offset = .017, 0
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='dick')
    fertig(o, 'gefaltet', 2000, [], 41, 0)


def kissen(name='kissen', dreiecke=700):
    """Strohkissen, 52 × 38 cm, Mitte eingedrückt. Ursprung: Mitte der Unterseite."""
    leere()
    teile = []
    for oben in (1, -1):
        def form(x, y, oben=oben):
            a, b = x / .26, y / .19
            ecke = 1 - .10 * (abs(a) * abs(b)) ** 2
            zug = 1 - .055 * (1 - abs(b) ** 2) * abs(a) ** 8 - .055 * (1 - abs(a) ** 2) * abs(b) ** 8
            dick = max(0, (1 - abs(a) ** 3.2) * (1 - abs(b) ** 3.2)) ** .5
            falte = .012 * noise.noise(Vector((x * 11, y * 11, 3))) + .007 * math.sin(38 * (x + y) + 6 * noise.noise(Vector((x * 6, y * 6, 1)))) * (1 - dick * .7)
            h = (.078 * dick + falte * dick - .022 * math.exp(-((x + .02) ** 2 + y * y) / .008)) if oben > 0 else -.045 * dick
            return (x * zug * ecke, y * zug * ecke, .045 + h)
        o = bahn(.52, .38, .0125, form, 43, True)
        for q in o.data.polygons:
            if oben < 0:
                q.flip()
        teile.append(o)
    fertig(verbinde(teile), name, dreiecke, [], 43, 0)


def vorhang(name='vorhang', dreiecke=3000, faden=2.6, fransen=.75):
    """Halber Vorhang, zur Seite geschoben, unten ausgerissen. Ursprung: Mitte der Stange."""
    leere()
    lang = 1.40

    def form(x, y):
        u, v = x / 1.3, .5 - y / lang
        lage = u + .16 * noise.noise(Vector((u * 4, v * 1.6, 9))) + .02 * math.sin(5 * v + 9 * u)
        weit = .46 + .06 * v
        tief = (.024 + .022 * v) * (1 + .9 * noise.noise(Vector((u * 7, v * 1.5, 6)))) * math.sin(lage * 2 * math.pi * 5.2 + .8 * math.sin(3 * v)) + .010 * noise.noise(Vector((u * 9, v * 5, 2)))
        # Links hat der Stoff 20 cm verloren.
        kurz = 1 - .16 * max(0, min(1, (-.22 - u) / .05)) - .05 * max(0, min(1, (u - .38) / .04)) - .10 * abs(noise.noise(Vector((u * 13, 2, 5)))) - .05 * abs(noise.noise(Vector((u * 31, 7, 5))))
        return (lage * weit + .03 * v * v, -.035 + tief, -.012 - v * lang * kurz)
    o = bahn(1.3, lang, .0165, form, 47)
    fertig(o, name, dreiecke, [fleck(o, (.07, -.05, -.95), .13, .22, 0, .1)] if fransen > .5 else [], 47, fransen, faden=faden)


def mantel(name='mantel', dreiecke=2560):
    """Mantel, der an der Kapuze an einem Punkt hängt (1,30 m lang wie auf raum-saal-lang): Vom Haken laufen tiefe, ungleiche Röhrenfalten nach unten, keine
    Schulterlinie. Der rechte Ärmel hängt leer und geknickt vorn, mit umgeschlagener Manschette, der linke liegt an der Seite. So breit, wie er hängt:
    Im Saal hängen vier mit 17,5 cm Abstand. Wand bei y = +.055, Raum bei −y. Ursprung: Haken."""
    leere()
    lang = 1.28

    def weich(a, b, t):
        t = max(0, min(1, (t - a) / (b - a)))
        return t * t * (3 - 2 * t)

    def rausch(w, v, s):
        return noise.noise(Vector((1.3 * math.cos(w), 1.3 * math.sin(w), v + s)))

    def rohr(w, v, zahl, s):
        # Röhrenfalten: runde Rücken, scharfe Täler, ungleich breit. Sie laufen leicht schräg, weil der Haken nicht über der Mitte sitzt.
        return abs(math.sin(zahl / 2 * (w + .55 * rausch(w, .7 * v, s) + .22 * v) + s)) ** .75 - .62

    def rumpf(x, y):
        # Offene Vorderkante hinter dem rechten Ärmel, das linke Vorderteil liegt frei.
        w, v = -x / 1.5 * 2 * math.pi * 1.06 - .85, .5 - y / lang
        hub = weich(.05, .45, v) * (1 + 1.1 * rausch(w, .5, 21))
        # Das linke Vorderteil fällt als eine breite Bahn, tiefe Täler nur daneben. Dort sitzt der Flicken.
        bahnmitte = math.exp(-((math.remainder(w + 2.35, 2 * math.pi)) / .55) ** 4)
        r = (1 - bahnmitte) * .050 * hub * rohr(w, v, 9, 3) + .022 * bahnmitte * weich(.1, .5, v) + .010 * weich(.2, .6, v) * rohr(w, v, 21, 8)
        a = .020 + .104 * max(0, v) ** .8 + r
        b = .020 + .088 * max(0, v) ** .8 + r
        # Der Stoff setzt sich in Querknicken, wo er auf sich selbst lastet.
        stau = .012 * noise.noise(Vector((2 * math.sin(w), 2 * math.cos(w), v * 8))) * weich(.15, .4, v)
        return ((a + stau) * math.sin(w) + .012 * v, min(.050, .030 - .065 * max(0, v) ** .8 + (b + stau) * math.cos(w)), .01 - v * lang * (1 + .025 * math.sin(2 * w + 1) + .015 * math.sin(5 * w)))

    def aermel(seite, saat):
        # Weg der Mitte: aus der Kapuze schräg nach außen, am Ellenbogen geknickt, darunter lotrecht.
        weg = [(.030, -.045, -.16), (.074, -.100, -.44), (.112, -.146, -.68), (.118, -.138, -1.05)] if seite > 0 else [(-.030, .000, -.16), (-.078, .006, -.42), (-.104, .002, -.60), (-.090, .012, -.82)]

        def form(x, y):
            w, v = x / .44 * 2 * math.pi, .5 - y / .88
            q = max(0, min(2.999, v * 3))
            k = int(q)
            mitte = Vector(weg[k]).lerp(Vector(weg[k + 1]), q - k)
            # Leer fällt ein Ärmel zusammen: breit zur Seite, dünn nach vorn, zwei lange Falten.
            breit = (.026 + (.036 if seite > 0 else .020) * weich(0, .30, v) + .008 * v) * (1 + .30 * noise.noise(Vector((math.cos(w), 2, v * 4 + saat))))
            dick = .022 + .016 * weich(0, .3, v) + .026 * weich(.08, .35, v) * rohr(w, v, 7, saat)
            # Knick am Ellenbogen: Der Stoff staucht sich in drei Querwülsten.
            knick = math.exp(-((v - .56) / .13) ** 2)
            dick += .010 * knick * math.sin(38 * v + 2.2 * math.sin(w))
            breit -= .004 * knick * (1 + math.sin(38 * v + 1))
            # Umgeschlagene Manschette: eigener Rand, steht rundum ab.
            um = .024 * weich(.835, .852, v) - .006 * weich(.90, 1, v)
            return mitte + Vector(((breit + um) * math.cos(w), (dick + um) * math.sin(w) - .014 * math.cos(w) ** 2, .035 * math.cos(w) * seite * v + .008 * math.sin(3 * w + saat) * v))
        return bahn(.44, .88, .0165, form, saat, True)

    def kapuze(x, y):
        # Kapuze: Spitze am Haken, schmaler Kegel, zur linken Seite länger. Die Falten laufen in der Spitze zusammen.
        u, v = x / .86 * 2, max(0, .5 - y / .42)
        w = u * 2.9
        vorn = weich(-.7, .3, math.cos(w))
        r = (.3 + .7 * vorn) * (.040 * weich(.05, .5, v) * rohr(w, v, 7, 5) + .010 * v * rausch(w, v * 3, 9))
        # Saum umgeschlagen.
        r += .011 * weich(.88, .90, v)
        a = .018 + .090 * v ** .85 * (.74 + .26 * vorn) + r
        b = .020 + .106 * v ** .85 + r
        return (a * math.sin(w), min(.048, -.012 - .052 * v - b * math.cos(w)), .022 - v * (.27 + .15 * max(0, math.cos(w + .75)) ** 2 + .014 * math.sin(5 * w)))
    teile = [bahn(1.5, lang, .0185, rumpf, 53, True), aermel(-1, 54), aermel(1, 55), bahn(.86, .42, .0165, kapuze, 56, True)]
    for n, o in enumerate(teile):
        runzeln(o, .006, 53 + n, 1.6, wolle=True)
        # Eigener Ort im Fadenmaß je Teil, sonst sitzt der Flicken auf allen Teilen zugleich.
        for l in o.data.uv_layers.active.data:
            l.uv.x += 2 * n
    sitz = [fleck(teile[0], (-.095, -.13, -.80), .12, .16, .07, .1)] if dreiecke > 2000 else []
    o = verbinde(teile)
    # Vorstiche auf der Manschette des rechten Ärmels und am Saum der Kapuze, nur dort, wo man sie sieht. Bahn n liegt im Fadenmaß bei x + 2n, der Saum bei y = 0.
    saum = [(4 + .11, .100, .26), (6 + .50, .024, .44)] if dreiecke > 2000 else ()
    fertig(o, name, dreiecke, sitz, 53, .06, stiche=dreiecke > 2000, saum=saum)


def jacke():
    """D1801. Jacke, aufs Bett geworfen: Rumpf und Ärmel liegen flach aufeinander, der Kragen steht noch. Kragen bei −x. Ursprung: Unterseite, Mitte des Rumpfs."""
    leere()
    koerper('sack', (0, 0, -.05), (1.8, 1.4, .1), rund=.02)
    koerper('wulst', (.12, .10, .0), (.30, .16, .07), (0, 0, .7), .03)

    def rumpf(x, y):
        # Unten offen, an den Schultern schmaler; schon beim Werfen gestaucht.
        w, v = x / 1.12 * 2 * math.pi * 1.04, y / .70 + .5
        a = .235 + .045 * v + .012 * math.sin(9 * v)
        z = .085 + (.052 + .016 * math.sin(5 * w + 7 * v)) * math.sin(w) + .045 * math.sin(8.5 * v + 2.2 * math.cos(w)) + .03 * noise.noise(Vector((v * 5, math.cos(w) * 3, 4)))
        return ((v - .5) * .60, a * math.cos(w) + .05 * math.sin(3 * v), max(.012, z))

    def aermel(seite, saat):
        def form(x, y):
            w, v = x / .40 * 2 * math.pi, y / .60 + .5
            r = .064 - .014 * v
            knick = .022 * math.sin(16 * v + saat)
            weg = Vector((-.20 + (.50 if seite > 0 else .30) * v, seite * (.215 + (.15 if seite > 0 else .30) * v - (.10 * v * v if seite > 0 else .16 * v * v)), .10 + knick + .05 * (1 - v)))
            quer = Vector((-.5 if seite < 0 else -.2, 1, 0)).normalized()
            return weg + quer * (r * math.cos(w)) + Vector((0, 0, r * .75 * math.sin(w)))
        return bahn(.40, .60, .0175, form, saat, True)

    def kragen(x, y):
        w, v = x / .52 * 2 * 2.7, y / .13 + .5
        r = .075 + .055 * v
        return (-.285 - .02 * v + .55 * r * math.cos(w), r * 1.25 * math.sin(w), .10 + .035 * math.cos(w) + .05 * (1 - v))
    o = verbinde([bahn(1.12, .70, .0175, rumpf, 71, True), aermel(-1, 72), aermel(1, 73), bahn(.52, .13, .0165, kragen, 74, True)])
    falle(o, 40, biegung=4, masse=.5)
    runzeln(o, .008, 71, wolle=True)
    fertig(o, 'jacke', 1300, [], 71, .05, 16)


def laken():
    """D1801. Glattes Laken auf dem gemachten Bett, an den Seiten über den Strohsack geschlagen. Ursprung wie `bett`."""
    leere()
    bett(False)

    def form(x, y):
        return (x * .995, y * .985, .53 + .012 * math.sin(5 * x + 3 * y) + .010 * noise.noise(Vector((x * 4, y * 4, 2))) - .5 * max(0, abs(y) - .33))
    o = bahn(1.74, .86, .0185, form, 77, heil=True)
    falle(o, 50, biegung=1.2, masse=.4)
    fertig(o, 'laken', 520, [], 77, 0, 3)


def wischtuch():
    """D1782. Wischtuch, übereck auf dem Tresen zusammengeschoben; die vordere Ecke hängt als Zipfel über die Kante. Ursprung: Oberkante der Platte an der Vorderkante."""
    leere()
    koerper('platte', (0, .245, -.25), (1.4, .49, .5), rund=.006)
    haufen, welle, eng, weit = .06, .24, .54, .66
    # Kern unter dem Tuch: Was im Haufen an Lagen steckt, trägt die obere Lage.
    for x, y, r in ((.03, .19, haufen), (-.09, .22, haufen * .62), (.13, .17, haufen * .55)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, y, 0), segments=20, ring_count=12)
        k = bpy.context.object
        k.scale = (1.25, .9, 1)
        m = k.modifiers.new('stoss', 'COLLISION')
        m.settings.thickness_outer, m.settings.cloth_friction = .004, 6
    # Eine Hand schiebt von hinten, geht weg, das Tuch sackt.
    k = koerper('hand', (0, .56, .09), (1.2, .04, .2), rund=.01)
    k.modifiers['stoss'].settings.cloth_friction = 1
    for bild, ort in ((8, (0, .56, .09)), (44, (0, .32, .09)), (46, (0, .32, .09)), (54, (0, .56, .6))):
        k.location = ort
        k.keyframe_insert('location', frame=bild)

    def form(x, y):
        # In Falten vorgelegt, vorn enger als hinten. Höhe der Falten so, dass die Tuchlänge stimmt.
        c, d = math.cos(.55), math.sin(.55)
        a, t = x * c - y * d, x * d + y * c + .06
        f = max(0, min(1, (t - .03) / .22))
        f = f * f * (3 - 2 * f)
        e = eng + (weit - eng) * f
        w = 2 * math.pi * a / (welle * (1 + .35 * noise.noise(Vector((a * 5, .3, 3.1))))) + 2.4 * f * noise.noise(Vector((a * 4, t * 7, 2)))
        h = e * welle / math.pi * math.sqrt(1 / e - 1)
        return (a * e + .05 * (f - .3) + .10 * t * (1 - f), t, .012 + h * (1 + math.sin(w)) + min(1, max(0, (t - .05) / .08)) * (haufen + .02))
    o = bahn(.55, .55, .0115, form, 61, heil=True)
    falle(o, 78, halt=lambda c: .015 < c.y < .045 and abs(c.x) < .05, steif=8., biegung=.8, masse=.8)
    fertig(o, 'wischtuch', 3600, [], 61, .05, 8, .35)


STUECKE = {'wischtuch': wischtuch, 'schlitten': schlitten, 'lappen': lappen, 'decke-hang': decke_hang, 'decke-wirr': decke_wirr, 'gefaltet': gefaltet, 'kissen': kissen, 'vorhang': vorhang, 'mantel': mantel,
           # D1801: Der lange Saal zeigt zwanzig Betten. Was weiter hinten steht, kommt aus derselben Rechnung mit weniger Dreiecken.
           'jacke': jacke, 'laken': laken, 'decke-mittel': lambda: decke_wirr('decke-mittel', 760, 38, .75, .12), 'decke-fern': lambda: decke_wirr('decke-fern', 190, 39, .55, 0),
           'decke-fern-b': lambda: decke_wirr('decke-fern-b', 190, 41, .55, 0), 'kissen-fern': lambda: kissen('kissen-fern', 110), 'mantel-leicht': lambda: mantel('mantel-leicht', 1500),
           'vorhang-leicht': lambda: vorhang('vorhang-leicht', 520, 1.6, .15)}
for n in wahl or STUECKE:
    STUECKE[n]()
