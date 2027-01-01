"""D1762. Modelle für die eingerichteten Räume nach ihren Zielbildern: Remise (Feuerstelle, Fass, Schlitten), Saal (Bett, Stühle, Stiefel).

  blender --background --factory-startup --python tools/stubenmodelle.py -- <ziel> [name …]

Jedes Stück entsteht fein (Ausbrüche, Beulen, Fugen als Form), wird verringert, und Farbe, Relief und Rauheit der feinen Fassung
werden auf die leichte gebacken. Alles gerechnet, keine fremden Bilder. Blender-Achsen: x quer, y zur Rückwand, z hoch; Ursprung
Mitte am Boden. Ausgabe: <ziel>/<name>.glb, im Spiel `public/stuben/raum/`. Maße in m, am Zielbild gemessen (Augenhöhe 1,07 m).
"""
import math
import random
import sys

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector, noise

ziel, *wahl = sys.argv[sys.argv.index('--') + 1:]


def leere():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device, s.cycles.samples, s.cycles.use_denoising = 'CPU', 12, False
    return s


def rausch(p, stufen=4):
    return noise.fractal(p, 1, 2, stufen, noise_basis='PERLIN_ORIGINAL')


def netzteil(bm, name, stoff, ton):
    """Netz mit Ton je Ecke: r, g, b linear, a = Ruß."""
    m = bpy.data.meshes.new(name)
    bm.to_mesh(m)
    bm.free()
    for p in m.polygons:
        p.use_smooth = True
    farbe = m.color_attributes.new('ton', 'FLOAT_COLOR', 'POINT')
    for v in m.vertices:
        farbe.data[v.index].color = ton(v.co)
    m.materials.append(stoff)
    o = bpy.data.objects.new(name, m)
    bpy.context.collection.objects.link(o)
    return o


def stoff(name, bau):
    """Gebackener Werkstoff: `bau(knoten, faden, ton)` liefert Farbe, Rauheit und Reliefhöhe in m."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    ort = n.new('ShaderNodeTexCoord').outputs['Object']

    def wolke(gross, stufen=6, rau=.6, dehn=(1, 1, 1), art='FBM'):
        t, k = n.new('ShaderNodeTexNoise'), n.new('ShaderNodeMapping')
        k.inputs['Scale'].default_value = dehn
        t.inputs['Scale'].default_value, t.inputs['Detail'].default_value, t.inputs['Roughness'].default_value = gross, stufen, rau
        t.noise_type = art
        l.new(ort, k.inputs[0])
        l.new(k.outputs[0], t.inputs['Vector'])
        return t.outputs[0]

    def stufe(wert, von, bis, a=0., b=1.):
        r = n.new('ShaderNodeMapRange')
        r.interpolation_type = 'SMOOTHSTEP'
        l.new(wert, r.inputs[0])
        for i, x in enumerate((von, bis, a, b)):
            r.inputs[i + 1].default_value = x
        return r.outputs[0]

    def rechne(art, a, b):
        r = n.new('ShaderNodeMath')
        r.operation = art
        for i, x in enumerate((a, b)):
            if isinstance(x, (int, float)):
                r.inputs[i].default_value = x
            else:
                l.new(x, r.inputs[i])
        return r.outputs[0]

    def misch(d, a, b, art='MIX'):
        r = n.new('ShaderNodeMix')
        r.data_type, r.blend_type = 'RGBA', art
        for i, x in ((0, d), (6, a), (7, b)):
            if isinstance(x, (int, float)):
                r.inputs[i].default_value = x
            elif isinstance(x, tuple):
                r.inputs[i].default_value = (*x, 1)
            else:
                l.new(x, r.inputs[i])
        return r.outputs[2]

    a = n.new('ShaderNodeVertexColor')
    a.layer_name = 'ton'
    farbe, rauheit, hoehe = bau(dict(wolke=wolke, stufe=stufe, rechne=rechne, misch=misch), a.outputs[0], a.outputs[1])
    beule = n.new('ShaderNodeBump')
    beule.inputs['Distance'].default_value = 1
    l.new(hoehe, beule.inputs['Height'])
    # Kehlen und Fugen liegen im Schatten; die Laterne im Spiel wirft dort keinen feinen Schatten.
    ao = n.new('ShaderNodeAmbientOcclusion')
    ao.samples, ao.inputs['Distance'].default_value = 12, .05
    dunkel = misch(1., farbe, misch(stufe(ao.outputs['AO'], .15, .95), (.2, .17, .15), (1., 1., 1.)), 'MULTIPLY')
    p, e, aus = n.new('ShaderNodeBsdfPrincipled'), n.new('ShaderNodeEmission'), n.new('ShaderNodeOutputMaterial')
    l.new(dunkel, e.inputs[0])
    l.new(rauheit, p.inputs['Roughness'])
    l.new(beule.outputs[0], p.inputs['Normal'])
    m['farbe'], m['rest'], m['aus'] = e.name, p.name, aus.name
    return m


def backe(fein, name, dreiecke, seite, abstand, grob=None):
    """Feine Teile zusammenlegen, verringern, abwickeln und Farbe, Relief, Rauheit übertragen. `grob`: fertiges leichtes Netz statt der verringerten Fassung."""
    bpy.ops.object.select_all(action='DESELECT')
    for o in fein:
        o.select_set(True)
    bpy.context.view_layer.objects.active = fein[0]
    bpy.ops.object.join()
    f = bpy.context.object
    o = f.copy()
    o.data = f.data.copy()
    bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    if grob:
        o.data = grob
    else:
        m = o.modifiers.new('weniger', 'DECIMATE')
        m.ratio = min(1, dreiecke / sum(len(p.vertices) - 2 for p in o.data.polygons))
        bpy.ops.object.modifier_apply(modifier='weniger')
    # Was auf dem Boden steht, sieht man von unten nie.
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[q for q in bm.faces if q.calc_center_median().z < .004 and q.normal.z < -.8], context='FACES')
    bm.to_mesh(o.data)
    bm.free()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=.004, area_weight=.2)
    bpy.ops.object.mode_set(mode='OBJECT')
    o.data.materials.clear()
    w = bpy.data.materials.new(name)
    w.use_nodes = True
    n, l = w.node_tree.nodes, w.node_tree.links
    o.data.materials.append(w)
    for q in o.data.polygons:
        q.material_index = 0
    s = bpy.context.scene
    b = s.render.bake
    b.use_selected_to_active, b.cage_extrusion, b.max_ray_distance, b.margin = True, abstand, abstand * 2.5, 8
    f.select_set(True)
    karten = {}
    for art, gross in (('EMIT', seite), ('NORMAL', seite), ('ROUGHNESS', seite // 2)):
        for x in f.data.materials:
            k = x.node_tree
            k.links.new(k.nodes[x['farbe' if art == 'EMIT' else 'rest']].outputs[0], k.nodes[x['aus']].inputs[0])
        t = n.new('ShaderNodeTexImage')
        t.image = bpy.data.images.new(f'{name}-{art.lower()}', gross, gross, alpha=False)
        if art != 'EMIT':
            t.image.colorspace_settings.name = 'Non-Color'
        n.active = t
        s.cycles.samples = 24 if art == 'EMIT' else 6
        bpy.ops.object.bake(type=art, normal_space='TANGENT') if art == 'NORMAL' else bpy.ops.object.bake(type=art)
        t.image.pack()
        karten[art] = t
    p = n['Principled BSDF']
    p.inputs['Metallic'].default_value = 0
    l.new(karten['EMIT'].outputs[0], p.inputs['Base Color'])
    l.new(karten['ROUGHNESS'].outputs[0], p.inputs['Roughness'])
    r = n.new('ShaderNodeNormalMap')
    l.new(karten['NORMAL'].outputs[0], r.inputs['Color'])
    l.new(r.outputs[0], p.inputs['Normal'])
    f.select_set(False)
    for a in list(o.data.color_attributes):
        o.data.color_attributes.remove(a)
    o.name = o.data.name = name
    bpy.ops.export_scene.gltf(filepath=f'{ziel}/{name}.glb', use_selection=True, export_format='GLB', export_yup=True, export_image_format='WEBP', export_image_quality=82)
    print('STUECK', name, 'Dreiecke', sum(len(q.vertices) - 2 for q in o.data.polygons), 'Maße', [round(x, 3) for x in o.dimensions])


# --- Feuerstelle -----------------------------------------------------------------------------------------------------------

def russ(p):
    """Von der Glut her: innen und unter dem Rost schwarz, an den Köpfen ausgezogen."""
    innen = max(abs(p.x) / .29, abs(p.y - .03) / .25)
    return max(0, min(1, (1.16 - innen) * 2.6 + .9 * rausch(p * 9) - .1)) * (.55 + .45 * min(1, p.z / .2))


def quader(mitte, mass, dreh, saat, masche=.0065, bruch=1., rund=.012):
    """Handstrichziegel: weich gerundet, Kanten ausgebrochen, Flächen verzogen."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    # Gleichmäßiges Gitter je Seite.
    zahl = [max(2, round(x / masche)) for x in mass]
    bm.free()
    bm = bmesh.new()
    ecken = {}

    def ecke(i, j, k):
        if (i, j, k) not in ecken:
            ecken[i, j, k] = bm.verts.new([(c / z - .5) * x for c, z, x in zip((i, j, k), zahl, mass)])
        return ecken[i, j, k]
    for achse in range(3):
        a, b = [x for x in range(3) if x != achse]
        for seite in (0, zahl[achse]):
            for u in range(zahl[a]):
                for v in range(zahl[b]):
                    q = []
                    for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        c = [0, 0, 0]
                        c[achse], c[a], c[b] = seite, u + du, v + dv
                        q.append(ecke(*c))
                    bm.faces.new(q)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    halb = Vector(mass) / 2
    versatz = Vector((saat * 3.1, saat * 1.7, saat * .9))
    for v in bm.verts:
        p = v.co.copy()
        kern = Vector([max(-h + rund, min(h - rund, c)) for c, h in zip(p, halb)])
        weg = p - kern
        if weg.length > 1e-6:
            p = kern + weg.normalized() * rund
        aus = weg.normalized() if weg.length > 1e-6 else Vector((0, 0, 1))
        q = p + versatz
        # Wie viele Seiten liegen hier nah: 2 = Kante, 3 = Ecke.
        rand = sum(max(0, 1 - (h - abs(c)) / .034) for c, h in zip(p, halb))
        ab = max(0, rausch(q * 21, 3) - .06) * max(0, rand - .8) ** 1.4 * .036 * bruch
        ab += max(0, noise.noise(q * 13) - .3) * max(0, rand - 1.0) * .05 * bruch
        p -= p.normalized() * min(ab, .022)
        p += aus * (.0035 * rausch(q * 11, 3) + .0016 * rausch(q * 55, 3))
        p += Vector((.006 * noise.noise(q * 5), .005 * noise.noise(q * 5 + Vector((9, 0, 0))), .004 * noise.noise(q * 5 + Vector((0, 9, 0)))))
        v.co = p
    bm.transform(Matrix.Translation(mitte) @ Euler(dreh).to_matrix().to_4x4())
    return bm


