# BRACHLAND — Formbilder der Teilwaffen (D596, A-72). Blender/Cycles, Licht wie D575/D595 (AgX, Welt grau 0,42 × 0,8,
# Sonne 3 bei (55°, −25°, 20°), grauer Grund, Orthokamera). Formprüfung ohne GPU — keine Look-Abnahme (ADR-0005).
#
#   blender --background --factory-startup --python tools/teilbild.py -- <teile-roh.glb> <kartenordner> <bildordner> <modus> [spp]
#
# D598: `himmel` als weiteres Argument nimmt das Himmelsfoto des Spiels (`public/himmel/alps_field_1k.hdr`, Poly Haven
# CC0, D265) als Welt statt des grauen Einheitshimmels — Metall spiegelt dann eine echte Umgebung (Flo 06.12.2026: am
# grauen Himmel liest jedes Metall matt). Standard der Bilder seit D598; für ein Vorher-Bild bekommt dasselbe Skript die
# Rohdatei und den Kartenordner des alten Stands (gleiche Kamera, gleiches Licht).
#
# Modi: `kombis` (alle Kopf × Stiel nebeneinander), `material` (Spaltkopf, Material × Härtung), `gestalt` (Wicklung,
# Brand, Zeichen), `nah` (Axtkopf Stufe 1 und 3, Kamera wie die D595-Nahbilder `axtkopf-*`).
# Setzt die Teile wie `src/kampf/teilwaffe.ts` zusammen (`baulage`: Kopf am Anker des Stiels, Säge bei tiefem Sitz) und
# rechnet die Material-/Härtungsschicht (`TEILSTOFF_FARBE`) mit numpy auf die gebackenen Karten — dieselben Formeln.
import bpy, sys, os, math, json
import numpy as np

a = sys.argv[sys.argv.index('--') + 1:]
glb, karten, ordner, modus = a[:4]
zahlen = [x for x in a[4:] if x.isdigit()]
spp = int(zahlen[0]) if zahlen else 32
HIMMEL = 'himmel' in a[4:]
HDR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'himmel', 'alps_field_1k.hdr')
# D600: R3 aus echten Fotos unter Tages-/Raumlicht (`tools/r3foto.json`, `tools/r3foto.py`), auswärts auf 0,01 gerundet;
# gilt im Spiellicht mit Himmel (`himmel`) — im grauen Einheitslicht (D595/D596) liest Stufe 3 um 0,09 dunkler und
# besteht, was unter Himmel nicht hält. Stufe 3 = schwarz geschmiedet (Takunawan-Köpfe t1, t3), Stufe 1 = Altstahl
# zwischen Zunder und abgegriffen-blank (alle vier Köpfe). `hell_kopf` = Kopfpixel ohne Band über 0,8 × Band-Median.
# `tests/r3ton.test.ts` hält diese Zahlen an den Fotowerten fest.
R3 = {'1': dict(kopf_band=(0.39, 0.76), hell_kopf=0.42), '3': dict(kopf_band=(0.39, 0.60), hell_kopf=0.06)}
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

