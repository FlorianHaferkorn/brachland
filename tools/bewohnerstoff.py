"""
BRACHLAND — Kleidung der Bewohner als simulierter Stoff (D594), Teil von `tools/bewohnerbau.py`.

Bis D590 war jedes Kleidungsstück eine entlang der Normalen aufgeblasene Kopie des Körpers: Stoff ohne Gewicht, Falten
und Fall, die Anatomie blieb darunter sichtbar, Kopftücher sassen wie Helme. Jetzt:

  1. **Schnittteile:** jedes Stück (Hemd/Bluse/Jacke, Hose, Rock, Schurz, Weste/Mieder, Kopftuch) ist ein eigenes Netz
     mit eigener Weite — Mehrweite am Umfang (Bequemlichkeitszugabe, `stoffwerte.json`), feiner als der Körper
     (~1,2 cm Kanten), Anatomie in der Startform weggeglättet. Kein genähtes Schnittmuster aus flachen Teilen: die
     Startform folgt der Körperzone mit Zugabe (Abweichung benannt in D594).
  2. **Drapieren:** Blender-Stoffsimulation (Cloth, eingebaut, frei). Die Figur steht zu Beginn in der Ruhelage des
     Spielskeletts (T-Pose) und geht in 20 Bildern in die erste Pose des Spielclips `Idle` (Arme unten, Ellbogen und
     Knie leicht gebeugt), danach hängt der Stoff 24 Bilder aus. Gewicht, Steifigkeit, Reibung je Stoff aus
     `tools/stoffwerte.json` (Flächengewicht mit Quelle). Fixpunkte (`pin`) nur, wo Stoff real gehalten wird: Schultern
     und Kragen, Bund, eingesteckter Saum, Manschette, Kopftuchrand und Knoten. Kollision mit dem Körper und mit den
     schon drapierten inneren Lagen (Hemd unter Weste, Hose unter Schurz).
  3. **Zurück in die Ruhelage:** Die drapierten Punkte werden mit denselben Gewichten zurückgerechnet (Umkehrung der
     Skelettverformung je Vertex) — in der Pose `Idle` liegt der Stoff dann exakt wie simuliert, die Clips bewegen ihn
     wie bisher über das Skelett.
  4. **Messen:** Anteil der Stoffvertices, die in den Spielclips (`Idle`, `Idle_Ruhig`, `Gruss`, `Walk`) im Körper
     liegen (`durchdringung`); auch an fertigen Dateien (`--glb`, für den Vergleich mit D590).

    blender --background --factory-startup --python tools/bewohnerstoff.py -- --glb <figur.glb> [bericht.json]
"""
import bpy, bmesh, os, sys, json, math, subprocess, time
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

HIER = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HIER)
with open(os.path.join(HIER, 'stoffwerte.json'), encoding='utf-8') as _f:
    STOFF = json.load(_f)
CLIPS = ('Idle', 'Idle_Ruhig', 'Gruss', 'Walk')
T0 = time.time()

# Ablauf der Simulation (Bilder): Ruhelage → Pose bis UEBERGANG, aushängen bis ENDE
UEBERGANG, ENDE = 20, 44


def log(*a):
    print('BEWOHNERSTOFF %5.0fs' % (time.time() - T0), *a, flush=True)


# ───────────────────────────── Clips ─────────────────────────────


def clips_datei(quelle, ziel):
    """Figurdatei + die vier Bewohnerclips (`bewohnerclips.mjs`) — so bewegt Blender die Figur wie das Spiel."""
    if not os.path.exists(ziel) or os.path.getmtime(ziel) < os.path.getmtime(quelle):
        os.makedirs(os.path.dirname(ziel), exist_ok=True)
        subprocess.run(['node', os.path.join(HIER, 'bewohnerclips.mjs'), quelle, ziel], check=True, cwd=REPO)
    return ziel


def clips_laden(glb):
    """Clips aus einer Datei mit Clips holen; was der Import sonst anlegt, wieder weg. Ergebnis {Name: Action}."""
    vor_o, vor_a = set(bpy.data.objects), set(bpy.data.actions)
    sc = bpy.context.scene; fs, fe = sc.frame_start, sc.frame_end
    bpy.ops.import_scene.gltf(filepath=glb)
    for o in [o for o in bpy.data.objects if o not in vor_o]: bpy.data.objects.remove(o, do_unlink=True)
    sc.frame_start, sc.frame_end = fs, fe
    return {a.name: a for a in bpy.data.actions if a not in vor_a and a.name in CLIPS}


def spiele(arm, act):
    ad = arm.animation_data_create()
    for t in ad.nla_tracks: t.mute = True
    ad.action = act
    if act is not None and len(act.slots): ad.action_slot = act.slots[0]
    if act is None:          # ohne Clip zurück in die Ruhelage (die Pose bliebe sonst stehen)
        for pb in arm.pose.bones: pb.matrix_basis = Matrix()
        bpy.context.view_layer.update()


def drapierpose(arm, act):
    """Übergang Ruhelage → erste Pose von `act` als eigene Schlüssel (Bild 1 Ruhelage, ab UEBERGANG die Pose)."""
    sc = bpy.context.scene
    spiele(arm, act); sc.frame_set(1)
    ziel = {pb.name: (pb.rotation_quaternion.copy(), pb.location.copy()) for pb in arm.pose.bones}
    spiele(arm, None)
    neu = bpy.data.actions.new('Drapieren')
    spiele(arm, neu)
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        for f, (q, l) in ((1, (pb.rotation_quaternion.__class__(), Vector())), (UEBERGANG, ziel[pb.name]), (ENDE + 1, ziel[pb.name])):
            pb.rotation_quaternion = q; pb.location = l
            pb.keyframe_insert('rotation_quaternion', frame=f); pb.keyframe_insert('location', frame=f)
    sc.frame_set(1)
    return neu


# ───────────────────────────── Skelettverformung je Vertex ─────────────────────────────


def gewichtsmatrix(o, namen):
    """n × Knochen, je Zeile auf 1 normiert (wie der Armature-Modifier)."""
    idx = {vg.index: namen.index(vg.name) for vg in o.vertex_groups if vg.name in namen}
    W = np.zeros((len(o.data.vertices), len(namen)))
    for v in o.data.vertices:
        for g in v.groups:
            j = idx.get(g.group)
            if j is not None: W[v.index, j] += g.weight
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)


def verformung(arm, namen):
    bpy.context.view_layer.update()
    mw, mwi = arm.matrix_world, arm.matrix_world.inverted()
    return np.array([np.array(mw @ arm.pose.bones[n].matrix @ arm.data.bones[n].matrix_local.inverted() @ mwi) for n in namen])


