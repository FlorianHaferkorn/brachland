"""
BRACHLAND — Entwurfstafeln für die Waffen (D1321), Schritt 1: Form und Herkunft zur Wahl, nichts davon im Spiel.

    # einmal: public/figuren/kampf/waffen.glb ohne Meshopt und Quantisierung nach <ordner>/heute.glb schreiben
    # (@gltf-transform: `dequantize()`, dann beide Erweiterungen entfernen; Blender liest Meshopt nicht)
    blender --background --factory-startup --python tools/waffenentwurf.py -- <ordner> [waffe,…]
    python3 tools/waffenentwurf.py blatt <ordner>

Je Waffe das heutige Spielmodell und zwei Entwürfe (A, B), gleiche Kamera, gleicher Massstab. Achse wie im Spiel: Spitze bei −z,
rechte Hand im Ursprung, Schneide bei −x. Spitze und Ende bleiben, wo sie sind (Reichweite, D403); die Masse kommt aus
Volumen × Dichte und steht im Protokoll neben der Spanne. Oberflächen sind grob: Gewählt wird die Form.
"""
import sys, os, math, json

WAFFEN = ('klinge', 'axt', 'speer', 'hirschfaenger', 'messer')
KNOTEN = {'klinge': 'Klinge', 'axt': 'Axt', 'speer': 'Speer', 'hirschfaenger': 'Hirschfaenger', 'messer': 'Messer'}
TITEL = {'klinge': 'Klinge', 'axt': 'Spaltaxt vom Bruch', 'speer': 'Saufeder', 'hirschfaenger': 'Hirschfänger', 'messer': 'Langes Messer'}
NAMEN = {'klinge': ('Federblatt', 'Mähder'), 'axt': ('Keiltreiber', 'Spitzaxt'), 'speer': ('Forsthaus', 'Spieß vom Vater'),
         'hirschfaenger': ('Erbstück', 'Waidblatt'), 'messer': ('Werksschneide', 'Erntehaken')}
SPANNE = {'klinge': (.9, 1.3), 'axt': (1.8, 2.6), 'speer': (1.3, 2.2), 'hirschfaenger': (.4, .6), 'messer': (1.2, 1.6)}
# Nahbild: Punkt auf der Achse, Bildbreite in Metern (Kopf, Griff)
NAH = {'klinge': ((-.66, .30), (.03, .30)), 'axt': ((-.21, .44), (.42, .52)), 'speer': ((-1.62, .46), (-.80, .62)), 'hirschfaenger': ((-.36, .30), (.0, .24)), 'messer': ((-.72, .40), (.07, .46))}
HOCH = {'klinge': .21, 'axt': .36, 'speer': .30, 'hirschfaenger': .15, 'messer': .26}   # Bildhöhe in Metern
DICHTE = {'stahl': 7850, 'holz': 690, 'leder': 950, 'messing': 8500, 'horn': 1300, 'kunst': 1250, 'gurt': 1000, 'alu': 2700}


