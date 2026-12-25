"""
BRACHLAND — die gewählten modernen Waffen fürs Spiel (D1323, `?waffenfein=1`): Lenker, Spalthammer, Fanggabel,
Dienstmesser, Wechselklinge.

    blender --background --factory-startup --python tools/waffenspiel.py -- <ordner> <waffe>[,…] [stufe,…]
    node tools/waffenfein_pack.mjs <ordner> public/figuren/kampf/fein

Die Form steht einmal, in `tools/waffenentwurf.py` (Flos Wahl vom 25.12.2026). Hier entstehen daraus zwei Netze: ein
**leichtes** ohne Fasen, Rippen und Aufdrucke und ein **dichtes** mit allem; Farbe, Rauheit, Metall, Hohlraum und Relief
werden vom dichten aufs leichte gebacken. Bildraum: jede Fläche wird entlang ihrer Hauptrichtung abgewickelt, u läuft immer
längs der Waffe (daran hängt der gerichtete Glanz in `src/kampf/waffenfein.ts`), alle mit demselben Massstab.

Schmiedestufen: 0 Fund (Rost, stumpf), 1 geschärft (Schneide blank), 2 angesetzte Schneide aus Federstahl (Naht sichtbar,
bei der Wechselklinge ein geschmiedetes Mittelstück), 3 Härtlingsschneide (poliert, eigene Länge wie `Klinge3`, `Axt3`,
`Speer3`). Spitze und Ende sind Spielwerte und werden geprüft.
"""
import bmesh, bpy, math, os, re, sys
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

BILD = (2048, 1024)
KNOTEN = {'klinge': 'Klinge', 'axt': 'Axt', 'speer': 'Speer', 'hirschfaenger': 'Hirschfaenger', 'messer': 'Messer'}
LANG = {'klinge': (-.765, .135), 'axt': (-.350, .650), 'speer': (-1.81, .45), 'hirschfaenger': (-.582, .072), 'messer': (-.899, .268)}
SPANNE = {'klinge': (.9, 1.3), 'axt': (1.8, 2.6), 'speer': (1.3, 2.2), 'hirschfaenger': (.4, .6), 'messer': (1.2, 1.6)}
# Stufe 3 ist länger: Stützstellen alt → neu auf der Achse; gestreckt werden Blatt und glatte Stiele, nie Kopf oder Griff.
STUFE3 = {'klinge': [(-.765, -.851), (-.10, -.10), (.02, .02), (.135, .099)], 'axt': [(-.350, -.400), (-.082, -.132), (-.030, -.030), (.650, .650)],
          'speer': [(-1.81, -2.10), (-1.47, -1.76), (-.80, -.80), (.13, .13), (.447, .55)]}
STUFEN = {0: dict(grund=.50, rau=(.44, .70), stahl=dict(rost=.70, hell=(.30, .31, .325)), blank=.7, scharten=1.),
          1: dict(grund=.66, rau=(.36, .58), stahl=dict(rost=.20, hell=(.45, .455, .46)), blank=1., scharten=.45),
          2: dict(grund=.72, rau=(.32, .52), stahl=dict(rost=.08, hell=(.42, .43, .45)), blank=1.1, scharten=0),
          3: dict(grund=.80, rau=(.26, .44), stahl=dict(rost=0., hell=(.52, .53, .55)), blank=1.1, scharten=0)}
BLATT = {'klinge': dict(stoff='feder', halb=.00200, ansatz=-.085, loecher=((.003, -.155, .0052),), ruecken=(-.002, .019)), 'axt': dict(stoff='axt', halb=None, ansatz=None), 'speer': dict(stoff='blank', halb=.0036, ansatz=-1.70),
         'hirschfaenger': dict(stoff='blank', halb=.00170, ansatz=-.075), 'messer': dict(stoff='werk', halb=.0016, ansatz=None)}

METALL = re.compile('Blatt|zink|alu|werk|schmiede|federhaut|blank')