def entposen(o, arm, gepost):
    """Ruhelage aus gepostetem Ort: x_ruhe = (Σ wᵢ Dᵢ)⁻¹ x_pose."""
    namen = [b.name for b in arm.data.bones]
    W = gewichtsmatrix(o, namen); D = verformung(arm, namen)
    M = np.einsum('nb,bij->nij', W, D)
    rechts = gepost - M[:, :3, 3]
    return np.linalg.solve(M[:, :3, :3], rechts[:, :, None])[:, :, 0]


def ausgewertet(o):
    """Weltkoordinaten des ausgewerteten Netzes (nach allen Modifiern)."""
    dg = bpy.context.evaluated_depsgraph_get(); oe = o.evaluated_get(dg); me = oe.to_mesh()
    co = np.zeros(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3).astype(np.float64)
    M = np.array(o.matrix_world); co = co @ M[:3, :3].T + M[:3, 3]
    oe.to_mesh_clear()
    return co


def bvh_ausgewertet(o):
    dg = bpy.context.evaluated_depsgraph_get(); oe = o.evaluated_get(dg)
    bm = bmesh.new(); bm.from_object(oe, dg); bm.transform(o.matrix_world); bm.normal_update()
    t = BVHTree.FromBMesh(bm); bm.free()
    return t


def gewichte_glaetten(o, nb, schritte=4):
    """Knochengewichte über die Nachbarn mitteln — die Nächster-Vertex-Übertragung ist sonst treppig."""
    namen = [vg.name for vg in o.vertex_groups if vg.name != 'pin']
    if not namen: return
    W = gewichtsmatrix(o, namen)
    for _ in range(schritte):
        W = 0.5 * W + 0.5 * np.array([W[x].mean(0) if len(x) else W[i] for i, x in enumerate(nb)])
    W[W < 0.01] = 0; W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    for j, n in enumerate(namen):
        g = o.vertex_groups[n]
        g.remove(list(range(len(o.data.vertices))))
        for i in np.where(W[:, j] > 0)[0]: g.add([int(i)], float(W[i, j]), 'REPLACE')


# ───────────────────────────── Schnittteile ─────────────────────────────


def nachbarn_bm(bm):
    bm.verts.ensure_lookup_table()
    return [np.array([e.other_vert(v).index for e in v.link_edges], np.int64) for v in bm.verts]


def schale(bb, b, maske, abstand, name, unterteilen=1, glatt=8, min_abstand=0.004):
    """Startform eines Schnittteils: Körperzone `maske`, um `abstand` (je Vertex, m) nach aussen, `unterteilen`-mal
    feiner, Anatomie weggeglättet (Laplace), nie näher als `min_abstand` an der Haut. Ränder geglättet."""
    co = bb.koord(b); nor = bb.normalen(b)
    bm = bmesh.new(); bm.from_mesh(b.data); bm.verts.ensure_lookup_table()
    for v in bm.verts: v.co = Vector(co[v.index] + nor[v.index] * abstand[v.index])
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not maske[v.index]], context='VERTS')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    for _ in range(unterteilen):
        bmesh.ops.subdivide_edges(bm, edges=list(bm.edges), cuts=1, use_grid_fill=True)
    bvh = bb.bvh_aus(b)
    for k in range(glatt):
        bmesh.ops.smooth_vert(bm, verts=[v for v in bm.verts if not v.is_boundary], factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        for v in bm.verts:
            q, n, _, _ = bvh.find_nearest(v.co)
            if q is None: continue
            d = (v.co - q).dot(n)
            if d < min_abstand: v.co = q + n * min_abstand
    rand = [v for v in bm.verts if v.is_boundary]
    for _ in range(6):
        neu = {v: sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary), Vector()) / max(1, sum(1 for e in v.link_edges if e.is_boundary)) for v in rand}
        for v in rand: v.co = v.co * 0.5 + neu[v] * 0.5
    # Ohrmuschel, Achsel o. ä. fallen beim Glätten auf einen Punkt — Kanten der Länge 0 sprengen die Stoffsimulation
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
    bmesh.ops.dissolve_degenerate(bm, dist=0.001, edges=bm.edges)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for a in list(me.attributes):
        if not a.name.startswith('.') and a.name not in ('position', 'sharp_face'):
            try: me.attributes.remove(a)
            except Exception: pass
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
    me.materials.clear(); me.shade_smooth()
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    bb.gewichte_uebertragen(o, b, maske)
    gewichte_glaetten(o, bb.nachbarn(o), 3)
    return o


def pin_setzen(o, w):
    g = o.vertex_groups.get('pin') or o.vertex_groups.new(name='pin')
    for i, x in enumerate(w):
        if x > 0.001: g.add([i], float(min(x, 1.0)), 'REPLACE')


def oben(bb, F, b, z, M, G, art):
    """Hemd/Bluse (`art='hemd'`, in Hose oder Rock gesteckt) oder Jacke (`'jacke'`, über die Hüfte)."""
    co = bb.koord(b); nor = bb.normalen(b); K = F['kleid']
    taille = M['taille']; hals = M['hals']
    ease = STOFF['mehrweite_m']['jacke' if art == 'jacke' else ('bluse' if F['koerper'] == 'w' else 'hemd')]
    unten = taille - (0.15 if art == 'jacke' else 0.045)
    m = (z['hemd'] | (z['hose'] & (co[:, 2] > unten))) & ~z['kopf'] & ~z['hand']
    # Mehrweite: auf den Schultern liegt der Stoff auf (wenig), am Bauch und an den Ärmeln mehr; eingesteckter Saum eng
    sch = float(G['spine_03'][2])
    auf = np.clip((hals - co[:, 2]) / 0.16, 0.3, 1.0)
    abst = ease * auf
    abst = np.where(z['armv'], ease, abst)          # Ärmel: Oberarm-Zugabe 6–9 cm Umfang, in der Armbeuge braucht es sie
    if art != 'jacke': abst = np.where(co[:, 2] < taille - 0.005, 0.007, abst)
    if K['oben'][0] in ('strick', 'loden'): abst = abst + 0.004             # dicker Stoff
    o = schale(bb, b, m, abst, 'Oben')
    c2 = bb.koord(o); n2 = bb.normalen(o)
    armx = abs(float(G['upperarm_l'][0]))
    pin = np.zeros(len(c2))
    pin = np.maximum(pin, ((n2[:, 2] > 0.55) & (c2[:, 2] > sch) & (np.abs(c2[:, 0]) < armx + 0.04)).astype(float))   # Schultern
    pin = np.maximum(pin, np.clip((c2[:, 2] - (hals - 0.035)) / 0.02, 0, 1))                                         # Kragen
    if art != 'jacke': pin = np.maximum(pin, np.clip((taille - 0.005 - c2[:, 2]) / 0.01, 0, 1))                        # eingesteckt
    pin = np.maximum(pin, np.clip((np.abs(c2[:, 0]) - (M['aermel_ende'] - 0.03)) / 0.015, 0, 1))                      # Manschette
    pin_setzen(o, pin)
    return o


