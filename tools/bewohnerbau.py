"""
BRACHLAND — Bewohner auf dem Niveau des Zielbilds (D577): MakeHuman-Körper (CC0) auf das Spielskelett gebunden.

    blender --background --factory-startup --python tools/bewohnerbau.py -- <figur> [ausgabe.glb]
    blender --background --factory-startup --python tools/bewohnerbau.py -- <figur> --pruef <bild-präfix>
    npx tsx tools/heldpack.ts public/figuren/bewohner/<figur>.glb

Die Bewohner spielen im Spiel die Clips aus `public/figuren/held/held-clips.glb` (UE-Mannequin, 65 Knochen, D176).
Damit Clips, Fußsetzung und Laufzeit unverändert greifen, bekommt jede neue Figur **genau dieses Skelett**: Das
Skelett wird aus der leichten Gestalt (`held/<m|w>-bauer-leicht.glb`) geladen, der MakeHuman-Körper (MPFB, Rig
`game_engine` — dieselben Knochennamen) wird Knochen für Knochen auf dessen Ruhelage gezogen (Kopf auf Kopf,
Richtung auf Richtung, Röhrenknochen auf Länge gestreckt), die Pose ins Netz geschrieben und das Netz mit den
MakeHuman-Gewichten an das Spielskelett gehängt.

Was die Figur trägt, ist Netz und gebackene Karte (keine Kurven, keine Simulation — das ist der Zielbild-Weg in
`menschenframe.py`):
  * **Haut** (D467/D471): MakeHuman-Hautkarte, Rötung an Wangen, Nase, Ohren, Kinn, Lidrand; Altersflecken;
    Poren und Falten nur als Relief in der Normalenkarte (ADR-0018: kein Farbrauschen).
  * **Kleidung** als Fläche des Körpers (aufgeblasen und geglättet, die Anatomie drückt nicht durch) mit
    gewebten Scans (Poly Haven, CC0) in der Karte; Weste und Schürze als eigene Hüllen, Ärmel aufgekrempelt.
  * **Haar und Bart** als Karten: gestaffelte Schalen über Kopfhaut und Kinn mit einer gerechneten
    Strähnenkarte (Alpha), dazu Randkarten am Haaransatz. Brauen und Wimpern aus MakeHuman (Karten).
  * **Augen** aus MakeHuman (low-poly) mit eigener Karte.
Alles wird in Cycles in **eine** Körperkarte gebacken (Farbe, Normale, Rauheit), Kleidungshüllen in eine zweite,
Haar in eine dritte. LOD: `_LOD1`-Netze in derselben Datei (siehe `BUDGET`).

`--pruef` rendert statt der Ausgabe Formprüfbilder (`BEWOHNER_ANSICHT=ganz,gesicht,hinterkopf,fuss`) in Cycles (CPU,
wenige Proben) — keine Zielbild-Renders, keine Look-Abnahme. `--auch-datei` schreibt im selben Backlauf die Datei.

Quellen liegen nicht im Repo: `.cache/cc0/menschen/` (siehe `menschenframe.py quellen`). Herkunft:
`assets/HERKUNFT.md` Abschnitt Menschen.
"""
import bpy, bmesh, sys, os, math, json, time
import numpy as np
from mathutils import Vector, Matrix, Quaternion

HIER = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HIER)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
T0 = time.time()


def log(*a):
    print('BEWOHNERBAU %5.0fs' % (time.time() - T0), *a, flush=True)


def cache():
    """Nächstes `.cache/cc0` aufwärts — ein Worktree findet so den Cache des Haupt-Repos."""
    if os.environ.get('BRACHLAND_CC0'): return os.environ['BRACHLAND_CC0']
    p = REPO
    while True:
        k = os.path.join(p, '.cache', 'cc0')
        if os.path.isdir(k): return k
        if os.path.dirname(p) == p: raise SystemExit('kein .cache/cc0 gefunden')
        p = os.path.dirname(p)


SA = lambda *t: os.path.join(cache(), 'menschen', 'sysassets', *t)
def SCAN(name, karte):
    o = os.path.join(cache(), 'menschen', name); fs = sorted(os.listdir(o))
    return os.path.join(o, next(f for f in fs if karte in f or (karte == 'diff' and 'albedo' in f)))

# ───────────────────────────── Budget ─────────────────────────────
# Je Bewohner (D577): LOD0 bis 16 000 Dreiecke (die leichte Gestalt zeigt ~7 000 sichtbar, das Zielbild ~400 000),
# LOD1 bis 5 000 ab `lod1_ab` m (im Spiel `BEWOHNER_LOD1_AB`). Gebacken wird Körper 2048², Hüllen 1024²; in der Datei
# (`bewohnerpack.ts`) Körper 1024² Farbe/Normale, Rauheit 512²; Hüllen 512²; Haar 1024×512. Datei gepackt bis 1,4 MB.
BUDGET = dict(lod0=16000, lod1=5000, koerper_px=2048, huelle_px=1024, haar_px=512)

# ───────────────────────────── Figuren ─────────────────────────────
# Der Wirt (Musterfigur): Mitte fünfzig, schwer, breites Gesicht, kurzes graumeliertes Haar mit Geheimratsecken,
# kurzer Vollbart. Leinenhemd mit aufgekrempelten Ärmeln, Lodenweste, Wollhose, blauer Schurz (im Inntal die Schürze
# der Wirte, Metzger und Brauer), Lederschuhe. Alles getragen, nichts neu.
FIGUREN = {
    'wirt': dict(
        koerper='m',
        makro={'gender': 1.0, 'age': 0.72, 'muscle': 0.5, 'weight': 0.92, 'proportions': 0.5, 'height': 0.5},
        ziele={'head-round': 0.45, 'head-age-incr': 0.55, 'nose-width1-incr': 0.45, 'nose-scale-horiz-incr': 0.25, 'nose-hump-incr': 0.25,
               'nose-point-down': 0.3, '*cheek-volume-incr': 0.45, 'chin-width-incr': 0.45, '*eye-bag-incr': 0.6, 'neck-double-incr': 0.45,
               'mouth-angles-down': 0.25, 'eyebrows-trans-down': 0.35, 'eyebrows-left-down': 0.25, 'eyebrows-right-down': 0.45,
               'eye-left-slit': 0.15, 'eye-right-slit': 0.3, 'mouth-scale-horiz-incr': 0.15, 'mouth-lowerlip-volume-incr': 0.2},
        haut='middleage_caucasian_male', hautton=(0.92, 0.80, 0.74), augen='brownlight', braue='eyebrow001',
        haar=dict(farbe=(0.30, 0.28, 0.26), grau=0.55, laenge=0.022, schalen=4, ecken=0.7, stirn=0.55),
        bart=dict(farbe=(0.32, 0.29, 0.27), grau=0.6, laenge=0.012, schalen=4),
        kleid=dict(hemd=(0.66, 0.62, 0.53), weste=(0.20, 0.23, 0.18), hose=(0.22, 0.19, 0.16), schurz=(0.20, 0.27, 0.40), schuh=(0.13, 0.08, 0.05),
                   aermel=0.55, schurz_bis=0.42,
                   # D578: Hemd, Weste und Hose aus dem Bestand von vor dem Kollaps, geflickt mit dem, was es gibt
                   flicken_weste=(0.045, 0.115, -0.03, 0.05), flicken_farbe=(0.31, 0.24, 0.16),
                   flicken_aermel=(0.09, 0.075), flicken_aermel_farbe=(0.50, 0.47, 0.40)),
    ),
}

# ───────────────────────────── Grundlagen ─────────────────────────────


def leeren():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def aktiv(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o


def koord(o):
    co = np.zeros(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('co', co)
    return co.reshape(-1, 3).astype(np.float64)


def setze_koord(o, co):
    o.data.vertices.foreach_set('co', np.asarray(co, np.float32).ravel()); o.data.update()


def normalen(o):
    n = np.zeros(len(o.data.vertices) * 3, np.float32); o.data.vertices.foreach_get('normal', n)
    return n.reshape(-1, 3).astype(np.float64)


def gewichte(o, name):
    """Gewicht jedes Vertex in Gruppe `name` (0, wenn nicht drin)."""
    w = np.zeros(len(o.data.vertices))
    if name not in o.vertex_groups: return w
    gi = o.vertex_groups[name].index
    for v in o.data.vertices:
        for g in v.groups:
            if g.group == gi: w[v.index] = g.weight
    return w


def held_skelett(koerper):
    """Das Spielskelett aus der leichten Gestalt — dieselbe Ruhelage, auf die `held-clips.glb` passt."""
    bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, 'public', 'figuren', 'held', '%s-bauer-leicht.glb' % koerper))
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    for o in list(bpy.context.scene.objects):
        if o is not arm and o.type != 'ARMATURE': bpy.data.objects.remove(o, do_unlink=True)
    arm.animation_data_clear()
    for pb in arm.pose.bones: pb.matrix_basis = Matrix(); pb.custom_shape = None
    for o in list(bpy.data.objects):
        if o.type == 'MESH': bpy.data.objects.remove(o, do_unlink=True)      # Knochenform des Importers (Icosphere)
    bpy.context.view_layer.update()
    return arm


