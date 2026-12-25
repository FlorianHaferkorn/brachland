"""
BRACHLAND — feine Waffen fürs Spiel (D1320, `?waffenfein=1`): Form, Substanz und Texturen, zuerst die Klinge.

    blender --background --factory-startup --python tools/waffenfein.py -- klinge <ordner> [stufe,…]
    node tools/waffenfein_pack.mjs <ordner> public/figuren/kampf/fein

Je Waffe zwei Netze aus denselben Schnitten: ein **leichtes** fürs Spiel (ein Bildraum, von Hand ausgelegt) und ein
**dichtes** mit Fasen, Schnurwulsten, Naht und Scharten. Die prozeduralen Stoffe aus `waffenframe.py` (Zielbild D477)
liegen auf dem dichten Netz und werden in Farbe, Rauheit, Metall, Hohlraum und Relief gebacken. Spitze, Ende und Griff
im Ursprung kommen aus `waffenmodelle.py` (`ALT`) und werden geprüft, die Masse aus dem Volumen auch (`ANKER`).

Schmiedestufen der Klinge: 0 Fundstück (Rostnarben, stumpf, Scharten, altes Leder), 1 geschärft (Rost herunter, Fase
blank, Narben bleiben), 2 gehärtet (Härtelinie, dunkler Rücken, neues Leder), 3 meisterlich (eigene Länge `Klinge3`,
schmale Kehle bis weit hinaus, gebläutes Gefäss, Drahtwicklung).
"""
import bmesh, bpy, json, math, os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import waffenframe as W

BILD = (2048, 512)
SPITZE_ENDE = {'Klinge': (-0.765, 0.135), 'Klinge3': (-0.851, 0.099)}      # wie `waffenmodelle.ALT`: Spielwerte
DICHTE = {'stahl': 7850, 'gefaess': 7850, 'griff': 720}
UNTER = -0.085                                                            # Ansatz der Klinge = Unterkante Parierstange

# Kein Mikrorauschen (ADR-0018): feiner als 2,5 mm trägt der Bildraum nicht, es würde zu Griess.
_ort = W.N.ort
# Die Rostnarben (dort 420) werden 6 mm grosse Zellen: einzelne Löcher, die man sieht, statt Pfeffer.
W.N.ort = lambda s, skala=(1, 1, 1): _ort(s, (165.0,) * 3 if tuple(skala) == (420, 420, 420) else tuple(min(400.0, w) for w in skala))


class Netz:
    """Teile aus geschlossenen Ringen, ohne Deckel (Enden laufen spitz zu oder stecken im Nachbarn; ein Deckel ohne Fläche im Bildraum gab grelle Punkte); jeder Teil bekommt ein Rechteck im Bildraum (Pixel): u längs, v um den Ring."""
    def __init__(s, name): s.name, s.bm, s.mats, s.masse = name, bmesh.new(), [], {}; s.uv = s.bm.loops.layers.uv.new('UVMap')

    def teil(s, art, ringe, mat, feld, tausch=False, hart=()):
        if mat not in s.mats: s.mats.append(mat)
        i = s.mats.index(mat); n = len(ringe[0]); vor = len(s.bm.faces)
        reihen = [[s.bm.verts.new(p) for p in r] for r in ringe]
        lang = [0.0]
        for a, b in zip(ringe, ringe[1:]): lang.append(lang[-1] + max(1e-6, sum(math.dist(p, q) for p, q in zip(a, b)) / n))
        weit = max(ringe, key=lambda r: sum(math.dist(r[k], r[(k + 1) % n]) for k in range(n)))
        um = [0.0]
        for k in range(n): um.append(um[-1] + math.dist(weit[k], weit[(k + 1) % n]))
        x, y, b, h = feld
        def ort(r, k):
            u, v = lang[r] / lang[-1], um[k] / um[-1]
            if tausch: u, v = v, u
            return ((x + u * b) / BILD[0], 1 - (y + v * h) / BILD[1])
        neu = []
        for r in range(len(reihen) - 1):
            for k in range(n):
                f = s.bm.faces.new((reihen[r][k], reihen[r][(k + 1) % n], reihen[r + 1][(k + 1) % n], reihen[r + 1][k]))
                f.material_index = i; f.smooth = True; neu.append(f)
                for l, (rr, kk) in zip(f.loops, ((r, k), (r, k + 1), (r + 1, k + 1), (r + 1, k))): l[s.uv].uv = ort(rr, kk)
        bmesh.ops.recalc_face_normals(s.bm, faces=neu)
        t = bmesh.new(); t.from_mesh(_mesh(ringe)); s.masse[art] = s.masse.get(art, 0) + abs(t.calc_volume()) * DICHTE[art]; t.free()

    def fertig(s):
        me = bpy.data.meshes.new(s.name); s.bm.to_mesh(me); s.bm.free()
        for m in s.mats: me.materials.append(m)
        o = bpy.data.objects.new(s.name, me); bpy.context.scene.collection.objects.link(o); return o