def schicht(material, haertung, meister=False):
    """Wie `TEILSTOFF_FARBE`/`TEILSTOFF_RAUHEIT` in `src/kampf/teilwaffe.ts` (D599), Zeile für Zeile."""
    m = next(x for x in DATEN['material'] if x['id'] == material).get('aussehen', {})
    h = next(x for x in DATEN['haertung'] if x['id'] == haertung).get('anlass')
    ueb, bunt, naht, hl = (m.get(k, 0) for k in ('ueberholt', 'bunt', 'naht', 'haertling'))
    mst = 1.0 if meister else 0.0
    anl = np.array(h['ton'] if h else [1, 1, 1], dtype=np.float32)
    r, g, bb = MASKE[..., 0], MASKE[..., 1], MASKE[..., 2]
    stahl = (g >= 0.25).astype(np.float32); fleck = np.clip((g - 0.5) * 2, 0, 1)
    nah = r * stahl; rost = bb * stahl
    koerper = 1 - glatt(0.45, 0.55, nah); tueb = max(ueb, mst) * stahl * koerper
    kante = ORM[..., 0] * stahl
    c = FARBE_LIN.copy()
    struktur = np.clip((c @ np.array([0.2126, 0.7152, 0.0722], np.float32)) / 0.08, 0.5, 1.6)
    schwarz = mische(np.array([0.034, 0.032, 0.030]), np.array([0.048, 0.045, 0.042]), glatt(0.75, 0.95, fleck) * (1 - mst))
    schwarz = schwarz * ((0.75 + 0.25 * struktur) * (1 - mst) + (0.9 + 0.1 * struktur) * mst)[..., None]
    c = c + (schwarz - c) * tueb[..., None]
    gk = glatt(0.25, 0.7, kante) * tueb * (0.55 + 0.45 * mst)
    c = mische(c, mische(np.array([0.31, 0.30, 0.29]), np.array([0.477, 0.462, 0.445]), mst), gk)
    tb = mische(mische(np.array([0.30, 0.22, 0.09]), np.array([0.15, 0.065, 0.13]), glatt(0.30, 0.50, fleck)), np.array([0.060, 0.045, 0.065]), glatt(0.55, 0.80, fleck))
    c = mische(c, tb, bunt * stahl * koerper * (1 - rost) * 0.6)
    band = glatt(0.50, 0.56, nah) * (1 - glatt(0.64, 0.72, nah))
    c = c * mische(np.ones(3, np.float32), anl, band * 0.6 * stahl * (1 - naht))
    lauf = np.clip((0.74 - nah) / 0.22 + (fleck - 0.5) * 0.12 * (1 - mst), 0, 1)
    an = mische(mische(np.array([1.22, 1.02, 0.56]), np.array([1.02, 0.68, 0.42]), glatt(0.15, 0.45, lauf)), np.array([0.82, 0.44, 0.74]), glatt(0.50, 0.85, lauf))
    an = an + (anl - an) * 0.25
    zone = glatt(0.50, 0.54, nah) * (1 - glatt(0.725, 0.735, nah)) * naht * stahl
    c = c * (1 + (an - 1) * (zone * (0.8 + 0.15 * mst))[..., None])
    sauber = np.array([0.477, 0.462, 0.445]) * (1 + (an - 1) * (zone * 0.95)[..., None])
    c = c + (sauber - c) * ((1 - koerper) * stahl * mst * 0.7)[..., None]
    tn = (1 - glatt(0.006, 0.014, np.abs(nah - 0.74 - (fleck - 0.5) * 0.05))) * naht * stahl
    c = mische(c, np.array([0.022, 0.020, 0.019]), tn * 0.9)
    th = glatt(0.75, 0.78, nah + (fleck - 0.5) * 0.03) * hl * stahl
    mu = 0.5 + 0.5 * np.sin((nah + (fleck - 0.5) * 0.06) * 60.0)
    fs = np.array([0.030, 0.026, 0.023]) + (np.array([0.105, 0.092, 0.078]) - np.array([0.030, 0.026, 0.023])) * (glatt(0.35, 0.9, mu) * (0.6 + 0.4 * fleck))[..., None]
    fs = mische(fs, np.array([0.18, 0.155, 0.125]), glatt(0.95, 1.0, nah) * 0.7)
    c = mische(c, fs, th)
    fe = glatt(0.75, 0.78, nah) * naht * (1 - hl) * stahl
    c = mische(c, np.array([0.488, 0.472, 0.455]), fe * 0.85)
    rau = ORM[..., 1].copy(); met = ORM[..., 2].copy()
    rau = rau + (np.clip(0.43 + (rau - 0.45) * 0.9, 0.32, 0.55) - rau) * tueb * 0.9   # wie TEILSTOFF_RAUHEIT (D598)
    rau = rau + (np.clip(rau * 0.62, 0.22, 0.40) - rau) * bunt * stahl * koerper * (1 - rost)
    rau = rau + (np.clip(0.50 + (rau - 0.43) * 0.8, 0.40, 0.62) - rau) * tueb * (1 - mst)
    rau = rau + (0.24 - rau) * gk * (1 - mst)
    rau = rau + (np.clip(0.50 + (rau - 0.43) * 0.5, 0.42, 0.58) - rau) * tueb * mst
    rau = rau + (0.12 - rau) * gk * mst
    rau = rau + (0.15 - rau) * (1 - koerper) * stahl * mst
    rau = rau + (0.17 - rau) * fe
    rau = rau + (0.20 - rau) * th
    met = met + (0.35 - met) * tueb * 0.9; met = met + (1 - met) * gk; met = met * (1 - th)
    return c, rau, met