def hose(bb, F, b, z, M, G):
    co = bb.koord(b)
    m = (z['hose'] | ((co[:, 2] < M['taille'] + 0.025) & ~z['armv'] & ~z['schuh'] & ~z['kopf'])) & (co[:, 2] > M['knoechel'] + 0.025)
    abst = np.full(len(co), STOFF['mehrweite_m']['hose'])
    abst = np.where(co[:, 2] > M['taille'] - 0.04, 0.016, abst)              # Bund über dem eingesteckten Hemd
    o = schale(bb, b, m, abst, 'Hose')
    c2 = bb.koord(o)
    pin_setzen(o, np.clip((c2[:, 2] - (M['taille'] - 0.035)) / 0.015, 0, 1))
    return o


def weste(bb, F, b, z, M, G):
    co = bb.koord(b)
    sch = abs(G['upperarm_l'][0])
    m = z['hemd'] & ~z['armv'] & (co[:, 2] > M['taille'] - 0.07) & (np.abs(co[:, 0]) < sch - 0.035)
    m &= ~((co[:, 1] > G['spine_03'][1]) & (np.abs(co[:, 0]) < 0.012 + np.maximum(0, co[:, 2] - (M['hals'] - 0.21)) * 0.45))
    m &= co[:, 2] < M['hals'] - 0.005
    abst = np.full(len(co), STOFF['mehrweite_m']['hemd'] + STOFF['mehrweite_m']['weste'])
    o = schale(bb, b, m, abst, 'Weste', glatt=6)
    c2 = bb.koord(o); n2 = bb.normalen(o)
    pin_setzen(o, ((n2[:, 2] > 0.5) & (c2[:, 2] > float(G['spine_03'][2]))).astype(float))
    return o


def rock(bb, F, b, z, M, G, aussen=0.0):
    """Rock: Röhre vom Bund bis zur Wade, unten weiter (`weite`, gereihter Bauernrock), fein aufgelöst; Bund fix."""
    R = F['kleid']['rock']; co = bb.koord(b)
    z0 = M['taille'] + 0.01; z1 = bb.saum_hoehe(R['bis'], G)
    mitte = np.array([G['pelvis'][0], G['pelvis'][1], 0.0])
    nu, nv = 72, max(12, int((z0 - z1) / 0.014))
    beine = ~z['armv'] & (co[:, 2] < z0 + 0.02) & (co[:, 2] > z1 - 0.03)
    d = co - mitte; ph = np.arctan2(d[:, 1], d[:, 0]); r = np.hypot(d[:, 0], d[:, 1])
    lauf = np.zeros(nu); vs = []
    for j in range(nv):
        t = j / (nv - 1); zz = z0 + (z1 - z0) * t
        for i in range(nu):
            wi = -math.pi + 2 * math.pi * i / nu
            dw = np.abs((ph - wi + math.pi) % (2 * math.pi) - math.pi)
            s = beine & (dw < 2 * math.pi / nu * 1.5) & (np.abs(co[:, 2] - zz) < 0.03)
            if s.any():          # zwischen den Beinen trifft der Strahl keinen Körper: Radius bleibt (wuchs sonst je Reihe)
                rr = r[s].max(); lauf[i] = max(lauf[i], rr + 0.015 + aussen) if j else rr + 0.008 + aussen
            rad = lauf[i] + (R['weite'] + 0.03) * t ** 1.2
            vs.append((mitte[0] + rad * math.cos(wi), mitte[1] + rad * math.sin(wi), zz))
    fs = [(j * nu + i, j * nu + (i + 1) % nu, (j + 1) * nu + (i + 1) % nu, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu)]
    o = bb.netz('Rock', vs, fs)
    for g in ('pelvis', 'thigh_l', 'thigh_r'): o.vertex_groups.new(name=g)
    for v in o.data.vertices:
        t = np.clip((z0 - v.co.z) / (z0 - z1), 0, 1); bein = 0.7 * t ** 1.3
        sl = np.clip(0.5 - (v.co.x - mitte[0]) / 0.1, 0, 1); sr = 1 - sl
        o.vertex_groups['pelvis'].add([v.index], 1 - bein, 'REPLACE')
        if bein * sl > 0.001: o.vertex_groups['thigh_l'].add([v.index], bein * sl, 'REPLACE')
        if bein * sr > 0.001: o.vertex_groups['thigh_r'].add([v.index], bein * sr, 'REPLACE')
    pin_setzen(o, np.array([1.0 if v.co.z > z0 - 0.02 else 0.0 for v in o.data.vertices]))
    return o


def schurz(bb, F, b, z, M, G):
    """Schurz: Bahn vor dem Körper, oben am Bund (mit Latz an der Brust) fix, sonst frei — fällt über Bauch und Knie."""
    o = bb.schurz(F, b, z, M, G, fein=True)
    S = F['kleid']['schurz']
    z0 = M['taille'] + 0.01
    if S.get('latz'): z0 = float(G['spine_03'][2]) + 0.04
    zb = M['taille'] + 0.01
    pin = []
    for v in o.data.vertices:
        p = 1.0 if v.co.z > z0 - 0.012 else 0.0
        if S.get('latz') and abs(v.co.z - zb) < 0.012: p = 1.0          # Bänder am Bund auch beim Latzschurz
        pin.append(p)
    pin_setzen(o, np.array(pin))
    return o