def mpfb():
    import addon_utils
    if not addon_utils.enable('bl_ext.user_default.mpfb', default_set=True, persistent=True):
        raise SystemExit('MPFB fehlt — siehe Kopf von tools/menschenframe.py (extension install-file)')
    from bl_ext.user_default.mpfb.services.humanservice import HumanService
    from bl_ext.user_default.mpfb.services.targetservice import TargetService
    return HumanService, TargetService


def mhclo(art, name):
    o = SA(art, name)
    return os.path.join(o, next(f for f in sorted(os.listdir(o)) if f.endswith('.mhclo')))


def makehuman(F):
    """MakeHuman-Grundnetz mit Makro- und Gesichtszielen, Rig `game_engine`, Augen, Brauen, Wimpern (keine Zähne:
    der Mund bleibt zu, und kein Clip öffnet ihn)."""
    HS, TS = mpfb()
    m = TS.get_default_macro_info_dict(); m.update(F['makro']); m['race'] = {'asian': 0.0, 'caucasian': 1.0, 'african': 0.0}
    b = HS.create_human(mask_helpers=False, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=m)
    wurzel = os.path.join(os.path.dirname(sys.modules[HS.__module__].__file__), '..', 'data', 'targets')
    for z, w in F['ziele'].items():
        for seite in (('l-', 'r-') if z.startswith('*') else ('',)):
            n = seite + z.lstrip('*')
            treffer = sorted((os.path.join(d, n + '.target.gz') for d, _, fs in os.walk(wurzel) if n + '.target.gz' in fs), key=lambda q: 'caucasian' not in q)
            if not treffer: log('Ziel fehlt:', n); continue
            TS.load_target(b, treffer[0], weight=w)
    TS.bake_targets(b)
    HS.add_builtin_rig(b, 'game_engine', import_weights=True)
    rig = b.parent
    teile = {}
    for art, n, typ in (('eyes', 'low-poly', 'Eyes'), ('eyebrows', F['braue'], 'Eyebrows'), ('eyelashes', 'eyelashes01', 'Eyelashes')):
        vor = set(bpy.data.objects)
        HS.add_mhclo_asset(mhclo(art, n), b, asset_type=typ, subdiv_levels=0, material_type='MAKESKIN')
        teile[art] = next(o for o in bpy.data.objects if o not in vor and o.type == 'MESH')
    log('MakeHuman: %d Vertices, Teile %s, Formschlüssel %s, Modifier %s' % (len(b.data.vertices), {k: len(o.data.vertices) for k, o in teile.items()}, [k.name for k in b.data.shape_keys.key_blocks] if b.data.shape_keys else None, [m.type for m in b.modifiers]))
    return b, rig, teile


NAMEN = {'head': 'Head', 'Root': 'root'}
# Knochen, deren Richtung die Figur aus der T-Pose des Spielskeletts übernimmt (Arme, Hände, Finger, Beine, Füsse).
# Rumpf, Hals und Kopf behalten die Haltung des MakeHuman-Körpers — die Clips drehen sie relativ dazu.
AUSRICHTEN = ('clavicle_', 'upperarm_', 'lowerarm_', 'hand_', 'index_', 'middle_', 'ring_', 'pinky_', 'thumb_', 'thigh_', 'calf_', 'foot_', 'ball_')


def anpassen(b, rig, teile, arm):
    """MakeHuman-Körper und Spielskelett zusammenbringen, ohne Clips oder Laufzeit anzufassen.

    Die Clips (`held-clips.glb`) tragen nur Drehungen je Knochen und die Verschiebung des Beckens. Also muss das neue
    Skelett **dieselben Ruhedrehungen** haben wie das Spielskelett und das Becken an derselben Stelle; wo die übrigen
    Gelenke sitzen, darf die Figur selbst bestimmen. So bekommt der Wirt seine eigenen Proportionen:
      1. MakeHuman auf Beckenhöhe des Spielskeletts skaliert (Sohlen bleiben auf null), umgedreht (+Y vorn) und mit dem
         Becken auf das Becken gesetzt;
      2. Arme, Hände, Finger, Beine, Füsse in die Richtungen der T-Pose gedreht (reine Drehung, Vorwärtskinematik) und
         diese Pose ins Netz geschrieben;
      3. im Spielskelett jeden Knochen auf das Gelenk des MakeHuman-Körpers verschoben — Richtung und Rollwinkel bleiben.
    """
    bpy.context.view_layer.update()
    W = lambda a, n, ende=False: a.matrix_world @ (a.data.bones[n].tail_local if ende else a.data.bones[n].head_local)
    hb, mb = W(arm, 'pelvis'), W(rig, 'pelvis')
    s = hb.z / mb.z
    rig.matrix_world = Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Scale(s, 4) @ rig.matrix_world
    bpy.context.view_layer.update()
    mb = W(rig, 'pelvis')
    rig.matrix_world = Matrix.Translation((hb.x - mb.x, hb.y - mb.y, 0)) @ rig.matrix_world
    bpy.context.view_layer.update()
    log('Massstab %.3f, Kopfknochen bis %.2f m' % (s, W(rig, 'head', True).z))
    for pb in rig.pose.bones: pb.rotation_mode = 'QUATERNION'
    reihe = []
    def lauf(bo):
        reihe.append(bo)
        for c in bo.children: lauf(c)
    for bo in rig.data.bones:
        if bo.parent is None: lauf(bo)
    gelenk = {}
    for bo in reihe:
        hn = NAMEN.get(bo.name, bo.name)
        pb = rig.pose.bones[bo.name]
        M = rig.matrix_world @ pb.matrix
        if hn in arm.data.bones and hn.startswith(AUSRICHTEN):
            d = (W(arm, hn, True) - W(arm, hn)).normalized()
            kopf = M.translation.copy(); ey = M.to_3x3().col[1].normalized()
            R = ey.rotation_difference(d).to_matrix().to_4x4()
            pb.matrix = rig.matrix_world.inverted() @ (Matrix.Translation(kopf) @ R @ Matrix.Translation(-kopf) @ M)
            bpy.context.view_layer.update()
        gelenk[hn] = (rig.matrix_world @ pb.matrix).translation.copy()
    # Pose ins Netz schreiben (Körper und Teile), Rig weg
    for o in [b] + list(teile.values()):
        mod = next((m for m in o.modifiers if m.type == 'ARMATURE'), None)
        aktiv(o)
        for m in list(o.modifiers):
            if m is not mod and m.type != 'ARMATURE': bpy.ops.object.modifier_apply(modifier=m.name)
        if mod: bpy.ops.object.modifier_apply(modifier=mod.name)
        else: log('ohne Armatur-Modifier:', o.name)
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.data.objects.remove(rig, do_unlink=True)
    for o in [b] + list(teile.values()):
        for alt, neu_ in NAMEN.items():
            if alt in o.vertex_groups: o.vertex_groups[alt].name = neu_
    # Spielskelett auf die Gelenke des Körpers verschieben (Becken und Wurzel bleiben, s. o.)
    aktiv(arm); bpy.ops.object.mode_set(mode='EDIT')
    inv = arm.matrix_world.inverted().to_3x3()
    eb = arm.data.edit_bones
    alt = {e.name: (e.head.copy(), e.tail.copy()) for e in eb}
    for e in eb: e.use_connect = False
    versatz = {}
    for e in eb:
        if e.name in ('root', 'pelvis'): versatz[e.name] = Vector(); continue
        if e.name in gelenk: versatz[e.name] = inv @ (gelenk[e.name] - (arm.matrix_world @ alt[e.name][0]))
    for e in eb:
        if e.name in versatz: v = versatz[e.name]
        else: v = versatz.get(e.parent.name, Vector())     # Blattknochen (Kuppe, Zehenspitze) wandern mit dem Elternknochen
        e.head, e.tail = alt[e.name][0] + v, alt[e.name][1] + v
    bpy.ops.object.mode_set(mode='OBJECT')
    gross = max(abs(x.length) for x in versatz.values())
    log('Skelett angepasst, grösster Versatz %.3f m' % gross)


def binde(o, arm):
    """Netz (Welt = Ruhelage des Spielskeletts) ans Spielskelett hängen."""
    for m in list(o.modifiers):
        if m.type == 'ARMATURE': o.modifiers.remove(m)
    mw = o.matrix_world.copy(); o.parent = arm; o.matrix_parent_inverse = arm.matrix_world.inverted(); o.matrix_world = mw
    m = o.modifiers.new('Skelett', 'ARMATURE'); m.object = arm
    # Fremde Gruppen (MakeHuman-Helfer, Gelenkwürfel) gehören nicht ins Skin
    for g in list(o.vertex_groups):
        if g.name not in arm.data.bones: o.vertex_groups.remove(g)


def nur_koerper(b):
    """Helfergeometrie und Gelenkwürfel weg — nur die Haut bleibt."""
    w = gewichte(b, 'body')
    bm = bmesh.new(); bm.from_mesh(b.data); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if w[v.index] < 0.5], context='VERTS')
    bm.to_mesh(b.data); bm.free(); b.data.update()


# ───────────────────────────── Netzwerkzeuge ─────────────────────────────