def feuerstelle():
    leere()

    def ziegelbild(k, ton, _):
        n, st, r, mi = k['wolke'], k['stufe'], k['rechne'], k['misch']
        grob, fein, poren = n(14), n(60, 8, .7), n(230, 3)
        f = mi(1., ton, mi(st(fein, .3, .72), (.55, .5, .47), (1.45, 1.35, 1.25)), 'MULTIPLY')
        # Alter Kalkmörtel und Ausblühung in Schollen, dunkle Brandstellen.
        kalk = r('MULTIPLY', st(r('ADD', r('MULTIPLY', grob, .7), r('MULTIPLY', fein, .3)), .53, .59), st(n(5.3, 2), .38, .52))
        f = mi(r('MULTIPLY', kalk, .85), f, (.46, .40, .32))
        f = mi(r('MULTIPLY', st(n(9, 5, .7), .56, .7), .7), f, (.035, .026, .022))
        f = mi(r('MULTIPLY', st(poren, .6, .68), .7), f, (.03, .02, .016))
        h = r('ADD', r('MULTIPLY', fein, .0065), r('ADD', r('MULTIPLY', poren, .0014), r('MULTIPLY', kalk, .0022)))
        return f, st(fein, .2, .8, .8, 1.), h

    def moertelbild(k, ton, _):
        n, st, r, mi = k['wolke'], k['stufe'], k['rechne'], k['misch']
        korn, grob = n(150, 6, .75), n(24, 5)
        f = mi(1., ton, mi(st(korn, .32, .7), (.45, .43, .4), (1.4, 1.35, 1.3)), 'MULTIPLY')
        f = mi(r('MULTIPLY', st(grob, .5, .68), .6), f, (.05, .038, .03))
        return f, st(korn, .2, .8, .9, 1.), r('ADD', r('MULTIPLY', korn, .006), r('MULTIPLY', grob, .008))

    def rostbild(k, ton, _):
        n, st, r, mi = k['wolke'], k['stufe'], k['rechne'], k['misch']
        a, b = n(70, 7, .7), n(240, 4)
        f = mi(st(a, .38, .66), (.026, .017, .014), (.17, .062, .024))
        f = mi(r('MULTIPLY', st(b, .58, .7), .6), f, (.30, .125, .045))
        return f, st(a, .3, .7, .6, .95), r('ADD', r('MULTIPLY', a, .003), r('MULTIPLY', b, .0011))
    stein, fuge, eisen = stoff('Ziegel', ziegelbild), stoff('Moertel', moertelbild), stoff('Rost', rostbild)
    z = random.Random(1762)
    toene = [(.185, .092, .064), (.15, .078, .058), (.21, .122, .084), (.135, .088, .07), (.18, .128, .096), (.195, .095, .064)]
    teile = []

    def lege(x, y, lage, lang, tief, quer=False, ton=None, hoch=.08):
        t = Vector(ton or toene[z.randrange(6)]) * z.uniform(.75, 1.15)
        mitte = Vector((x + z.uniform(-.005, .005), y + z.uniform(-.006, .006), .036 + lage * .091))
        dreh = (z.uniform(-.025, .025), z.uniform(-.022, .022), z.uniform(-.05, .05) + (math.pi / 2 if quer else 0))
        bm = quader(mitte, (lang, tief, hoch), dreh, len(teile) + 1)

        def farbe(p):
            d = russ(p)
            return tuple(c * (1 - d) + s * d for c, s in zip(t, (.022, .018, .016))) + (1,)
        teile.append(netzteil(bm, 'ziegel', stein, farbe))
    # Vorn zwei Lagen: unten Läufer, halber Stein, Läufer; darüber zwei Läufer. Der helle Stein liegt rechts wie im Zielbild.
    for x, lang, ton in ((-.205, .195, toene[3]), (-.035, .125, toene[1]), (.16, .25, toene[1])):
        lege(x, -.25, 0, lang, .12, ton=ton)
    lege(-.125, -.25, 1, .252, .125, ton=(.20, .085, .056))
    lege(.148, -.252, 1, .262, .125, ton=(.28, .215, .165))
    # Seiten: drei Lagen, abwechselnd zwei Läufer und Läufer mit Binder.
    for s in (-1, 1):
        for lage in range(3):
            y = [(-.12, .235), (.125, .235)] if lage % 2 == 0 else [(-.175, .13), (.015, .235), (.19, .1)]
            for my, lang in y:
                lege(s * (.305 + (.008 if lage == 2 and my < 0 else 0)), my, lage, lang, .15 if lage == 2 else .135, True)
    # Rückwand.
    for lage in range(3):
        for x, lang in ([(-.255, .24), (0, .25), (.255, .24)] if lage % 2 == 0 else [(-.3, .15), (-.09, .25), (.175, .25)]):
            lege(x, .27, lage, lang, .12)

    def moertel(mitte, mass, saat, lagen):
        bm = quader(Vector(mitte), mass, (0, 0, 0), 40 + saat, .008, .5, .01)
        for v in bm.verts:
            q = v.co * 17 + Vector((saat, 0, 0))
            # Quillt stellenweise bis vor den Stein.
            aus = Vector((v.co.x - mitte[0], v.co.y - mitte[1], 0))
            if aus.length:
                v.co += aus.normalized() * (.010 * rausch(q, 4) + .001)

        def farbe(p):
            d = russ(p) * .9
            return tuple(c * (1 - d) + s * d for c, s in zip((.30, .26, .21), (.03, .025, .022))) + (1,)
        teile.append(netzteil(bm, 'fuge', fuge, farbe))
    moertel((-.005, -.25, .072), (.585, .106, .144), 1, 2)
    for s in (-1, 1):
        moertel((s * .305, .005, .118), (.121, .47, .236), 2 + s, 3)
    moertel((0, .27, .118), (.70, .106, .236), 5, 3)
    # Boden aus Asche, darauf erkaltete Holzkohle mit grauen Rändern, nach hinten angehäuft.
    def haufen(x, y):
        return .012 + .062 * max(0, 1 - (x / .27) ** 2) * max(0, min(1, (y + .2) / .2)) * (1 - .35 * max(0, y) / .2)
    bm = quader(Vector((0, .01, .008)), (.50, .44, .02), (0, 0, 0), 77, .012, 0, .005)
    for v in bm.verts:
        if v.co.z > .012:
            v.co.z += haufen(v.co.x, v.co.y) * .8 + .008 * rausch(v.co * 22, 3)
    teile.append(netzteil(bm, 'asche', fuge, lambda p: (*[c * (.45 + 1.1 * max(0, rausch(p * 16, 3) + .35)) for c in (.24, .215, .19)], 1)))

    def kohlebild(k, ton, _):
        n, st, r, mi = k['wolke'], k['stufe'], k['rechne'], k['misch']
        a, b = n(55, 6, .7), n(190, 5, .7)
        f = mi(st(b, .35, .7), (.012, .010, .0085), (.046, .038, .032))
        f = mi(st(r('ADD', r('MULTIPLY', a, .8), r('ADD', r('MULTIPLY', b, .3), ton)), .66, .8), f, mi(st(b, .3, .7), (.17, .15, .13), (.42, .375, .325)))
        return f, st(a, .3, .7, .7, .98), r('ADD', r('MULTIPLY', b, .0028), r('MULTIPLY', a, .003))
    kohle = stoff('Kohle', kohlebild)
    for i in range(92):
        x, y = z.uniform(-.215, .215), z.uniform(-.165, .185)
        gross = z.uniform(.009, .027) * (1.25 if i % 6 == 0 else 1)
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1)
        for v in bm.verts:
            # Kantig gebrochen: die Kugel auf wenige schräge Flächen gestutzt.
            r = min([1.] + [.62 / max(.05, v.co.dot(Vector((math.sin(j * 2.4 + i), math.cos(j * 2.4 + i), math.sin(j * 1.7 + i * .7))).normalized())) for j in range(9)])
            v.co = v.co * r * (1 + .10 * rausch(v.co * 2.2 + Vector((i, 0, 0)), 3))
        bm.transform(Matrix.Translation((x, y, .018 + haufen(x, y) + gross * .35)) @ Euler((z.uniform(-.6, .6), z.uniform(-.6, .6), z.uniform(0, 6.3))).to_matrix().to_4x4() @ Matrix.Diagonal((gross * z.uniform(1, 1.7), gross, gross * z.uniform(.6, .95), 1)))
        hell = z.uniform(-.04, .2)
        teile.append(netzteil(bm, 'kohle', kohle, lambda p, h=hell: (h, h, h, 1)))

    def stab(punkte, dick, saat):
        """Rundstahl mit Rostnarben und leichtem Verzug."""
        bm, ringe, n = bmesh.new(), [], 10
        wege = [Vector(p) for p in punkte]
        lang = sum((b - a).length for a, b in zip(wege, wege[1:]))
        schritte = max(2, round(lang / .009))
        for i in range(schritte + 1):
            t = i / schritte * (len(wege) - 1)
            k = min(len(wege) - 2, int(t))
            p = wege[k].lerp(wege[k + 1], t - k)
            r = (wege[k + 1] - wege[k]).normalized()
            a = r.cross(Vector((0, 0, 1)) if abs(r.z) < .9 else Vector((1, 0, 0))).normalized()
            b = r.cross(a)
            p = p + b * .0025 * noise.noise(Vector((t * 2, saat, 0))) + a * .002 * noise.noise(Vector((t * 2, saat, 5)))
            ringe.append([bm.verts.new(p + (a * math.cos(w) + b * math.sin(w)) * dick * (1 + .22 * rausch((p + a * math.cos(w) * dick) * 130, 2))) for w in [j / n * math.tau for j in range(n)]])
        for u, v in zip(ringe, ringe[1:]):
            for j in range(n):
                bm.faces.new((u[j], u[(j + 1) % n], v[(j + 1) % n], v[j]))
        bm.faces.new(ringe[0][::-1])
        bm.faces.new(ringe[-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        teile.append(netzteil(bm, 'stab', eisen, lambda p: (1, 1, 1, 1)))
    oben = .036 + 2 * .091 + .046
    vorn, hinten = -.205, .19
    stab([(-.305, vorn, oben - .004), (-.27, vorn, oben + .004), (.27, vorn, oben + .004)], .0085, 1)
    stab([(-.275, hinten, oben + .004), (.27, hinten, oben + .004)], .0085, 2)
    for s in (-1, 1):
        stab([(s * .262, vorn, oben + .004), (s * .262, hinten, oben + .004)], .0085, 3 + s)
    for i in range(11):
        x = -.219 + i * .0438
        stab([(x, vorn - .012, oben + .017), (x + z.uniform(-.004, .004), hinten + .012, oben + .017)], .0068, 6 + i)
    backe(teile, 'feuerstelle', 10400, 1024, .008)


# --- Spannringfass ---------------------------------------------------------------------------------------------------------

def fass():
    """Kunststofffass, 200 l, mit schwarzem Deckel und Spannring: 0,64 m breit, 0,89 m hoch, zwei umlaufende Sicken."""
    leere()

    def blau(k, ton, _):
        n, st, r, mi = k['wolke'], k['stufe'], k['rechne'], k['misch']
        # Ton je Ecke: r = Schmutz von unten und in den Kehlen, g = Griff und Scheuerstelle.
        trenn = None
        grob, fein, zug = n(6.5, 7, .68), n(42, 7, .72), n(9, 6, .65, (1, 1, .16))
        f = mi(st(grob, .32, .7), (.018, .070, .25), (.045, .12, .36))
        f = mi(r('MULTIPLY', st(fein, .45, .7), .35), f, (.12, .20, .40))
        schmutz = r('ADD', ton, r('ADD', r('MULTIPLY', grob, .72), r('ADD', r('MULTIPLY', zug, .5), r('MULTIPLY', fein, .4))))
        dreck = st(schmutz, .90, .97)
        f = mi(r('MULTIPLY', dreck, .88), f, mi(st(fein, .35, .68), (.15, .11, .08), (.34, .26, .185)))
        # Kratzer: schmale Streifen in zwei Richtungen, heller Kunststoff.
        ritz = r('MULTIPLY', st(n(30, 2, .5, (1.6, 1.6, .07)), .665, .69), st(n(7, 2), .5, .6))
        quer = r('MULTIPLY', st(n(26, 2, .5, (.12, .12, 2.6)), .67, .695), st(n(6, 2), .52, .6))
        f = mi(r('MULTIPLY', r('MAXIMUM', ritz, quer), .6), f, (.36, .37, .40))
        h = r('ADD', r('ADD', r('MULTIPLY', dreck, .0011), r('MULTIPLY', fein, .0022)), r('MULTIPLY', r('MAXIMUM', ritz, quer), -.0013))
        return f, r('MAXIMUM', st(dreck, 0, 1, .66, .97), st(fein, .3, .75, .6, .86)), h

    def deckel(k, ton, _):
        n, st, r, mi = k['wolke'], k['stufe'], k['rechne'], k['misch']
        fein, grob = n(48, 7, .72), n(9, 5)
        f = mi(st(fein, .4, .7), (.016, .014, .013), (.06, .048, .037))
        f = mi(r('MULTIPLY', st(r('ADD', grob, ton), .56, .74), .8), f, mi(st(fein, .35, .65), (.075, .04, .022), (.20, .115, .06)))
        return f, st(fein, .3, .7, .72, .95), r('MULTIPLY', fein, .0026)
    leib, dach = stoff('Kunststoff', blau), stoff('Deckel', deckel)

    def drehkoerper(profil, stoffart, saat, beule, ton, nr=220):
        """Profil (Halbmesser, Höhe), fein geteilt, mit Beulen; Achse am Boden geschlossen."""
        fein = []
        for (r0, z0), (r1, z1) in zip(profil, profil[1:]):
            k = max(1, round(math.hypot(r1 - r0, z1 - z0) / .008))
            fein += [(r0 + (r1 - r0) * i / k, z0 + (z1 - z0) * i / k) for i in range(k)]
        fein.append(profil[-1])
        bm, ringe = bmesh.new(), []
        for r, h in fein:
            ring = []
            for j in range(nr):
                w = j / nr * math.tau
                a = Vector((math.cos(w), math.sin(w), 0))
                q = a * .3 + Vector((0, 0, h))
                # Weiche Dellen, die nach innen gehen, dazu Unrundheit.
                d = beule * (1.2 * noise.noise(q * 3 + Vector((saat, 0, 0))) - 1.6 * max(0, noise.noise(q * 6.5 + Vector((0, saat, 0))) - .22)) + beule * .12 * rausch(q * 24, 3)
                ring.append(bm.verts.new(a * max(.001, r + d * min(1, r / .2)) + Vector((0, 0, h + (.004 * noise.noise(q * 5) if h > .02 else 0)))))
            ringe.append(ring)
        for u, v in zip(ringe, ringe[1:]):
            for j in range(nr):
                bm.faces.new((u[j], u[(j + 1) % nr], v[(j + 1) % nr], v[j]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return netzteil(bm, 'fass', stoffart, ton)
    hoehen = [(.235, 0), (.262, .006), (.278, .03), (.291, .09), (.304, .18), (.311, .238), (.3142, .246), (.3142, .262), (.312, .27),
              (.3165, .36), (.318, .44), (.316, .53), (.312, .582), (.3142, .59), (.3142, .606), (.310, .614), (.303, .69), (.290, .755), (.274, .795), (.262, .812), (.262, .835)]
    # Kurven zwischen den Stützen: Der Bauch ist rund, kein Vieleck.
    glatt = []
    for i in range(len(hoehen) - 1):
        a, b, c, d = hoehen[max(0, i - 1)], hoehen[i], hoehen[i + 1], hoehen[min(len(hoehen) - 1, i + 2)]
        for s in range(4):
            t = s / 4
            glatt.append(tuple(max(0, .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)) for k in (0, 1)))
    glatt.append(hoehen[-1])

    def dreck(p):
        unten = max(0, 1 - p.z / .34) ** 1.2 * .26
        kehle = .10 * max(max(0, 1 - abs(p.z - z) / .022) for z in (.236, .272, .58, .616))
        schulter = .16 * max(0, 1 - abs(p.z - .78) / .06)
        s = unten + kehle + schulter + .16 * rausch(p * 4, 3) - .02
        return (s, s, s, 1)
    teile = [drehkoerper(glatt, leib, 3, .0032, dreck)]
    teile.append(drehkoerper([(.268, .822), (.284, .823), (.288, .829), (.288, .841), (.282, .846), (.270, .847)], dach, 7, .0012, lambda p: (.16, .16, .16, 1)))
    teile.append(drehkoerper([(.262, .846), (.276, .847), (.279, .853), (.277, .878), (.272, .886), (.262, .887), (.256, .880), (.253, .866), (.20, .864), (.10, .867), (.002, .868)], dach, 9, .0014, lambda p: (.05, .05, .05, 1)))
    # Verschluss des Spannrings, vorn rechts.
    w = -1.05
    bm = quader(Vector((.293 * math.cos(w), .293 * math.sin(w), .834)), (.012, .085, .02), (0, 0, w), 5, .004, 0, .004)
    teile.append(netzteil(bm, 'hebel', dach, lambda p: (.2, .2, .2, 1)))
    backe(teile, 'fass', 5200, 1024, .007)


# --- Schlitten ohne Kufen ---------------------------------------------------------------------------------------------------

def schwung(punkte, x, dick, saat):
    """Geschwungenes Kantholz in der Ebene quer zu x: Stützen (y, z, Breite), dazwischen rund geführt, Kanten abgegriffen."""
    bm, ringe, wege = bmesh.new(), [], []
    for i in range(len(punkte) - 1):
        a, b, c, d = punkte[max(0, i - 1)], punkte[i], punkte[i + 1], punkte[min(len(punkte) - 1, i + 2)]
        for s in range(10):
            t = s / 10
            wege.append([.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3) for k in range(3)])
    wege.append(list(punkte[-1]))
    n = 28
    for i, (y, z, breit) in enumerate(wege):
        u, v = wege[max(0, i - 1)], wege[min(len(wege) - 1, i + 1)]
        r = Vector((0, v[0] - u[0], v[1] - u[1])).normalized()
        quer = Vector((0, -r.z, r.y))
        ring = []
        for j in range(n):
            w = j / n * math.tau
            # Rechteck mit runden Ecken; das letzte Stück läuft rund aus.
            ende = min(1, .55 + .45 * math.sqrt(min(1, (len(wege) - 1 - i) / 4)))
            c, e = math.copysign(abs(math.cos(w)) ** .42, math.cos(w)), math.copysign(abs(math.sin(w)) ** .42, math.sin(w))
            p = Vector((x + c * dick / 2 * ende, y, z)) + quer * (e * breit / 2 * ende)
            q = p * 9 + Vector((saat, 0, 0))
            p += (p - Vector((x, y, z))).normalized() * (.004 * rausch(q, 3) - .016 * max(0, rausch(q * 2.3, 2) - .28) * (abs(c * e) > .45))
            ring.append(bm.verts.new(p))
        ringe.append(ring)
    for u, v in zip(ringe, ringe[1:]):
        for j in range(n):
            bm.faces.new((u[j], u[(j + 1) % n], v[(j + 1) % n], v[j]))
    bm.faces.new(ringe[0][::-1])
    bm.faces.new(ringe[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def holzbild(dehn):
    def bild(k, ton, kante):
        n, st, r, mi = k['wolke'], k['stufe'], k['rechne'], k['misch']
        faser, zug, grob = n(210, 6, .75, dehn), n(75, 6, .7, dehn), n(9, 6, .7)
        f = mi(1., ton, mi(st(faser, .3, .72), (.62, .6, .58), (1.3, 1.27, 1.22)), 'MULTIPLY')
        f = mi(1., f, mi(st(zug, .3, .7), (.68, .65, .62), (1.2, 1.18, 1.15)), 'MULTIPLY')
        f = mi(1., f, mi(st(grob, .3, .7), (.62, .6, .58), (1.22, 1.2, 1.18)), 'MULTIPLY')
        riss = r('MULTIPLY', st(n(110, 4, .6, dehn), .62, .67), st(n(6, 2), .45, .55))
        f = mi(r('MULTIPLY', riss, .85), f, (.022, .015, .01))
        f = mi(r('MULTIPLY', st(n(5, 6, .7), .5, .68), .6), f, (.032, .023, .017))
        # Abgegriffene Kanten sind hell.
        f = mi(r('MULTIPLY', kante, st(r('ADD', grob, r('MULTIPLY', faser, .5)), .66, .9)), f, (.24, .175, .118))
        return f, st(faser, .2, .8, .78, .98), r('ADD', r('MULTIPLY', faser, .0035), r('ADD', r('MULTIPLY', zug, .004), r('MULTIPLY', riss, -.004)))
    return bild


def werkholz(saat, toene):
    """Brettmacher mit eigenem Zufall: `brett` legt ein Kantholz an, `teile` sammelt sie, `stoffe` sind Maserung längs x, y und z."""
    stoffe = dict(zip('xyz', (stoff(f'Maser{i}', holzbild(d)) for i, d in enumerate([(.05, 1, 1), (1, .05, 1), (1, 1, .05)]))))
    z, teile = random.Random(saat), []

    def brett(mitte, mass, achse, dreh=(0, 0, 0), ton=None, hell=1., bruch=.45, masche=.011):
        t = Vector(ton or toene[z.randrange(len(toene))]) * z.uniform(.86, 1.12) * hell
        lage = Matrix.Translation(Vector(mitte)) @ Euler([d + z.uniform(-.006, .006) for d in dreh]).to_matrix().to_4x4()
        bm = quader(Vector(), mass, (0, 0, 0), saat % 97 + len(teile), masche, bruch, min(.007, min(mass) * .3))
        bm.transform(lage)
        zurueck = lage.inverted()

        def farbe(p):
            q = zurueck @ p
            rand = sorted(max(0, 1 - (m / 2 - abs(c)) / .011) for c, m in zip(q, mass))
            return (*t, min(1, rand[1] * 1.3))
        teile.append(netzteil(bm, 'brett', stoffe[achse], farbe))

    def stab(von, bis, dick, achse='z', ton=None):
        """Runder, leicht krummer Stab, in der Mitte etwas dicker."""
        von, bis = Vector(von), Vector(bis)
        t, bm, n = Vector(ton or toene[z.randrange(len(toene))]) * z.uniform(.86, 1.12), bmesh.new(), 14
        weg = bis - von
        q = weg.to_track_quat('Z', 'Y')
        ringe = []
        for i in range(25):
            u = i / 24
            r = dick / 2 * (.86 + .2 * math.sin(math.pi * u)) + .0006 * noise.noise(Vector((u * 14, saat, len(teile))))
            m = von + weg * u + q @ Vector((.0025 * math.sin(3 * u + saat), .0025 * math.sin(4 * u + 2), 0))
            ringe.append([bm.verts.new(m + q @ Vector((r * math.cos(w), r * math.sin(w), 0))) for w in (j / n * math.tau for j in range(n))])
        for a, b in zip(ringe, ringe[1:]):
            for j in range(n):
                bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
        bm.faces.new(ringe[0][::-1])
        bm.faces.new(ringe[-1])
        teile.append(netzteil(bm, 'stab', stoffe[achse], lambda p: (*t, .25)))
    return brett, stab, teile


def schlitten():
    """Kasten eines Hörnerschlittens, 0,62 m breit und 1,22 m lang, auf Klötzen statt Kufen. Vorn (y −) die gerade Säule, hinten das
    ausschwingende Horn, davor die Bordwand ausgeschnitten; die linke Bordwand ist höher."""
    leere()

    def eisenbild(k, ton, _):
        n, st, r, mi = k['wolke'], k['stufe'], k['rechne'], k['misch']
        a, b = n(60, 7, .7), n(210, 4)
        f = mi(st(a, .36, .66), (.035, .02, .015), (.15, .055, .026))
        return f, st(a, .3, .7, .65, .95), r('ADD', r('MULTIPLY', a, .0022), r('MULTIPLY', b, .0008))
    laengs, hoch, quer = (stoff(f'Holz{i}', holzbild(d)) for i, d in enumerate([(1, .05, 1), (1, 1, .05), (.05, 1, 1)]))
    eisen = stoff('Eisen', eisenbild)
    z, teile = random.Random(1763), []
    toene = [(.120, .083, .055), (.092, .064, .043), (.135, .096, .065), (.105, .077, .054)]

    def brett(mitte, mass, art, dreh=(0, 0, 0), ton=None, hell=1.):
        t = Vector(ton or toene[z.randrange(4)]) * z.uniform(.86, 1.12) * hell
        lage = Matrix.Translation(Vector(mitte)) @ Euler([d + z.uniform(-.006, .006) for d in dreh]).to_matrix().to_4x4()
        bm = quader(Vector(), mass, (0, 0, 0), 100 + len(teile), .011, .45, min(.006, min(mass) * .3))
        bm.transform(lage)
        zurueck = lage.inverted()

        def farbe(p):
            q = zurueck @ p
            rand = sorted(max(0, 1 - (m / 2 - abs(c)) / .011) for c, m in zip(q, mass))
            return (*t, min(1, rand[1] * 1.3))
        teile.append(netzteil(bm, 'brett', art, farbe))

    def beschlag(mitte, mass, naegel=()):
        bm = quader(Vector(mitte), mass, (0, 0, 0), 300 + len(teile), .006, .15, .0015)
        teile.append(netzteil(bm, 'eisen', eisen, lambda p: (1, 1, 1, 1)))
        for p in naegel:
            bm = bmesh.new()
            bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=.0085)
            bm.transform(Matrix.Translation(p) @ Matrix.Diagonal((.7, 1, 1, 1)))
            teile.append(netzteil(bm, 'niet', eisen, lambda p: (1, 1, 1, 1)))
    # Rechte Bordwand: oben ein breites Brett bis zum Ausschnitt, darunter zwei schmale über die ganze Länge.
    brett((.29, -.195, .366), (.032, .73, .325), laengs, ton=toene[1])
    brett((.292, .0, .155), (.032, 1.14, .078), laengs, ton=toene[2])
    brett((.294, .0, .075), (.036, 1.2, .066), laengs, ton=toene[3])
    brett((.268, .152, .30), (.03, .045, .40), hoch, hell=.5)
    # Linke Bordwand höher, drei Bretter.
    for i in range(3):
        brett((-.29, 0, .165 + i * .255), (.03, 1.14, .247), laengs)
    # Kopfbretter: vorn zwei Riegel mit Lücke, hinten stehende Bretter.
    brett((-.02, -.575, .488), (.56, .032, .18), quer, ton=toene[3])
    brett((-.02, -.575, .155), (.56, .032, .085), quer, hell=.8)
    for i in range(4):
        brett((-.207 + i * .138, .555, .375 + z.uniform(-.008, .008)), (.132, .028, .64), hoch)
    for i in range(4):
        brett((-.207 + i * .138, 0, .112), (.13, 1.1, .022), laengs, hell=.55)
    for y in (-.505, -.06, .34):
        for s in (-1, 1):
            brett((s * .272, y, .021), (.085, .10, .042), quer, hell=.7)
    # Ein alter Balkenrest, der unter der Decke hervorsteht.
    brett((.06, -.33, .42), (.085, .10, .42), hoch, (.42, .18, 0), ton=(.15, .125, .098))
    for s in (-1, 1):
        for punkte, saat in (([(-.585, .0, .08), (-.612, .10, .10), (-.625, .32, .10), (-.615, .54, .095), (-.598, .70, .088), (-.582, .775, .07)], 1),
                             ([(.60, .0, .13), (.598, .14, .13), (.586, .30, .105), (.598, .48, .092), (.638, .65, .088), (.715, .78, .078), (.805, .84, .064), (.875, .82, .05)], 2),
                             ([(.36, .186, .02), (.46, .20, .045), (.525, .27, .055), (.548, .38, .045), (.552, .47, .02)], 3)):
            bm = schwung(punkte, s * .284, .078 if saat < 3 else .05, saat + 3 * s)
            t = Vector(toene[0 if saat < 3 else 2]) * z.uniform(.92, 1.1)

            def farbe(p, t=t, m=s * .284, d=.078 if saat < 3 else .05):
                return (*t, .75 * max(0, 1 - (d / 2 - abs(p.x - m)) / .012))
            teile.append(netzteil(bm, 'horn', hoch, farbe))
        # Eisenband um die vordere Säule und eine Schiene an ihrer Außenseite.
        beschlag((s * .284, -.672, .497), (.096, .006, .062), [Vector((s * .262, -.677, .497)), Vector((s * .306, -.677, .497))])
        beschlag((s * .327, -.62, .497), (.006, .112, .062), [Vector((s * .332, -.585, .497))])
        beschlag((s * .326, -.592, .24), (.005, .04, .45), [Vector((s * .33, -.592, h)) for h in (.06, .17, .30)])
    for y, u, o in ((-.50, .035, .125), (-.385, .055, .155), (.02, .018, .125), (.42, .015, .115)):
        beschlag((.3155, y, (u + o) / 2), (.006, .032, o - u), [Vector((.32, y, o - .02))])
    backe(teile, 'schlitten', 7500, 1024, .007)


# --- Saal auf der Terrasse, nach `docs/bilder/zielbild/raum-terrasse-saal.jpg` (Maße: `raumabgleich.ts terrasse-saal messen`) -----------

KIEFER = [(.150, .088, .046), (.125, .072, .038), (.170, .102, .055), (.138, .082, .045)]


def stoffbild(k, ton, _):
    """Leinen: Faden, Flecken, vergilbte Ränder."""
    n, st, r, mi = k['wolke'], k['stufe'], k['rechne'], k['misch']
    grob, fein = n(5, 6, .65), n(60, 5, .7)
    f = mi(1., ton, mi(st(grob, .3, .7), (.72, .66, .56), (1.12, 1.1, 1.06)), 'MULTIPLY')
    f = mi(1., f, mi(st(fein, .3, .7), (.88, .87, .85), (1.06, 1.06, 1.05)), 'MULTIPLY')
    f = mi(r('MULTIPLY', st(n(3, 5, .7), .56, .7), .5), f, (.16, .105, .055))
    faden = r('ADD', n(900, 2, .5, (1, .12, 1)), n(900, 2, .5, (.12, 1, 1)))
    return f, st(grob, .2, .8, .9, .98), r('ADD', r('MULTIPLY', faden, .0004), r('MULTIPLY', fein, .0012))


def pritsche(fern=False):
    """Bettgestell mit Strohsack, 1,90 × 0,76 m. Kopf bei −x, Fuß bei +x; Pfosten 50 cm. `fern`: dieselben Maße als einfache Kästen mit gebackenem Holz (D1801)."""
    leere()
    brett, _, teile = werkholz(1801, KIEFER)
    for x in (-.915, .915):
        for y in (-.345, .345):
            brett((x, y, .25 if x > 0 else .275), (.07, .07, .50 if x > 0 else .55), 'z')
        brett((x + (.012 if x > 0 else -.012), 0, .345), (.03, .62, .15), 'y')
    for y in (-.352, .352):
        brett((0, y, .305), (1.76, .034, .135), 'x')
    for i in range(7):
        brett((-.78 + i * .26, 0, .30), (.09, .66, .02), 'y', hell=.6, masche=.02)
    leinen = stoff('Leinen', stoffbild)
    bm = bmesh.new()
    ecken, nx, ny = {}, 150, 62

    def matratze(u, v, oben):
        a, b = 2 * u - 1, 2 * v - 1
        rand = max(abs(a) ** 14, abs(b) ** 7)
        dick = (1 - rand) ** .42
        x, y = a * .868, b * .338
        falte = .007 * math.sin(26 * y + 9 * x + 5 * noise.noise(Vector((x * 3, y * 3, 1)))) * noise.noise(Vector((x * 2.2, y * 2.2, 4)))
        falte += .010 * noise.noise(Vector((x * 5, y * 6, 8))) + .004 * noise.noise(Vector((x * 17, y * 15, 2)))
        # Am Rand zieht die Naht Falten nach außen.
        falte += .006 * rand * math.sin(60 * x + 40 * y)
        return Vector((x * (1 + .012 * dick), y * (1 + .02 * dick), .395 + (.088 * dick + falte * dick if oben else -.07 * dick)))
    for oben in (True, False):
        for j in range(ny + 1):
            for i in range(nx + 1):
                if not oben and (i in (0, nx) or j in (0, ny)):
                    ecken[False, i, j] = ecken[True, i, j]
                else:
                    ecken[oben, i, j] = bm.verts.new(matratze(i / nx, j / ny, oben))
        for j in range(ny):
            for i in range(nx):
                q = [ecken[oben, i, j], ecken[oben, i + 1, j], ecken[oben, i + 1, j + 1], ecken[oben, i, j + 1]]
                bm.faces.new(q if oben else q[::-1])
    teile.append(netzteil(bm, 'sack', leinen, lambda p: (.215, .175, .13, 0)))
    if not fern:
        return backe(teile, 'pritsche', 1350, 1024, .008)
    bm = bmesh.new()

    def quaderteil(mitte, mass, flaechen):
        """Nur die Flächen, die man im Saal sehen kann. Achse und Richtung je Fläche."""
        for a, r in flaechen:
            u, v = (a + 1) % 3, (a + 2) % 3
            q = []
            for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                p = [0, 0, 0]
                p[a], p[u], p[v] = r / 2, i / 2, j / 2
                q.append(bm.verts.new([mitte[k] + p[k] * mass[k] for k in range(3)]))
            bm.faces.new(q if r > 0 else q[::-1])
    seiten = [(0, 1), (0, -1), (1, 1), (1, -1)]
    for x in (-.915, .915):
        for y in (-.345, .345):
            quaderteil((x, y, .25 if x > 0 else .275), (.07, .07, .50 if x > 0 else .55), seiten + [(2, 1)])
        quaderteil((x + (.012 if x > 0 else -.012), 0, .345), (.03, .62, .15), [(0, 1), (0, -1), (2, 1), (2, -1)])
    for y in (-.352, .352):
        quaderteil((0, y, .305), (1.76, .034, .135), [(1, 1 if y > 0 else -1), (2, 1), (2, -1)])
    # Strohsack: Wölbung an den Rändern, wo man sie gegen das Licht sieht, sonst glatt.
    us, vs = (0, .012, .05, .2, .4, .6, .8, .95, .988, 1), (0, .03, .12, .35, .65, .88, .97, 1)
    netz = {(i, j): bm.verts.new(matratze(u, v, True)) for i, u in enumerate(us) for j, v in enumerate(vs)}
    for i in range(len(us) - 1):
        for j in range(len(vs) - 1):
            bm.faces.new([netz[i, j], netz[i + 1, j], netz[i + 1, j + 1], netz[i, j + 1]]).smooth = True
    grob = bpy.data.meshes.new('pritsche-fern')
    bm.to_mesh(grob)
    bm.free()
    backe(teile, 'pritsche-fern', 0, 256, .02, grob)


def stuhl(name, fern=False):
    """Wirtshausstuhl, Sitz 48 cm, Lehne nach hinten (+y). `leiterstuhl` hat Querleisten statt Sprossen, `hocker` keine Lehne und einen eckigen Sitz. `fern`: leichte Fassung für zwölf Meter Abstand (D1801)."""
    leere()
    datei = name + '-fern' * fern
    leiter, hocker = name == 'leiterstuhl', name == 'hocker'
    brett, stab, teile = werkholz(1810 + ['stuhl', 'leiterstuhl', 'hocker'].index(name), KIEFER)
    # Sitzbrett, vorn breiter und rund.
    bm = quader(Vector(), (.46, .50, .034) if hocker else (.44, .42, .034), (0, 0, 0), 41 + leiter, .008, .3, .012)
    for v in bm.verts:
        r = v.co.y / .21
        v.co.x *= 1 if hocker else 1 - .10 * max(0, r) - .22 * max(0, abs(r) - .55) ** 1.5
        v.co.z -= .010 * math.exp(-((v.co.x / .13) ** 2 + (v.co.y / .13) ** 2)) * (v.co.z > 0)
    bm.transform(Matrix.Translation((0, 0, .475)))
    hart = stoff('Sitz', holzbild((.05, 1, 1)))
    teile.append(netzteil(bm, 'sitz', hart, lambda p: (.165, .10, .054, .6 * max(0, 1 - (.21 - abs(p.x)) / .02))))
    fuss = {}
    for s in (-1, 1):
        fuss[s, -1] = ((s * .165, -.15, .465), (s * .215, -.215, 0))
        fuss[s, 1] = ((s * .15, .165, .465), (s * .185, .235, 0))
        for e in (-1, 1):
            stab(*fuss[s, e], .036)

    def am(s, e, h):
        a, b = (Vector(q) for q in fuss[s, e])
        return b.lerp(a, h / .465)
    for s in (-1, 1):
        stab(am(s, -1, .20), am(s, 1, .20), .022, 'y')
    stab(am(-1, -1, .27), am(1, -1, .27), .022, 'x')
    stab(am(-1, 1, .25), am(1, 1, .25), .022, 'x')
    if hocker:
        backe(teile, datei, 260 if fern else 1100, 256 if fern else 512, .006)
        return
    oben = .965
    for s in (-1, 1):
        stab((s * .165, .175, .47), (s * (.185 if leiter else .205), .275, oben), .034)
    if leiter:
        for h in (.60, .71, .82, .925):
            y = .175 + .10 * (h - .47) / .495
            brett((0, y + .006, h), (.345, .014, .05 if h < .9 else .07), 'x', (-.2, 0, 0), masche=.009)
    else:
        for i in range(5):
            x = -.115 + i * .0575
            stab((x * .95, .18, .485), (x * 1.15, .27 + .012 * (1 - (x / .12) ** 2), .905), .016)
        # Geschwungenes Kopfstück.
        bm = quader(Vector(), (.44, .024, .085), (0, 0, 0), 57, .008, .4, .008)
        for v in bm.verts:
            v.co.y += .022 * (1 - (v.co.x / .22) ** 2)
            v.co.z += .018 * (1 - (v.co.x / .22) ** 2) * (v.co.z > 0)
        bm.transform(Matrix.Translation((0, .268, .925)) @ Euler((-.2, 0, 0)).to_matrix().to_4x4())
        teile.append(netzteil(bm, 'kopf', hart, lambda p: (.15, .09, .048, .5 * max(0, (p.z - .94) / .03))))
    backe(teile, datei, 440 if fern else 1700, 256 if fern else 512, .006)


def stiefel(name='stiefel', niedrig=False):
    """Ein Paar Schaftstiefel, 40 cm hoch, Spitzen nach +x. Der hintere Schaft ist eingeknickt. `niedrig`: knöchelhohe Schnürschuhe, 15 cm, runde Kappe, offene Schleife."""
    leere()

    def lederbild(k, ton, kante):
        n, st, r, mi = k['wolke'], k['stufe'], k['rechne'], k['misch']
        grob, narbe, kratz = n(8, 6, .7), n(170, 4, .6), n(40, 6, .8, (1, 1, .25))
        f = mi(1., ton, mi(st(grob, .3, .7), (.55, .52, .5), (1.35, 1.3, 1.22)), 'MULTIPLY')
        f = mi(r('MULTIPLY', st(kratz, .56, .7), .45), f, (.12, .08, .05))
        # Getrockneter Lehm am Fuß.
        f = mi(r('MULTIPLY', kante, st(n(16, 5, .7), .4, .62)), f, (.115, .078, .046))
        return f, st(grob, .3, .7, .5, .82), r('ADD', r('MULTIPLY', narbe, .0007), r('MULTIPLY', kratz, .0012))
    leder, teile = stoff('Leder', lederbild), []
    for nr, (y, dreh, knick) in enumerate(((-.075, -.06, .012), (.085, .10, .045))):
        bm, n, ringe = bmesh.new(), 56, []
        # Mitte x, z, Neigung der Ringebene, halbe Länge, halbe Breite.
        stationen = [(-.004, .402, 0, .078, .066), (.0, .33, 0, .072, .062), (-.004, .25, .02, .064, .055), (-.008, .18, .08, .058, .048), (-.002, .125, .34, .066, .044), (.03, .088, .75, .067, .043), (.085, .066, 1.12, .056, .047), (.14, .053, 1.38, .046, .050), (.188, .046, 1.5, .038, .044), (.216, .043, 1.56, .026, .030), (.226, .042, 1.57, .006, .008)]
        if niedrig:
            # Waagerechte Schnitte von oben nach unten: Höhe, vorderes Ende, hinteres Ende.
            stationen = [(.152, .050, -.064), (.132, .050, -.062), (.115, .060, -.062), (.100, .080, -.064), (.088, .110, -.068), (.078, .148, -.071), (.070, .184, -.073), (.059, .212, -.075), (.045, .226, -.076), (.032, .230, -.076), (.018, .226, -.074)]
        lang = 90
        for i in range(lang + 1):
            t = i / lang * (len(stationen) - 1)
            k = min(len(stationen) - 2, int(t))
            u = t - k
            a, b, c, d = (stationen[max(0, min(len(stationen) - 1, k + e))] for e in (-1, 0, 1, 2))
            werte = [.5 * (2 * b[e] + (c[e] - a[e]) * u + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * u * u + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * u ** 3) for e in range(len(a))]
            ring = []
            for j in range(n):
                v = j / n * math.tau
                if niedrig:
                    h, vorn, hinten = werte
                    x = hinten + (vorn - hinten) * (1 + math.cos(v)) / 2
                    # Leisten: schmale Ferse, eingezogenes Gelenk, breiter Ballen, runde Kappe; oben der runde Schaft.
                    fuss = .034 + .017 * math.exp(-((x - .135) / .070) ** 2) - .003 * math.exp(-((x - .03) / .03) ** 2)
                    schaft = max(0, min(1, (h - .07) / .05))
                    q = fuss + (.044 - fuss) * schaft
                    p = Vector((x, math.copysign(abs(math.sin(v)) ** .82, math.sin(v)) * q + (.006 if nr else -.006) * math.sin(max(0, x) * 13), h))
                    aussen = Vector((math.cos(v), math.sin(v), .3)).normalized()
                    zu = abs((v + math.pi) % math.tau - math.pi)
                    # Zunge steht vorn heraus, die Blätter mit den Ösen liegen als Stufe daneben, der Kragen ist gepolstert.
                    p.z += (.024 * math.exp(-(zu / .5) ** 4) + .008 * math.exp(-((math.pi - zu) / .7) ** 2)) * max(0, 1 - t / 1.1)
                    p += aussen * (.0035 * math.exp(-((t - .35) / .3) ** 2) + (.0028 if t < 4.6 and .42 < zu else 0) + (.0016 if x > .172 else 0))
                    # Gehfalten hinter dem Ballen, Beulen vom Tragen.
                    p.z -= .0028 * max(0, math.sin((x - .095) * 190)) * math.exp(-((x - .118) / .022) ** 2) * max(0, math.cos(v))
                    p += aussen * .004 * noise.noise(Vector((x * 22, p.y * 22, h * 22 + nr * 5)))
                else:
                    x, h, w, l, q = werte
                    falte = .006 * math.sin(95 * h + 3 * math.cos(v) + 6 * noise.noise(Vector((v, h * 9, nr)))) * math.exp(-((h - .15) / .055) ** 2)
                    falte += .004 * noise.noise(Vector((math.cos(v) * 2, math.sin(v) * 2, h * 13 + nr * 7)))
                    r = Vector((math.cos(v) * (l + falte), math.sin(v) * (q + falte), 0))
                    p = Vector((x + r.x * math.cos(w), r.y, h - r.x * math.sin(w)))
                    p.x += knick * math.exp(-((h - .30) / .06) ** 2) * math.cos(v)
                    p.x += knick * 1.3 * max(0, h - .27)
                    # Ferse und Sohle flach auf dem Boden.
                    p.z = max(p.z, .022 + .003 * math.sin(p.x * 30))
                ring.append(bm.verts.new(p))
            ringe.append(ring)
        for a, b in zip(ringe, ringe[1:]):
            for j in range(n):
                bm.faces.new((a[j], b[j], b[(j + 1) % n], a[(j + 1) % n]))
        if niedrig:
            # Fünf Kreuze über der Zunge, oben eine offene Schleife, deren Enden seitlich herabfallen.
            def auf(t, w, hoch=.004):
                ring = ringe[min(lang, round(t / (len(stationen) - 1) * lang))]
                f = (w % math.tau) / math.tau * n
                p = ring[int(f) % n].co.lerp(ring[(int(f) + 1) % n].co, f % 1)
                return p + (p - sum((q.co for q in ring), Vector()) / n).normalized() * hoch
            riemen, w = bmesh.new(), .62
            def senkel(punkte, dick=.0021):
                alt = None
                fein = [punkte[k].lerp(punkte[k + 1], u / 6) for k in range(len(punkte) - 1) for u in range(6)] + [punkte[-1]]
                for k, p in enumerate(fein):
                    zug = (fein[min(k + 1, len(fein) - 1)] - fein[max(0, k - 1)]).normalized()
                    q = zug.orthogonal().normalized()
                    ring = [riemen.verts.new(p + (q * math.cos(e) + zug.cross(q) * math.sin(e)) * dick) for e in (k2 * math.tau / 6 for k2 in range(6))]
                    if alt:
                        for e in range(6):
                            riemen.faces.new((alt[e], alt[(e + 1) % 6], ring[(e + 1) % 6], ring[e]))
                    alt = ring
            for k in range(5):
                a, b = .45 + k * .74, .45 + (k + 1) * .74
                for seite in (-1, 1):
                    senkel([auf(a, seite * w), auf((a + b) / 2, 0, .0075 + .002 * seite), auf(b, -seite * w)])
            for seite in (-1, 1):
                senkel([auf(.5, 0, .009), auf(.75, seite * .5, .013), auf(1.3, seite * .85, .009), auf(1.0, seite * .55, .008), auf(.5, 0, .009)])
                senkel([auf(.5, 0, .009), auf(1.2, seite * .35, .011), auf(2.3, seite * .8, .006), auf(3.0 + .3 * seite, seite * 1.15, .005)])
            riemen.transform(Matrix.Translation((0, y, 0)) @ Euler((0, 0, dreh)).to_matrix().to_4x4())
            teile.append(netzteil(riemen, name, leder, lambda p: (.085, .062, .040, 0)))
        # Futter: 5 mm nach innen, 16 cm tief, unten zu.
        innen = [[bm.verts.new(p.co + Vector((-p.co.x * .07, -p.co.y * .07, 0))) for p in ring] for ring in (ringe[:19:6] if niedrig else ringe[:26:5])]
        for j in range(n):
            bm.faces.new((ringe[0][j], ringe[0][(j + 1) % n], innen[0][(j + 1) % n], innen[0][j]))
        for a, b in zip(innen, innen[1:]):
            for j in range(n):
                bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
        bm.faces.new(innen[-1])
        if niedrig:
            # Rahmen 4 mm vor dem Leder, darunter Absatz und Laufsohle, das Gelenk dazwischen frei.
            sohle, stand = bmesh.new(), [q.co.copy() for q in ringe[-4]]
            unten = lambda x: .010 * max(0, min(1, (x + .012) / .004)) * max(0, min(1, (.066 - x) / .03)) + .30 * max(0, x - .19) ** 1.3
            lagen = []
            for weit, hoch in ((1., .027), (1.055, .025), (1.055, .017), (1.035, .015), (1.035, None), (.6, None)):
                lagen.append([sohle.verts.new(Vector((.078 + (q.x - .078) * (1 + (weit - 1) * .55), q.y * weit, unten(q.x) if hoch is None else hoch))) for q in stand])
            for a, b in zip(lagen, lagen[1:]):
                for j in range(n):
                    sohle.faces.new((a[j], b[j], b[(j + 1) % n], a[(j + 1) % n]))
            sohle.faces.new(lagen[-1][::-1])
        else:
            sohle = quader(Vector((.075, 0, .012)), (.315, .098, .024), (0, 0, 0), 71 + nr, .008, .2, .008)
            for v in sohle.verts:
                v.co.y *= .80 + .24 * math.sin(max(0, min(1, (v.co.x + .08) / .31)) * 2.6) - .55 * max(0, (v.co.x - .19) / .05) ** 2 * .5
                v.co.z += .012 * (v.co.z > .012 and v.co.x < .0)
        lage = Matrix.Translation((0, y, 0)) @ Euler((0, 0, dreh)).to_matrix().to_4x4()
        for netz, ton in ((bm, (.092, .048, .026) if niedrig else (.046, .031, .021)), (sohle, (.020, .015, .012))):
            netz.transform(lage)
            teile.append(netzteil(netz, name, leder, lambda p, t=ton: (*t, max(0, 1 - p.z / .09))))
    backe(teile, name, 1800, 512, .006)


STUECKE = {'feuerstelle': feuerstelle, 'fass': fass, 'schlitten': schlitten, 'pritsche': pritsche, 'pritsche-fern': lambda: pritsche(True), 'stuhl': lambda: stuhl('stuhl'), 'leiterstuhl': lambda: stuhl('leiterstuhl'), 'hocker': lambda: stuhl('hocker'), **{n + '-fern': lambda n=n: stuhl(n, True) for n in ('stuhl', 'leiterstuhl', 'hocker')}, 'stiefel': stiefel, 'schnuerschuhe': lambda: stiefel('schnuerschuhe', True)}
for name in wahl or STUECKE:
    STUECKE[name]()