def kopftuch(bb, F, b, z, M, G):
    """Kopftuch (D594): Tuch über aufgestecktem Haar, im Nacken geknotet, zwei Zipfel hängen. Startform locker über dem
    Kopf (Haarmasse 1–3 cm, hinten mehr: Knoten/Dutt der Haare), Rand an Stirn und Wange fix (dort ist es gebunden),
    der Rest fällt. Haarmasse als eigener, unsichtbarer Kollider (`haarmasse`)."""
    nb = bb.nachbarn(b); m = z['tuch'].copy(); co = bb.koord(b)
    for _ in range(2): m = m | np.array([m[x].any() if len(x) else False for x in nb])
    m &= z['kopf']
    hinten = np.clip((M['ohr_y'] - co[:, 1]) / 0.08, 0, 1)
    abst = 0.014 + 0.016 * hinten
    o = schale(bb, b, m, abst, 'Kopftuch', unterteilen=0, glatt=10, min_abstand=0.008)
    radial_aussen(o, [bb.bvh_aus(b, z['kopf'])], kopfmitte(M), 0.010)
    c2 = bb.koord(o)
    vorn = c2[:, 1] > M['ohr_y'] + 0.01
    rand = np.zeros(len(c2), bool)
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    for v in bm.verts: rand[v.index] = v.is_boundary
    bm.free()
    # gebunden: der vordere Rand (Stirn, Wangen) liegt an; hinten unten der Knoten
    knoten = np.array([0.0, M['ohr_y'] - 0.075, M['ohr_unten'] - 0.01])
    pin = (rand & vorn).astype(float)
    pin = np.maximum(pin, np.clip(1 - np.linalg.norm(c2 - knoten, axis=1) / 0.025, 0, 1) * 1.5)
    pin_setzen(o, pin)
    return o, knoten


def radial_aussen(o, baeume, mitte, luft):
    """Jeden Vertex vor die äusserste Fläche der `baeume` (BVH, Ruhelage) auf dem Strahl von `mitte` legen: am Kopf
    über die Ohrmuschel statt in den Gehörgang, über Haarmasse und Dutt. Ein Stoffvertex in einem Kollider sprengt die
    Simulation."""
    me = o.data; co = np.array([v.co for v in me.vertices]); n_weg = 0
    for i, p in enumerate(co):
        d = p - mitte; r = np.linalg.norm(d)
        if r < 1e-6: continue
        d /= r; rq = 0.0
        for t in baeume:
            q, _, _, _ = t.ray_cast(Vector(mitte + d * 0.35), Vector(-d), 0.35)
            if q is not None: rq = max(rq, np.linalg.norm(np.array(q) - mitte))
        if rq and r < rq + luft: co[i] = mitte + d * (rq + luft); n_weg += 1
    log('  %s: %d Vertices vor Kopf/Haar gelegt' % (o.name, n_weg))
    me.vertices.foreach_set('co', co.astype(np.float32).ravel()); me.update()


def kopfmitte(M):
    return np.array([0.0, M['ohr_y'], M['auge_z']])


def haarmasse(bb, b, z, M, knoten):
    """Unsichtbarer Kollider unter dem Kopftuch: Kopfhaut + 8 mm (angedrücktes Haar) und ein Dutt am Hinterkopf."""
    co = bb.koord(b)
    o = schale(bb, b, z['tuch'] & z['kopf'], np.full(len(co), 0.008), 'Haarmasse', unterteilen=0, glatt=2)
    radial_aussen(o, [bb.bvh_aus(b, z['kopf'])], kopfmitte(M), 0.004)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=0.042, location=tuple(knoten + np.array([0, 0.012, 0.065])))   # Dutt über dem Knoten, nicht in ihm (sonst kämpfen Pin und Kollision)
    d = bpy.context.active_object; d.scale = (1.15, 0.8, 0.85); bpy.ops.object.transform_apply(scale=True)
    bb.gewichte_uebertragen(d, b, z['kopf'])
    return [o, d]


def zipfel(bb, b, knoten, n=2):
    """Zwei Tuchenden am Knoten (je ~11 cm × 3,5 cm), oben am Knoten fix, hängen über den Nacken."""
    vs, fs = [], []
    for s in (-1, 1):
        off = len(vs); nu, nv = 4, 10
        for j in range(nv):
            for i in range(nu):
                t = j / (nv - 1); u = i / (nu - 1) - 0.5
                vs.append(knoten + np.array([s * (0.012 + 0.025 * t) + u * 0.035 * (1 - 0.4 * t), -0.018 - 0.01 * t, -0.11 * t]))
        fs += [(off + j * nu + i, off + j * nu + i + 1, off + (j + 1) * nu + i + 1, off + (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu - 1)]
    o = bb.netz('Zipfel', vs, fs)
    o.vertex_groups.new(name='Head'); o.vertex_groups.new(name='neck_01')
    for v in o.data.vertices:
        t = np.clip((knoten[2] - v.co.z) / 0.11, 0, 1)
        o.vertex_groups['Head'].add([v.index], 1 - 0.6 * t, 'REPLACE'); o.vertex_groups['neck_01'].add([v.index], 0.6 * t, 'REPLACE')
    pin_setzen(o, np.array([1.0 if v.co.z > knoten[2] - 0.012 else 0.0 for v in o.data.vertices]))
    return o


def knoten_netz(bb, b, z, knoten):
    """Der Knoten selbst: zwei verschlungene Wülste (kein Stoff, gebunden ist gebunden)."""
    teile = []
    for s in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=10, ring_count=7, radius=0.016, location=tuple(knoten + np.array([s * 0.009, -0.006, 0.0])))
        k = bpy.context.active_object; k.scale = (1.25, 0.7, 0.85); k.rotation_euler = (0, s * 0.5, 0)
        bpy.ops.object.transform_apply(scale=True, rotation=True); teile.append(k)
    bpy.ops.object.select_all(action='DESELECT')
    for k in teile: k.select_set(True)
    bpy.context.view_layer.objects.active = teile[0]; bpy.ops.object.join(); k = teile[0]; k.name = 'Knoten'
    while k.data.uv_layers: k.data.uv_layers.remove(k.data.uv_layers[0])
    bb.gewichte_uebertragen(k, b, z['kopf'])
    return k


# ───────────────────────────── Simulation ─────────────────────────────


def kollider(o, stoff=None, dicke=0.003):
    if not any(m.type == 'COLLISION' for m in o.modifiers): o.modifiers.new('Kollision', 'COLLISION')
    c = o.collision; c.thickness_outer = dicke; c.thickness_inner = 0.02; c.damping = 0.5
    c.cloth_friction = STOFF['stoffe'][stoff]['reibung'] if stoff else 5.0


ERLAUBT = {'arm_l': ('arm_l', 'rumpf'), 'arm_r': ('arm_r', 'rumpf'), 'bein_l': ('bein_l', 'rumpf'), 'bein_r': ('bein_r', 'rumpf'),
           'rumpf': ('rumpf', 'bein_l', 'bein_r', 'kopf'), 'kopf': ('kopf', 'rumpf')}