def naht(W, m, art, wo):
    """Angesetzte Schneide: heller Federstahl bis zur verschliffenen Schweissnaht, die nur als schmale, matte Anlassfarbe stehen bleibt."""
    nt = m.node_tree; b = nt.nodes['Principled BSDF']; k = W.N(nt); tc = k.k('ShaderNodeTexCoord'); x = k.k('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], x.inputs[0])
    lage = k.math('ABSOLUTE', x.outputs['Y']) if art == 'dicke' else x.outputs['X']; breit = abs(wo) * (.16 if art == 'dicke' else .03)
    lage = k.math('ADD', lage, k.math('MULTIPLY', k.math('SUBTRACT', k.rauschen((40, 40, 40), 1, 3, .5), .5), breit * 1.1))
    q = b.inputs['Base Color'].links[0].from_socket; neu = k.math('SUBTRACT', 1, k.bereich(lage, wo - breit * .2, wo + breit * .2))
    raupe = k.math('SUBTRACT', 1, k.bereich(k.math('ABSOLUTE', k.math('SUBTRACT', lage, wo)), breit * .15, breit * .8))
    f = k.mix(neu, q, k.mix(.55, q, (.62, .65, .70))); k.setze(b.inputs['Base Color'], k.mix(k.math('MULTIPLY', raupe, .55), f, (.20, .175, .165)))
    return m


def stahl(W, name, ton, rau=.34, rost=.3, scharten=0., halb=None, fase_x=None, ansatz=None, loecher=(), ruecken=None, lack=False):
    """Industriestahl ohne Wolken: Riefen längs, Rost nur wo Wasser stehen bleibt (Kanten, Löcher, unter Schrauben und Schellen,
    am Griffansatz), blanke Schneide mit Schleifspuren längs und einzelnen Scharten. `halb`: blank, wo das Blatt dünner ist
    (halbe Stärke in m); `fase_x`: blank zwischen diesen x (Axt); `loecher`: (x, z, r); `ruecken`: (x0, x1) dunkler zum Rücken; `lack`: dunkler Lack, an Kanten abgestossen."""
    m, nt, b = W._nt(name); k = W.N(nt); tc = k.k('ShaderNodeTexCoord'); o = k.k('ShaderNodeSeparateXYZ'); nt.links.new(tc.outputs['Object'], o.inputs[0])
    x, y, z = o.outputs['X'], o.outputs['Y'], o.outputs['Z']; eins = lambda q: k.math('SUBTRACT', 1, q)
    def hohl(weite, innen):
        n = k.k('ShaderNodeAmbientOcclusion'); n.samples = 16; n.inside = innen; n.inputs['Distance'].default_value = weite; return eins(n.outputs['AO'])
    riefe, zug = k.rauschen((2400, 2400, 24), 1, 3, .7), k.rauschen((420, 420, 5), 1, 2, .5); korn, fetzen = k.rauschen((900, 900, 700), 1, 2, .5), k.rauschen((150, 150, 90), 1, 4, .65)
    farbe = k.mix(k.bereich(riefe, .3, .7), tuple(c * .94 for c in ton), tuple(c * 1.06 for c in ton)); farbe = k.mix(k.math('MULTIPLY', k.bereich(zug, .55, .75), .10), farbe, tuple(c * .7 for c in ton))
    r = k.math('ADD', rau, k.math('MULTIPLY', riefe, .16))
    if lack: ab = k.bereich(k.math('ADD', k.math('MULTIPLY', hohl(.0022, True), .55), k.math('MULTIPLY', fetzen, .8)), .62, .72); farbe = k.mix(ab, farbe, (.30, .30, .31)); r = k.mixf(ab, r, .38)   # Kanten und Schrammen blank gestossen
    if ruecken: farbe = k.mix(k.math('MULTIPLY', k.bereich(x, *ruecken), .45), farbe, tuple(c * .45 for c in ton))
    hoehe = k.math('MULTIPLY', riefe, .35); blank = None
    if halb or fase_x:
        kerbe = k.bereich(k.rauschen((.01, .01, 95), 1, 1, .5), .66, .74) if scharten else 0
        lage = k.math('ABSOLUTE', y) if halb else x; lo, hi = (halb * .55, halb * .85) if halb else fase_x
        blank = k.math('MULTIPLY', eins(k.bereich(k.math('ADD', lage, k.math('MULTIPLY', k.math('SUBTRACT', zug, .5), (hi - lo) * .9)), lo, hi)), eins(k.math('MULTIPLY', kerbe, scharten)))
        zugfein = k.rauschen((2200, 2200, 11), 1, 3, .7)
        farbe = k.mix(blank, farbe, k.mix(k.bereich(zugfein, .35, .65), (.46, .47, .49), (.80, .81, .83))); r = k.mixf(blank, r, k.math('ADD', .16, k.math('MULTIPLY', zugfein, .16))); hoehe = k.mixf(blank, hoehe, k.math('MULTIPLY', zugfein, .5))
        if scharten:
            rand = eins(k.bereich(lage, lo * .4, lo) if halb else k.bereich(lage, lo - .012, lo - .004)); biss = k.math('MULTIPLY', k.math('MULTIPLY', kerbe, rand), scharten)
            farbe = k.mix(biss, farbe, (.07, .05, .04)); hoehe = k.math('SUBTRACT', hoehe, k.math('MULTIPLY', biss, 5))
    if rost:
        nass = k.math('MAXIMUM', k.bereich(hohl(.007, False), .12, .55), k.math('MULTIPLY', k.bereich(hohl(.0012, True), .25, .7), .8))
        if ansatz is not None: nass = k.math('MAXIMUM', nass, k.math('MULTIPLY', eins(k.bereich(k.math('ABSOLUTE', k.math('SUBTRACT', z, ansatz)), 0, .040)), .9))
        for lx, lz, lr in loecher:   # Rosthof ums Loch, zur Spitze hin als Fahne ausgelaufen
            dx, dz = k.math('SUBTRACT', x, lx), k.math('SUBTRACT', z, lz); q = k.math('SQRT', k.math('ADD', k.math('MULTIPLY', dx, dx), k.math('MULTIPLY', dz, dz))); nass = k.math('MAXIMUM', nass, eins(k.bereich(q, lr, lr + .011)))
            nass = k.math('MAXIMUM', nass, k.math('MULTIPLY', k.math('MULTIPLY', eins(k.bereich(k.math('ABSOLUTE', dx), 0, lr * 1.3)), k.bereich(dz, -.060, 0)), k.math('LESS_THAN', dz, 0)))
        fleck = k.bereich(k.math('ADD', k.math('MULTIPLY', nass, .42), k.math('MULTIPLY', fetzen, .9)), .66, .92)
        if blank is not None: fleck = k.math('MULTIPLY', fleck, eins(k.math('MULTIPLY', blank, .92)))
        fleck = k.math('MULTIPLY', fleck, min(1, rost)); farbe = k.mix(fleck, farbe, k.mix(k.bereich(korn, .3, .7), (.20, .075, .028), (.095, .040, .020))); r = k.mixf(fleck, r, .88)
        hoehe = k.math('ADD', hoehe, k.math('MULTIPLY', fleck, k.math('MULTIPLY', korn, 1.2))); metall = eins(k.math('MULTIPLY', fleck, .9))
    else: metall = 1.0
    if lack: metall = k.math('MULTIPLY', metall, k.math('MAXIMUM', ab, blank))   # Lack ist kein Metall
    k.setze(b.inputs['Metallic'], metall)
    k.setze(b.inputs['Base Color'], farbe); k.setze(b.inputs['Roughness'], r); k.relief(b, hoehe, .25, .0004); return m


def stoffe(waffe, stufe):
    s, bl = STUFEN[stufe], BLATT[waffe]; st = s['stahl']
    def blatt(W):
        if waffe == 'axt': m = stahl(W, 'Blatt', (.15, .15, .155), .46, st['rost'], s['scharten'], fase_x=(-.080, -.068) if stufe else (-.098, -.088), lack=True)
        elif waffe == 'messer': m = stahl(W, 'Blatt', (.48, .50, .52), .28, st['rost'] * .25, s['scharten'] * .5, halb=bl['halb'] * s['blank'])
        else: m = stahl(W, 'Blatt', st['hell'], .34, st['rost'], s['scharten'], halb=bl['halb'] * s['blank'], ansatz=bl['ansatz'], loecher=bl.get('loecher', ()), ruecken=bl.get('ruecken'))
        if stufe == 2 and waffe != 'messer': naht(W, m, *(('breite', -.084) if waffe == 'axt' else ('dicke', bl['halb'] * .60)))
        return m
    d = {bl['stoff']: blatt, 'schmiede': lambda W: stahl(W, 'e_schmiede', (.26, .26, .27), .36, st['rost']), 'federhaut': lambda W: stahl(W, 'e_federhaut', (.12, .12, .125), .5, st['rost'])}
    # Angelaufenes Alu und verzinktes Blech: mit voller Spiegelung wirkten die hellen Werte der Tafeln wie weisser Lack
    d['alu'] = lambda W: stahl(W, 'e_alu', (.27, .275, .285), .44, 0); d['zink'] = lambda W: stahl(W, 'e_zink', (.27, .28, .285), .50, st['rost'] * .4)
    if waffe != 'messer': d['werk'] = lambda W: stahl(W, 'e_werk', (.34, .35, .36), .30, 0)
    if waffe == 'messer' and stufe >= 2: d['tausch'] = lambda W: stahl(W, 'Blatt2', (.075, .075, .080), .5, .1, 0, fase_x=(-.022, -.012))
    return d


def karte(punkte):
    a, b = [p[0] for p in punkte], [p[1] for p in punkte]; return lambda z: float(np.interp(z, a, b))


def fuege(stueck, name, abb):
    """Alle Teile mit ihren Zusätzen (Fasen, Löcher) zu einem Netz; `abb` streckt für Stufe 3. Kleine Teile wandern starr mit."""
    dg = bpy.context.evaluated_depsgraph_get(); gesamt = bmesh.new(); mats, masse, nr = [], 0.0, 0
    for o in stueck.teile:
        if o.hide_render: continue
        me = o.evaluated_get(dg).to_mesh(); m = o.data.materials[0]
        if m not in mats: mats.append(m)
        zs = [v.co.z for v in me.vertices]; lo, hi = min(zs), max(zs)
        for v in me.vertices: v.co.z = v.co.z + (abb((lo + hi) / 2) - (lo + hi) / 2) if hi - lo < .05 else abb(v.co.z)
        masse += stueck.massen[nr] * (1 if hi - lo < .05 else (abb(hi) - abb(lo)) / (hi - lo)) if nr < len(stueck.massen) else 0; nr += 1
        for p in me.polygons: p.material_index = mats.index(m)
        gesamt.from_mesh(me); o.to_mesh_clear()
    me = bpy.data.meshes.new(name); gesamt.to_mesh(me); gesamt.free(); [me.materials.append(m) for m in mats]
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o, masse


def abwickeln(o):
    """Bildraum: zusammenhängende Flächen gleicher Hauptrichtung als Rechtecke, dicht gepackt, u längs."""
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]); bm.normal_update()
    bmesh.ops.split_edges(bm, edges=[e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(52)])
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6); bm.normal_update(); bm.faces.ensure_lookup_table(); uv = bm.loops.layers.uv.verify()
    klasse = [max((abs(f.normal[i]), i) for i in range(3))[1] * 2 + (f.normal[max((abs(f.normal[i]), i) for i in range(3))[1]] > 0) for f in bm.faces]; insel, inseln = {}, []
    for f in bm.faces:
        if f.index in insel: continue
        offen, teil = [f], []; insel[f.index] = len(inseln)
        while offen:
            g = offen.pop(); teil.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in insel and klasse[h.index] == klasse[f.index]: insel[h.index] = len(inseln); offen.append(h)
        ax = klasse[f.index] // 2; vz = 1 if klasse[f.index] % 2 else -1
        ort = {0: lambda c: (c.z, -vz * c.y), 1: lambda c: (c.z, vz * c.x), 2: lambda c: (c.x, vz * c.y)}[ax]
        pk = {l: ort(l.vert.co) for g in teil for l in g.loops}; u0, v0 = min(p[0] for p in pk.values()), min(p[1] for p in pk.values()); inseln.append((pk, u0, v0, max(p[0] for p in pk.values()) - u0, max(p[1] for p in pk.values()) - v0))
    rand = 4
    def packe(d):
        x = y = rand; zeile = 0; orte = []
        for i in sorted(range(len(inseln)), key=lambda i: (-round(inseln[i][4] * d), -inseln[i][3])):
            b, h = inseln[i][3] * d + rand, inseln[i][4] * d + rand
            # bestehende Zeilen auffüllen
            for z in orte_zeilen:
                if z[0] + b <= BILD[0] and h <= z[2]: orte.append((i, z[0], z[1])); z[0] += b; break
            else:
                yn = orte_zeilen[-1][1] + orte_zeilen[-1][2] if orte_zeilen else rand
                if yn + h > BILD[1] or b + rand > BILD[0]: return None
                orte_zeilen.append([rand + b, yn, h]); orte.append((i, rand, yn))
        return orte
    lo, hi, best = 200., 4000., None
    for _ in range(18):
        d = (lo + hi) / 2; orte_zeilen = []; o2 = packe(d)
        if o2: lo, best = d, (d, o2)
        else: hi = d
    d, orte = best
    for i, x, y in orte:
        pk, u0, v0, *_ = inseln[i]
        for l, (u, v) in pk.items(): l[uv].uv = ((x + (u - u0) * d) / BILD[0], (y + (v - v0) * d) / BILD[1])
    n = sum(len(f.verts) - 2 for f in bm.faces); bm.to_mesh(o.data); bm.free(); return d, n, len(inseln)