def bauen(ordner, wahl):
    import bpy, bmesh
    from mathutils import Matrix, Vector
    sys.path.insert(0, os.path.join(os.getcwd(), 'tools')); sys.argv = sys.argv[:1]
    import waffenframe as W

    # ───────── Stoffe ─────────
    lager = {}
    def stoff(name):
        if name in lager: return lager[name]
        S = W.mat_stahl2
        m = {'feder': lambda: S('feder', 'klinge', hell=(.36, .36, .37), schneide=.0014, rost=.55, narben=.35),
             'federhaut': lambda: S('federhaut', 'schmiede', rost=.7), 'schmiede': lambda: S('schmiede', 'schmiede', rost=.5),
             'sense': lambda: S('sense', 'klinge', hell=(.42, .43, .45), schneide=.0010, rost=.35), 'blank': lambda: S('blank', 'klinge', hell=(.52, .53, .55), schneide=.0014, rost=.08),
             'axt': lambda: S('axt', 'schmiede', fase_x=(-.075, -.045), rost=.55), 'werk': lambda: glatt('werk', (.50, .52, .54), 1, .27), 'werkdunkel': lambda: glatt('werkdunkel', (.10, .11, .12), 1, .38),
             'esche': lambda: W.mat_holz2('esche', (.50, .34, .19), (.24, .14, .07), (0.0,)), 'eschealt': lambda: W.mat_holz2('eschealt', (.27, .17, .095), (.10, .058, .03), (0.0, -.55), oel=.7),
             'hainbuche': lambda: W.mat_holz2('hainbuche', (.62, .50, .34), (.42, .30, .18), (9.0,), frisch=1), 'zwetschge': lambda: W.mat_holz2('zwetschge', (.17, .080, .048), (.060, .028, .018), (0.0,), oel=.8),
             'leder': lambda: W.mat_leder('leder', (.10, .05, .028)), 'horn': lambda: W.mat_horn('horn', (.50, .38, .24), (.10, .06, .035)), 'messing': lambda: W.mat_messing('messing'),
             'kunst': lambda: glatt('kunst', (.055, .062, .060), 0, .55), 'gruen': lambda: glatt('gruen', (.10, .20, .13), 0, .5), 'gurt': lambda: gurt(), 'rand': lambda: glatt('rand', (.72, .72, .70), 0, .6), 'dunkel': lambda: glatt('dunkel', (.012, .011, .010), 0, .8)}[name]()
        lager[name] = m; return m
    def glatt(name, farbe, metall, rau):
        m, nt, b = W._nt('e_' + name); b.inputs['Base Color'].default_value = (*farbe, 1); b.inputs['Metallic'].default_value = metall; b.inputs['Roughness'].default_value = rau; return m
    def gurt():
        m, nt, b = W._nt('e_gurt'); k = W.N(nt); z = k.z(); s = k.math('FRACT', k.math('MULTIPLY', z, 1 / .021)); f = k.rauschen((900, 900, 900), 1, 2, .5)
        kante = k.bereich(k.math('ABSOLUTE', k.math('SUBTRACT', s, .5)), .40, .47); k.setze(b.inputs['Base Color'], k.mix(kante, k.mix(f, (.075, .080, .072), (.15, .155, .14)), (.02, .02, .018)))
        b.inputs['Roughness'].default_value = .85; k.relief(b, k.math('SUBTRACT', f, k.math('MULTIPLY', kante, 3)), .5, .0008); return m

    # ───────── Formen ─────────
    class Stueck:
        def __init__(s, name): s.name, s.teile, s.masse = name, [], 0.0
        def dazu(s, bm, mat, dichte, weich=35, fase=.0004, anteil=1.0):
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces); s.masse += abs(bm.calc_volume()) * DICHTE[dichte] * anteil
            me = bpy.data.meshes.new(s.name); bm.to_mesh(me); bm.free(); me.materials.append(stoff(mat)); o = bpy.data.objects.new(s.name, me); bpy.context.scene.collection.objects.link(o)
            for p in me.polygons: p.use_smooth = True
            if fase: f = o.modifiers.new('Fase', 'BEVEL'); f.width = fase; f.segments = 2; f.limit_method = 'ANGLE'; f.angle_limit = math.radians(weich); f.harden_normals = False
            n = o.modifiers.new('Kante', 'EDGE_SPLIT'); n.split_angle = math.radians(max(weich, 38)); s.teile.append(o); return o
        def loch(s, o, x, z, r, tief=.05, lang=0):
            """Loch quer durch (Achse y), `lang` macht ein Langloch."""
            for w in ([0] if not lang else [-lang / 2, lang / 2]):
                bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=r, depth=tief, location=(x, 0, z + w), rotation=(math.pi / 2, 0, 0)); s._weg(o, bpy.context.active_object, math.pi * r * r)
            if lang: bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 0, z), scale=(2 * r, tief, lang)); s._weg(o, bpy.context.active_object, 0)
        def _weg(s, o, c, _):
            m = o.modifiers.new('Loch', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = c; m.solver = 'EXACT'; c.hide_render = True; s.teile.append(c); o.modifiers.move(len(o.modifiers) - 1, 0)

    def loft(schnitte, zu=True):
        bm = bmesh.new(); r = [[bm.verts.new(p) for p in s] for s in schnitte]; n = len(r[0])
        for a, b in zip(r, r[1:]):
            for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
        if zu: bm.faces.new(r[0][::-1]); bm.faces.new(r[-1])
        return bm
    def fein(st, n):
        a, b = min(q[0] for q in st), max(q[0] for q in st); return [(min(b, max(a, q[0])), *q[1:]) for q in W._glatt(st, n)]   # kein Überschwingen über die Enden
    def stab(st, n=14, e=2.0, glatt_=5, mitte=None):
        """Rundstab längs z aus (z, rx, ry[, dx])."""
        return loft([[(x, y, q[0]) for x, y in W.profil_ellipse(q[1], q[2], n, dx=(q[3] if len(q) > 3 else 0), e=e)] for q in (fein(st, glatt_) if glatt_ else st)])
    def dreh(bm, winkel, achse, ort=(0, 0, 0)): bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(winkel), 3, achse)); bmesh.ops.translate(bm, verts=bm.verts, vec=ort); return bm
    def platte(umriss, dicke, y=0.0):
        """Umriss (x, z) als Platte der Stärke `dicke`; für Teile mit Zähnen, Haken, Ecken."""
        bm = bmesh.new(); a = [bm.verts.new((x, y - dicke / 2, z)) for x, z in umriss]; b = [bm.verts.new((x, y + dicke / 2, z)) for x, z in umriss]; n = len(a)
        bm.faces.new(a); bm.faces.new(b[::-1]); [bm.faces.new((a[k], b[k], b[(k + 1) % n], a[(k + 1) % n])) for k in range(n)]; return bm
    def blatt(st, schliff=.45, kehle=0.0, wo=.72, n=7, zwei=False, ab=.04, bis=.75):
        """Klinge aus (z, Schneide x, Rücken x, Dicke): einschneidig mit Flachschliff bis `schliff` der Breite, sonst zweischneidig."""
        z0, z1 = st[0][0], st[-1][0]; ringe = []
        for q in fein(st, n):
            z, xs, xr, d = q[:4]; w = xr - xs; t = (z - z0) / (z1 - z0); ke = kehle if ab < t < bis else 0
            if zwei: pr = [(0, .0001), (.16, .30 * d), (.40, .47 * d), (.5, .5 * d * (1 - ke)), (.60, .47 * d), (.84, .30 * d), (1, .0001)]
            else: pr = [(0, .0001), (.10, .5 * d * .42), (schliff, .5 * d), (wo - .10, .5 * d), (wo, .5 * d * (1 - ke)), (wo + .10, .5 * d), (1, .5 * d * .92)]
            ringe.append([(xs + u * w, y, z) for u, y in pr] + [(xs + u * w, -y, z) for u, y in reversed(pr)])
        return loft(ringe)
    def niet(s, x, z, dick, r=.0032, mat='messing', dichte='messing'): s.dazu(dreh(stab([(-dick, r * .7, r * .7), (-dick + .0008, r, r), (dick - .0008, r, r), (dick, r * .7, r * .7)], 8, glatt_=0), 90, 'X', (x, 0, z)), mat, dichte, fase=0)
    def band(s, z0, z1, rx, ry, mat, dichte='stahl', d=.0016, dx=0, e=2.0): s.dazu(stab([(z0, rx + d * .6, ry + d * .6, dx), (z0 + .0008, rx + d, ry + d, dx), (z1 - .0008, rx + d, ry + d, dx), (z1, rx + d * .6, ry + d * .6, dx)], 16, e=e, glatt_=0), mat, dichte, fase=0, anteil=min(1, 2.2 * d / rx))
    def wickel(s, z0, z1, rx, ry, mat, dichte, breit=.006, hub=.0009, e=2.0, grund=.18):
        n = max(3, round((z1 - z0) / breit)); st = []
        for i in range(n * 6 + 1): t = i / (n * 6); w = abs(math.sin(math.pi * t * n)) ** .6; st.append((z0 + t * (z1 - z0), rx + hub * w, ry + hub * w))
        s.dazu(stab(st, 16, e=e, glatt_=0), mat, dichte, fase=0, anteil=grund, weich=80)
    def schale(s, st, dicke, spalt, mat, dichte, e=3.0):
        for v in (1, -1):
            ringe = []
            for q in fein(st, 6):
                z, xa, xb = q[:3]; m, r = (xa + xb) / 2, (xb - xa) / 2; ringe.append([(m + r * math.copysign(abs(math.cos(a)) ** (2 / e), math.cos(a)), v * (spalt + dicke * abs(math.sin(a)) ** (2 / e)), z) for a in [math.pi * k / 12 for k in range(13)]])
            s.dazu(loft(ringe), mat, dichte, weich=50)

    # ───────── Entwürfe ─────────
    def klinge_a():
        """Federblatt: Blattfeder eines Hängers. Das gerollte Federauge blieb stehen und ist der Knauf, vor dem Heft sitzt das Loch des Herzbolzens."""
        s = Stueck('klinge_a')
        o = s.dazu(blatt([(z, a, b, d * .86) for z, a, b, d in [(-.765, -.004, .000, .0012), (-.745, -.013, .0065, .0026), (-.70, -.022, .0135, .0034), (-.62, -.0265, .0175, .0040), (-.45, -.0245, .0180, .0046), (-.25, -.0225, .0178, .0052), (-.10, -.0215, .0178, .0056), (-.070, -.0205, .0178, .0058)]], .55, n=6), 'feder', 'stahl')
        s.loch(o, .001, -.112, .0050)
        dreht = lambda z, r, d, w: [(x * math.cos(w) - y * math.sin(w), x * math.sin(w) + y * math.cos(w), z) for x, y in ((-r, -d), (r, -d), (r, d), (-r, d))]
        s.dazu(loft([dreht(z, r, d, 0) for z, r, d in ((-.072, .0175, .0025), (-.055, .0115, .0025), (.084, .0110, .0025))] + [dreht(.084 + .022 * i / 8, .0110, .0027, math.pi / 2 * i / 8) for i in range(1, 9)] + [dreht(.119, .0110, .0028, math.pi / 2)]), 'federhaut', 'stahl')
        # Federauge: Die Angel ist hinter dem Heft um 90° verdreht, darum sieht man von der Seite durch den Ring
        ringe = []
        for i in range(33):
            a = math.radians(i * 325 / 32); c, si = math.cos(a), math.sin(a); ringe.append([(-.0146 + q * c, y, .1176 + q * si) for q, y in ((.0118, -.0110), (.0174, -.0110), (.0174, .0110), (.0118, .0110))])
        s.dazu(loft(ringe), 'federhaut', 'stahl')
        # Parier: Federbride (U-Bügel) quer vor der Hand, zwei Muttern innen
        s.dazu(dreh(stab([(-.056, .0046, .0046), (-.053, .0056, .0056), (.053, .0056, .0056), (.056, .0046, .0046)], 10, glatt_=0), 90, 'Y', (-.004, 0, -.0625)), 'schmiede', 'stahl')
        s.dazu(platte([(-.021, -.070), (.021, -.070), (.021, -.055), (-.021, -.055)], .016), 'schmiede', 'stahl')
        for x in (-.045, .037): s.dazu(dreh(stab([(-.0045, .0092, .0092), (.0045, .0092, .0092)], 3, glatt_=0), 90, 'Y', (x, 0, -.0625)), 'schmiede', 'stahl')
        schale(s, [(-.054, -.0145, .0145), (-.02, -.0160, .0150), (.02, -.0165, .0160), (.06, -.0155, .0150), (.084, -.0165, .0160)], .0085, .0029, 'esche', 'holz')
        for z in (-.036, .070): niet(s, 0, z, .0118, .0036, 'schmiede', 'stahl')
        return s
    def klinge_b():
        """Mähder: Sensenblatt, gerade gerichtet. Der aufgebogene Rücken läuft als Wulst mit, die Hamme (der Fuss) ist zum Fingerbügel gebogen."""
        s = Stueck('klinge_b')
        bogen = lambda z: .055 * (max(0, (-z - .07)) / .695) ** 1.9
        st = [(-.765, .0, .0015, .0010), (-.74, -.010, .006, .0020), (-.66, -.024, .0095, .0026), (-.50, -.034, .011, .0030), (-.30, -.039, .0125, .0034), (-.14, -.039, .0135, .0038), (-.085, -.026, .0135, .0044), (-.066, -.012, .012, .0050)]
        s.dazu(blatt([(z, a + bogen(z), b + bogen(z), d * .9) for z, a, b, d in st], .30, n=6), 'sense', 'stahl')
        s.dazu(loft([[(x + q[1] + bogen(q[0]), y, q[0]) for x, y in W.profil_ellipse(q[2], q[3], 8)] for q in fein([(-.755, .0010, .0012, .0014), (-.70, .0085, .0026, .0030), (-.5, .0115, .0036, .0044), (-.3, .0130, .0040, .0050), (-.08, .0140, .0044, .0056), (-.06, .012, .0050, .0060)], 6)]), 'schmiede', 'stahl', anteil=.6)
        s.dazu(stab([(-.068, .0110, .0060), (-.05, .0095, .0060), (.11, .0070, .0050)], 8, e=4), 'schmiede', 'stahl')
        # Bügel aus der Hamme: vom Ansatz auf der Schneidenseite vor der Hand herum zum Griffende
        pfad = W._glatt([(-.0615, -.004), (-.0625, -.030), (-.050, -.047), (-.010, -.054), (.050, -.053), (.095, -.040), (.114, -.016), (.118, .002)], 5); ringe = []
        for i, (z, x) in enumerate(pfad):
            a, b = pfad[max(0, i - 1)], pfad[min(len(pfad) - 1, i + 1)]; l = math.hypot(b[0] - a[0], b[1] - a[1]); nx, nz = (b[0] - a[0]) / l, -(b[1] - a[1]) / l
            ringe.append([(x + nx * u, y, z + nz * u) for u, y in ((-.0019, -.0050), (.0019, -.0050), (.0019, .0050), (-.0019, .0050))])
        s.dazu(loft(ringe), 'schmiede', 'stahl')
        s.dazu(stab([(-.052, .0135, .0115), (-.03, .0150, .0128), (.02, .0158, .0135), (.07, .0145, .0125), (.100, .0165, .0140), (.108, .0150, .0125)], 14), 'zwetschge', 'holz')
        s.dazu(stab([(.107, .011, .010), (.128, .010, .009), (.135, .006, .0055)], 10), 'schmiede', 'stahl')
        wickel(s, -.030, .055, .0155, .0133, 'leder', 'leder')
        return s
    def axt_kopf(um, d, ausl, z_m, mat='axt'):
        """Kopf aus Schnitten über x: (x, z oben, z unten, Dicke)."""
        ringe = []
        for x, zo, zu, dd in fein(um, 5): h = (zu - zo) / 2; m = (zu + zo) / 2; ringe.append([(x, y, m + zz) for zz, y in ((-h, -dd * .32), (-h * .72, -dd / 2), (h * .72, -dd / 2), (h, -dd * .32), (h, dd * .32), (h * .72, dd / 2), (-h * .72, dd / 2), (-h, dd * .32))])
        return loft(ringe)
    def stiel(s, z0, z1, mat, schwung=.012, knauf=True):
        st = [(z0, .0125, .0085, 0), (z0 + .08, .0150, .0100, 0), (-.12, .0165, .0112, .001), (.10, .0162, .0115, -.002), (.32, .0160, .0118, -.006), (.52, .0165, .0122, .000), (z1 - .055, .0185, .0130, .010), (z1 - .02, .0230, .0145, .016 if knauf else .010), (z1, .0205, .0130, .018 if knauf else .010)]
        return s.dazu(stab([(z, a, b, x * schwung / .012) for z, a, b, x in st], 14, e=2.4), mat, 'holz')
    def axt_a():
        """Keiltreiber: schwerer Spaltkeil mit breitgeschlagenem Nacken; Stiel zweimal geflickt, 18 Kerben für 18 Jahre Stillstand."""
        s = Stueck('axt_a')
        s.dazu(axt_kopf([(-.105, -.330, -.242, .0008), (-.092, -.329, -.243, .010), (-.055, -.325, -.250, .026), (-.018, -.322, -.258, .035), (.018, -.322, -.258, .036), (.044, -.320, -.260, .034), (.058, -.320, -.260, .034), (.063, -.326, -.254, .041), (.070, -.325, -.255, .039)], 0, 0, 0), 'axt', 'stahl', anteil=.70, fase=.0015)
        stiel(s, -.350, .650, 'esche')
        s.dazu(platte([(-.012, -.3515), (.012, -.3515), (.010, -.326), (-.010, -.326)], .0042), 'hainbuche', 'holz')
        # Flicken: Blechmanschette mit Nieten über einem Bruch hinter dem Kopf, darunter Draht
        band(s, -.232, -.150, .0162, .0112, 'schmiede', d=.0017, dx=.0005, e=2.4)
        for z in (-.218, -.191, -.164): niet(s, 0, z, .0150, .0034, 'schmiede', 'stahl')
        wickel(s, .225, .300, .0164, .0121, 'schmiede', 'stahl', breit=.0032, hub=.0013, e=2.4, grund=.10)
        for i in range(18): s.dazu(platte([(-.0215, .375 + i * .0072), (-.0125, .3766 + i * .0072), (-.0215, .3782 + i * .0072)], .0300), 'dunkel', 'holz', fase=0, anteil=0)
        return s
    def axt_b():
        """Spitzaxt: vorn das alte Holzblatt, hinten von der Schmiedin zur Steinspitze ausgezogen; Federn aus Stahl fassen den Stiel."""
        s = Stueck('axt_b')
        s.dazu(axt_kopf([(-.128, -.350, -.215, .0008), (-.114, -.346, -.222, .007), (-.075, -.330, -.246, .015), (-.030, -.319, -.263, .029), (.000, -.317, -.265, .034), (.028, -.317, -.265, .031), (.070, -.306, -.268, .024), (.120, -.288, -.264, .016), (.158, -.266, -.257, .006), (.166, -.2595, -.2565, .0015)], 0, 0, 0), 'axt', 'stahl', anteil=.78, fase=.0012)
        stiel(s, -.350, .650, 'eschealt', .004, False)
        for v in (1, -1): s.dazu(platte([(-.0085, -.268), (.0085, -.268), (.0075, -.09), (0, -.078), (-.0075, -.09)], .0026, v * .0122), 'schmiede', 'stahl')
        for z in (-.215, -.160, -.108): niet(s, 0, z, .0152, .0034, 'schmiede', 'stahl')
        band(s, .585, .612, .0190, .0135, 'schmiede', d=.0018, dx=.0032, e=2.4); wickel(s, -.055, .075, .0166, .0116, 'gurt', 'gurt', breit=.021, hub=.0012, e=2.4)
        return s
    def speer_a():
        """Forsthaus: breites Weidenblatt, Knebel aus einer Hirschsprosse, Schaft mit Rautenleder, sieben Ringkerben."""
        s = Stueck('speer_a')
        s.dazu(blatt([(-1.81, -.0008, .0008, .0016), (-1.785, -.010, .010, .0040), (-1.73, -.025, .025, .0068), (-1.665, -.034, .034, .0082), (-1.60, -.031, .031, .0092), (-1.545, -.017, .017, .0110), (-1.525, -.011, .011, .0140)], zwei=True, n=6), 'blank', 'stahl')
        s.dazu(stab([(-1.560, .0060, .0050), (-1.525, .0110, .0110), (-1.47, .0145, .0145), (-1.36, .0172, .0172)], 14), 'blank', 'stahl', anteil=.42)
        ringe = []
        for x, z, r in fein([(-.098, -1.470, .0018), (-.080, -1.452, .0052), (-.045, -1.437, .0078), (0, -1.432, .0092), (.045, -1.437, .0080), (.082, -1.455, .0052), (.102, -1.480, .0016)], 5): ringe.append([(x, r * math.sin(a), z + r * math.cos(a)) for a in [2 * math.pi * k / 14 for k in range(14)]])
        s.dazu(loft(ringe), 'horn', 'horn')
        for w in (28, -28): s.dazu(dreh(stab([(-.0035, .0192, .0215), (.0035, .0192, .0215)], 14, glatt_=0), w, 'Y', (0, 0, -1.432)), 'leder', 'leder', anteil=.3)
        s.dazu(stab([(-1.37, .0150, .0150), (-1.2, .0152, .0152), (-.4, .0156, .0156), (.30, .0148, .0148), (.445, .0140, .0140), (.45, .0120, .0120)], 14), 'eschealt', 'holz')
        for z0, z1 in ((-.66, -.44), (-.10, .10)): wickel(s, z0, z1, .0156, .0156, 'leder', 'leder', breit=.011, hub=.0012)
        for i in range(7): band(s, -.905 + i * .016, -.9025 + i * .016, .0150, .0150, 'dunkel', 'holz', d=.0009)
        band(s, .405, .447, .0142, .0142, 'messing', 'messing', d=.0014)
        return s
    def speer_b():
        """Spieß vom Vater: schmales Stossblatt mit frischem Schliff, kein Knebelholz sondern ein durchgesteckter Bolzen, Bruch in der Mitte mit Rohrmuffe gerichtet."""
        s = Stueck('speer_b')
        s.dazu(blatt([(z, a, b, d * .75) for z, a, b, d in [(-1.81, -.0006, .0006, .0016), (-1.79, -.0065, .0065, .0046), (-1.72, -.0125, .0125, .0080), (-1.60, -.0165, .0165, .0100), (-1.50, -.0190, .0190, .0112), (-1.47, -.0130, .0130, .0130), (-1.455, -.0105, .0105, .0145)]], zwei=True, n=6), 'blank', 'stahl')
        s.dazu(stab([(-1.49, .0062, .0056), (-1.455, .0108, .0108), (-1.40, .0150, .0150), (-1.30, .0176, .0176)], 14), 'schmiede', 'stahl', anteil=.32)
        s.dazu(dreh(stab([(-.072, .0038, .0038), (.060, .0038, .0038), (.0605, .0076, .0076), (.069, .0076, .0076)], 3, glatt_=0), 90, 'Y', (0, 0, -1.345)), 'schmiede', 'stahl')
        s.dazu(stab([(-1.31, .0152, .0152), (-.90, .0160, .0156), (-.705, .0158, .0158)], 14), 'eschealt', 'holz')
        s.dazu(stab([(-.715, .0152, .0152), (-.40, .0150, .0154), (.1, .0156, .0150), (.44, .0150, .0150), (.45, .0135, .0135)], 14), 'esche', 'holz')
        # Muffe aus Wasserrohr über dem Bruch, zwei Schellen
        band(s, -.815, -.605, .0160, .0160, 'schmiede', d=.0013)
        for z in (-.803, -.631):
            band(s, z, z + .014, .0182, .0182, 'werk', d=.0014); s.dazu(platte([(.018, z), (.033, z), (.033, z + .014), (.018, z + .014)], .011), 'werk', 'stahl'); s.dazu(dreh(stab([(-.012, .003, .003), (.012, .003, .003)], 6, glatt_=0), 90, 'X', (.027, 0, z + .007)), 'schmiede', 'stahl')
        wickel(s, -.10, .10, .0156, .0154, 'gurt', 'gurt', breit=.021, hub=.0012)
        return s
    def kreuz(s, z, l, bieg, mat, dichte, r=.0042, ku=.0072, y=1.0):
        ringe = []
        for t in [i / 20 * 2 - 1 for i in range(21)]:
            rr = r + (ku - r) * max(0, (abs(t) - .84) / .16) + .003 * max(0, 1 - abs(t) / .22); rr *= 1 if abs(t) < .995 else .6
            ringe.append([(t * l, rr * y * math.sin(a), z + bieg * t * abs(t) + rr * math.cos(a)) for a in [2 * math.pi * k / 12 for k in range(12)]])
        s.dazu(loft(ringe), mat, dichte)
    def hirsch_a(sp, en):
        """Erbstück: schlanke Klinge mit Kehle, S-Bügel mit Eicheln, Muschel, Horngriff, Messingkappe; vom Nachschleifen schmaler geworden."""
        s = Stueck('hirsch_a'); an = -.062
        s.dazu(blatt([(sp, .0055, .0065, .0010), (sp + .02, -.002, .0088, .0026), (sp + .07, -.0085, .0098, .0038), (sp + .2, -.0112, .0106, .0044), (an - .06, -.0118, .0112, .0050), (an - .02, -.0128, .0116, .0054), (an, -.0128, .0116, .0056)], .5, kehle=.55, n=6, ab=.12, bis=.97), 'blank', 'stahl')
        kreuz(s, an + .004, .052, .016, 'messing', 'messing')
        ringe = [[(.0215 * r * math.cos(a) - .004, (.0065 + h), an - .012 + .021 * r * math.sin(a) * (1 + .07 * math.cos(7 * a))) for a in [2 * math.pi * k / 28 for k in range(28)]] for r, h in ((.02, .0075), (.4, .0068), (.75, .0045), (1, 0))]
        s.dazu(loft(ringe + [[(x, y - .0016, z) for x, y, z in ringe[-1]], [(x * .02, .0095, an - .012) for x, y, z in ringe[0]]]), 'messing', 'messing', anteil=.35)
        s.dazu(stab([(an + .009, .0110, .0088, .000), (-.03, .0126, .0102, .0015), (0, .0132, .0108, .0025), (.03, .0128, .0104, .001), (en - .016, .0140, .0112, -.003)], 14), 'horn', 'horn')
        s.dazu(stab([(en - .018, .0146, .0118, -.003), (en - .008, .0152, .0124, -.004), (en - .001, .0090, .0076, -.004), (en, .003, .003, -.004)], 14), 'messing', 'messing', anteil=.45)
        for z in (-.032, .022): niet(s, .001, z, .0118, .0026)
        return s
    def hirsch_b(sp, en):
        """Waidblatt: kurzer Weg, breites vorlastiges Blatt, kein Parier, Rosenstock einer Hirschstange als Knauf."""
        s = Stueck('hirsch_b'); an = -.055
        o = s.dazu(blatt([(z, a, b, d * .8) for z, a, b, d in [(sp, .004, .006, .0010), (sp + .018, -.016, .012, .0022), (sp + .06, -.034, .0165, .0030), (sp + .13, -.040, .0170, .0034), (sp + .24, -.031, .0155, .0038), (an - .07, -.0185, .0135, .0042), (an - .02, -.0140, .0125, .0046), (an, -.0135, .0125, .0048)]], .42, n=6), 'sense', 'stahl')
        s.dazu(stab([(an - .004, .0150, .0108), (an + .012, .0150, .0112)], 14, e=3, glatt_=0), 'schmiede', 'stahl', anteil=.6)
        s.dazu(stab([(an + .010, .0128, .0104, .001), (-.02, .0142, .0118, .003), (.015, .0138, .0116, .001), (en - .030, .0150, .0128, -.006)], 14), 'horn', 'horn')
        ringe = []
        for z, r in ((en - .034, .0150), (en - .024, .0235), (en - .014, .0255), (en - .006, .0205), (en, .0110)): ringe.append([(-.007 + r * (1 + .10 * math.sin(6 * a + 1)) * math.cos(a), r * .86 * (1 + .10 * math.sin(6 * a + 1)) * math.sin(a), z) for a in [2 * math.pi * k / 26 for k in range(26)]])
        s.dazu(loft(ringe), 'horn', 'horn', weich=60)
        niet(s, .002, -.018, .0125, .0028, 'schmiede', 'stahl')
        return s
    def leiste(s, pfad, u, y, mat, dichte='stahl', **kw):
        """Flachband entlang (z, x), in der Ebene ±u breit, ±y dick."""
        ringe = []
        for i, (z, x) in enumerate(pfad):
            a, b = pfad[max(0, i - 1)], pfad[min(len(pfad) - 1, i + 1)]; l = math.hypot(b[0] - a[0], b[1] - a[1]); nx, nz = (b[0] - a[0]) / l, -(b[1] - a[1]) / l
            ringe.append([(x + nx * q, w, z + nz * q) for q, w in ((-u, -y), (u, -y), (u, y), (-u, y))])
        return s.dazu(loft(ringe), mat, dichte, **kw)
    def messer_a(sp, en):
        """Werksschneide: Blatt, Angel und Handrahmen in einem Stück aus einer Stahltafel geschnitten; Langlöcher, Schrauben, Typenschild."""
        s = Stueck('messer_a'); an = -.075; d = .0042; h = d / 2; xs = -.0215; xr = .0190
        def ring(z, a, b, f): return [(a, .0001, z), (a + f, h, z), (b, h, z), (b, -h, z), (a + f, -h, z), (a, -.0001, z)]
        s.dazu(loft([ring(sp, xs, xs + .0010, .0006), ring(sp + .115, xs, xr, .012), ring(sp + .170, xs, xr, .012)]), 'werk', 'stahl', fase=0)
        s.dazu(loft([ring(z, xs, .0005, .012) for z in (sp + .170, an - .030)]), 'werk', 'stahl', fase=0)          # Schneidenseite
        s.dazu(platte([(.0115, sp + .170), (xr, sp + .170), (xr, an), (.0115, an)], d), 'werk', 'stahl', fase=0)   # Rückenseite
        z0, z1 = sp + .170, an; n = 6; teil = (z1 - z0) / n
        for i in range(n): s.dazu(platte([(.0005, z0 + i * teil + .070), (.0115, z0 + i * teil + .070), (.0115, z0 + (i + 1) * teil), (.0005, z0 + (i + 1) * teil)], d), 'werk', 'stahl', fase=0)
        s.dazu(platte([(xs + .002, an - .030), (.0005, an - .030), (.0005, an), (xs + .002, an)], d), 'werk', 'stahl', fase=0)
        s.dazu(platte([(-.0165, an), (.0175, an), (.0175, en), (-.0165, en)], d), 'werk', 'stahl', fase=0, anteil=.6)
        s.dazu(platte([(.0165, an - .006), (.0370, an - .006), (.0370, an + .004), (.0165, an + .010)], d), 'werk', 'stahl', fase=0)
        leiste(s, [(an - .004, -.016), (an - .004, -.044), (an + .022, -.062), (en - .028, -.062), (en - .006, -.044), (en - .006, -.014)], .0055, h, 'werk', fase=0)
        for v in (1, -1): s.dazu(platte([(-.0175, an + .010), (.0185, an + .010), (.0185, en - .024), (.0145, en - .018), (-.0135, en - .018), (-.0175, en - .024)], .0072, v * (h + .0037)), 'kunst', 'kunst', fase=.0024)
        for z in (an + .030, .045, .150, en - .036): niet(s, .001, z, .0106, .0048, 'werk', 'stahl'); niet(s, .001, z, .0108, .0024, 'dunkel', 'kunst')
        s.dazu(platte([(-.0105, .070), (.0125, .070), (.0125, .122), (-.0105, .122)], .0012, h + .0074), 'rand', 'alu', fase=0)
        for i in range(3): s.dazu(platte([(-.006 + i * .006, .076), (-.004 + i * .006, .076), (-.004 + i * .006, .116 - i * .012), (-.006 + i * .006, .116 - i * .012)], .0014, h + .0076), 'dunkel', 'kunst', fase=0, anteil=0)
        s.dazu(platte([(-.0176, an + .014), (-.0125, an + .014), (-.0125, en - .028), (-.0176, en - .028)], .0008, h + .0073), 'gruen', 'kunst', fase=0)
        return s
    def messer_b(sp, en):
        """Erntehaken: maschinell gefertigte Heppe, vorn zum Schnabel gebogen, Schneide innen; Klemmbacken, Rohrgriff mit Querholm."""
        s = Stueck('messer_b'); an = -.085; L = an - sp
        def lage(t): return -.105 * max(0, (t - .60) / .40) ** 1.9
        st = [(1.0, .0010, .0010), (.985, .012, .0020), (.93, .027, .0032), (.84, .040, .0040), (.70, .046, .0043), (.50, .042, .0045), (.2, .038, .0047), (0, .037, .0048)]
        ringe = []
        for t, w, d in fein(st, 7):
            m = lage(t); u0, u1 = max(0, t - .01), min(1, t + .01); st_ = (lage(u1) - lage(u0)) / ((u1 - u0) * L); nl = math.hypot(1, st_); nx, nz = 1 / nl, st_ / nl; z = an - t * L
            pr = [(-.5, .0001), (-.24, .5 * d), (.0, .5 * d), (.42, .5 * d), (.5, .42 * d)]; ringe.append([(m + u * w * nx, y, z + u * w * nz) for u, y in pr] + [(m + u * w * nx, -y, z + u * w * nz) for u, y in reversed(pr)])
        zmin = min(p[2] for q in ringe for p in q); ringe = [[(x, y, an + (z - an) * (sp - an) / (zmin - an)) for x, y, z in q] for q in ringe]
        s.dazu(loft(ringe), 'werk', 'stahl', weich=30)
        for v in (1, -1): s.dazu(platte([(-.024, an - .058), (.024, an - .058), (.024, an - .006), (.013, an + .012), (-.013, an + .012), (-.024, an - .006)], .0042, v * .0046), 'werkdunkel', 'stahl')
        for x, z in ((-.012, an - .042), (.012, an - .042), (-.012, an - .016), (.012, an - .016)): niet(s, x, z, .0105, .0052, 'werk', 'stahl'); niet(s, x, z, .0107, .0025, 'dunkel', 'kunst')
        s.dazu(stab([(an + .002, .0142, .0142), (en - .012, .0142, .0142)], 16, glatt_=0), 'werk', 'alu', anteil=.4)
        for z0, z1 in ((an + .024, an + .150), (an + .185, en - .040)): s.dazu(stab([(z0, .0150, .0150), (z0 + .003, .0166, .0166), (z1 - .003, .0166, .0166), (z1, .0150, .0150)], 18, glatt_=0), 'kunst', 'kunst', anteil=.3)
        band(s, an + .158, an + .177, .0142, .0142, 'gruen', 'kunst', d=.0010)
        s.dazu(dreh(stab([(-.050, .0105, .0105), (-.047, .0125, .0125), (.047, .0125, .0125), (.050, .0105, .0105)], 14, glatt_=0), 90, 'Y', (0, 0, en - .0125)), 'kunst', 'kunst')
        return s

    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=os.path.join(ordner, 'heute.glb'))
    alle = {o.name: o for o in bpy.data.objects}; protokoll = {}
    for o in alle.values(): o.hide_render = True
    # Bühne: Ebene hinter den Stücken, Streiflicht von oben links, kühler Gegenschein
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 40; sc.cycles.use_denoising = True; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6
    try:
        pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices(); [setattr(d, 'use', d.type == 'METAL') for d in pr.devices]; sc.cycles.device = 'GPU'
    except Exception as e: print('ohne GPU', e)
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.render.image_settings.file_format = 'PNG'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; bg = nt.nodes['Background']; tc = nt.nodes.new('ShaderNodeTexCoord'); sx = nt.nodes.new('ShaderNodeSeparateXYZ'); ra = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sx.inputs[0]); mr = nt.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -1; nt.links.new(sx.outputs['X'], mr.inputs['Value']); nt.links.new(mr.outputs[0], ra.inputs[0]); nt.links.new(ra.outputs[0], bg.inputs['Color'])
    ra.color_ramp.elements[0].color = (.10, .095, .085, 1); ra.color_ramp.elements[1].color = (.62, .68, .78, 1); bg.inputs['Strength'].default_value = .75
    def licht(ort, staerke, gr, farbe):
        l = bpy.data.lights.new('l', 'AREA'); l.energy = staerke; l.size = gr; l.color = farbe; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = ort; o.rotation_euler = (Vector((0, 0, ort[2] * .4)) - Vector(ort)).to_track_quat('-Z', 'Y').to_euler(); return o
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, -.16, 0), rotation=(math.pi / 2, 0, 0)); g = bpy.context.active_object; g.data.materials.append(glatt('grund', (.23, .215, .19), 0, .9))
    kd = bpy.data.cameras.new('k'); kd.type = 'ORTHO'; kam = bpy.data.objects.new('k', kd); sc.collection.objects.link(kam); sc.camera = kam
    # Blick von +y auf die Fläche, Waffenachse im Bild waagrecht: Spitze links, Rücken oben
    rechts, oben = Vector((0, 0, 1)), Vector((1, 0, 0)); hinten = rechts.cross(oben); kam.rotation_euler = Matrix((rechts, oben, hinten)).transposed().to_euler()
    lichter = []
    def schau(z, x, breite, bx, by, pfad, spp=40):
        kam.location = Vector((x, 0, z)) + hinten * 2; kd.ortho_scale = breite; sc.render.resolution_x, sc.render.resolution_y = bx, by; sc.cycles.samples = spp; sc.render.filepath = pfad; bpy.ops.render.render(write_still=True)
    for a, e, gr, f in ((Vector((1.6, 0, -1.2)), 60, .8, (1, .90, .76)), (Vector((-1.2, 0, 1.6)), 14, 1.2, (.72, .84, 1))): lichter.append((licht(a + hinten * 1.5, e, gr, f), a))
    for wf in wahl:
        q = alle[KNOTEN[wf]]; netze = [o for o in [q, *q.children_recursive] if o.type == 'MESH']; pkt = [o.matrix_world @ v.co for o in netze for v in o.data.vertices]; sp, en = min(p.z for p in pkt), max(p.z for p in pkt)
        fn = {'klinge': (klinge_a, klinge_b), 'axt': (axt_a, axt_b), 'speer': (speer_a, speer_b), 'hirschfaenger': (lambda: hirsch_a(sp, en), lambda: hirsch_b(sp, en)), 'messer': (lambda: messer_a(sp, en), lambda: messer_b(sp, en))}[wf]
        stuecke = {'heute': netze}; protokoll[wf] = {'heute': dict(spitze=round(sp, 3), ende=round(en, 3))}
        for n, f in zip('ab', fn):
            try: s = f()
            except Exception: import traceback; traceback.print_exc(); print('ENTWURF', wf, n, 'FEHLER'); continue
            stuecke[n] = s.teile; dg = bpy.context.evaluated_depsgraph_get(); zz = [v.co.z for t in s.teile if not t.hide_render for v in t.evaluated_get(dg).to_mesh().vertices]
            protokoll[wf][n] = dict(spitze=round(min(zz), 3), ende=round(max(zz), 3), masse=round(s.masse, 2)); ab = max(abs(min(zz) - sp), abs(max(zz) - en))
            print('ENTWURF %s %s: %.3f…%.3f (heute %.3f…%.3f)%s, %.2f kg (Spanne %.1f–%.1f)%s' % (wf, NAMEN[wf]['ab'.index(n)], min(zz), max(zz), sp, en, ' ABWEICHUNG' if ab > .01 else '', s.masse, *SPANNE[wf], '' if SPANNE[wf][0] <= s.masse <= SPANNE[wf][1] else ' AUSSERHALB'))
        schnitt = {t for l in stuecke.values() for t in l if any(m.type == 'BOOLEAN' and m.object is t for o in bpy.data.objects for m in o.modifiers)}
        for n, teile in stuecke.items():
            for l in stuecke.values():
                for t in l: t.hide_render = True
            for t in teile: t.hide_render = t in schnitt
            m, br = (sp + en) / 2, (en - sp) * 1.06
            for o, a in lichter: o.location = Vector((a.x, a.y, a.z + m)) + hinten * 1.5
            g.hide_render = False; schau(m, 0, br, 1500, round(1500 * HOCH[wf] / br), os.path.join(ordner, f'{wf}-{n}-ganz.png'))
            for i, (z, b) in enumerate(NAH[wf]):
                for o, a in lichter: o.location = Vector((a.x, a.y, a.z + z)) + hinten * 1.5
                z = max(sp + b * .47, z) if i == 0 else z; schau(z, 0, b, 740, 420, os.path.join(ordner, f'{wf}-{n}-nah{i}.png'))
            # Silhouette: nur Alpha, 1000 Pixel je Meter, wird auf Spielgrösse verkleinert
            g.hide_render = True; sc.render.film_transparent = True; schau(m, 0, en - sp + .06, round((en - sp + .06) * 1000), 420, os.path.join(ordner, f'{wf}-{n}-form.png'), 4); sc.render.film_transparent = False
        for l in stuecke.values():
            for t in l: t.hide_render = True
    alt = {}; pf = os.path.join(ordner, 'protokoll.json')
    if os.path.exists(pf): alt = json.load(open(pf))
    alt.update(protokoll); json.dump(alt, open(pf, 'w'), indent=1)