STOFFE = {}
def teilstoff(material, haertung, meister=False):
    key = (material, haertung, meister)
    if key in STOFFE: return STOFFE[key]
    c, rau, met = schicht(material, haertung, meister)
    b, h = GR
    def bild(name, rgb):
        i = bpy.data.images.new(name, b, h, float_buffer=True)
        i.colorspace_settings.name = 'Linear Rec.709' if 'farbe' in name else 'Non-Color'
        px = np.ones((h, b, 4), np.float32); px[..., :3] = rgb
        i.pixels.foreach_set(px.ravel()); return i
    sx = '-meister' if meister else ''
    bf = bild(f'farbe-{material}-{haertung}{sx}', c)
    bo = bild(f'orm-{material}-{haertung}{sx}', np.stack([np.ones_like(rau), rau, met], -1))
    bn = bpy.data.images.load(os.path.join(karten, 'teile-normal.png')); bn.colorspace_settings.name = 'Non-Color'
    m = bpy.data.materials.new(f'Teilstoff-{material}-{haertung}{sx}'); m.use_nodes = True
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
    farbe, rau, met = {'Kohle': ((0.02, 0.019, 0.018), 0.9, 0.0), 'Messing': ((0.64, 0.54, 0.29), 0.32, 1.0),
                       'Kupfer': ((0.62, 0.40, 0.32), 0.36, 1.0)}.get(name, ((0.33, 0.32, 0.31), 0.42, 1.0))   # wie ABZIEHBILD (teilwaffe.ts)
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

def baue(kopf, schaft, material='altstahl', haertung='zaeh', wicklung=None, brand=None, kerben=0, hofzeichen=False, schmiedmarke=False, beschlag=None, meister=False):
    wurzel = bpy.data.objects.new(f'Bau-{kopf}-{schaft}', None); bpy.context.scene.collection.objects.link(wurzel)
    k, s = VORLAGE[f'Teil_axt_kopf_{kopf}'], VORLAGE[f'Teil_axt_schaft_{schaft}']
    kopfY = s['anker_kopf_m'] + k['sitz_m']
    saege = kopfY + 0.0012 if k['sitz_m'] > 0 else None
    teile = [kopie(s.name, wurzel, saege=saege), kopie(k.name, wurzel, kopfY)]
    for n in ([f'Gestalt_axt_wicklung_{wicklung}_{schaft}'] if wicklung else []) + ([f'Gestalt_axt_brand_{brand}_{schaft}'] if brand else []) + ([f'Gestalt_axt_beschlag_{beschlag}_{schaft}'] if beschlag else []):
        teile.append(kopie(n, wurzel))
    kz = [f'Gestalt_axt_kerbe{i}_{kopf}' for i in range(1, kerben + 1)]
    if hofzeichen: kz.append(f'Gestalt_axt_hofzeichen_{kopf}')
    if schmiedmarke: kz.append(f'Gestalt_axt_schmiedmarke_{kopf}')
    teile += [kopie(n, wurzel, kopfY) for n in kz]
    stoff = teilstoff(material, haertung, meister)
    for o in teile:
        for i, sl in enumerate(o.material_slots):
            n = sl.material.name if sl.material else ''
            o.material_slots[i].material = abziehstoff(n.split('.')[0]) if n.startswith(('Kohle', 'Kerbe', 'Messing', 'Kupfer')) else stoff
    return wurzel, kopfY + min(k['oben_m'], 0.0), s['ende_m']

# ---- Szene wie nahbild.py (D595) ----
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = spp; sc.cycles.use_denoising = True
sc.view_settings.view_transform = 'AgX'
w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
if HIMMEL:   # Himmelsfoto wie `?hdri=1` im Spiel (D265), Stärke 1
    _env = w.node_tree.nodes.new('ShaderNodeTexEnvironment'); _env.image = bpy.data.images.load(HDR)
    w.node_tree.links.new(_env.outputs['Color'], w.node_tree.nodes['Background'].inputs[0]); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
