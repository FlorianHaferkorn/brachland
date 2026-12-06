# BRACHLAND — Formbilder der Teilwaffen (D596, A-72). Blender/Cycles, Licht wie D575/D595 (AgX, Welt grau 0,42 × 0,8,
# Sonne 3 bei (55°, −25°, 20°), grauer Grund, Orthokamera). Formprüfung ohne GPU — keine Look-Abnahme (ADR-0005).
#
#   blender --background --factory-startup --python tools/teilbild.py -- <teile-roh.glb> <kartenordner> <bildordner> <modus> [spp]
#
# Modi: `kombis` (alle Kopf × Stiel nebeneinander), `material` (Spaltkopf, Material × Härtung), `gestalt` (Wicklung,
# Brand, Zeichen), `nah` (Axtkopf Stufe 1 und 3, Kamera wie die D595-Nahbilder `axtkopf-*`).
# Setzt die Teile wie `src/kampf/teilwaffe.ts` zusammen (`baulage`: Kopf am Anker des Stiels, Säge bei tiefem Sitz) und
# rechnet die Material-/Härtungsschicht (`TEILSTOFF_FARBE`) mit numpy auf die gebackenen Karten — dieselben Formeln.
import bpy, sys, os, math, json
import numpy as np

a = sys.argv[sys.argv.index('--') + 1:]
glb, karten, ordner, modus = a[:4]
spp = int(a[4]) if len(a) > 4 else 32
os.makedirs(ordner, exist_ok=True)
DATEN = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'content', 'waffenteile.json')))
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
VORLAGE = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}
for o in VORLAGE.values():
    o.hide_render = True

# ---- Karten und Schicht (wie TEILSTOFF_FARBE, linear) ----
def lade(name):
    i = bpy.data.images.load(os.path.join(karten, f'teile-{name}.png'))
    b, h = i.size
    return np.array(i.pixels[:], dtype=np.float32).reshape(h, b, 4), (b, h)
FARBE, GR = lade('farbe'); ORM, _ = lade('orm'); MASKE, _ = lade('maske')
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
FARBE_LIN = lin(FARBE[..., :3])
def glatt(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)
def mische(a_, b_, t):
    return a_ + (b_ - a_) * t[..., None] if np.ndim(t) else a_ + (b_ - a_) * t

def schicht(material, haertung):
    m = next(x for x in DATEN['material'] if x['id'] == material).get('aussehen', {})
    h = next(x for x in DATEN['haertung'] if x['id'] == haertung).get('anlass')
    ueb, bunt, naht, hl = (m.get(k, 0) for k in ('ueberholt', 'bunt', 'naht', 'haertling'))
    anl = np.array(h['ton'] if h else [1, 1, 1], dtype=np.float32)
    r, g, bb = MASKE[..., 0], MASKE[..., 1], MASKE[..., 2]
    stahl = (g >= 0.25).astype(np.float32); fleck = np.clip((g - 0.5) * 2, 0, 1)
    nah = r * stahl; rost = bb * stahl
    koerper = 1 - glatt(0.50, 0.62, nah); tueb = ueb * stahl * koerper
    c = FARBE_LIN.copy(); geoelt = np.array([0.060, 0.058, 0.056], np.float32)
    c = mische(c, mische(c * 0.8, geoelt, 0.45), tueb)
    c = mische(c, geoelt * 1.15, tueb * rost)
    tb = mische(mische(np.array([0.30, 0.22, 0.09]), np.array([0.15, 0.065, 0.13]), glatt(0.30, 0.50, fleck)), np.array([0.055, 0.085, 0.19]), glatt(0.55, 0.80, fleck))
    c = mische(c, tb, bunt * stahl * koerper * (1 - rost) * 0.6)
    band = glatt(0.54, 0.62, nah) * (1 - glatt(0.70, 0.80, nah))
    c = c * mische(np.ones(3, np.float32), anl, band * 0.6 * stahl)
    tn = (1 - glatt(0.006, 0.016, np.abs(nah - 0.80 - (fleck - 0.5) * 0.04))) * naht * stahl
    c = mische(c, np.array([0.03, 0.028, 0.026]), tn * 0.85)
    th = glatt(0.81, 0.84, nah + (fleck - 0.5) * 0.03) * hl * stahl
    fs = mische(np.array([0.045, 0.039, 0.034]), np.array([0.075, 0.066, 0.056]), glatt(0.3, 0.7, fleck))
    fs = mische(fs, np.array([0.16, 0.14, 0.115]), glatt(0.95, 1.0, nah) * 0.6)
    c = mische(c, fs, th)
    rau = ORM[..., 1].copy(); met = ORM[..., 2].copy()
    rau = rau + (0.46 - rau) * tueb * 0.8; rau = rau + (0.30 - rau) * th
    met = met + (0.85 - met) * tueb * rost; met = met * (1 - th)
    return c, rau, met