def backe(leicht, dicht, ordner, name, stufe):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6
    if not sc.world: sc.world = bpy.data.worlds.new('w')
    bk = sc.render.bake; bk.use_selected_to_active = True; bk.cage_extrusion = .0012; bk.max_ray_distance = .0042; bk.margin = 5; bk.margin_type = 'EXTEND'
    bpy.ops.object.select_all(action='DESELECT'); dicht.select_set(True); leicht.select_set(True); bpy.context.view_layer.objects.active = leicht
    ziele = {}
    for n in ('farbe', 'rau', 'metall', 'hohl', 'relief', 'maske'):
        im = bpy.data.images.new(n, *BILD, float_buffer=True, is_data=True); im.generated_color = (.5, .5, 1, 1) if n == 'relief' else (0, 0, 0, 1); ziele[n] = im
    knoten, alt = [], [sl.material for sl in leicht.material_slots]
    for sl in leicht.material_slots:
        m = bpy.data.materials.new('ziel'); m.use_nodes = True; t = m.node_tree.nodes.new('ShaderNodeTexImage'); m.node_tree.nodes.active = t; knoten.append(t); sl.material = m
    def lauf(bild, art, spp):
        for t in knoten: t.image = ziele[bild]
        sc.cycles.samples = spp; bpy.ops.object.bake(type=art, normal_space='TANGENT') if art == 'NORMAL' else bpy.ops.object.bake(type=art)
    lauf('relief', 'NORMAL', 8); lauf('hohl', 'AO', 32)
    for bild, sockel in (('farbe', 'Base Color'), ('rau', 'Roughness'), ('metall', 'Metallic'), ('maske', None)):
        for m in {x.material for x in dicht.material_slots}:
            nt = m.node_tree; aus = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); b = nt.nodes['Principled BSDF']
            em = nt.nodes.get('Backlicht') or nt.nodes.new('ShaderNodeEmission'); em.name = 'Backlicht'
            for l in list(em.inputs['Color'].links): nt.links.remove(l)
            if sockel is None: w = 1.0 if m.name.startswith('Blatt') or 'Blatt' in m.name else 0.0; em.inputs['Color'].default_value = (w, w, w, 1)
            elif b.inputs[sockel].is_linked: nt.links.new(b.inputs[sockel].links[0].from_socket, em.inputs['Color'])
            else: w = b.inputs[sockel].default_value; em.inputs['Color'].default_value = tuple(w) if hasattr(w, '__len__') else (w, w, w, 1)
            nt.links.new(em.outputs[0], aus.inputs['Surface'])
        lauf(bild, 'EMIT', 6)
    feld = lambda n: np.array(ziele[n].pixels[:], dtype=np.float32).reshape(BILD[1], BILD[0], 4)[..., :3]
    farbe = np.clip(feld('farbe'), 0, 1).copy(); maske = feld('maske')[..., :1] > .5; st = STUFEN[stufe]
    # wie `waffenfein.py`: Der Stahl aus dem Zielbild braucht in der Spielsonne mehr Tiefe, die blanke Schneide bleibt hell
    hell = farbe.mean(-1, keepdims=True); mitte = float(np.median(hell[maske])); w = np.clip((hell - .46) / .14, 0, 1); w = w * w * (3 - 2 * w)
    farbe = np.where(maske, np.clip(farbe * (w * .92 + (1 - w) * st['grund'] * np.clip(hell / mitte, .3, 1.6) ** 1.4), 0, 1), farbe)
    farbe = np.where(farbe <= .0031308, farbe * 12.92, 1.055 * np.maximum(farbe, 1e-6) ** (1 / 2.4) - .055)
    rau = feld('rau')[..., 0]; r0, r1 = st['rau']; rau = np.where(maske[..., 0] & (rau < .7), r0 + (np.clip(rau, .15, .55) - .15) / .40 * (r1 - r0), rau)
    orm = np.stack([np.clip(feld('hohl')[..., 0], .25, 1), np.clip(rau, .08, 1), np.clip(feld('metall')[..., 0], 0, 1)], -1)
    for n, a in (('farbe', farbe), ('orm', orm), ('normal', feld('relief'))):
        im = bpy.data.images.new('aus_' + n, *BILD, is_data=True); im.pixels = np.concatenate([a, np.ones((*a.shape[:2], 1), np.float32)], -1).astype(np.float32).ravel()
        im.filepath_raw = os.path.join(ordner, f'{name}-{n}.png'); im.file_format = 'PNG'; im.save()
    return alt


