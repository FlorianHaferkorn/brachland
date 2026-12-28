"""
D920: Stoffsimulation zu tools/kleidbau.mjs. Jacke und Schürze fallen auf dem bewegten Körper, bis sie ruhig hängen.

  m1-sperre.sh blender -b --factory-startup -P tools/kleidbau.py -- <ordner> [bilder=70]

Der Schnitt ist die Ruheform (rest_shape_key): Er ist länger und weiter als die Startlage, der Überschuss wird zu Falten.
Ausgabe je Teil: <teil>-aus.f32, Meter, y hoch, vorn -z, in der Endhaltung.
D1575: Mit foerster=true in koerper.json jeweils ein Teil in einem neuen Ordner.
Der Aufrufer begrenzt Blender auf 90 s und setzt --python-exit-code 1 vor -P.
"""
import bpy, json, math, os, sys, time
import numpy as np

beginn = time.monotonic()
arg = sys.argv[sys.argv.index('--') + 1:]
ordner = arg[0]
bilder = int(next((a[7:] for a in arg if a.startswith('bilder=')), 70))
bpy.ops.wm.read_factory_settings(use_empty=True)
szene = bpy.context.scene
szene.frame_start, szene.frame_end = 1, bilder
szene.gravity = (0, 0, -9.81)

STOFF = {
    # Gewicht kg/m2, Zug, Druck, Scherung, Biegung, Reibung: Strickwolle ist schwer und weich, Leinen leichter und steifer.
    'jacke': dict(masse=.42, zug=15, druck=10, scher=5, bieg=3, reib=20, abstand=.006),
    # D923: Segeltuch ist dicht und steif, es wirft wenige grosse Falten. Das Schultertuch ist dünner und alt.
    # `luft`: Mit der Vorgabe 2 fällt eine Ecke von 0,1 g höchstens 5 cm/s, das Tuch hängt sich dann nie aus und bleibt geknüllt.
    'feldjacke': dict(masse=.52, zug=30, druck=16, scher=10, bieg=40, reib=10, abstand=.006, luft=.08),
    'schultertuch': dict(masse=.36, zug=22, druck=10, scher=7, bieg=14, reib=10, abstand=.005, luft=.08),
    # Die Kapuze liegt auf dem Schultertuch: der Abstand zur Jacke lässt ihm Platz.
    'kapuze': dict(masse=.40, zug=22, druck=9, scher=6, bieg=8, reib=10, abstand=.012, luft=.08),
    # D929: Bursche, Wirt und Alte. Leinen fällt in kleine Falten, Hosenstoff und gewachste Weste in wenige grosse.
    'hemd': dict(masse=.24, zug=20, druck=10, scher=6, bieg=1.2, reib=8, abstand=.005, luft=.2),
    'hose': dict(masse=.42, zug=28, druck=14, scher=9, bieg=7, reib=12, abstand=.005, luft=.1),
    'weste': dict(masse=.50, zug=28, druck=14, scher=10, bieg=24, reib=10, abstand=.005, luft=.1),
    'rock': dict(masse=.38, zug=20, druck=12, scher=8, bieg=3.5, reib=9, abstand=.005, luft=.1),
    'strickjacke': dict(masse=.42, zug=15, druck=10, scher=5, bieg=3, reib=14, abstand=.005, luft=.3),
    # D1354: Rindsleder, rund 2 mm: schwer und steif, wirft nur grosse Wellen.
    'lederschuerze': dict(masse=1.1, zug=40, druck=30, scher=20, bieg=90, reib=10, abstand=.006, luft=.1),
    'schuerze': dict(masse=.30, zug=20, druck=14, scher=9, bieg=.9, reib=9, abstand=.005),
}