else:
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.42, 0.42, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
vl = sc.view_layers[0]
vl.use_pass_glossy_direct = vl.use_pass_glossy_indirect = vl.use_pass_glossy_color = vl.use_pass_normal = True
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
    pruef = datei.endswith('.png') and not datei.startswith('_')
    if pruef:   # D598: Pässe (Glanz, Normale) für die Messung — Mehrschicht-EXR rendern, die PNG daraus speichern
        st = sc.render.image_settings; alt = (st.media_type, st.file_format, st.color_depth)
        st.media_type = 'MULTI_LAYER_IMAGE'; st.file_format = 'OPEN_EXR_MULTILAYER'; st.color_depth = '32'   # Blender 5: Mehrschicht über media_type
        sc.render.filepath = os.path.join(ordner, '_' + datei[:-4] + '.exr')
        bpy.ops.render.render(write_still=True)
        st.media_type, st.file_format, st.color_depth = alt
        sc.render.filepath = os.path.join(ordner, datei)
        bpy.data.images['Render Result'].save_render(sc.render.filepath)
    else:
        sc.render.filepath = os.path.join(ordner, datei)
        bpy.ops.render.render(write_still=True)
    print('TEILBILD', sc.render.filepath)

def miss(datei, x, z, breite, hoehe, px):
    """D597 R3/R10 im Testbild: rendert dasselbe Bild als Kennbild (Emission: R = Nähe zur Schneide, G = Stahl, B = Waffe)
    und misst die Helligkeit L (0–255, Graustufe des Farbbilds) je Bereich: Kopf ohne Band, Schliffband (Maske ≥ 0,5),
    Holz (Stiel, für R10 der mittlere Stiel z 0,1–0,4 m im Ganzbild)."""
    alt_stoffe = {}
    bm = bpy.data.images.load(os.path.join(karten, 'teile-maske.png')); bm.colorspace_settings.name = 'Non-Color'
    kenn = bpy.data.materials.new('Kennbild'); kenn.use_nodes = True; nt = kenn.node_tree
    for n in list(nt.nodes):
        if n.type != 'OUTPUT_MATERIAL': nt.nodes.remove(n)
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bm; t.interpolation = 'Closest'
    sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(t.outputs['Color'], sep.inputs[0])
    st = nt.nodes.new('ShaderNodeMath'); st.operation = 'GREATER_THAN'; st.inputs[1].default_value = 0.25; nt.links.new(sep.outputs[1], st.inputs[0])
    cc = nt.nodes.new('ShaderNodeCombineColor'); nt.links.new(sep.outputs[0], cc.inputs[0]); nt.links.new(st.outputs[0], cc.inputs[1]); cc.inputs[2].default_value = 1.0
    em = nt.nodes.new('ShaderNodeEmission'); nt.links.new(cc.outputs[0], em.inputs[0])
    nt.links.new(em.outputs[0], nt.nodes['Material Output'].inputs[0])
    for o in bpy.data.objects:
        if o.type == 'MESH' and not o.hide_render and o.parent is not None:
            alt_stoffe[o.name] = [sl.material for sl in o.material_slots]
            for sl in o.material_slots: sl.material = kenn
    wf = w.node_tree.nodes['Background'].inputs[1].default_value; w.node_tree.nodes['Background'].inputs[1].default_value = 0.0
    vt, sp_, dn = sc.view_settings.view_transform, sc.cycles.samples, sc.cycles.use_denoising
    sc.view_settings.view_transform = 'Standard'; sc.cycles.samples = 1; sc.cycles.use_denoising = False; sc.cycles.filter_width = 0.01
    sonne.hide_render = True
    bild('_kenn.png', x, z, breite, hoehe, px)
    # D598: Rauheit als Kennbild (Emission = G der Rauheits-/Metallkarte des Teilstoffs, linear)
    rau_img = next((n.image for sl in alt_stoffe.values() for m_ in sl if m_ and m_.name.startswith('Teilstoff-')
                    for n in m_.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.name.startswith('orm-')), None)
    if rau_img is not None:
        rk = bpy.data.materials.new('Rauheitsbild'); rk.use_nodes = True; nr = rk.node_tree
        for n in list(nr.nodes):
            if n.type != 'OUTPUT_MATERIAL': nr.nodes.remove(n)
        tr = nr.nodes.new('ShaderNodeTexImage'); tr.image = rau_img; tr.interpolation = 'Closest'
        sr = nr.nodes.new('ShaderNodeSeparateColor'); nr.links.new(tr.outputs['Color'], sr.inputs[0])
        er = nr.nodes.new('ShaderNodeEmission'); nr.links.new(sr.outputs[1], er.inputs[0]); nr.links.new(er.outputs[0], nr.nodes['Material Output'].inputs[0])
        for n in alt_stoffe:
            for sl in bpy.data.objects[n].material_slots: sl.material = rk
        st_ = sc.render.image_settings; alt_ = (st_.file_format, st_.color_depth)
        st_.file_format = 'OPEN_EXR'; st_.color_depth = '32'
        bild('_rau.exr', x, z, breite, hoehe, px)
        st_.file_format, st_.color_depth = alt_
    sonne.hide_render = False; sc.cycles.filter_width = 1.5
    sc.view_settings.view_transform, sc.cycles.samples, sc.cycles.use_denoising = vt, sp_, dn
    w.node_tree.nodes['Background'].inputs[1].default_value = wf
    for n, sl in alt_stoffe.items():
        for i, m_ in enumerate(sl): bpy.data.objects[n].material_slots[i].material = m_
    def px_(dn):
        i = bpy.data.images.load(os.path.join(ordner, dn)); b_, h_ = i.size
        a_ = np.array(i.pixels[:], dtype=np.float32).reshape(h_, b_, 4)[::-1]; bpy.data.images.remove(i); return a_
    k_ = px_('_kenn.png'); k_[..., 0] = lin(k_[..., 0])   # PNG trägt sRGB, die Maske ist linear
    f_ = px_(datei)
    L = (0.299 * f_[..., 0] + 0.587 * f_[..., 1] + 0.114 * f_[..., 2]) * 255   # wie PIL „L“ (sRGB-Werte der PNG)
    waffe = k_[..., 2] > 0.5; stahl = waffe & (k_[..., 1] > 0.5); holz = waffe & (k_[..., 1] < 0.5)
    band = stahl & (k_[..., 0] >= 0.5); kopf = stahl & (k_[..., 0] < 0.45)
    if breite > 0.5:   # Ganzbild: Stielmitte z 0,1–0,4 m (Welt-x nach der Drehung = Modell-z)
        sx = np.linspace(x - breite / 2, x + breite / 2, L.shape[1])[None, :].repeat(L.shape[0], 0)
        holz = holz & (sx > 0.10) & (sx < 0.40)
    med = lambda m_: float(np.median(L[m_])) if m_.any() else None
    mb, mk, mh = med(band), med(kopf), med(holz)
    flaeche = stahl.sum()
    hell = float(((L > 0.8 * mb) & stahl).sum() / flaeche) if mb and flaeche else None
    # D600: `hell_anteil` zählt seit D596 über den ganzen Stahl (Band eingeschlossen) — R3 sagt „der Kopffläche“. Beide
    # Zahlen ausgeben; R3 (neu, D600) prüft `hell_anteil` (Stahl) gegen die Fotos, `hell_kopf` ist die Glanzfläche ohne Band.
    hell_kopf = float(((L > 0.8 * mb) & kopf).sum() / kopf.sum()) if mb and kopf.any() else None
    erg = dict(L_kopf=mk, L_band=mb, L_holz=mh, kopf_band=(mk / mb) if mk and mb else None, kopf_holz=(mk / mh) if mk and mh else None,
               hell_anteil=hell, hell_kopf=hell_kopf, px_kopf=int(kopf.sum()), px_band=int(band.sum()), px_holz=int(holz.sum()))
    erg.update(miss_glanz(datei, waffe, stahl, kopf, band, holz))
    return erg