STOFFE = {}
def teilstoff(material, haertung):
    key = (material, haertung)
    if key in STOFFE: return STOFFE[key]
    c, rau, met = schicht(material, haertung)
    b, h = GR
    def bild(name, rgb):
        i = bpy.data.images.new(name, b, h, float_buffer=True)
        i.colorspace_settings.name = 'Linear Rec.709' if 'farbe' in name else 'Non-Color'
        px = np.ones((h, b, 4), np.float32); px[..., :3] = rgb
        i.pixels.foreach_set(px.ravel()); return i
    bf = bild(f'farbe-{material}-{haertung}', c)
    bo = bild(f'orm-{material}-{haertung}', np.stack([np.ones_like(rau), rau, met], -1))
    bn = bpy.data.images.load(os.path.join(karten, 'teile-normal.png')); bn.colorspace_settings.name = 'Non-Color'
    m = bpy.data.materials.new(f'Teilstoff-{material}-{haertung}'); m.use_nodes = True
    nt = m.node_tree; p = nt.nodes['Principled BSDF']
    tf, to, tn = (nt.nodes.new('ShaderNodeTexImage') for _ in range(3))
    tf.image, to.image, tn.image = bf, bo, bn
    nt.links.new(tf.outputs['Color'], p.inputs['Base Color'])
    sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(to.outputs['Color'], sep.inputs[0])
    nt.links.new(sep.outputs[1], p.inputs['Roughness']); nt.links.new(sep.outputs[2], p.inputs['Metallic'])
    nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(tn.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs[0], p.inputs['Normal'])
    STOFFE[key] = m
    return m

def abziehstoff(name):
    m = bpy.data.materials.get(name + '-bild')
    if m: return m
    m = bpy.data.materials.new(name + '-bild'); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    farbe, rau, met = ((0.02, 0.019, 0.018), 0.9, 0.0) if name == 'Kohle' else ((0.33, 0.32, 0.31), 0.42, 1.0)
    p.inputs['Base Color'].default_value = (*farbe, 1); p.inputs['Roughness'].default_value = rau; p.inputs['Metallic'].default_value = met
    return m

# ---- Zusammensetzen wie baulage() ----
def kopie(name, eltern, z=0.0, saege=None):
    v = VORLAGE[name]
    o = v.copy(); o.data = v.data.copy(); bpy.context.scene.collection.objects.link(o)
    o.hide_render = False; o.parent = eltern; o.location = (v.location.x, v.location.y, v.location.z + z)
    if saege is not None:
        for p in o.data.vertices:
            # Kopf nach −z (glTF y → Blender z): alles unterhalb der Säge auf die Säge
            if p.co.z + v.location.z < saege: p.co.z = saege - v.location.z
    return o

def baue(kopf, schaft, material='altstahl', haertung='zaeh', wicklung=None, brand=None, kerben=0, hofzeichen=False, schmiedmarke=False):
    wurzel = bpy.data.objects.new(f'Bau-{kopf}-{schaft}', None); bpy.context.scene.collection.objects.link(wurzel)
    k, s = VORLAGE[f'Teil_axt_kopf_{kopf}'], VORLAGE[f'Teil_axt_schaft_{schaft}']
    kopfY = s['anker_kopf_m'] + k['sitz_m']
    saege = kopfY + 0.0012 if k['sitz_m'] > 0 else None
    teile = [kopie(s.name, wurzel, saege=saege), kopie(k.name, wurzel, kopfY)]
    for n in ([f'Gestalt_axt_wicklung_{wicklung}_{schaft}'] if wicklung else []) + ([f'Gestalt_axt_brand_{brand}_{schaft}'] if brand else []):
        teile.append(kopie(n, wurzel))
    kz = [f'Gestalt_axt_kerbe{i}_{kopf}' for i in range(1, kerben + 1)]
    if hofzeichen: kz.append(f'Gestalt_axt_hofzeichen_{kopf}')
    if schmiedmarke: kz.append(f'Gestalt_axt_schmiedmarke_{kopf}')
    teile += [kopie(n, wurzel, kopfY) for n in kz]
    stoff = teilstoff(material, haertung)
    for o in teile:
        for i, sl in enumerate(o.material_slots):
            n = sl.material.name if sl.material else ''
            o.material_slots[i].material = abziehstoff(n.split('.')[0]) if n.startswith(('Kohle', 'Kerbe')) else stoff
    return wurzel, kopfY + min(k['oben_m'], 0.0), s['ende_m']