def eckmasse(info: dict) -> float:
    """Blender nutzt eine gemeinsame Masse in kg je Ecke. Beide Dreiecke jedes Vierecks zählen."""
    punkte = info['schnitt']
    if len(punkte) != info['z'] or not punkte:
        raise ValueError('Schnitt und Startlage haben verschieden viele Ecken')
    flaeche = 0.
    for q in info['F']:
        a = punkte[q[0]]
        for i in range(1, len(q) - 1):
            x, y, z = (b - p for b, p in zip(punkte[q[i]], a))
            u, v, w = (c - p for c, p in zip(punkte[q[i + 1]], a))
            flaeche += .5 * math.hypot(y * w - z * v, z * u - x * w, x * v - y * u)
    masse = flaeche * info['masse'] / len(punkte)  # m² × kg/m² / Ecken
    if not math.isfinite(masse) or masse <= 0:
        raise ValueError('Ungültige Stoffmasse')
    return masse


def blender(P):
    return np.stack([P[..., 0], -P[..., 2], P[..., 1]], -1)


def objekt(name, info, lagen, ruhe=None):
    netz = bpy.data.meshes.new(name)
    netz.from_pydata(lagen[0].tolist(), [], info['F'])
    netz.update()
    o = bpy.data.objects.new(name, netz)
    szene.collection.objects.link(o)
    for i, l in enumerate(lagen):
        k = o.shape_key_add(name=f'b{i}', from_mix=False)
        k.interpolation = 'KEY_LINEAR'
        k.data.foreach_set('co', l.astype(np.float32).ravel())
    if ruhe is not None:
        k = o.shape_key_add(name='schnitt', from_mix=False)
        k.data.foreach_set('co', ruhe.astype(np.float32).ravel())
    sk = netz.shape_keys
    sk.use_relative = False
    n = len(lagen)
    f = [sk.key_blocks[i].frame for i in range(n)]
    for bild, wert in ((1, f[0]), (n, f[n - 1])):
        sk.eval_time = wert
        sk.keyframe_insert('eval_time', frame=bild)
    ak = sk.animation_data.action
    kurven = ak.fcurves if hasattr(ak, 'fcurves') else [k for s in ak.layers[0].strips for b in s.channelbags for k in b.fcurves]
    for k in kurven:
        for p in k.keyframe_points:
            p.interpolation = 'LINEAR'
    return o


def lies(name):
    info = json.load(open(os.path.join(ordner, name + '.json')))
    P = np.fromfile(os.path.join(ordner, name + '.f32'), dtype=np.float32).reshape(-1, info['z'], 3)
    return info, blender(P)


info, lagen = lies('koerper')
foerster = info.get('foerster', False)
if foerster:
    teile = [n for n in STOFF if os.path.exists(os.path.join(ordner, n + '.json'))]
    if len(teile) != 1 or teile[0] not in ('hemd', 'hose', 'weste'):
        raise ValueError('Genau ein Försterteil je Blender-Lauf')
    ziel = os.path.join(ordner, teile[0] + '-aus.f32')
    if os.path.exists(ziel):
        raise FileExistsError(ziel)
    # D1575: Setzungen in Blender-Reglerwerten für Zug, Druck, Scherung,
    # Biegung, Reibung und Luftdämpfung. Kontaktabstände in m zur
    # Kollisionshülle des Körpers samt den bereits gefallenen Lagen.
    STOFF['hemd'].update(zug=22, druck=11, scher=5, bieg=.65, reib=8, luft=.08, abstand=.002)
    STOFF['hose'].update(zug=30, druck=15, scher=9, bieg=5, reib=12, luft=.1, abstand=.003)
    STOFF['weste'].update(zug=36, druck=18, scher=12, bieg=28, reib=14, luft=.1, abstand=.004)