def nachbarn(o):
    """Vertex-Nachbarschaft als Liste von Index-Arrays."""
    n = len(o.data.vertices); e = np.zeros(len(o.data.edges) * 2, np.int64); o.data.edges.foreach_get('vertices', e); e = e.reshape(-1, 2)
    nb = [[] for _ in range(n)]
    for a, b_ in e: nb[a].append(b_); nb[b_].append(a)
    return [np.array(x, np.int64) for x in nb]


def glaette_feld(f, nb, schritte, maske=None):
    """Feld je Vertex über die Nachbarn mitteln (Übergänge zwischen Zonen weich)."""
    f = f.astype(np.float64).copy()
    for _ in range(schritte):
        g = np.array([f[x].mean() if len(x) else f[i] for i, x in enumerate(nb)])
        f = g if maske is None else np.where(maske, g, f)
    return f


def glaette_ort(co, nb, schritte, faktor, maske):
    """Laplace-Glättung nur auf `maske` (Stoff legt sich über Brustwarzen, Nabel, Zehen)."""
    co = co.copy(); idx = np.where(maske)[0]
    for _ in range(schritte):
        mitte = np.array([co[nb[i]].mean(0) if len(nb[i]) else co[i] for i in idx])
        co[idx] += (mitte - co[idx]) * faktor
    return co


def attribut(o, name, werte, art='FLOAT'):
    if name in o.data.attributes: o.data.attributes.remove(o.data.attributes[name])
    a = o.data.attributes.new(name, art, 'POINT'); a.data.foreach_set('value', np.asarray(werte, np.float32).ravel())


def lies_attribut(o, name):
    w = np.zeros(len(o.data.vertices), np.float32); o.data.attributes[name].data.foreach_get('value', w)
    return w.astype(np.float64)


def gelenke(arm):
    bpy.context.view_layer.update()
    G = {}
    for bo in arm.data.bones:
        G[bo.name] = np.array(arm.matrix_world @ bo.head_local); G[bo.name + '.ende'] = np.array(arm.matrix_world @ bo.tail_local)
    return G


def dominanz(o):
    namen = {vg.index: vg.name for vg in o.vertex_groups}
    return np.array([max(((g.weight, namen[g.group]) for g in v.groups if g.group in namen and not namen[g.group].startswith(('joint', 'helper', 'body', 'Helper', 'Joint', 'Left', 'Right', 'Mid', 'scalp', 'lips', 'ears', 'nipple', 'finger', 'toe', 'genital'))), default=(0, ''))[1]
                     for v in o.data.vertices])