def _mesh(ringe):
    n = len(ringe[0]); me = bpy.data.meshes.new('masse')
    fl = [(r * n + k, r * n + (k + 1) % n, (r + 1) * n + (k + 1) % n, (r + 1) * n + k) for r in range(len(ringe) - 1) for k in range(n)]
    me.from_pydata([p for r in ringe for p in r], [], fl + [tuple(range(n))[::-1], tuple(range((len(ringe) - 1) * n, len(ringe) * n))]); return me


def stoff_leder(name, farbe, abgegriffen, draht, z0, z1):
    """Glattleder, nass über Schnur gezogen: Narbung in Wolken, blank gegriffene Wülste, vernähte Kante auf einer
    Schmalseite (+x), bei Stufe 3 dazu Eisendraht in den Tälern."""
    m, nt, b = W._nt(name); k = W.N(nt)
    tc = k.k('ShaderNodeTexCoord'); x = k.k('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], x.inputs[0])
    wolke = k.rauschen((30, 30, 16), 1, 4, .6); narbung = k.rauschen((150, 150, 150), 1, 2, .5); schmier = k.rauschen((90, 90, 14), 1, 3, .6)
    grat, tal = k.kante(.505, .57), k.kehle(.42, .495)
    c = k.mix(k.bereich(wolke, .3, .7), farbe, tuple(w * .55 for w in farbe))
    c = k.mix(k.math('MULTIPLY', k.math('MULTIPLY', grat, k.bereich(schmier, .3, .6)), abgegriffen), c, tuple(min(1, w * 1.9 + .008) for w in farbe))
    c = k.mix(k.math('MULTIPLY', tal, .8), c, tuple(w * .22 for w in farbe))
    # Naht: zwei Lederkanten stossen, helle gewachste Stiche schräg darüber, 7 mm je Stich
    seite = k.bereich(x.outputs['X'], .004, .008); y = k.math('ABSOLUTE', x.outputs['Y'])
    fuge = k.math('MULTIPLY', seite, k.math('SUBTRACT', 1, k.bereich(y, .0002, .0008)))
    lauf = k.math('ABSOLUTE', k.math('SUBTRACT', k.math('FRACT', k.math('DIVIDE', k.math('ADD', x.outputs['Z'], k.math('MULTIPLY', x.outputs['Y'], .6)), .007)), .5))
    stich = k.math('MULTIPLY', k.math('MULTIPLY', seite, k.math('SUBTRACT', 1, k.bereich(y, .0021, .0027))), k.math('SUBTRACT', 1, k.bereich(lauf, .09, .15)))
    c = k.mix(fuge, c, (.012, .008, .006)); c = k.mix(stich, c, (.30, .22, .13))
    k.setze(b.inputs['Base Color'], c); k.setze(b.inputs['Metallic'], 0.0)
    k.setze(b.inputs['Roughness'], k.mixf(k.math('MULTIPLY', grat, abgegriffen), k.math('ADD', .56, k.math('MULTIPLY', wolke, .22)), .34))
    k.relief(b, k.math('ADD', k.math('MULTIPLY', narbung, .30), k.math('ADD', k.math('MULTIPLY', fuge, -1.6), k.math('MULTIPLY', stich, 1.3))), .55, .0009)
    return m


STUFEN = {
    0: dict(grund=0.4, rau=(0.46, 0.74), modell='Klinge', stahl=dict(schneide=.0007, rost=.75, narben=1.0, hell=(.30, .29, .28)), gef=dict(rost=.95), leder=(.085, .045, .024), griffig=.95, scharten=1.0),
    1: dict(grund=0.62, rau=(0.37, 0.6), modell='Klinge', stahl=dict(schneide=.0013, rost=.22, narben=.55, hell=(.47, .475, .48)), gef=dict(rost=.45), leder=(.085, .045, .024), griffig=.8, scharten=.3),
    2: dict(haerte=1, grund=0.72, rau=(0.32, 0.5), modell='Klinge', stahl=dict(schneide=.0015, rost=.05, narben=.25, hell=(.40, .42, .455)), gef=dict(rost=.12), leder=(.098, .036, .019), griffig=.35, scharten=0),
    3: dict(grund=0.95, daempf=.66, rau=(0.27, 0.45), modell='Klinge3', stahl=dict(schneide=.0016, rost=0.0, narben=0.0, hell=(.56, .57, .585)), gef=None, leder=(.050, .030, .022), griffig=.25, scharten=0),
}
SCHARTEN = ((-.31, -1, .0013), (-.335, -1, .0007), (-.475, 1, .0011), (-.56, -1, .0009), (-.61, 1, .0016))   # z, Seite, Tiefe


def klinge(stufe, dicht):
    s = STUFEN[stufe]; spitze, ende = SPITZE_ENDE[s['modell']]; L = UNTER - spitze; fein = 6 if dicht else 1
    N = 36 if dicht else 12
    netz = Netz(s['modell'] if not dicht else 'dicht')
    stahl = W.mat_stahl2('FeinSteel', 'klinge', ansatz=UNTER, **s['stahl'])
    if s['gef'] is None: eisen = W.mat_stahl2('FeinGriff', 'klinge', blau=(.055, .062, .095), rost=0.0)
    else: eisen = W.mat_stahl2('FeinGriff', 'schmiede', **s['gef'])
    meister = stufe == 3
    # Klinge: Breite, Dicke, Kehle über die Länge; Stufe 3 schlanker, Kehle bis 75 %
    st = [(0, .0445, .0064, .62), (.3, .040, .0056, .62), (.6, .0345, .0047, .55), (.75, .0315, .0042, 0), (.88, .0265, .0034, 0), (.955, .0165, .0028, 0), (1, .0012, .0014, 0)] if meister else \
         [(0, .046, .0066, .55), (.3, .041, .0056, .55), (.55, .037, .0048, .35), (.62, .0355, .0045, 0), (.86, .030, .0034, 0), (.95, .019, .0028, 0), (1, .0012, .0015, 0)]
    form = W._glatt(st, 24)
    us = {i / (32 * fein) for i in range(32 * fein + 1)} | {.955, .975, .99}
    tief = [(z, se, t * s['scharten']) for z, se, t in SCHARTEN] if s['scharten'] else []
    for z, _, _ in tief: us |= {(UNTER - z + d) / L for d in (-.003, -.0012, 0, .0012, .003)}
    ringe = []
    for u in sorted(us, reverse=True):
        br, d, ke = (float(np.interp(u, [f[0] for f in form], [f[i] for f in form])) for i in (1, 2, 3)); z = UNTER - u * L
        r = []
        for x, y in W.profil_klinge(br, d, 'zwei', kehle=max(0.0, ke), n=N):
            for sz, se, t in tief:
                w = max(0.0, 1 - abs(z - sz) / .0025) * t
                if x * se > br / 2 - w: x = se * (br / 2 - w)
            r.append((x, y, z))
        ringe.append(r)
    netz.teil('stahl', ringe, stahl, (4, 3, 2040, 286))
    # Parierstange: leicht zur Klinge geschwungen, Enden kolbig, Mitte als Block mit Grat
    par = [(-.098, .0030, .0028), (-.0945, .0056, .0050), (-.088, .0066, .0057), (-.078, .0050, .0044), (-.045, .0048, .0046), (-.016, .0062, .0060), (0, .0086, .0074),
           (.016, .0062, .0060), (.045, .0048, .0046), (.078, .0050, .0044), (.088, .0066, .0057), (.0945, .0056, .0050), (.098, .0030, .0028)]
    ringe = [[(t, y, UNTER + .0068 + x - 9.0 * t * t * .09 * (1.0 if meister else .55)) for x, y in W.profil_ellipse(rx, ry, 18 if dicht else 7, e=3.0)] for t, rx, ry in [(-.0985, .0002, .0002), *W._glatt(par, 6 if dicht else 2), (.0985, .0002, .0002)]]
    netz.teil('gefaess', ringe, eisen, (580, 298, 600, 100))
    # Griff: Holzkern, Schnur, Leder. Fünf Wülste; das Tal dazwischen hält die Finger.
    knauf = .046; go = ende - knauf + .004; gu = UNTER + .0125; leder = stoff_leder('FeinLeder', s['leder'], s['griffig'], meister, gu, go)
    ringe = []; nr = 150 if dicht else 30
    for i in range(nr + 1):
        t = i / nr; z = gu + t * (go - gu)
        r = .0122 + .0028 * math.sin(math.pi * min(1, t * 1.08)) + .0016 * max(0.0, math.cos(2 * math.pi * (t * 5 - .5))) ** 3
        if meister and dicht: r += .00055 * abs(math.sin(math.pi * z / .0032)) * (1 if (t < .13 or t > .87) else 0)
        ringe.append([(x, y, z) for x, y in W.profil_ellipse(r, r * .80, 28 if dicht else 9)])
    netz.teil('griff', ringe, leder, (4, 298, 560, 206))
    if meister:                                           # Drahtwicklung an beiden Enden, Windung an Windung
        for a, e, y in ((gu, gu + .016, 404), (go - .016, go, 440)):
            m = 60 if dicht else 6
            rr = [(a + (e - a) * i / m, .0141 + (.0008 * abs(math.sin(math.pi * (e - a) * i / m / .0016)) if dicht else .0005)) for i in range(m + 1)]
            netz.teil('gefaess', [[(x, yy, z) for x, yy in W.profil_ellipse(r, r * .80, 28 if dicht else 9)] for z, r in rr], eisen, (580, y, 300, 32))
    # Scheibenknauf in der Klingenebene: gewölbte Scheibe mit Kehle und Rand, oben der Vernietknopf der Angel
    zk = ende - .0245; R = .0228
    halb = [(.0001, .0112), (.0009, .0112), (.0070, .0110), (.0100, .0098), (.0125, .0080), (.0165, .0083), (.0205, .0078), (.0224, .0058), (.0228, .0030)]
    prof = [(r * R / .0228, y) for r, y in halb]; prof = prof + [(r, -y) for r, y in reversed(prof)]
    if dicht: prof = [tuple(q) for q in W._glatt(prof, 5)]
    nk = 72 if dicht else 22
    netz.teil('gefaess', [[(r * math.cos(2 * math.pi * k / nk), y, zk + r * math.sin(2 * math.pi * k / nk)) for k in range(nk)] for r, y in prof], eisen, (1200, 298, 440, 206), tausch=True)
    netz.teil('gefaess', [[(x, y, z) for x, y in W.profil_ellipse(r, r * .85, 16 if dicht else 5, e=3)] for z, r in ((ende - .0050, .0062), (ende - .0022, .0058), (ende - .0004, .0040), (ende, .0002))], eisen, (1660, 298, 90, 60))
    return netz


def backe(leicht, dicht, ordner, stufe):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6
    bk = sc.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = .0011; bk.max_ray_distance = .0032; bk.margin = 6; bk.margin_type = 'EXTEND'
    bpy.ops.object.select_all(action='DESELECT'); dicht.select_set(True); leicht.select_set(True); bpy.context.view_layer.objects.active = leicht
    ziele = {}
    for name in ('farbe', 'rau', 'metall', 'hohl', 'relief'):
        im = bpy.data.images.new(name, *BILD, float_buffer=True, is_data=True); im.generated_color = (.5, .5, 1, 1) if name == 'relief' else (0, 0, 0, 1); ziele[name] = im
    knoten = []
    for sl in leicht.material_slots:
        m = bpy.data.materials.new('ziel_' + sl.material.name); m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = t; knoten.append(t); sl.material = m
    def lauf(bild, art, spp):
        for t in knoten: t.image = ziele[bild]
        sc.cycles.samples = spp; bpy.ops.object.bake(type=art, normal_space='TANGENT') if art == 'NORMAL' else bpy.ops.object.bake(type=art)
    lauf('relief', 'NORMAL', 12)
    lauf('hohl', 'AO', 48)
    for bild, sockel in (('farbe', 'Base Color'), ('rau', 'Roughness'), ('metall', 'Metallic')):
        zurueck = []
        for m in {x.material for x in dicht.material_slots}:
            nt = m.node_tree; aus = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); b = nt.nodes['Principled BSDF']
            em = nt.nodes.get('Backlicht') or nt.nodes.new('ShaderNodeEmission'); em.name = 'Backlicht'
            for l in list(em.inputs['Color'].links): nt.links.remove(l)
            q = b.inputs[sockel]
            if q.is_linked: nt.links.new(q.links[0].from_socket, em.inputs['Color'])
            else: w = q.default_value; em.inputs['Color'].default_value = tuple(w) if hasattr(w, '__len__') else (w, w, w, 1)
            nt.links.new(em.outputs[0], aus.inputs['Surface'])
        lauf(bild, 'EMIT', 10)
        for m in {x.material for x in dicht.material_slots}:
            nt = m.node_tree; nt.links.new(nt.nodes['Principled BSDF'].outputs[0], next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL').inputs['Surface'])
    feld = lambda n: np.array(ziele[n].pixels[:], dtype=np.float32).reshape(BILD[1], BILD[0], 4)[..., :3]
    farbe = np.clip(feld('farbe'), 0, 1).copy()
    # Blatt: Der Zielbild-Stahl ist fürs Werkstattlicht gemischt; in der Spielsonne braucht die Patina mehr Tiefe und
    # Zeichnung (`grund` je Stufe), die blanke Schneide bleibt hell.
    blatt = slice(BILD[1] - 292, BILD[1]); fl = farbe[blatt]; hell = fl.mean(-1, keepdims=True); mitte = float(np.median(hell))
    w = np.clip((hell - .46) / .14, 0, 1); w = w * w * (3 - 2 * w)
    farbe[blatt] = np.clip(fl * (w + (1 - w) * STUFEN[stufe]['grund'] * np.clip(hell / mitte, .3, 1.6) ** 1.6), 0, 1)
    farbe[blatt] *= STUFEN[stufe].get('daempf', 1)   # Politur: heller als so stand das ganze Blatt in der Sonne weiss
    if stufe == 3:
        # Drahtwicklung: Eisendraht liegt matter und dunkler als poliertes Gefäss. Knauf: am Pol laufen alle Bildspalten
        # zusammen, das gebackene Relief wird dort zum Stern, also dort glatt.
        farbe[BILD[1] - 474:BILD[1] - 402, 578:884] *= .42
        k = np.arange(206) / 206; glatt = np.clip((.17 - np.minimum(k, 1 - k)) / .05, 0, 1)[:, None, None]
        rel = feld('relief').copy(); f = rel[BILD[1] - 504:BILD[1] - 298, 1196:1644]; f[:] = f * (1 - glatt) + np.array([.5, .5, 1]) * glatt
    else: rel = feld('relief')
    haerte = None
    if STUFEN[stufe].get('haerte'):
        # Härtelinie: Die Ränder sind hart und hell, der federnde Kern dunkler und bläulich; die Grenze läuft in Wellen,
        # wie Lehm und Abschrecken sie ziehen. Zeilen: zwei Seiten zu je 143 Pixeln um den Ring.
        zeile = ((BILD[1] - 1 - np.arange(BILD[1])[blatt] - 3) % 143) / 143; rand = np.minimum(zeile, 1 - zeile)[:, None]
        u = np.arange(BILD[0])[None, :]; welle = .215 + .022 * np.sin(u / 23.0) + .014 * np.sin(u / 9.7 + 1.3) + .012 * np.sin(u / 61.0)
        haerte = np.clip((rand - welle) / .06 + .5, 0, 1); saum = np.exp(-((rand - welle) / .02) ** 2)
        farbe[blatt] *= (1 - haerte[..., None]) * .92 + haerte[..., None] * np.array([.66, .70, .77]) + saum[..., None] * .07
    farbe = np.where(farbe <= .0031308, farbe * 12.92, 1.055 * farbe ** (1 / 2.4) - .055)
    # Rauheit des Blatts je Stufe: gebacken liegt sie bei 0,15–0,55; ein Fundstück ist matt, ein gepflegtes Stück blank.
    rau = feld('rau')[..., 0].copy(); blatt = slice(BILD[1] - 292, BILD[1]); r0, r1 = STUFEN[stufe]['rau']
    rau[blatt] = np.where(rau[blatt] < .7, r0 + (np.clip(rau[blatt], .15, .55) - .15) / .40 * (r1 - r0), rau[blatt])
    if haerte is not None: rau[blatt] += .10 * haerte
    orm = np.stack([np.clip(feld('hohl')[..., 0], .25, 1), np.clip(rau, .08, 1), np.clip(feld('metall')[..., 0], 0, 1)], -1)
    for n, a in (('farbe', farbe), ('orm', orm), ('normal', rel)):
        im = bpy.data.images.new('aus_' + n, *BILD, is_data=True); im.pixels = np.concatenate([a, np.ones((*a.shape[:2], 1), np.float32)], -1).astype(np.float32).ravel()
        im.filepath_raw = os.path.join(ordner, f'klinge-{stufe}-{n}.png'); im.file_format = 'PNG'; im.save()


def main():
    art, ordner, *rest = sys.argv[sys.argv.index('--') + 1:]; assert art == 'klinge'; os.makedirs(ordner, exist_ok=True); ordner = os.path.abspath(ordner)
    for stufe in ([int(x) for x in rest[0].split(',')] if rest else STUFEN):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bau = klinge(stufe, False); name = STUFEN[stufe]['modell']; masse = sum(bau.masse.values()) + .17 * .014 * .005 * 7850   # dazu die Angel im Griff
        leicht, dicht = bau.fertig(), klinge(stufe, True).fertig()
        f = dicht.modifiers.new('Fase', 'BEVEL'); f.width = .00022; f.segments = 2; f.limit_method = 'ANGLE'; f.angle_limit = math.radians(50)
        zs = [v.co.z for v in leicht.data.vertices]; soll = SPITZE_ENDE[name]
        assert abs(min(zs) - soll[0]) < .001 and abs(max(zs) - soll[1]) < .001, ('Länge und Griff müssen bleiben', min(zs), max(zs), soll)
        assert .9 <= masse <= (1.35 if stufe == 3 else 1.3), ('Masse ausserhalb des Ankers', masse)
        print('FEIN %s Stufe %d: %.3f…%.3f m, %.2f kg, %d Dreiecke' % (name, stufe, min(zs), max(zs), masse, sum(len(p.vertices) - 2 for p in leicht.data.polygons)), {k: round(v, 3) for k, v in bau.masse.items()})
        backe(leicht, dicht, ordner, stufe)
        # Zwei Stoffe: Stahl (gerichteter Glanz) und alles übrige; beide teilen die Bilder.
        leicht.data.materials.clear(); [leicht.data.materials.append(bpy.data.materials.new(n)) for n in ('FeinSteel', 'FeinGriff')]
        for p in leicht.data.polygons: p.material_index = min(1, p.material_index)
        leicht['masse_kg'] = round(masse, 3); leicht['stufe'] = stufe; leicht.name = leicht.data.name = name
        bpy.data.objects.remove(dicht, do_unlink=True); bpy.ops.object.select_all(action='DESELECT'); leicht.select_set(True)
        bpy.ops.export_scene.gltf(filepath=os.path.join(ordner, f'klinge-{stufe}.glb'), export_format='GLB', use_selection=True, export_yup=True, export_normals=True, export_texcoords=True, export_extras=True)


main()