# ---- Szene wie nahbild.py (D595) ----
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = spp; sc.cycles.use_denoising = True
sc.view_settings.view_transform = 'AgX'
w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.42, 0.42, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
sonne = bpy.data.objects.new('Sonne', bpy.data.lights.new('Sonne', 'SUN')); sc.collection.objects.link(sonne)
sonne.data.energy = 3.0; sonne.rotation_euler = (math.radians(55), math.radians(-25), math.radians(20))
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0.25, -1.0), rotation=(math.radians(90), 0, 0))
grund = bpy.data.materials.new('Grund'); grund.use_nodes = True
grund.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.30, 0.30, 0.30, 1)
grund.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
bpy.context.active_object.data.materials.append(grund)
cam = bpy.data.objects.new('Kamera', bpy.data.cameras.new('Kamera')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.rotation_euler = (math.radians(90), 0, 0)

def bild(datei, x, z, breite, hoehe, px=1000, z_kamera=None):
    cam.location = (x, -3.0, z) if z_kamera is None else (x, z, z_kamera); cam.data.ortho_scale = max(breite, hoehe)
    if breite >= hoehe: sc.render.resolution_x, sc.render.resolution_y = px, round(px * hoehe / breite)
    else: sc.render.resolution_x, sc.render.resolution_y = round(px * breite / hoehe), px
    sc.render.filepath = os.path.join(ordner, datei)
    bpy.ops.render.render(write_still=True)
    print('TEILBILD', sc.render.filepath)

def weg(w_):
    for o in list(w_.children): bpy.data.objects.remove(o, do_unlink=True)
    bpy.data.objects.remove(w_, do_unlink=True)

axt = DATEN['familien']['axt']
KOEPFE = [t['id'] for t in axt['kopf']]; STIELE = [t['id'] for t in axt['schaft']]
# stehend, Kopf oben (um y 180° gedreht), Schneide nach +x
STEHEND = (0, math.radians(180), 0)
# liegend wie die D595-Nahbilder: Modell (x, y, z) → Welt (z, y, −x)
LIEGEND = (0, math.radians(90), 0)

if modus == 'kombis':
    abst = 0.36; i = 0; ausmass = []
    for schaft in STIELE:
        for kopf in KOEPFE:
            w_, spitze, ende = baue(kopf, schaft)
            w_.rotation_euler = STEHEND; w_.location = (i * abst, 0, 0)
            ausmass.append((spitze, ende)); i += 1
    lo = min(-e for s, e in ausmass); hi = max(-s for s, e in ausmass)
    bild('kombis.png', (i - 1) * abst / 2 + 0.1, (lo + hi) / 2, i * abst + 0.3, hi - lo + 0.08, 2400)
elif modus == 'material':
    for haertung in [h['id'] for h in DATEN['haertung']]:
        for material in [m['id'] for m in DATEN['material']]:
            w_, *_ = baue('spaltkopf', 'mittel', material, haertung)
            w_.rotation_euler = LIEGEND
            bild(f'material-{material}-{haertung}.png', -0.29, 0.06, 0.30, 0.20, 700)
            weg(w_)
elif modus == 'gestalt':
    reihe = [dict(wicklung=v) for v in ('leder', 'schnur', 'kabel')] + [dict(brand=v) for v in ('ringe', 'baender', 'spirale')]
    for j, g in enumerate(reihe):
        w_, *_ = baue('spaltkopf', 'mittel', **g)
        w_.rotation_euler = STEHEND; w_.location = (j * 0.12, 0, 0)
    # Griffbereich (Wicklung z 0,46–0,60) und Brand (z −0,18…−0,06), stehend: Welt-z = −Modell-z
    bild('gestalt-wicklung.png', 0.12, -0.53, 0.40, 0.24, 1200)
    bild('gestalt-brand.png', 0.48, 0.12, 0.40, 0.24, 1200)
    for o in [o for o in bpy.data.objects if o.name.startswith('Bau-')]: weg(o)
    for j, g in enumerate([dict(), dict(kerben=3), dict(kerben=7, hofzeichen=True), dict(schmiedmarke=True)]):
        w_, *_ = baue('spaltkopf', 'mittel', **g)
        # Kerben und Zeichen sitzen auf der +y-Wange: von −y gesehen also um z drehen
        w_.rotation_euler = (0, math.radians(90), math.radians(180)); w_.location = (0, 0, -j * 0.22)
    bild('gestalt-zeichen.png', 0.29, -0.27, 0.32, 0.86, 1000)
elif modus == 'nah':
    for stufe, material, haertung in (('1', 'altstahl', 'zaeh'), ('3', 'haertlingsschneide', 'hart')):
        w_, *_ = baue('spaltkopf', 'mittel', material, haertung)
        w_.rotation_euler = LIEGEND
        bild(f'nah-stufe{stufe}.png', -0.29, 0.06, 0.30, 0.20, 1000)
        # von oben auf die Schneide: zeigt Wangen und Bart in der Dicke (A-71: „von der Seite eine Platte“)
        cam.rotation_euler = (0, 0, 0)
        bild(f'nah-stufe{stufe}-oben.png', -0.29, 0.0, 0.30, 0.20, 1000, z_kamera=1.0)
        cam.rotation_euler = (math.radians(90), 0, 0)
        weg(w_)