def netz(name, verts, faces, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces]); me.update()
    if uv is not None:
        l = me.uv_layers.new(name='UVMap')
        idx = np.zeros(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', idx)
        l.data.foreach_set('uv', np.asarray(uv, np.float32)[idx].ravel())
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    return o


def gewichte_uebertragen(ziel, quelle, maske_quelle=None):
    """Gewichte je Vertex vom nächsten Vertex der Quelle (Kleidungsteile, Haarschalen)."""
    from mathutils.kdtree import KDTree
    co = koord(quelle); idx = np.arange(len(co)) if maske_quelle is None else np.where(maske_quelle)[0]
    kd = KDTree(len(idx))
    for j, i in enumerate(idx): kd.insert(Vector(co[i]), int(i))
    kd.balance()
    for g in list(ziel.vertex_groups): ziel.vertex_groups.remove(g)
    gruppen = {vg.index: vg.name for vg in quelle.vertex_groups}
    for n in gruppen.values(): ziel.vertex_groups.new(name=n)
    for v in ziel.data.vertices:
        _, i, _ = kd.find(ziel.matrix_world @ v.co)
        for g in quelle.data.vertices[i].groups:
            if g.weight > 0.001: ziel.vertex_groups[gruppen[g.group]].add([v.index], g.weight, 'REPLACE')


# ───────────────────────────── Zonen am Körper ─────────────────────────────

ARMKNOCHEN = ('upperarm_', 'lowerarm_', 'hand_', 'index_', 'middle_', 'ring_', 'pinky_', 'thumb_')


def zonen(F, b, teile, G):
    """Zonen und Merkmale aus der Ruhelage (T-Pose des Spielskeletts), vor dem Binden (die MakeHuman-Gruppen
    `scalp`, `lips`, `ears` werden dabei gebraucht). Ergebnis als Attribute am Körper."""
    co = koord(b); n = len(co); dom = dominanz(b); K = F['kleid']
    kopf = np.isin(dom, ['head', 'Head', 'neck_01'])
    armv = np.array([d.startswith(ARMKNOCHEN) for d in dom])
    ax = np.abs(co[:, 0])
    el, wr = abs(G['lowerarm_l'][0]), abs(G['hand_l'][0])
    hals = G['neck_01'][2]; taille = G['pelvis'][2] + 0.11; knoechel = G['foot_l'][2] + 0.035
    hals_y = G['neck_01'][1]
    aermel_ende = el + K['aermel'] * (wr - el)
    haut = (co[:, 2] > hals + 0.012) | (armv & (ax > aermel_ende))
    haut |= (co[:, 1] > hals_y) & (co[:, 2] > hals - 0.085 + 1.5 * np.abs(co[:, 0]))       # offener Hemdkragen vorn
    schuh = ~haut & (co[:, 2] < knoechel)
    hose = ~haut & ~schuh & (co[:, 2] < taille) & ~armv
    hemd = ~haut & ~schuh & ~hose
    # Gesichtsmerkmale
    augen = koord(teile['eyes']); al, ar = augen[augen[:, 0] < 0].mean(0), augen[augen[:, 0] >= 0].mean(0)
    auge_z = (al[2] + ar[2]) / 2; mitte_y = (al[1] + ar[1]) / 2
    lippen = gewichte(b, 'lips') > 0.3; mund = co[lippen].mean(0)
    nase_k = kopf & (np.abs(co[:, 0]) < 0.012) & (co[:, 2] < auge_z - 0.01) & (co[:, 2] > mund[2] + 0.01)
    nase = co[nase_k][np.argmax(co[nase_k, 1])]
    nase_unten = co[nase_k & (co[:, 1] > nase[1] - 0.012)][:, 2].min()
    kinn_k = kopf & (np.abs(co[:, 0]) < 0.012) & (co[:, 2] < mund[2]) & (co[:, 1] > mund[1] - 0.03)
    kinn = co[kinn_k][np.argmax(co[kinn_k, 1] - 0.5 * (co[kinn_k, 2] - mund[2]))]
    gauss = lambda p, s: np.exp(-np.sum((co - p) ** 2, 1) / (2 * s * s))
    wange_l = np.array([al[0] - 0.012, al[1] - 0.005, auge_z - 0.035]); wange_r = np.array([ar[0] + 0.012, ar[1] - 0.005, auge_z - 0.035])
    vorn = lambda p: co[kopf][np.argmin(np.sum((co[kopf] - p - np.array([0, 0.05, 0])) ** 2, 1))]
    roet = 0.75 * (gauss(vorn(wange_l), 0.02) + gauss(vorn(wange_r), 0.02)) + 1.0 * gauss(nase, 0.014) + 0.45 * gauss(kinn, 0.018)
    roet += 0.6 * (gewichte(b, 'ears') > 0.3)
    roet = np.clip(roet, 0, 1) * kopf
    lid = np.clip(gauss(al, 0.013) + gauss(ar, 0.013), 0, 1) * kopf
    # Kopfhaar: MakeHuman-Kopfhaut minus Geheimratsecken und hohe Stirn
    H = F['haar']; scheitel = co[kopf, 2].max()
    ohren = gewichte(b, 'ears') > 0.3; ohr_oben = co[ohren, 2].max(); ohr_y = co[ohren, 1].mean()
    vorne = co[:, 1] > mitte_y - 0.035
    # Haaransatz: vorn `stirn` über den Augen, an den Schläfen um `ecken` zurückgewichen; seitlich über den Ohren,
    # hinten bis in den Nacken (Höhe des Kopfgelenks)
    front = np.clip((co[:, 1] - (ohr_y - 0.01)) / 0.07, 0, 1)
    ansatz = auge_z + 0.035 + H['stirn'] * 0.06 + H['ecken'] * 0.032 * np.exp(-((np.abs(co[:, 0]) - 0.045) / 0.02) ** 2)
    schnitt = (1 - front) * (G['Head'][2] + 0.005) + front * ansatz
    seite = (np.abs(co[:, 0]) > 0.055) & (co[:, 1] > ohr_y - 0.035)
    schnitt = np.where(seite, np.maximum(schnitt, ohr_oben + 0.004 - np.clip(ohr_y - co[:, 1], 0, 0.05) * 0.4), schnitt)
    haar = kopf & (co[:, 2] > schnitt) & ~ohren
    # Bart: vor den Ohren, unter der Wangenlinie (Mundwinkel → Koteletten), ohne Lippen und Nasenlöcher
    B = F['bart']
    linie = np.minimum(mund[2] + 0.014 + np.maximum(0, np.abs(co[:, 0]) - 0.026) * 1.25, auge_z - 0.025)
    linie = np.where(np.abs(co[:, 0]) < 0.02, np.minimum(linie, nase_unten - 0.004), linie)
    linie = np.where(np.abs(co[:, 0]) < 0.026, np.maximum(linie, nase_unten - 0.003), linie)     # Schnurrbart bis unter die Nase
    bart = kopf & (co[:, 1] > ohr_y + 0.006) & (co[:, 2] < linie) & (co[:, 2] > kinn[2] - 0.032)
    bart &= ~(lippen & (co[:, 2] < mund[2] + 0.002))        # Unterlippe und Mundspalte frei, die Oberlippe deckt der Schnurrbart halb
    knie = np.clip(gauss(G['calf_l'], 0.05) + gauss(G['calf_r'], 0.05), 0, 1)
    ell = np.clip(gauss(G['lowerarm_l'], 0.04) + gauss(G['lowerarm_r'], 0.04), 0, 1)
    stirn = kopf & (co[:, 2] > auge_z + 0.02) & ~haar & vorne
    z = dict(haut=haut, hemd=hemd, hose=hose, schuh=schuh, haar=haar, bart=bart, kopf=kopf, armv=armv)
    for k, v in (('m_hemd', hemd), ('m_hose', hose), ('m_schuh', schuh), ('roetung', roet), ('lid', lid), ('haarboden', haar), ('bartboden', bart),
                 ('knie', knie), ('ellbogen', ell), ('stirn', stirn), ('m_kopf', kopf)):
        attribut(b, k, v.astype(np.float32))
    log('Zonen: Haut %d, Hemd %d, Hose %d, Schuh %d, Haar %d, Bart %d Vertices' % tuple(int(x.sum()) for x in (haut, hemd, hose, schuh, haar, bart)))
    log('Gesicht: Kopfgelenk %.3f, Kinn %.3f, Mund %.3f, Nase unten %.3f, Augen %.3f, Scheitel %.3f, Lippen %d Vertices, Kopf tiefster %.3f' % (
        G['Head'][2], kinn[2], mund[2], nase_unten, auge_z, scheitel, int(lippen.sum()), co[kopf, 2].min()))
    return z, dict(auge_z=auge_z, mund=mund, nase=nase, taille=taille, knoechel=knoechel, aermel_ende=aermel_ende, hals=hals)


def kleiden(F, b, z, G):
    """Kleidung als Fläche des Körpers: Zonen entlang der Normalen aufgeblasen (Hemd locker, Hose, Schuh), Übergänge
    weich, die Anatomie unter dem Stoff geglättet. Die Zonenattribute werden mitgeglättet (weiche Kanten in der Karte)."""
    nb = nachbarn(b); co = koord(b); nor = normalen(b)
    ab = np.where(z['hemd'], 0.010, 0.0) + np.where(z['hose'], 0.007, 0.0) + np.where(z['schuh'], 0.006, 0.0)
    ab = glaette_feld(ab, nb, 4)
    co = co + nor * ab[:, None]
    stoff = ab > 0.002
    co = glaette_ort(co, nb, 10, 0.5, stoff & ~z['schuh'])
    vor = co.copy(); co = schuhe(co, nb, z['schuh'], G)
    log('Schuh: %d Vertices, mittlerer Versatz %.4f m, Fusszone z %.3f … %.3f' % (z['schuh'].sum(), np.linalg.norm(co - vor, axis=1)[z['schuh']].mean(), vor[z['schuh'], 2].min(), vor[z['schuh'], 2].max()))
    setze_koord(b, co)
    for k in ('m_hemd', 'm_hose', 'm_schuh'):
        attribut(b, k, glaette_feld(lies_attribut(b, k), nb, 1))
    return nb


def schuhe(co, nb, schuh, G):
    """Schuh: jeder Fuss wird radial von seiner Längsachse (Ferse → Ballen) auf seine konvexe Hülle gezogen — die Zehen
    verschmelzen zur Kappe, die Sohle wird flach. Zum Knöchel hin weich ausgeblendet (Schaft)."""
    from mathutils.bvhtree import BVHTree
    co = co.copy()
    for seite, sx in (('l', -1), ('r', 1)):
        m = schuh & (np.sign(co[:, 0]) == sx)
        if m.sum() < 10: continue
        bm = bmesh.new()
        for p in co[m]: bm.verts.new(Vector(p))
        erg = bmesh.ops.convex_hull(bm, input=bm.verts)
        weg = {g for g in erg['geom_interior'] + erg['geom_unused'] if isinstance(g, bmesh.types.BMVert)}
        bmesh.ops.delete(bm, geom=list(weg), context='VERTS')
        bm.normal_update()
        for v in bm.verts: v.co += v.normal * 0.003
        bvh = BVHTree.FromBMesh(bm)
        idx = np.where(m)[0]; ztop = co[idx, 2].max()
        A = np.array(G['foot_' + seite]); A[2] = 0.045; A[1] -= 0.045
        B = np.array(G['ball_' + seite]); B[2] = 0.03
        AB = B - A
        for i in idx:
            t = np.clip((co[i] - A) @ AB / (AB @ AB), 0, 1); c = A + AB * t; d = co[i] - c
            if np.linalg.norm(d) < 1e-6: continue
            q, _, _, _ = bvh.ray_cast(Vector(c), Vector(d / np.linalg.norm(d)))
            if q is None: continue
            w = np.clip((ztop - co[i, 2]) / 0.035, 0, 1)
            co[i] = co[i] * (1 - w) + np.array(q) * w
        bm.free()
    co = glaette_ort(co, nb, 3, 0.5, schuh)
    co[schuh, 2] = np.maximum(co[schuh, 2], 0.0)
    return co


def ring(name, b, maske, mitte, achse, t0, breite, dicke, n=28):
    """Wulst um den Körper (Hosenbund, aufgekrempelter Ärmel): je Winkel der grösste Radius des Körpers im Streifen
    um `t0` entlang `achse`, ein flacher Ring mit Innen-, Aussen- und Seitenflächen; Gewichte vom Körper."""
    co = koord(b); a = np.array(achse, float); a /= np.linalg.norm(a)
    u = np.cross(a, [0, 0, 1.0] if abs(a[2]) < 0.9 else [1.0, 0, 0]); u /= np.linalg.norm(u); w = np.cross(a, u)
    d = co - mitte; t = d @ a
    sel = maske & (np.abs(t - t0) < breite * 0.6)
    ph = np.arctan2(d[sel] @ w, d[sel] @ u); r = np.sqrt((d[sel] @ u) ** 2 + (d[sel] @ w) ** 2)
    rad = np.zeros(n)
    for i in range(n):
        wi = 2 * math.pi * i / n; dw = np.abs((ph - wi + math.pi) % (2 * math.pi) - math.pi)
        rad[i] = r[dw < 2 * math.pi / n].max() if (dw < 2 * math.pi / n).any() else np.nan
    gut = ~np.isnan(rad); rad = np.interp(np.arange(n), np.arange(n)[gut], rad[gut], period=n)
    vs = []
    for i in range(n):
        wi = 2 * math.pi * i / n; e = u * math.cos(wi) + w * math.sin(wi)
        for dt, dr in ((-breite / 2, 0.001), (breite / 2, 0.001), (breite / 2 * 0.8, dicke), (-breite / 2 * 0.8, dicke)):
            vs.append(mitte + a * (t0 + dt) + e * (rad[i] + dr))
    fs = []
    for i in range(n):
        j = (i + 1) % n
        for k in range(4):
            fs.append((i * 4 + k, j * 4 + k, j * 4 + (k + 1) % 4, i * 4 + (k + 1) % 4))
    o = netz(name, vs, fs)
    gewichte_uebertragen(o, b, maske)
    return o


def schurz(F, b, z, M, G):
    """Der blaue Schurz: eine Bahn vor dem Körper vom Bund bis unters Knie. Je Spalte liegt sie vorn am Bauch an und fällt
    darunter senkrecht (laufendes Maximum von oben), mit 2 cm Luft; unten leicht ausgestellt. Gewichte: oben Becken,
    nach unten zunehmend der Oberschenkel der eigenen Seite (beim Gehen schwingt die Bahn mit)."""
    co = koord(b); K = F['kleid']; z0, z1 = M['taille'] + 0.01, K['schurz_bis']
    nu, nv = 15, 16; halb = 0.235
    xs = np.linspace(-halb, halb, nu); zs = np.linspace(z0, z1, nv)
    rumpf = ~z['armv'] & (co[:, 2] < z0 + 0.03) & (co[:, 2] > z1 - 0.05)
    vs, uv = [], []
    lauf = np.full(nu, -1.0)
    for j, zz in enumerate(zs):
        for i, xx in enumerate(xs):
            s = rumpf & (np.abs(co[:, 0] - xx) < 0.03) & (np.abs(co[:, 2] - zz) < 0.025)
            y = co[s, 1].max() if s.any() else np.nan
            if np.isnan(y):
                s2 = rumpf & (np.abs(co[:, 2] - zz) < 0.025)
                y = co[s2, 1].max() - (abs(xx) - 0.1) * 0.5 if s2.any() else lauf[i]
            lauf[i] = max(lauf[i], y + 0.02) if j else y + 0.02
            t = j / (nv - 1)
            vs.append((xx * (1 + 0.08 * t), lauf[i] + 0.03 * t * t, zz)); uv.append((i / (nu - 1), t))
    # Bahn um die Hüfte biegen: die Ränder nach hinten (sie liegt an den Seiten an)
    vs = np.array(vs)
    for j in range(nv):
        for i in range(nu):
            k = j * nu + i; xx = xs[i]
            vs[k, 1] -= (xx / halb) ** 2 * 0.05        # um die Hüfte gebogen, ohne Knick
    fs = [(j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu - 1)]
    o = netz('Schurz', vs, fs)
    for g in ('pelvis', 'thigh_l', 'thigh_r', 'spine_01'): o.vertex_groups.new(name=g)
    for v in o.data.vertices:
        x, zz = v.co.x, v.co.z; t = np.clip((z0 - zz) / (z0 - z1), 0, 1)
        sl = np.clip(0.5 - x / 0.08, 0, 1); sr = 1 - sl            # links ist −X
        bein = 0.85 * t ** 0.9
        o.vertex_groups['pelvis'].add([v.index], 1 - bein, 'REPLACE')
        if bein * sl > 0.001: o.vertex_groups['thigh_l'].add([v.index], bein * sl, 'REPLACE')
        if bein * sr > 0.001: o.vertex_groups['thigh_r'].add([v.index], bein * sr, 'REPLACE')
    return o


def weste(F, b, z, M, G, nb):
    """Lodenweste: Hülle aus dem Rumpf des Hemds, 6 mm darüber, Armlöcher frei, vorn ein V bis unters Brustbein,
    unten auf Taillenhöhe gerade. Gewichte vom Körper."""
    co = koord(b); nor = normalen(b)
    sch = abs(G['upperarm_l'][0])
    m = z['hemd'] & ~z['armv'] & (co[:, 2] > M['taille'] - 0.07) & (np.abs(co[:, 0]) < sch - 0.035)
    m &= ~((co[:, 1] > G['spine_03'][1]) & (np.abs(co[:, 0]) < 0.012 + np.maximum(0, co[:, 2] - (M['hals'] - 0.21)) * 0.45))
    m &= co[:, 2] < M['hals'] - 0.005
    o = b.copy(); o.data = b.data.copy(); o.name = 'Weste'; bpy.context.scene.collection.objects.link(o)
    o.modifiers.clear()
    bm = bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    for v in bm.verts:
        if m[v.index]: v.co += Vector(nor[v.index]) * 0.011
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not m[v.index]], context='VERTS')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    rand = [v for v in bm.verts if v.is_boundary]
    for _ in range(8):      # Kanten (Armloch, Ausschnitt, Saum) aus der Treppe der Vertexmaske glätten
        neu = {v: sum((e.other_vert(v).co for e in v.link_edges if e.is_boundary), Vector()) / max(1, sum(1 for e in v.link_edges if e.is_boundary)) for v in rand}
        for v in rand: v.co = v.co * 0.5 + neu[v] * 0.5
    bm.to_mesh(o.data); bm.free()
    for a in list(o.data.attributes):
        if a.name.startswith(('m_', 'roet', 'lid', 'haar', 'bart', 'knie', 'ell', 'stirn')): o.data.attributes.remove(a)
    return o