def hautgewichte(o, haut, arm, gepost, glatt=1):
    """Knochengewichte je Stoffvertex = Gewichte der nächsten Hautstelle (baryzentrisch, im gleichen Bild gepost):
    so folgt anliegender Stoff der Haut genau und taucht in den Clips nicht ein (D594). Gesucht wird nur auf dem
    eigenen Körperteil (aus den Startgewichten) und dem Rumpf — in `Idle` hängt die Hand neben Hemd und Schurz, deren
    Seite sonst am Arm hinge und beim Gehen mitschwänge."""
    from mathutils.interpolate import poly_3d_calc
    namen = [x.name for x in arm.data.bones]
    Wb = gewichtsmatrix(haut, namen); kt = hauptkette(o, arm)
    hk = hauptkette(haut, arm); polys = [list(p.vertices) for p in haut.data.polygons]; fk = [hk[p[0]] for p in polys]
    hc = ausgewertet(haut); baeume = {}
    def baum(k):
        if k not in baeume:
            idx = [i for i, x in enumerate(fk) if x in ERLAUBT[k]]
            baeume[k] = (BVHTree.FromPolygons([Vector(c) for c in hc], [polys[i] for i in idx]), idx)
        return baeume[k]
    W = np.zeros((len(gepost), len(namen)))
    for i, p in enumerate(gepost):
        t, idx = baum(kt[i])
        q, _, fi, _ = t.find_nearest(Vector(p))
        if q is None: continue
        f = polys[idx[fi]]; ws = poly_3d_calc([Vector(hc[v]) for v in f], q)
        for v, w in zip(f, ws): W[i] += w * Wb[v]
    for g in list(o.vertex_groups):
        if g.name != 'pin': o.vertex_groups.remove(g)
    W[W < 0.005] = 0; W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    for j in np.where(W.sum(0) > 0)[0]:
        g = o.vertex_groups.new(name=namen[j])
        for i in np.where(W[:, j] > 0)[0]: g.add([int(i)], float(W[i, j]), 'REPLACE')
    if glatt: gewichte_glaetten(o, nachbarn_o(o), glatt)


def nachbarn_o(o):
    e = np.zeros(len(o.data.edges) * 2, np.int64); o.data.edges.foreach_get('vertices', e); e = e.reshape(-1, 2)
    nb = [[] for _ in range(len(o.data.vertices))]
    for a, b_ in e: nb[a].append(b_); nb[b_].append(a)
    return [np.array(x, np.int64) for x in nb]


def nach_aussen(o, mitte, punkt=False):
    """Flächen nach aussen richten (vom Lot durch `mitte`, beim Kopf vom Punkt weg): Rock, Schurz und Zipfel sind
    aus Gittern gebaut, ihre Flächen zeigten teils zum Körper — der Bake-Strahl startet entlang der Normalen vor dem
    Netz und fand dann nichts (schwarze Flecken im Kleid)."""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update(); summe = 0.0
    for f in bm.faces:
        c = np.array(f.calc_center_median()); r = c - mitte
        if not punkt: r[2] = 0.0
        summe += f.calc_area() * float(np.dot(np.array(f.normal), r / max(np.linalg.norm(r), 1e-6)))
    if summe < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces); bm.to_mesh(o.data); o.data.update()
        log('  %s: Flächen nach aussen gedreht' % o.name)
    bm.free()


LAGEN = ('Oben', 'Hose', 'Rock', 'Weste', 'Schurz')


def ueber_lagen(o, gepost, arm, lagen, luft=0.003):
    """Nach der Simulation: Rumpf- und Beinvertices, die in eine darunterliegende Stofflage getaucht sind (schwerer
    Schurz durch den Rock, Jackensaum in den Rockbund), vor diese Lage legen. Aussen = vom Körperlot weg (Lot durch das
    Becken), weil die Flächenrichtung der Lagen nicht einheitlich ist. Ärmel bleiben unberührt."""
    if not lagen: return gepost
    bpy.context.view_layer.update()
    becken = np.array(arm.matrix_world @ arm.pose.bones['pelvis'].head)
    kt = hauptkette(o, arm); n = 0
    for l in lagen:
        lc = ausgewertet(l); t = BVHTree.FromPolygons([Vector(c) for c in lc], [list(p.vertices) for p in l.data.polygons])
        for i, p in enumerate(gepost):
            if kt[i].startswith('arm'): continue
            q, nrm, _, d = t.find_nearest(Vector(p))
            if q is None or d > 0.03: continue
            aus = np.array([q.x - becken[0], q.y - becken[1], 0.0]); aus /= max(np.linalg.norm(aus), 1e-6)
            nr = np.array(nrm)
            if nr @ aus < 0: nr = -nr
            s_ = (p - np.array(q)) @ nr
            if s_ < luft: gepost[i] = np.array(q) + nr * luft; n += 1
    if n: log('  %s: %d Vertices vor die Lage darunter gelegt' % (o.name, n))
    return gepost


def simuliere(o, stoffname, arm, kollidierer, selbst=False, schrumpf=0.0, haut=None):
    """`o` (Ruhelage, Knochengewichte, Gruppe `pin`) mit Skelett + Stoff durch die Drapierpose; danach Ruhelage
    zurückgerechnet. Kollidierer bekommen die Reibung des Stoffs. Mit `haut`: Gewichte vorher von der Haut
    (`hautgewichte`), damit die Ruhelage zu den Gewichten passt, mit denen das Spiel den Stoff bewegt."""
    sc = bpy.context.scene; S = STOFF['stoffe'][stoffname]; bz = STOFF['_bezug']
    for k in kollidierer: kollider(k, stoffname)
    for mo in list(o.modifiers): o.modifiers.remove(mo)
    am = o.modifiers.new('Skelett', 'ARMATURE'); am.object = arm
    cm = o.modifiers.new('Stoff', 'CLOTH'); s = cm.settings
    flaeche = sum(p.area for p in o.data.polygons); nv = len(o.data.vertices)
    echt = S['g_m2'] / 1000 * flaeche / nv; bezug = bz['g_m2'] / 1000 * bz['kante_m'] ** 2
    s.mass = float(np.clip(bz['masse_vertex_kg'] * echt / bezug, 0.02, 3.0))
    s.tension_stiffness = S['spannung']; s.compression_stiffness = S['druck']; s.shear_stiffness = S['scherung']; s.bending_stiffness = S['biegung']
    s.tension_damping = S['daempfung']; s.compression_damping = S['daempfung']; s.shear_damping = S['daempfung']; s.air_damping = 1.0
    s.quality = 8; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1.0; s.shrink_min = schrumpf
    c = cm.collision_settings; c.collision_quality = 4; c.distance_min = 0.004; c.use_self_collision = selbst
    c.self_distance_min = 0.003; c.self_friction = 5.0
    cm.point_cache.frame_start = 1; cm.point_cache.frame_end = ENDE
    t = time.time()
    for f in range(1, ENDE + 1): sc.frame_set(f)
    gepost = ausgewertet(o)
    log('%s (%s, %d Vertices, %.2f m², Masse je Vertex %.3f kg): %.0f s' % (o.name, stoffname, nv, flaeche, s.mass, time.time() - t))
    gepost = ueber_lagen(o, gepost, arm, [k for k in kollidierer if k.name.startswith(LAGEN)],
                         luft=0.008 if o.name.startswith('Schurz') else 0.003)   # Schurz: Abstand übersteht das Ausdünnen
    if haut is not None: hautgewichte(o, haut, arm, gepost, glatt=4 if o.name.startswith('Schurz') else 1)
    start = np.array([v.co for v in o.data.vertices])
    ruhe = entposen(o, arm, gepost)
    weg = np.linalg.norm(ruhe - start, axis=1)
    log('  %s: Ruhelage weicht vom Start ab bis %.3f m (Median %.3f), gepost Ausdehnung %s' % (
        o.name, weg.max(), np.median(weg), np.round(gepost.max(0) - gepost.min(0), 2).tolist()))
    for mo in list(o.modifiers): o.modifiers.remove(mo)
    o.data.vertices.foreach_set('co', ruhe.astype(np.float32).ravel()); o.data.update()
    am = o.modifiers.new('Skelett', 'ARMATURE'); am.object = arm
    sc.frame_set(ENDE)
    return o


