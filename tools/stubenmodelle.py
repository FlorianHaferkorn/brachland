"""D1762. Feuerstelle, Spannringfass und Schlitten der Remise nach dem Zielbild `docs/bilder/zielbild/raum-remise-am-steig.jpg`.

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


def backe(fein, name, dreiecke, seite, abstand):
    """Feine Teile zusammenlegen, verringern, abwickeln und Farbe, Relief, Rauheit übertragen."""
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
    backe(teile, 'feuerstelle', 14500, 1024, .008)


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


def schlitten():
    """Kasten eines Hörnerschlittens, 0,62 m breit und 1,22 m lang, auf Klötzen statt Kufen. Vorn (y −) die gerade Säule, hinten das
    ausschwingende Horn, davor die Bordwand ausgeschnitten; die linke Bordwand ist höher."""
    leere()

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


STUECKE = {'feuerstelle': feuerstelle, 'fass': fass, 'schlitten': schlitten}
for name in wahl or STUECKE:
    STUECKE[name]()