guete, kontakt, bilder = info.get('guete', 7), info.get('kontakt', 3), info.get('dauer', bilder)  # D929: feiner bei den Bewohnern
szene.frame_end = bilder
koerper = objekt('koerper', info, lagen)
m = koerper.modifiers.new('Kontakt', 'COLLISION')
koerper.collision.thickness_outer = .003
koerper.collision.thickness_inner = .03
koerper.collision.cloth_friction = STOFF[teile[0]]['reib'] if foerster else 12
stoffe = {}
for name, w in STOFF.items():
    if not os.path.exists(os.path.join(ordner, name + '.json')):
        continue
    info, lagen = lies(name)
    o = objekt(name, info, lagen, blender(np.array(info['schnitt'], dtype=np.float32)))
    g = o.vertex_groups.new(name='halt')
    for i, h in enumerate(info['halt']):
        if h > .01:
            g.add([i], float(h), 'REPLACE')
    c = o.modifiers.new('Stoff', 'CLOTH')
    s, k = c.settings, c.collision_settings
    s.quality = guete
    if foerster:
        masse = eckmasse(info)
        s.mass = masse
        if not math.isclose(s.mass, masse, rel_tol=1e-5):
            raise ValueError(f'Blender begrenzt die Eckmasse von {masse} auf {s.mass} kg')
    else:
        s.mass = w['masse'] * (.0001 if name == 'schuerze' else .0002)  # Masse je Ecke: rund zwei bzw. ein Quadratzentimeter Fläche
    s.tension_stiffness = s.tension_stiffness_max = w['zug']
    s.compression_stiffness = s.compression_stiffness_max = w['druck']
    s.shear_stiffness = s.shear_stiffness_max = w['scher']
    s.bending_stiffness = s.bending_stiffness_max = w['bieg']
    s.tension_damping = s.compression_damping = s.shear_damping = 6
    s.air_damping = w.get('luft', 2)
    s.vertex_group_mass = 'halt'
    s.pin_stiffness = 2
    s.rest_shape_key = o.data.shape_keys.key_blocks['schnitt']
    k.collision_quality = kontakt
    k.distance_min = w['abstand']
    k.friction = w['reib']
    k.use_self_collision = True
    k.self_distance_min = .0035
    c.point_cache.frame_start, c.point_cache.frame_end = 1, bilder
    if not foerster and name in ('jacke', 'feldjacke', 'hemd', 'hose', 'rock'):  # Darauf liegt das nächste Teil: Schürze, Schultertuch, Weste, Strickjacke.
        o.modifiers.new('Kontakt', 'COLLISION')
        o.collision.thickness_outer = .004
        o.collision.cloth_friction = 9
    stoffe[name] = o

t0 = time.time()
for f in range(1, bilder + 1):
    szene.frame_set(f)
    dg = bpy.context.evaluated_depsgraph_get()
    if foerster and time.monotonic() - beginn > 76:
        raise TimeoutError(f'Förster bei Bild {f} von {bilder} abgebrochen')
    if f % 10 == 0 or f == bilder:
        for name, o in stoffe.items():
            e = o.evaluated_get(dg)
            P = np.empty(len(e.data.vertices) * 3, dtype=np.float32)
            e.data.vertices.foreach_get('co', P)
            P = P.reshape(-1, 3)
            print(f'Bild {f} {name}: z {P[:, 2].min():.3f}..{P[:, 2].max():.3f} endlich {np.isfinite(P).all()} {time.time() - t0:.0f} s', flush=True)
            ausgabe = np.stack([P[:, 0], P[:, 2], -P[:, 1]], -1).astype(np.float32)
            if foerster:
                if not np.isfinite(P).all():
                    raise ValueError(f'{name} bei Bild {f} instabil')
                if f < bilder:
                    continue
                with open(ziel + '.tmp', 'xb') as aus:
                    ausgabe.tofile(aus)
                os.rename(ziel + '.tmp', ziel)
            else:
                ausgabe.tofile(os.path.join(ordner, name + '-aus.f32'))
    if not foerster and time.time() - t0 > 150:
        print('Zeitgrenze bei Bild', f, flush=True)
        break