def schurz_vor(bb, o, flaechen, luft=0.006):
    """Schurz vor die schon drapierten Lagen legen: je Spalte von oben nach unten der vorderste Punkt von Körper und
    Kleidung (Strahl von vorn) plus `luft`, nie weiter zurück als darüber (die Bahn hängt von der Wölbung herab)."""
    bvhs = [bvh_ausgewertet(f) for f in flaechen]
    co = bb.koord(o); xs = np.unique(np.round(co[:, 0], 5))
    for x in xs:
        idx = np.where(np.abs(co[:, 0] - x) < 1e-4)[0]; idx = idx[np.argsort(-co[idx, 2])]
        lauf = None
        for i in idx:
            best = None
            for t in bvhs:
                q, _, _, _ = t.ray_cast(Vector((co[i, 0], 0.6, co[i, 2])), Vector((0, -1, 0)))
                if q is not None and (best is None or q.y > best): best = q.y
            if best is None: best = co[i, 1] - luft
            y = best + luft
            lauf = y if lauf is None else max(lauf, y)
            co[i, 1] = max(co[i, 1], lauf)
    bb.setze_koord(o, co)


def drapieren(bb, F, b, z, M, G, arm):
    """Alle Schnittteile einer Figur in Lagen drapieren. Ergebnis: (Teile, geschlossene Teile, Clips)."""
    K = F['kleid']; k = F['koerper']
    zw = os.path.join(bb.cache(), 'menschen', 'bewohner', '_clips-%s.glb' % k)
    acts = clips_laden(clips_datei(os.path.join(REPO, 'public', 'figuren', 'held', '%s-bauer-leicht.glb' % k), zw))
    drapierpose(arm, acts['Idle'])
    kollider(b)
    fertig, geschlossen = [], []
    def teil(o, stoff, zone, selbst=False, schliesst=False, schrumpf=0.0):
        nach_aussen(o, kopfmitte(M) if zone == 'k_tuch' else np.array([G['pelvis'][0], G['pelvis'][1], 0.0]), zone == 'k_tuch')
        # Hemd, Hose, Weste und Schurz folgen der Haut (der Schurz weicher, damit das Knie ihn schiebt statt durchsticht);
        # der Rock behält seine Becken-/Schenkelgewichte (sonst risse er beim Schritt zwischen den Beinen)
        haut = b if zone in ('k_hemd', 'k_hose', 'k_weste', 'k_schurz') else None
        simuliere(o, stoff, arm, [b] + fertig, selbst=selbst, schrumpf=schrumpf, haut=haut)
        bb.zone_kleid(o, zone); fertig.append(o)
        if schliesst: geschlossen.append(o)
        return o
    jacke = K['aermel'] >= 0.9 and K['oben'][0] in ('loden', 'strick', 'wolle')
    def unten():
        if K['unten'] == 'rock':
            teil(rock(bb, F, b, z, M, G, aussen=0.0 if jacke else 0.008), K['rock']['stoff'], 'k_rock', selbst=True)
        else:
            teil(hose(bb, F, b, z, M, G), K['hose'][0], 'k_hose', schliesst=True)
    if jacke: unten()
    teil(oben(bb, F, b, z, M, G, 'jacke' if jacke else 'hemd'), K['oben'][0], 'k_hemd', schliesst=True)
    if not jacke: unten()
    if K.get('weste'): teil(weste(bb, F, b, z, M, G), K['weste'][0], 'k_weste')
    if K.get('schurz'):
        sz = schurz(bb, F, b, z, M, G)
        schurz_vor(bb, sz, [b] + fertig)
        teil(sz, K['schurz']['stoff'], 'k_schurz')
    if K.get('tuch'):
        tu, knoten = kopftuch(bb, F, b, z, M, G)
        hm = haarmasse(bb, b, z, M, knoten)
        for h in hm:
            m = h.modifiers.new('Skelett', 'ARMATURE'); m.object = arm
        radial_aussen(tu, [bb.bvh_aus(b, z['kopf'])] + [bb.bvh_aus(h) for h in hm], kopfmitte(M), 0.006)
        teil(tu, K['tuch']['stoff'], 'k_tuch', schrumpf=0.02)
        for h in hm: fertig.append(h)
        teil(zipfel(bb, b, knoten), K['tuch']['stoff'], 'k_tuch')
        for h in hm: fertig.remove(h); bpy.data.objects.remove(h, do_unlink=True)
        kn = knoten_netz(bb, b, z, knoten); bb.zone_kleid(kn, 'k_tuch')
        m = kn.modifiers.new('Skelett', 'ARMATURE'); m.object = arm; fertig.append(kn)
    for o in [b] + fertig:
        for mo in list(o.modifiers):
            if mo.type == 'COLLISION': o.modifiers.remove(mo)
    # Kniewetzer: an der Hose als Attribut (die Hüllenkarte liest `knie`)
    for o in fertig:
        c = bb.koord(o); kn = np.zeros(len(c))
        for s in ('l', 'r'): kn += np.exp(-np.sum((c - G['calf_' + s]) ** 2, 1) / (2 * 0.05 ** 2))
        bb.attribut(o, 'knie', np.clip(kn, 0, 1))
    spiele(arm, None); bpy.context.scene.frame_set(1)
    return fertig, geschlossen, acts