def _exr(datei):
    """Mehrschicht-EXR → {Pass: Feld (h, b, Kanäle)} (OpenImageIO aus Blender), oben = Zeile 0 wie die PNG-Messung.
    Blender 5 schreibt je Pass einen Teil (multipart): alle Teile lesen; Passnamen kurz wie in Python (`GlossDir`)."""
    import OpenImageIO as oiio
    kurz = {'Glossy Direct': 'GlossDir', 'Glossy Indirect': 'GlossInd', 'Glossy Color': 'GlossCol'}
    i = oiio.ImageInput.open(datei); aus = {}; teil = 0
    while i.seek_subimage(teil, 0):
        spec = i.spec(); a = i.read_image(format='float')
        for c, name in enumerate(spec.channelnames):
            teile = name.split('.'); pas = '.'.join(teile[-2:-1]) or 'Combined'
            aus.setdefault(kurz.get(pas, pas), []).append(a[..., c])
        teil += 1
    i.close()
    return {k: np.stack(v, -1) for k, v in aus.items()}


def _gauss(g, sigma):
    h, b = g.shape
    fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.rfftfreq(b)[None, :]
    return np.fft.irfft2(np.fft.rfft2(g) * np.exp(-2 * (np.pi * sigma) ** 2 * (fx ** 2 + fy ** 2)), s=g.shape)