def main():
    ordner, wahl, *rest = sys.argv[sys.argv.index('--') + 1:]; ordner = os.path.abspath(ordner); os.makedirs(ordner, exist_ok=True)
    import waffenentwurf as E
    for waffe in wahl.split(','):
        for stufe in ([int(x) for x in rest[0].split(',')] if rest else ((0, 1, 2, 3) if waffe in STUFE3 else (0, 1, 2))):
            bpy.ops.wm.read_factory_settings(use_empty=True)
            def spiel(W, lager, modus, bau):
                modus['stoffe'] = stoffe(waffe, stufe); punkte = STUFE3[waffe] if stufe == 3 else [(-9, -9), (9, 9)]; aus = []
                for leicht in (True, False):
                    modus['leicht'] = leicht; s = bau[waffe](); bpy.context.view_layer.update(); o, masse = fuege(s, 'leicht' if leicht else 'dicht', karte(punkte)); aus += [o, masse]
                    for t in s.teile: bpy.data.objects.remove(t, do_unlink=True)
                return aus[0], aus[2], aus[3]
            leicht, dicht, masse = E.bauen(ordner, [waffe], 'modern', spiel)
            d, n, inseln = abwickeln(leicht); zs = [v.co.z for v in leicht.data.vertices]
            soll = (STUFE3[waffe][0][1], STUFE3[waffe][-1][1]) if stufe == 3 else LANG[waffe]
            assert abs(min(zs) - soll[0]) < .003 and abs(max(zs) - soll[1]) < .003, ('Länge und Griff müssen bleiben', min(zs), max(zs), soll)
            assert SPANNE[waffe][0] <= masse <= SPANNE[waffe][1] + (.2 if stufe == 3 else 0), ('Masse ausserhalb der Spanne', masse)
            print('SPIEL %s Stufe %d: %.3f…%.3f m, %.2f kg, %d Dreiecke, %d Inseln, %.0f Pixel je Meter' % (waffe, stufe, min(zs), max(zs), masse, n, inseln, d), flush=True)
            name = f'{waffe}-{stufe}'; stahl = {i for i, m in enumerate(backe(leicht, dicht, ordner, name, stufe)) if METALL.search(m.name)}   # blankes Metall braucht die volle Spiegelung, sonst steht es im Schatten schwarz
            wahl_ = [0 if p.material_index in stahl else 1 for p in leicht.data.polygons]
            leicht.data.materials.clear(); [leicht.data.materials.append(bpy.data.materials.new(q)) for q in ('FeinSteel', 'FeinGriff')]; leicht.data.polygons.foreach_set('material_index', wahl_)
            leicht['masse_kg'] = round(masse, 3); leicht['stufe'] = stufe
            if waffe == 'axt': leicht['griff_rechts'], leicht['griff_links'] = 0, .62   # wie `Axt` in waffen.glb (D429)
            leicht.name = leicht.data.name = KNOTEN[waffe] + ('3' if stufe == 3 else '')
            bpy.data.objects.remove(dicht, do_unlink=True); bpy.ops.object.select_all(action='DESELECT'); leicht.select_set(True)
            bpy.ops.export_scene.gltf(filepath=os.path.join(ordner, name + '.glb'), export_format='GLB', use_selection=True, export_yup=True, export_normals=True, export_texcoords=True, export_extras=True)


main()