def verdeckt_loeschen(bb, b, geschlossen, schutz):
    """Körperflächen unter geschlossenen Teilen (Hemd, Jacke, Hose) entfernen: Strahl je Vertex entlang der Normalen trifft
    das Teil innerhalb 8 cm → verdeckt; zwei Ringe Rand bleiben (Ärmel und Hosenbeine bewegen sich). `schutz`: nie
    löschen (Kopf, Hände). Spart Dreiecke und verhindert, dass Haut durch den Stoff sticht."""
    if not geschlossen: return 0
    bvh = [bb.bvh_aus(o) for o in geschlossen]
    co = bb.koord(b); nor = bb.normalen(b); n = len(co)
    verdeckt = np.zeros(n, bool)
    for i in range(n):
        if schutz[i]: continue
        p = Vector(co[i] + nor[i] * 0.002); d = Vector(nor[i])
        verdeckt[i] = any(t.ray_cast(p, d, 0.08)[0] is not None for t in bvh)
    nb = bb.nachbarn(b)
    for _ in range(2): verdeckt = verdeckt & np.array([verdeckt[x].all() if len(x) else False for x in nb])
    bm = bmesh.new(); bm.from_mesh(b.data); bm.faces.ensure_lookup_table()
    weg = [f for f in bm.faces if all(verdeckt[v.index] for v in f.verts)]
    zahl = len(weg)
    bmesh.ops.delete(bm, geom=weg, context='FACES_ONLY')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(b.data); bm.free(); b.data.update()
    log('verdeckte Körperflächen entfernt: %d' % zahl)
    return zahl