def miss_glanz(datei, waffe, stahl, kopf, band, holz):
    """D598 — mehr als Helligkeit (Flo: „matt und knetig“):
      * **Glanzlicht-Anteil**: Anteil der Stahlpixel, deren Glanzbeitrag (Cycles-Pässe GlossDir + GlossInd, × GlossCol) über
        dem 1,5-Fachen des Stahl-Medians der Gesamthelligkeit liegt — so viel Fläche blitzt; dazu der mittlere Glanzanteil
        (Glanz / gesamt) je Zone;
      * **Rauheit im Bild**: Median, Streuung σ und Anteil < 0,30 der Rauheit, wie sie im Bild liegt (Kennbild `_rau.exr`);
      * **Kantenschärfe**: Normalenknick je Pixel (Grad) aus dem Normal-Pass — p95 und Anteil Pixel > 8° auf der Waffe ohne
        die Silhouette (2 px eingerückt); an der Silhouette die mittlere Gradientenstärke der Helligkeit (L/px)."""
    erg = {}
    pfad = os.path.join(ordner, '_' + datei[:-4] + '.exr')
    if not os.path.exists(pfad): return erg
    p = _exr(pfad)
    lum = lambda c: 0.2126 * c[..., 0] + 0.7152 * c[..., 1] + 0.0722 * c[..., 2]
    if all(k in p for k in ('GlossDir', 'GlossInd', 'GlossCol', 'Combined')):
        glanz = lum((p['GlossDir'][..., :3] + p['GlossInd'][..., :3]) * p['GlossCol'][..., :3]); ges = lum(p['Combined'][..., :3])
        ref = float(np.median(ges[stahl])) if stahl.any() else 1.0
        erg['glanz_anteil_stahl'] = float((glanz[stahl] > 1.5 * ref).mean()) if stahl.any() else None
        erg['glanz_anteil_kopf'] = float((glanz[kopf] > 1.5 * ref).mean()) if kopf.any() else None
        for zn, m_ in (('kopf', kopf), ('band', band), ('holz', holz)):
            erg[f'glanzquote_{zn}'] = float(np.median(glanz[m_] / np.maximum(ges[m_], 1e-4))) if m_.any() else None
    if 'Normal' in p:
        n = p['Normal'][..., :3]
        innen = waffe.copy()
        for _ in range(2):
            innen = innen & np.roll(innen, 1, 0) & np.roll(innen, -1, 0) & np.roll(innen, 1, 1) & np.roll(innen, -1, 1)
        knick = np.degrees(np.arccos(np.clip(np.minimum(np.einsum('hwc,hwc->hw', n, np.roll(n, 1, 1)), np.einsum('hwc,hwc->hw', n, np.roll(n, 1, 0))), -1, 1)))
        innen = innen & np.roll(innen, 1, 1) & np.roll(innen, 1, 0)
        if innen.any():
            erg['knick_p95_grad'] = float(np.percentile(knick[innen], 95))
            erg['knick_anteil_8grad'] = float((knick[innen] > 8).mean())
            ks = innen & stahl
            if ks.any():
                erg['knick_p95_stahl'] = float(np.percentile(knick[ks], 95)); erg['knick_anteil_8grad_stahl'] = float((knick[ks] > 8).mean())
        ges = lum(p['Combined'][..., :3]) if 'Combined' in p else None
        if ges is not None:
            g = np.hypot(ges - np.roll(ges, 1, 1), ges - np.roll(ges, 1, 0))
            rand_ = waffe & ~(waffe & np.roll(waffe, 1, 0) & np.roll(waffe, -1, 0) & np.roll(waffe, 1, 1) & np.roll(waffe, -1, 1))
            erg['silhouette_gradient'] = float(g[rand_].mean() / max(float(np.median(ges[waffe])), 1e-4)) if rand_.any() else None
    rp = os.path.join(ordner, '_rau.exr')
    if os.path.exists(rp):
        r = _exr(rp)
        rr = next(iter(r.values()))[..., 0]
        for zn, m_ in (('stahl', stahl), ('kopf', kopf), ('band', band), ('holz', holz)):
            if m_.any():
                erg[f'rau_median_{zn}'] = float(np.median(rr[m_])); erg[f'rau_sigma_{zn}'] = float(rr[m_].std())
                erg[f'rau_unter030_{zn}'] = float((rr[m_] < 0.30).mean())
    return erg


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
            bild(f'material-{material}-{haertung}.png', -0.29, 0.07, 0.30, 0.20, 700)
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
    # Stufe 1 = Altstahl wie gefunden; Stufe 3 = neue Stahlschneide auf dem alten Kopf, schwarz geschmiedet (A-74 (1), (3))
    messung = {}
    for stufe, material, haertung in (('1', 'altstahl', 'zaeh'), ('3', 'federstahl', 'hart')):
        w_, *_ = baue('spaltkopf', 'mittel', material, haertung)
        w_.rotation_euler = LIEGEND
        bild(f'nah-stufe{stufe}.png', -0.29, 0.07, 0.30, 0.20, 1000)
        messung[f'nah{stufe}'] = miss(f'nah-stufe{stufe}.png', -0.29, 0.07, 0.30, 0.20, 1000)
        bild(f'ganz-stufe{stufe}.png', 0.15, 0.03, 1.10, 0.26, 2000)
        messung[f'ganz{stufe}'] = miss(f'ganz-stufe{stufe}.png', 0.15, 0.03, 1.10, 0.26, 2000)
        # von oben auf die Schneide: zeigt Wangen und Bart in der Dicke (A-71: „von der Seite eine Platte“)
        cam.rotation_euler = (0, 0, 0)
        bild(f'nah-stufe{stufe}-oben.png', -0.29, 0.0, 0.30, 0.20, 1000, z_kamera=1.0)
        cam.rotation_euler = (math.radians(90), 0, 0)
        weg(w_)
    for k, e in messung.items():   # D600: R3 je Stufe (nur unter `himmel` gültig)
        r = R3[k[-1]]; kb, hk = e.get('kopf_band'), e.get('hell_kopf')
        ok = kb is not None and hk is not None and r['kopf_band'][0] <= kb <= r['kopf_band'][1] and hk <= r['hell_kopf']
        e['r3'] = dict(grenzen=r, erfuellt=bool(ok), licht='himmel' if HIMMEL else 'grau (R3 gilt nur unter himmel)')
        print(f"R3 {k}: Kopf:Band {kb} ({r['kopf_band'][0]:.2f}-{r['kopf_band'][1]:.2f}), hell Kopf {hk} (<= {r['hell_kopf']:.2f})"
              f" -> {'erfuellt' if ok else 'VERLETZT'}{'' if HIMMEL else ' (graues Licht, nur Vergleich)'}")
    json.dump(messung, open(os.path.join(ordner, 'messung.json'), 'w'), indent=1)
    print('MESSUNG', json.dumps(messung))