def blatt(ordner):
    from PIL import Image, ImageDraw, ImageFont
    def schrift(g, fett=False): return ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial%s.ttf' % (' Bold' if fett else ''), g)
    pro = json.load(open(os.path.join(ordner, 'protokoll.json'))); grund, tinte, leise = (32, 30, 27), (236, 230, 218), (170, 162, 148)
    for wf in WAFFEN:
        if wf not in pro: continue
        zeilen = []
        for n in ('heute', 'a', 'b'):
            ganz = Image.open(f'{ordner}/{wf}-{n}-ganz.png').convert('RGB'); nah = [Image.open(f'{ordner}/{wf}-{n}-nah{i}.png').convert('RGB') for i in (0, 1)]
            t = 'Heute im Spiel' if n == 'heute' else f'Entwurf {n.upper()}: {NAMEN[wf]["ab".index(n)]}'
            p = pro[wf][n]; u = f'{p["ende"] - p["spitze"]:.2f} m' + (f', {p["masse"]:.2f} kg'.replace('.', ',') if 'masse' in p else ''); zeilen.append((t, u.replace('.', ','), ganz, nah))
        b = 1540; h = 70 + sum(46 + z[2].height + 10 + 420 + 24 for z in zeilen); im = Image.new('RGB', (b, h), grund); d = ImageDraw.Draw(im); d.text((20, 16), TITEL[wf], font=schrift(36, True), fill=tinte); y = 70
        for t, u, ganz, nah in zeilen:
            d.text((20, y + 6), t, font=schrift(26, True), fill=tinte); d.text((b - 20, y + 10), u, font=schrift(22), fill=leise, anchor='ra'); y += 46
            im.paste(ganz, (20, y)); y += ganz.height + 10; im.paste(nah[0], (20, y)); im.paste(nah[1], (780, y)); y += 420 + 24
        im.save(f'{ordner}/tafel-{wf}.jpg', quality=90); print(f'{ordner}/tafel-{wf}.jpg', im.size)
    # Silhouetten: 217 Pixel je Meter ist die Spielkamera bei 1280 × 720 (Figur 1,75 m = 380 Pixel), darunter die halbe Grösse
    im = Image.new('RGB', (1560, 1010), (226, 221, 210)); d = ImageDraw.Draw(im); d.text((20, 14), 'Silhouetten in Spielentfernung (ohne Farbe)', font=schrift(28, True), fill=(30, 28, 25))
    for i, (t, _) in enumerate((('Heute', 0), ('Entwurf A', 0), ('Entwurf B', 0))): d.text((20 + i * 515, 58), t, font=schrift(22, True), fill=(30, 28, 25))
    y = 96
    for wf in WAFFEN:
        if wf not in pro: continue
        for i, n in enumerate(('heute', 'a', 'b')):
            a = Image.open(f'{ordner}/{wf}-{n}-form.png').convert('RGBA').split()[3]; x = 20 + i * 515
            for mass, dy in ((.217, 0), (.1085, 92)):
                k = a.resize((max(1, round(a.width * mass)), max(1, round(a.height * mass))), Image.LANCZOS); im.paste((22, 20, 18), (x, y + 22 + dy), k)
            d.text((x, y), TITEL[wf] if n == 'heute' else NAMEN[wf]['ab'.index(n)], font=schrift(16), fill=(110, 100, 88))
        y += 180
    im.save(f'{ordner}/silhouetten.png'); print(f'{ordner}/silhouetten.png', im.size)


if sys.argv[1:2] == ['blatt']: blatt(sys.argv[2])
else:
    a = sys.argv[sys.argv.index('--') + 1:]; bauen(os.path.abspath(a[0]), a[1].split(',') if len(a) > 1 else WAFFEN)