def kleid_backen(bb, hoch, niedrig, F, M, ordner, px, arm=None, pose=None):
    """Karten des ausgedünnten Kleids aus dem feinen, drapierten Stoff: Farbe, Rauheit und Normale (Falten + Gewebe) per
    „ausgewählt auf aktiv“, dazu Umgebungsverdeckung (AO, Körper verdeckt mit) in die Farbe — die Falten bleiben so auch
    auf dem dünnen Netz sichtbar. Gebacken wird in der Drapierpose (`pose`, Bild 1): dort liegt der Stoff, wie er
    simuliert wurde; in der zurückgerechneten Ruhelage überlagern sich Lagen (Schurz an der Hand) und Strahlen träfen
    die falsche."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1
    if pose is not None: spiele(arm, pose); sc.frame_set(int(pose.frame_range[0]))
    m, aus = bb.mat_kleid(F, M)
    hoch.data.materials.clear(); hoch.data.materials.append(m)
    k = bb.Knoten(m); out = k.n('ShaderNodeOutputMaterial')
    ziel = bpy.data.materials.new('KleidZiel'); ziel.use_nodes = True; niedrig.data.materials.clear(); niedrig.data.materials.append(ziel)
    zk = bb.Knoten(ziel); tn = zk.n('ShaderNodeTexImage')
    bilder = {}
    # das dünne Netz liegt fast auf dem feinen: es darf sich selbst nicht verdecken (AO) und nichts beschatten
    niedrig.visible_diffuse = niedrig.visible_glossy = niedrig.visible_shadow = niedrig.visible_transmission = False
    for name, art, farbraum, smp in (('farbe', 'EMIT', 'sRGB', 1), ('rau', 'EMIT', 'Non-Color', 1), ('normal', 'NORMAL', 'Non-Color', 1), ('ao', 'AO', 'Non-Color', 16)):
        im = bpy.data.images.new('kleid_%s' % name, px, px, alpha=name == 'farbe'); im.colorspace_settings.name = farbraum
        tn.image = im
        for n_ in zk.nt.nodes: n_.select = False
        tn.select = True; zk.nt.nodes.active = tn
        for l in list(out.inputs['Surface'].links): k.nt.links.remove(l)
        if art == 'EMIT':
            e = k.n('ShaderNodeEmission'); k.setze(e.inputs['Color'], aus[name]); k.setze(out.inputs['Surface'], e.outputs[0])
        else:
            bp = k.n('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.6; bp.inputs['Distance'].default_value = 0.0015
            k.setze(bp.inputs['Height'], aus['hoehe'])
            p = k.n('ShaderNodeBsdfPrincipled'); k.setze(p.inputs['Normal'], bp.outputs[0]); k.setze(out.inputs['Surface'], p.outputs[0])
        sc.cycles.samples = smp
        bpy.ops.object.select_all(action='DESELECT'); hoch.select_set(True); niedrig.select_set(True)
        bpy.context.view_layer.objects.active = niedrig
        bpy.ops.object.bake(type=art, normal_space='TANGENT', margin=8, use_clear=True, use_selected_to_active=True,
                            cage_extrusion=0.012, max_ray_distance=0.05)   # Strahl ab 12 mm vor dem dünnen Netz nach innen, nächster Treffer zählt
        bilder[name] = im; log('Kleid gebacken', name)
    niedrig.visible_diffuse = niedrig.visible_glossy = niedrig.visible_shadow = niedrig.visible_transmission = True
    if pose is not None: spiele(arm, None); sc.frame_set(1)
    a = np.zeros(px * px * 4, np.float32); bilder['farbe'].pixels.foreach_get(a); a = a.reshape(-1, 4)
    ao = np.zeros(px * px * 4, np.float32); bilder['ao'].pixels.foreach_get(ao); ao = ao.reshape(-1, 4)[:, 0]
    a[:, :3] *= (0.45 + 0.55 * np.clip(ao, 0, 1) ** 0.8)[:, None]; a[:, 3] = 1.0
    bilder['farbe'].pixels.foreach_set(a.ravel())
    for name in ('farbe', 'rau', 'normal'):
        im = bilder[name]; im.filepath_raw = os.path.join(ordner, 'kleid-%s.png' % name); im.file_format = 'PNG'; im.save()
    return bilder


# ───────────────────────────── Messen ─────────────────────────────


GLIEDER = (('oberarm', ('upperarm_',)), ('unterarm', ('lowerarm_',)), ('hand', ('hand_', 'index_', 'middle_', 'ring_', 'pinky_', 'thumb_')),
           ('oberschenkel', ('thigh_',)), ('unterschenkel', ('calf_',)), ('fuss', ('foot_', 'ball_')))


def kette(knochen, fein=False):
    """Körperteil eines Knochens: arm_l/arm_r, bein_l/bein_r, kopf, rumpf; `fein`: Glied (oberarm_l, unterarm_l, hand_l,
    oberschenkel_l, unterschenkel_l, fuss_l, …)."""
    k = (knochen or '').lower()
    for glied, vor in GLIEDER:
        if k.startswith(vor):
            return (glied if fein else ('arm' if glied in ('oberarm', 'unterarm', 'hand') else 'bein')) + k[-2:]
    return 'kopf' if k.startswith(('neck', 'head')) else 'rumpf'


def hauptkette(o, arm, fein=False):
    """Körperteil je Vertex nach dem Knochen mit dem grössten Gewicht (nur Skelettgruppen, nicht `pin` o. ä.)."""
    knochen = {b.name for b in arm.data.bones}
    gname = {g.index: g.name for g in o.vertex_groups if g.name in knochen}
    aus = []
    for v in o.data.vertices:
        gs = [g for g in v.groups if g.group in gname]
        aus.append(kette(gname[max(gs, key=lambda g: g.weight).group], fein) if gs else 'rumpf')
    return aus


def durchdringung(arm, koerper, stoffe, acts, je_clip=12, grenze=0.001):
    """Anteil der Stoffvertices im Körper, je Clip über `je_clip` gleich verteilte Bilder. Innen: Abstand zur nächsten
    Körperfläche entlang ihrer Normalen < −`grenze`. Ergebnis je Clip: `anteil` (alle), `anteil_eigen` (Stoff im
    eigenen Glied: Oberarmärmel im Oberarm, Hosenbein im Unterschenkel — der Fehler von Stoff und Gewichten; liegt er in
    einem anderen Glied, hat der Clip die Glieder ineinandergeschoben: Armbeuge, Arm am Rumpf, Hände ineinander), `orte`,
    `koerper_in_sich` (Bezug: Anteil der Armvertices des nackten Körpers im Rumpf — legt der Clip den Arm in den
    Rumpf, liegt dort auch jeder Ärmel im Rumpf). Dazu `gesamt` und `gesamt_eigen`."""
    sc = bpy.context.scene; erg = {}; summe = innen = eigen_n = 0
    kk = hauptkette(koerper, arm, fein=True); fk = [kk[p.vertices[0]] for p in koerper.data.polygons]
    armv = np.array([k.startswith(('oberarm', 'unterarm', 'hand')) for k in kk])
    rumpf_f = [i for i, k in enumerate(fk) if k == 'rumpf']
    ketten = {o.name: hauptkette(o, arm, fein=True) for o in stoffe}
    for name in CLIPS:
        act = acts.get(name)
        if act is None: continue
        spiele(arm, act); a, e = act.frame_range
        n_in = n_alle = n_eigen = 0; tief = 0.0; orte = {}; k_in = k_alle = 0
        for f in np.linspace(a, e, je_clip):
            sc.frame_set(int(f), subframe=float(f - int(f)))
            bvh = bvh_ausgewertet(koerper)
            for o in stoffe:
                kt = ketten[o.name]
                for i, p in enumerate(ausgewertet(o)):
                    q, nrm, fi, _ = bvh.find_nearest(Vector(p))
                    if q is None: continue
                    d = (Vector(p) - q).dot(nrm)
                    n_alle += 1
                    if d < -grenze:
                        n_in += 1; tief = max(tief, -d)
                        ort = kt[i] if fk[fi] == kt[i] else '%s→%s' % (kt[i], fk[fi])
                        orte[ort] = orte.get(ort, 0) + 1
                        if fk[fi] == kt[i]: n_eigen += 1
            # Bezug: Arm des nackten Körpers im Rumpf
            dg = bpy.context.evaluated_depsgraph_get(); ke = koerper.evaluated_get(dg)
            bm = bmesh.new(); bm.from_object(ke, dg); bm.transform(koerper.matrix_world); bm.faces.ensure_lookup_table()
            ri = set(rumpf_f)
            bmesh.ops.delete(bm, geom=[x for x in bm.faces if x.index not in ri], context='FACES_ONLY'); bm.normal_update()
            rb = BVHTree.FromBMesh(bm); bm.free()
            kc = ausgewertet(koerper)
            for p in kc[armv]:
                q, nrm, _, _ = rb.find_nearest(Vector(p))
                k_alle += 1
                if q is not None and (Vector(p) - q).dot(nrm) < -grenze and (Vector(p) - q).length < 0.08: k_in += 1
        erg[name] = dict(anteil=n_in / max(n_alle, 1), anteil_eigen=n_eigen / max(n_alle, 1), tiefste_mm=round(tief * 1000, 1),
                         orte=dict(sorted(orte.items(), key=lambda x: -x[1])[:6]), koerper_in_sich=k_in / max(k_alle, 1))
        summe += n_alle; innen += n_in; eigen_n += n_eigen
    erg['gesamt'] = innen / max(summe, 1); erg['gesamt_eigen'] = eigen_n / max(summe, 1)
    spiele(arm, None)
    return erg


def messe_datei(pfad, bericht=None):
    """Durchdringung an einer fertigen Bewohnerdatei (Körper `Koerper`, Stoff = Netze `Kleid`/`Huelle*`)."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    cache = os.path.join(os.path.dirname(pfad), '.mit-clips-' + os.path.basename(pfad))
    glb = clips_datei(pfad, cache)
    bpy.ops.import_scene.gltf(filepath=glb)
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    acts = {a.name: a for a in bpy.data.actions if a.name in CLIPS}
    netze = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.name.endswith('_LOD1')]
    koerper = next(o for o in netze if o.name.startswith('Koerper'))
    stoffe = [o for o in netze if o.name.startswith(('Kleid', 'Oben', 'Hose', 'Rock', 'Schurz', 'Weste', 'Kopftuch', 'Zipfel'))]
    erg = dict(datei=os.path.basename(pfad), stoffvertices=sum(len(o.data.vertices) for o in stoffe),
               durchdringung=durchdringung(arm, koerper, stoffe, acts))
    os.remove(glb)
    print('DURCHDRINGUNG', json.dumps(erg), flush=True)
    if bericht:
        with open(bericht, 'w') as f: json.dump(erg, f, indent=1)
    return erg


if __name__ == '__main__':
    ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if ARGS and ARGS[0] == '--glb':
        messe_datei(os.path.abspath(ARGS[1]), ARGS[2] if len(ARGS) > 2 else None)