elif modus == 'spektakel':
    # D599: (1) Varianten-Übersicht stehend — vom Fundstück bis zum Meisterstück; (2) dieselben Bauten klein, im Massstab
    # 10 m Abstand (Kamera 50° senkrecht, 1080 px hoch: 116 px je Meter) — liest die Silhouette?; (3) Nahbilder
    # Meisterstück, Härtling, Federstahl, Bartaxt; (4) Schneide ganz nah (6 × 4 cm): Federstahl gegen Härtling.
    neu = any(n.startswith('Gestalt_axt_beschlag_') for n in VORLAGE)   # Vorher-Stand (D598) ohne Ziernägel
    reihe = [dict(kopf='spaltkopf', schaft='mittel'),
             dict(kopf='spaltkopf', schaft='mittel', material='federstahl', haertung='hart'),
             dict(kopf='spaltkopf', schaft='mittel', material='haertlingsschneide', haertung='hart', wicklung='leder'),
             dict(kopf='bartaxt', schaft='lang', material='federstahl', haertung='hart', meister=True, beschlag='messing', wicklung='leder', kerben=3, schmiedmarke=True),
             dict(kopf='bartaxt', schaft='mittel', wicklung='kabel', brand='spirale'),
             dict(kopf='breitbeil', schaft='lang', material='einsatzgehaertet', beschlag='kupfer', wicklung='schnur'),
             dict(kopf='hammerkopf', schaft='mittel', material='federstahl', haertung='federnd', brand='ringe')]
    abst = 0.40; ausmass = []
    for i, g in enumerate(reihe):
        if not neu: g = {k: v for k, v in g.items() if k not in ('beschlag', 'meister')}
        w_, spitze, ende = baue(**g)
        w_.rotation_euler = STEHEND; w_.location = (i * abst, 0, 0)
        ausmass.append((spitze, ende))
    lo = min(-e for s, e in ausmass); hi = max(-s for s, e in ausmass)
    mx = (len(reihe) - 1) * abst / 2 + 0.1; mz = (lo + hi) / 2; br = len(reihe) * abst + 0.2; ho = hi - lo + 0.08
    bild('uebersicht.png', mx, mz, br, ho, 2800)
    sc.cycles.samples = 16
    bild('distanz10m.png', mx, mz, br, ho, round(116 * br))   # 116 px je Meter = 10 m Abstand bei 50° und 1080 px
    sc.cycles.samples = spp
    for o in [o for o in bpy.data.objects if o.name.startswith('Bau-')]: weg(o)
    for name, g in (('meister', dict(material='federstahl', haertung='hart', **({'meister': True} if neu else {}))),
                    ('haertling', dict(material='haertlingsschneide', haertung='hart')),
                    ('federstahl', dict(material='federstahl', haertung='hart'))):
        w_, *_ = baue('spaltkopf', 'mittel', **g); w_.rotation_euler = LIEGEND
        bild(f'nah-{name}.png', -0.29, 0.07, 0.30, 0.20, 1000)
        bild(f'schneide-{name}.png', -0.30, 0.142, 0.06, 0.04, 800)   # Sichelmitte: Modell z 0,05, Schneide oben im Bild (x −0,156)
        weg(w_)
    w_, *_ = baue('bartaxt', 'lang', 'federstahl', 'hart', kerben=3, schmiedmarke=True, **({'meister': True, 'beschlag': 'messing'} if neu else {}))
    w_.rotation_euler = LIEGEND
    bild('nah-bartaxt.png', -0.46, 0.07, 0.34, 0.24, 1000)
    weg(w_)