# ───────────────────────────── Haar und Bart als Karten ─────────────────────────────


def haarkarte(pfad, F, px=1024):
    """Strähnenkarte (RGBA, 4 Spalten = 4 Schalen von dicht nach licht). Strähnen laufen entlang V; jede hat eigene
    Farbe (grau oder dunkel nach `grau`), Breite 1–2 px, Länge und Deckung; Alpha fällt zur Spitze."""
    H = F['haar']; rs = np.random.RandomState(577)
    W, Hh = px, px // 2; img = np.zeros((Hh, W, 4), np.float32)
    dicht = (5200, 3600, 2200, 1100)
    for s in range(4):
        x0 = s * W // 4
        for _ in range(dicht[s]):
            u = x0 + 3 + rs.rand() * (W // 4 - 6); v0 = rs.rand() * Hh; L = (0.25 + 0.75 * rs.rand()) * Hh * 0.35
            grau = rs.rand() < H['grau']
            farbe = np.array((0.46, 0.44, 0.42) if grau else (0.17, 0.14, 0.12)) * (0.85 + 0.3 * rs.rand())
            breite = 1 + (rs.rand() < 0.15); schwung = (rs.rand() - 0.5) * 6
            for k in range(int(L)):
                t = k / max(L, 1); v = int((v0 + k) % Hh); uu = u + schwung * t * t
                a = (1 - t ** 2) * (0.75 + 0.25 * rs.rand())
                for bb in range(breite):
                    xi = int(uu + bb)
                    if x0 <= xi < x0 + W // 4 and a > img[v, xi, 3]:
                        img[v, xi, :3] = farbe * (0.85 + 0.3 * (1 - t)); img[v, xi, 3] = a
    # Farbe unter transparenten Stellen auffüllen (kein dunkler Saum beim Filtern)
    mittel = img[img[:, :, 3] > 0.3, :3].mean(0); leer = img[:, :, 3] < 0.05; img[leer, :3] = mittel
    bi = bpy.data.images.new('haarkarte', W, Hh, alpha=True); bi.pixels.foreach_set(img[::-1].ravel()); bi.filepath_raw = pfad; bi.file_format = 'PNG'; bi.save()
    return bi


def schalen(name, b, maske, abstaende, uv_fn, glatt=3):
    """Schalen über `maske` (Vertices des Körpers) in den Abständen `abstaende`; Schale i nimmt Spalte i der Strähnenkarte
    (U von `uv_fn` auf 0…1 je Spalte, V frei kachelnd). Gewichte vom Körper."""
    bm0 = bmesh.new(); bm0.from_mesh(b.data); bm0.verts.ensure_lookup_table()
    bmesh.ops.delete(bm0, geom=[v for v in bm0.verts if not maske[v.index]], context='VERTS')
    bmesh.ops.delete(bm0, geom=[v for v in bm0.verts if not v.link_faces], context='VERTS')
    for _ in range(glatt): bmesh.ops.smooth_vert(bm0, verts=bm0.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm0.normal_update()
    basis = np.array([v.co for v in bm0.verts]); bn = np.array([v.normal for v in bm0.verts])
    vi = {v: i for i, v in enumerate(bm0.verts)}; fs0 = [[vi[v] for v in f.verts] for f in bm0.faces]
    bm0.free()
    vs, fs, uvs = [], [], []
    # Aussenschalen schrumpfen zum Rand hin um je einen Ring (weicher Haaransatz statt einer Stufe)
    nbm = [set() for _ in basis]
    for f in fs0:
        for a_, b_ in zip(f, f[1:] + f[:1]): nbm[a_].add(b_); nbm[b_].add(a_)
    innen = np.ones(len(basis), bool)
    for s, d in enumerate(abstaende):
        off = len(vs); p = basis + bn * d
        if s:
            rand = np.array([any(not innen[j] for j in nbm[i]) or len(nbm[i]) < 3 for i in range(len(basis))])
            innen = innen & ~rand
        u, v = uv_fn(p)
        u = (np.clip(u, 0.01, 0.99) + s) / 4.0
        vs += list(p); uvs += list(zip(u, v)); fs += [[off + i for i in f] for f in fs0 if s == 0 or all(innen[i] for i in f)]
    o = netz(name, vs, fs, uv=np.array(uvs))
    gewichte_uebertragen(o, b, maske)
    return o


def haar_und_bart(F, b, G):
    """Schalen auf dem ausgedünnten Körper; die Zonen kommen aus den mitgeführten Attributen."""
    co = koord(b); kopf = co[lies_attribut(b, 'm_kopf') > 0.5]
    mitte = np.array([G['Head'][0], kopf[:, 1].mean(), G['Head'][2] + 0.075])
    H, B = F['haar'], F['bart']
    def uv_kopf(p):      # Fluss in Sagittalebenen von der Stirn über den Scheitel nach hinten (Pole an den Ohren)
        d = p - mitte; phi = np.arctan2(d[:, 1], d[:, 2])      # Naht der Abbildung zeigt nach unten (dort ist kein Haar)
        return (d[:, 0] + 0.085) / 0.17, phi * 0.10 / 0.30
    def uv_bart(p):      # Fluss senkrecht nach unten
        d = p - mitte; az = np.arctan2(d[:, 0], d[:, 1])
        return (az + 1.6) / 3.2, -p[:, 2] / 0.30
    n = H['schalen']; dk = [H['laenge'] * 0.35 * (i + 1) / n for i in range(n)]
    db = [B['laenge'] * (i + 1) / B['schalen'] for i in range(B['schalen'])]
    nb = nachbarn(b)
    def weiter(m):       # um einen Ring erweitert: der gebackene Haarboden läuft über die Randflächen aus
        return m | np.array([m[x].any() if len(x) else False for x in nb])
    kh = schalen('Haar_Kopf', b, weiter(lies_attribut(b, 'haarboden') > 0.5), dk, uv_kopf)
    bt = schalen('Haar_Bart', b, lies_attribut(b, 'bartboden') > 0.5, db, uv_bart, glatt=2)      # nicht erweitert: der Mund bliebe sonst nicht frei
    return kh, bt


# ───────────────────────────── Materialien und Backen ─────────────────────────────


class Knoten:
    def __init__(s, mat): s.nt = mat.node_tree
    def n(s, typ, **kw):
        k = s.nt.nodes.new(typ)
        for a, w in kw.items(): setattr(k, a, w)
        return k
    def setze(s, ein, x):
        if isinstance(x, bpy.types.NodeSocket): s.nt.links.new(x, ein)
        elif isinstance(x, (tuple, list)) and len(x) == 3 and getattr(ein, 'type', '') == 'RGBA': ein.default_value = (*x, 1)
        else: ein.default_value = x
    def math(s, op, a, b_=0.0):
        k = s.n('ShaderNodeMath', operation=op); s.setze(k.inputs[0], a); s.setze(k.inputs[1], b_); return k.outputs[0]
    def mix(s, f, a, b_, blend='MIX'):
        k = s.n('ShaderNodeMix', data_type='RGBA', blend_type=blend, clamp_result=True)
        s.setze(k.inputs['Factor'], f); s.setze(k.inputs[6], a); s.setze(k.inputs[7], b_); return k.outputs[2]
    def attr(s, name):
        return s.n('ShaderNodeAttribute', attribute_name=name).outputs['Fac']
    def bereich(s, x, a, b_, c=0.0, d=1.0):
        k = s.n('ShaderNodeMapRange', clamp=True); s.setze(k.inputs['Value'], x)
        for i, w in zip(range(1, 5), (a, b_, c, d)): k.inputs[i].default_value = w
        return k.outputs[0]
    def grau(s, c):
        k = s.n('ShaderNodeRGBToBW'); s.setze(k.inputs[0], c); return k.outputs[0]
    def bild(s, pfad, vektor=None, farbe=True, kasten=None):
        k = s.n('ShaderNodeTexImage'); k.image = bpy.data.images.load(pfad, check_existing=True)
        if not farbe: k.image.colorspace_settings.name = 'Non-Color'
        if kasten is not None: k.projection = 'BOX'; k.projection_blend = 0.3
        if vektor is not None: s.setze(k.inputs['Vector'], vektor)
        return k
    def obj(s, mass=1.0):
        tc = s.n('ShaderNodeTexCoord'); m = s.n('ShaderNodeMapping'); s.setze(m.inputs['Vector'], tc.outputs['Object'])
        m.inputs['Scale'].default_value = (1 / mass,) * 3; return m.outputs[0]
    def scan(s, name, mass, karte='diff', farbe=True):
        return s.bild(SCAN(name, karte), s.obj(mass), farbe, kasten=True)
    def kasten(s, x0, x1, z0, z1, vorn=0.0, weich=0.003):
        """Weiche Rechteckmaske in Objektkoordinaten (X quer, Z hoch; nur vor der Ebene Y = `vorn`, die Brustseite)."""
        sep = s.n('ShaderNodeSeparateXYZ'); s.setze(sep.inputs[0], s.n('ShaderNodeTexCoord').outputs['Object'])
        f = s.math('MULTIPLY', s.bereich(sep.outputs[0], x0 - weich, x0 + weich), s.bereich(sep.outputs[0], x1 + weich, x1 - weich))
        f = s.math('MULTIPLY', f, s.math('MULTIPLY', s.bereich(sep.outputs[2], z0 - weich, z0 + weich), s.bereich(sep.outputs[2], z1 + weich, z1 - weich)))
        return s.math('MULTIPLY', f, s.bereich(sep.outputs[1], vorn, vorn + 0.02))
    def flicken(s, grund, farbe_flicken, x0, x1, z0, z1, scan='poly_wool_herringbone', vorn=0.0):
        """Aufgenähter Flicken (D578: Bestand von vor dem Kollaps, geflickt): anderes Tuch, dunkle Stichnaht am Rand."""
        innen = s.kasten(x0, x1, z0, z1, vorn)
        naht = s.math('SUBTRACT', s.kasten(x0 - 0.004, x1 + 0.004, z0 - 0.004, z1 + 0.004, vorn), innen)
        f = s.mix(innen, grund, stoff(s, scan, 0.30, farbe_flicken))
        return s.mix(s.math('MULTIPLY', naht, 0.8), f, (0.07, 0.06, 0.05)), s.math('ADD', innen, naht)
    def rauschen(s, skala, detail=3.0, rau=0.6):
        k = s.n('ShaderNodeTexNoise'); s.setze(k.inputs['Vector'], s.n('ShaderNodeTexCoord').outputs['Object'])
        k.inputs['Scale'].default_value = skala; k.inputs['Detail'].default_value = detail; k.inputs['Roughness'].default_value = rau
        return k.outputs['Fac']


def stoff(k, scan, mass, farbe, hell=(0.75, 1.15)):
    """Gewebe: Helligkeit des Scans um die Stofffarbe (die Farbe des Scans selbst trägt nicht — Poly-Haven-Stoffe sind
    gefärbt), dazu grosse Flecken (Wäsche, Sonne)."""
    t = k.scan(scan, mass)
    g = k.bereich(k.grau(t.outputs['Color']), 0.05, 0.6, hell[0], hell[1])
    flecken = k.bereich(k.rauschen(6.0, 2.0, 0.5), 0.35, 0.75, 0.92, 1.06)
    return k.mix(1.0, farbe, _grau3(k, k.math('MULTIPLY', g, flecken)), 'MULTIPLY')


def _grau3(k, x):
    c = k.n('ShaderNodeCombineColor')
    for i in range(3): k.setze(c.inputs[i], x)
    return c.outputs[0]


def mat_koerper(F, haut_pfad, M):
    """Backmaterial des Körpers: Ausgänge `farbe`, `rau`, `hoehe` als Knoten, die `backen` an die Ausgabe hängt."""
    m = bpy.data.materials.new('Koerper'); m.use_nodes = True; k = Knoten(m); k.nt.nodes.clear()
    K = F['kleid']
    t = k.bild(haut_pfad)
    haut = k.mix(1.0, t.outputs['Color'], F['hautton'], 'MULTIPLY')
    roet = k.math('MULTIPLY', k.attr('roetung'), k.bereich(k.rauschen(45.0, 3.0, 0.6), 0.3, 0.7, 0.25, 0.5))
    haut = k.mix(roet, haut, k.mix(1.0, haut, (1.0, 0.66, 0.62), 'MULTIPLY'))
    haut = k.mix(k.math('MULTIPLY', k.attr('lid'), 0.35), haut, k.mix(1.0, haut, (0.80, 0.62, 0.62), 'MULTIPLY'))
    fleck = k.math('MULTIPLY', k.bereich(k.rauschen(70.0, 2.0, 0.5), 0.66, 0.74, 0.0, 0.28), k.attr('m_kopf'))   # Altersflecken
    haut = k.mix(fleck, haut, k.mix(1.0, haut, (0.72, 0.58, 0.48), 'MULTIPLY'))
    haut = k.mix(k.math('MULTIPLY', k.attr('bartboden'), 0.55), haut, k.mix(1.0, haut, (0.55, 0.52, 0.50), 'MULTIPLY'))
    haut = k.mix(k.math('MULTIPLY', k.attr('haarboden'), 0.85), haut, (0.20, 0.18, 0.17))      # Haarboden: dunkel wie das Haar an der Wurzel
    hemd = stoff(k, 'rough_linen', 0.27, K['hemd'])
    hemd = k.mix(k.bereich(k.rauschen(9.0, 3.0, 0.6), 0.55, 0.8, 0.0, 0.25), hemd, (0.42, 0.37, 0.30))           # Schweiss, Küchendunst
    hose = stoff(k, 'poly_wool_herringbone', 0.30, K['hose'])
    hose = k.mix(k.math('MULTIPLY', k.attr('knie'), 0.35), hose, k.mix(1.0, hose, (1.35, 1.30, 1.25), 'MULTIPLY'))   # abgewetzte Knie

    if K.get('flicken_aermel'):    # linker Oberarm: Hemd aus dem Bestand, mit Leinen aus eigener Weberei geflickt (D578)
        mx, my, mz = M['oberarm_l']; b_, h_ = K['flicken_aermel']     # vor der Armachse (die Arme liegen hinter Y = 0)
        hemd, _ = k.flicken(hemd, K['flicken_aermel_farbe'], mx - b_ / 2, mx + b_ / 2, mz - h_ / 2, mz + h_ / 2, 'rough_linen', my - 0.01)
    schuh = stoff(k, 'brown_leather', 0.40, K['schuh'], (0.7, 1.3))
    f = k.mix(k.attr('m_hemd'), haut, hemd); f = k.mix(k.attr('m_hose'), f, hose); f = k.mix(k.attr('m_schuh'), f, schuh)
    # Rauheit
    hr = k.bereich(k.grau(t.outputs['Color']), 0.1, 0.8, 0.62, 0.48)
    r = k.mix(k.attr('m_hemd'), _grau3(k, hr), (0.92, 0.92, 0.92)); r = k.mix(k.attr('m_hose'), r, (0.95, 0.95, 0.95)); r = k.mix(k.attr('m_schuh'), r, (0.55, 0.55, 0.55))
    # Höhe: Poren und Stirnfalten auf der Haut, Gewebe auf Stoff
    vp = k.n('ShaderNodeTexVoronoi', feature='F1'); k.setze(vp.inputs['Vector'], k.n('ShaderNodeTexCoord').outputs['Object']); vp.inputs['Scale'].default_value = 1500.0
    poren = k.bereich(vp.outputs['Distance'], 0.0, 0.5, -1.0, 0.0)
    wv = k.n('ShaderNodeTexWave', wave_type='BANDS', bands_direction='Z'); k.setze(wv.inputs['Vector'], k.n('ShaderNodeTexCoord').outputs['Object'])
    wv.inputs['Scale'].default_value = 45.0; wv.inputs['Distortion'].default_value = 9.0; wv.inputs['Detail'].default_value = 1.0
    falten = k.math('MULTIPLY', k.bereich(wv.outputs['Fac'], 0.0, 0.3, 1.0, 0.0), k.attr('stirn'))
    h_haut = k.math('SUBTRACT', k.math('MULTIPLY', poren, 0.07), k.math('MULTIPLY', falten, 0.10))
    hh = k.math('ADD', k.math('MULTIPLY', h_haut, k.math('SUBTRACT', 1.0, k.math('ADD', k.math('ADD', k.attr('m_hemd'), k.attr('m_hose')), k.attr('m_schuh')))),
                k.math('ADD', k.math('MULTIPLY', k.scan('rough_linen', 0.27, 'disp', False).outputs['Color'], k.attr('m_hemd')),
                       k.math('ADD', k.math('MULTIPLY', k.scan('poly_wool_herringbone', 0.30, 'disp', False).outputs['Color'], k.attr('m_hose')),
                              k.math('MULTIPLY', k.scan('brown_leather', 0.40, 'disp', False).outputs['Color'], k.attr('m_schuh')))))
    return m, dict(farbe=f, rau=r, hoehe=hh)


def mat_kleid(F, M):
    """Backmaterial der Hüllen (Weste, Schurz, Ärmelwülste, Bund) — Zone je Objekt als Attribut `k_*`."""
    m = bpy.data.materials.new('Kleid'); m.use_nodes = True; k = Knoten(m); k.nt.nodes.clear(); K = F['kleid']
    weste = stoff(k, 'caban', 0.27, K['weste'])
    weste = k.mix(k.bereich(k.rauschen(14.0, 3.0, 0.6), 0.6, 0.8, 0.0, 0.3), weste, k.mix(1.0, weste, (1.4, 1.35, 1.25), 'MULTIPLY'))   # abgegriffen
    schurz = stoff(k, 'rough_linen', 0.27, K['schurz'])
    schurz = k.mix(k.bereich(k.rauschen(7.0, 3.0, 0.7), 0.55, 0.75, 0.0, 0.45), schurz, k.mix(1.0, schurz, (0.55, 0.52, 0.50), 'MULTIPLY'))   # Flecken: Bier, Fett
    schurz = k.mix(k.bereich(k.rauschen(3.0, 2.0, 0.5), 0.4, 0.7, 0.0, 0.35), schurz, k.mix(1.0, schurz, (1.35, 1.3, 1.2), 'MULTIPLY'))    # ausgewaschen
    if K.get('flicken_weste'):     # Flicken unten auf der Weste, rechte Seite (+X): dort reibt der Tresen
        x0, x1, dz0, dz1 = K['flicken_weste']
        weste, _ = k.flicken(weste, K['flicken_farbe'], x0, x1, M['taille'] + dz0, M['taille'] + dz1)
    hemd = stoff(k, 'rough_linen', 0.27, K['hemd'])
    f = k.mix(k.attr('k_schurz'), weste, schurz); f = k.mix(k.attr('k_hemd'), f, hemd)
    r = k.mix(k.attr('k_schurz'), (0.9, 0.9, 0.9), (0.85, 0.85, 0.85))
    h = k.math('ADD', k.math('MULTIPLY', k.scan('caban', 0.27, 'disp', False).outputs['Color'], k.math('SUBTRACT', 1.0, k.math('ADD', k.attr('k_schurz'), k.attr('k_hemd')))),
               k.math('MULTIPLY', k.scan('rough_linen', 0.27, 'disp', False).outputs['Color'], k.math('ADD', k.attr('k_schurz'), k.attr('k_hemd'))))
    return m, dict(farbe=f, rau=r, hoehe=h)


def backen(o, m, aus, px, praefix):
    """Farbe (Emission), Rauheit (Emission) und Normale (Tangentenraum, aus dem Höhenrelief) in Bilder backen."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1
    sc.render.bake.margin = 8
    o.data.materials.clear(); o.data.materials.append(m)
    k = Knoten(m); out = k.n('ShaderNodeOutputMaterial'); bilder = {}
    for name, art, farbraum in (('farbe', 'EMIT', 'sRGB'), ('rau', 'EMIT', 'Non-Color'), ('normal', 'NORMAL', 'Non-Color')):
        im = bpy.data.images.new('%s_%s' % (o.name, name), px, px, alpha=False, float_buffer=False); im.colorspace_settings.name = farbraum
        tn = k.n('ShaderNodeTexImage'); tn.image = im
        for n_ in k.nt.nodes: n_.select = False
        tn.select = True; k.nt.nodes.active = tn
        for l in list(out.inputs['Surface'].links): k.nt.links.remove(l)
        if art == 'EMIT':
            e = k.n('ShaderNodeEmission'); k.setze(e.inputs['Color'], aus['farbe'] if name == 'farbe' else aus['rau']); k.setze(out.inputs['Surface'], e.outputs[0])
        else:
            bp = k.n('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.6; bp.inputs['Distance'].default_value = 0.0015; k.setze(bp.inputs['Height'], aus['hoehe'])
            p = k.n('ShaderNodeBsdfPrincipled'); k.setze(p.inputs['Normal'], bp.outputs[0]); k.setze(out.inputs['Surface'], p.outputs[0])
        aktiv(o)
        bpy.ops.object.bake(type=art, normal_space='TANGENT', margin=8, use_clear=True)
        im.filepath_raw = '%s-%s.png' % (praefix, name); im.file_format = 'PNG'; im.save()
        bilder[name] = im
        log('gebacken', o.name, name, px)
    return bilder


def mat_spiel(name, bilder=None, farbe=None, alpha=None, doppelt=False, rau=0.6):
    """Endmaterial für den Export (Principled mit Bildern; glTF-Exporter versteht es)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; k = Knoten(m); nt = k.nt
    p = nt.nodes['Principled BSDF']
    if bilder:
        tf = k.n('ShaderNodeTexImage'); tf.image = bilder['farbe']; k.setze(p.inputs['Base Color'], tf.outputs['Color'])
        tr = k.n('ShaderNodeTexImage'); tr.image = bilder['rau']; sep = k.n('ShaderNodeSeparateColor'); k.setze(sep.inputs[0], tr.outputs['Color']); k.setze(p.inputs['Roughness'], sep.outputs[1])
        tn = k.n('ShaderNodeTexImage'); tn.image = bilder['normal']; nm = k.n('ShaderNodeNormalMap'); k.setze(nm.inputs['Color'], tn.outputs['Color']); k.setze(p.inputs['Normal'], nm.outputs[0])
    elif farbe:
        tf = k.n('ShaderNodeTexImage'); tf.image = bpy.data.images.load(farbe, check_existing=True)
        k.setze(p.inputs['Base Color'], tf.outputs['Color'])
        if alpha: k.setze(p.inputs['Alpha'], tf.outputs['Alpha'])
        p.inputs['Roughness'].default_value = rau
    m.use_backface_culling = not doppelt
    return m


def zone_kleid(o, name):
    for kz in ('k_weste', 'k_schurz', 'k_hemd'):
        attribut(o, kz, np.full(len(o.data.vertices), 1.0 if kz == name else 0.0))


def ausduennen(o, verhaeltnis):
    """Kantenkollaps (gleichmässig; eine Schutzgruppe fürs Gesicht zerriss Beine und Füsse)."""
    aktiv(o)
    d = o.modifiers.new('duenn', 'DECIMATE'); d.ratio = verhaeltnis; d.use_collapse_triangulate = True
    while o.modifiers[0].name != 'duenn': bpy.ops.object.modifier_move_up(modifier='duenn')
    bpy.ops.object.modifier_apply(modifier='duenn')


def dreiecke(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


# ───────────────────────────── Ablauf ─────────────────────────────


def bauen(name, ordner):
    F = FIGUREN[name]
    leeren()
    arm = held_skelett(F['koerper'])
    b, rig, teile = makehuman(F)
    b.name = 'Koerper'
    anpassen(b, rig, teile, arm)
    nur_koerper(b)
    G = gelenke(arm)
    z, M = zonen(F, b, teile, G)
    co = koord(b)
    nb = kleiden(F, b, z, G)
    c = koord(b); log('Körper nach dem Kleiden: %s … %s' % (np.round(c.min(0), 2), np.round(c.max(0), 2)))
    for o in [b] + list(teile.values()): binde(o, arm)
    # Hüllen
    we = weste(F, b, z, M, G, nb); zone_kleid(we, 'k_weste')
    sz = schurz(F, b, z, M, G); zone_kleid(sz, 'k_schurz')
    ringe = []
    for seite, sg in (('l', -1), ('r', 1)):
        a0 = np.array(G['lowerarm_' + seite]); a1 = np.array(G['hand_' + seite])
        t0 = M['aermel_ende'] - abs(a0[0])
        ringe.append(ring('Aermel_' + seite, b, z['armv'], a0, a1 - a0, t0, 0.045, 0.012))
    bund = ring('Bund', b, ~z['armv'] & ~z['kopf'], np.array([G['pelvis'][0], G['pelvis'][1], 0.0]), (0, 0, 1), M['taille'] + 0.005, 0.02, 0.006, n=36)
    for r in ringe: zone_kleid(r, 'k_hemd')
    zone_kleid(bund, 'k_schurz')
    for o in [we, sz, bund] + ringe:
        o.parent = arm; o.matrix_parent_inverse = arm.matrix_world.inverted()
        mo = o.modifiers.new('Skelett', 'ARMATURE'); mo.object = arm
    for o in [we, sz, bund] + ringe:
        c = koord(o); log('Hülle %s: %d Vertices, %s … %s' % (o.name, len(c), np.round(c.min(0), 2), np.round(c.max(0), 2)))
    bpy.ops.object.select_all(action='DESELECT')
    for o in [we, sz, bund] + ringe: o.select_set(True)
    bpy.context.view_layer.objects.active = we; bpy.ops.object.join(); kl = we; kl.name = 'Kleid'
    aktiv(kl); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.01); bpy.ops.object.mode_set(mode='OBJECT')
    erg = dict(F=F, arm=arm, b=b, teile=teile, kleid=kl, z=z, M=M, G=G)
    karten(erg, ordner)
    # Körper ins Budget (nach dem Backen: die Karte kommt vom dichten Netz), dann die Haarschalen auf dem dünnen Netz
    ziel = BUDGET['lod0'] - dreiecke(kl) - sum(dreiecke(o) for o in teile.values()) - 3200
    if dreiecke(b) > ziel: ausduennen(b, ziel / dreiecke(b))
    kh, bt = haar_und_bart(F, b, G)
    hm = mat_spiel('Haar', farbe=erg['haarkarte'], alpha=True, doppelt=True, rau=0.55)
    for o in (kh, bt):
        o.parent = arm; o.matrix_parent_inverse = arm.matrix_world.inverted(); mo = o.modifiers.new('Skelett', 'ARMATURE'); mo.object = arm
        o.data.materials.clear(); o.data.materials.append(hm)
    erg.update(haar=kh, bart=bt)
    return erg


def karten(e, ordner):
    F, b, kl = e['F'], e['b'], e['kleid']
    os.makedirs(ordner, exist_ok=True)
    haut = os.path.join(SA('skins', F['haut']), next(f for f in sorted(os.listdir(SA('skins', F['haut']))) if f.endswith('.png')))
    G = e['G']; e['M']['oberarm_l'] = tuple((G['upperarm_l'] + G['lowerarm_l']) / 2)
    m, aus = mat_koerper(F, haut, e['M']); kb = backen(b, m, aus, BUDGET['koerper_px'], os.path.join(ordner, 'koerper'))
    m, aus = mat_kleid(F, e['M']); kk = backen(kl, m, aus, BUDGET['huelle_px'], os.path.join(ordner, 'kleid'))
    e['haarkarte'] = haarkarte(os.path.join(ordner, 'haar.png'), F, BUDGET['haar_px'] * 2).filepath_raw
    for o, mm in ((b, mat_spiel('Haut_Kleid', kb)), (kl, mat_spiel('Huelle', kk, doppelt=True))):
        o.data.materials.clear(); o.data.materials.append(mm)
    T = e['teile']
    T['eyes'].data.materials.clear(); T['eyes'].data.materials.append(mat_spiel('Auge', farbe=SA('eyes', 'materials', F['augen'] + '_eye.png'), rau=0.15))
    for art, rau in (('eyebrows', 0.6), ('eyelashes', 0.6)):
        o = T[art]; ordner_a = SA(art, F['braue'] if art == 'eyebrows' else 'eyelashes01')
        png = os.path.join(ordner_a, next(f for f in sorted(os.listdir(ordner_a)) if f.endswith('.png') and 'normal' not in f))
        o.data.materials.clear(); o.data.materials.append(mat_spiel('Braue' if art == 'eyebrows' else 'Wimper', farbe=png, alpha=True, doppelt=True, rau=rau))


def lods(e):
    """LOD0 im Budget, LOD1 als Kopie (stark ausgedünnt, eine Haarschale, ohne Wimpern und Brauen)."""
    b, kl = e['b'], e['kleid']
    l1 = []
    for o in (b, kl, e['haar'], e['bart'], e['teile']['eyes']):
        c = o.copy(); c.data = o.data.copy(); c.name = o.name + '_LOD1'; bpy.context.scene.collection.objects.link(c); l1.append(c)
    bk, kk, hk, bb, ak = l1
    ausduennen(bk, 2600 / dreiecke(bk)); ausduennen(kk, 600 / max(dreiecke(kk), 1))
    for h in (hk, bb):   # nur die innerste Schale (Spalte 0 der Karte) bleibt
        bm = bmesh.new(); bm.from_mesh(h.data); uvl = bm.loops.layers.uv.active
        weg = [f for f in bm.faces if f.loops[0][uvl].uv.x > 0.25]
        bmesh.ops.delete(bm, geom=weg, context='FACES'); bm.to_mesh(h.data); bm.free()
        ausduennen(h, 0.5)
    for o in l1:
        o['lod'] = 1
    e['lod1'] = l1
    zahl = {o.name: dreiecke(o) for o in [b, kl, e['haar'], e['bart'], *e['teile'].values()] + l1}
    e['zahl'] = zahl
    log('Dreiecke', zahl, 'LOD0 %d, LOD1 %d' % (sum(v for k, v in zahl.items() if not k.endswith('_LOD1')), sum(v for k, v in zahl.items() if k.endswith('_LOD1'))))


def ausgeben(e, pfad):
    arm = e['arm']
    for o in bpy.context.scene.objects: o.select_set(False)
    teile = [e['b'], e['kleid'], e['haar'], e['bart'], *e['teile'].values(), *e['lod1']]
    for o in teile + [arm]: o.select_set(True)
    for o in e['lod1']: o.data['lod'] = 1
    os.makedirs(os.path.dirname(pfad), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=pfad, export_format='GLB', use_selection=True, export_skins=True, export_animations=False,
                              export_morph=False, export_extras=True, export_yup=True, export_apply=False, export_image_format='AUTO')
    log('geschrieben', pfad, '%.0f KB' % (os.path.getsize(pfad) / 1024))


def pruefbild(praefix, nur_lod=0):
    """Formprüfung in Cycles (CPU, wenige Proben): ganz und Gesicht, Licht von vorn oben."""
    sc = bpy.context.scene
    for o in sc.objects:
        if o.type == 'MESH': o.hide_render = (o.name.endswith('_LOD1')) != bool(nur_lod)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.device = 'CPU'
    sc.render.resolution_x, sc.render.resolution_y = 720, 960
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.55, 0.58, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.6
    sd = bpy.data.lights.new('sonne', 'SUN'); sd.energy = 3.0; sd.angle = 0.15
    so = bpy.data.objects.new('sonne', sd); sc.collection.objects.link(so); so.rotation_euler = (math.radians(50), 0, math.radians(200))
    kd = bpy.data.cameras.new('kam'); ko = bpy.data.objects.new('kam', kd); sc.collection.objects.link(ko); sc.camera = ko
    ansichten = (('ganz', (0.9, 4.2, 1.05), (0, 0, 0.92), 50), ('gesicht', (0.18, 0.75, 1.70), (0, 0, 1.66), 85),
                 ('hinterkopf', (-0.55, -0.45, 1.78), (0, 0, 1.66), 85), ('fuss', (0.35, 0.9, 0.3), (0.1, 0.05, 0.05), 50))
    for tag, ort, ziel, linse in ansichten:
        if os.environ.get('BEWOHNER_ANSICHT') and tag not in os.environ['BEWOHNER_ANSICHT'].split(','): continue
        kd.lens = linse; ko.location = ort
        ko.rotation_euler = (Vector(ziel) - Vector(ort)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = '%s-%s.png' % (praefix, tag)
        bpy.ops.render.render(write_still=True)
        log('Bild', sc.render.filepath)


if __name__ == '__main__' and ARGS:
    name = ARGS[0]
    zwischen = os.path.join(cache(), 'menschen', 'bewohner', name)
    e = bauen(name, zwischen)
    lods(e)
    pos = [a for a in ARGS[1:] if not a.startswith('--') and (ARGS.index(a) < 2 or ARGS[ARGS.index(a) - 1] != '--pruef')]
    if '--pruef' not in ARGS or '--auch-datei' in ARGS:     # ein Backlauf für Datei und Prüfbild (CPU teilen, D577)
        ausgeben(e, pos[0] if pos else os.path.join(REPO, 'public', 'figuren', 'bewohner', name + '.glb'))
    if '--pruef' in ARGS:
        pruefbild(ARGS[ARGS.index('--pruef') + 1], int(os.environ.get('BEWOHNER_LOD', '0')))