elif modus == 'karte':
    # D598: Feinstruktur-Energie der Karte je Zone (ohne Render): Hochpass (Karte − Gauss σ 4 px ≈ 1,8 mm bei 2048²) als
    # Effektivwert — Albedo in L* (CIELAB, 0–100), Normalkarte als Neigung in Grad; dazu Rauheit (Median, σ) je Zone.
    # Zonen aus der Maske: Band (Stahl, R ≥ 0,5), Kopf (Stahl, R < 0,45), Holz (kein Stahl, Albedo R > G > B, Metall < 0,1).
    R_ = FARBE.shape[0]
    alb = FARBE_LIN @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    Lstern = np.where(alb > 0.008856, 116 * np.cbrt(alb) - 16, 903.3 * alb)
    nk = lade('normal')[0][..., :3] * 2 - 1
    neig = np.degrees(np.arctan2(np.hypot(nk[..., 0], nk[..., 1]), np.maximum(nk[..., 2], 1e-3)))
    rau = ORM[..., 1]; met = ORM[..., 2]
    st = MASKE[..., 1] >= 0.25
    zonen = {'band': st & (MASKE[..., 0] >= 0.5), 'kopf': st & (MASKE[..., 0] < 0.45),
             'holz': ~st & (FARBE_LIN[..., 0] > FARBE_LIN[..., 1]) & (FARBE_LIN[..., 1] > FARBE_LIN[..., 2]) & (met < 0.1) & (FARBE_LIN[..., 0] > 0.03)}
    sig = 4 * R_ / 2048
    hp_L = Lstern - _gauss(Lstern, sig); hp_n = nk - np.stack([_gauss(nk[..., c], sig) for c in range(3)], -1)
    hp_nw = np.degrees(np.hypot(hp_n[..., 0], hp_n[..., 1]))
    erg = {}
    for zn, m_ in zonen.items():
        if not m_.any(): continue
        erg[zn] = dict(px=int(m_.sum()), hochpass_L=float(np.sqrt((hp_L[m_] ** 2).mean())), hochpass_normal_grad=float(np.sqrt((hp_nw[m_] ** 2).mean())),
                       neigung_p95_grad=float(np.percentile(neig[m_], 95)), rau_median=float(np.median(rau[m_])), rau_sigma=float(rau[m_].std()),
                       rau_p05=float(np.percentile(rau[m_], 5)), rau_p95=float(np.percentile(rau[m_], 95)))
    json.dump(erg, open(os.path.join(ordner, 'karte.json'), 'w'), indent=1)
    print('KARTE', json.dumps(erg))
