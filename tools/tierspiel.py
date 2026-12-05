"""D576: Zielbild-Tier → Spielmodell. Der Körper aus `tools/tierframe.py` (feines Voxelnetz, Hartteile, Augen) wird auf
Spielbudget gebracht, bekommt Farbe, Normale und Rauheit aus dem feinen Netz gebacken und wird an das vorhandene
Kampfskelett gebunden. Knochennamen, Hierarchie, Drehungen der Knochen und alle Clips bleiben; nur die **Lage der Gelenke**
folgt dem neuen Körper (Steinbock-Sprunggelenk auf 0,23 m statt Hirsch-Sprunggelenk auf 0,43 m — D398: die Anatomie stimmt,
nicht das Skelett der Vorlage). `tools/tierspiel_pack.ts` setzt Netz, Gelenke und Karten in die bestehende Kampfdatei ein.

    B=/opt/blender/blender-5.3.0-linux-x64/blender
    $B --background --factory-startup --python tools/tierspiel.py -- bau <tier> <ordner>
    npx tsx tools/tierspiel_pack.ts <tier> <ordner>     → public/creatures/kampf/<tier>-zb.glb (LOD0, LOD1 als `<Knoten>_LOD1`)
    $B --background --factory-startup --python tools/tierspiel.py -- pruef <tier> <ordner>   (Formprüfung, Cycles CPU)

<tier>: grathorn | spuerfuchs | wurzelkeiler. Der Wurzelkeiler hat kein Skelett (D458): `bau` legt Netz und Karten an
(Lage am Weltmodell), eingesetzt wird er erst, wenn er ein Skelett hat (offene Frage in D576).

Ablauf von `bau`:
1. Hochnetz: `tierframe.tier(<tier>, rein)` ohne Fell und Szene, **Läufe gerade und symmetrisch** (Ruhelage des Skeletts,
   `TIER_POSE=0`, kein Versatz rechts). Farbe je Körperpunkt aus den Fellwerten (Ansatz 40 %, Spitze 60 %, nach Dichte
   über die Haut gelegt), Rauheit aus Fell, Haut und Nässe. **Fellvolumen:** die Haut wandert um die Felllänge nach aussen
   (`TIER_SPIEL_FELLVOLUMEN`, 1,0) — der Umriss trägt das Fell; Haarkarten am Rand sind der nächste Schritt (D576 offen).
2. Lage: Drehung zum Kopfknochen, **ein** Massstab aus dem Abstand Vorder- zu Hinterhuf (der Körper wird nicht verzerrt),
   Mitte der Hufe auf die Mitte der Sohlen des Skeletts, Boden auf Boden.
3. Gelenke: Paare Knochen ↔ Punkt des Zielbilds (`LANDMARKEN`: Schulter, Karpus/Ellbogen, Hüfte, Knie, Sprunggelenk, Huf,
   Halsansatz, Genick, Schwanz). Verformung = affine Ausgleichung + Gauss-RBF auf den Resten; alle anderen Gelenke
   (Wirbel, Hals, Ohren, IK-Helfer) folgen ihr. Ergebnis `<tier>-knochen.json` (Welt, Blender-Achsen).
4. Spielnetz: Kopie des Hochnetzes, Kollaps-Dezimierung auf das Budget, Smart-UV, Backen (Cycles CPU, ausgewählt → aktiv):
   Grundfarbe, Normale (Tangentenraum), Rauheit. Signalpunkt als zweites Material.
5. Gewichte: das alte Spielnetz mit derselben Verformung auf die neuen Gelenke gelegt, dann Datenübertragung (nächste
   Fläche, interpoliert), höchstens vier je Ecke, normiert.
6. LOD1: das Spielnetz weiter dezimiert, gleiche Karten, gleiche Gewichte. Netze als `<tier>-lod{0,1}.json` (Ecken je
   UV-Naht getrennt, Gewichte nach Knochennamen).

Umgebung: `TIER_FEIN` (Feinheit des Hochnetzes, Vorgabe aus tierframe), `TIER_SPIEL_TEXTUR` (Kantenlänge),
`TIER_SPIEL_DREIECKE` (LOD0), `TIER_SPIEL_FAEDEN` (Rechenkerne fürs Backen, 2). Lizenz: Körper eigene Arbeit (CC0),
Skelett und Clips Quaternius Animated Animal Pack (CC0).
"""
import sys, os, math, json, time

import bpy
import numpy as np
from mathutils import Vector, Matrix

HIER = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HIER)
ARGS = sys.argv[sys.argv.index('--') + 1:]
MODUS, TIER, ORDNER = ARGS[0], ARGS[1], os.path.abspath(ARGS[2])
os.environ.setdefault('TIER_OHNE', 'fell,szene')
os.environ.setdefault('TIER_POSE', '0')

# Budget je Tier (Begründung in docs/_INDEX.md D576): Dreiecke LOD0 / LOD1, Kantenlänge der Karten.
# LOD1 ist ein Ziel, keine Grenze: der befallene Körper hat 50–80 lose Schalen (Konsolen, Flechten, Hufe, Hörner), jede behält
# in `lod1_teilweise` ihre Mindestform; das Zusammenfallen bleibt an Nähten stehen. Erreicht: Grathorn 3597, Fuchs 2371
# (40 % von LOD0) — die harte Obergrenze steht in `tests/tierspiel.test.ts`. Signalpunkte (20 Dreiecke je Punkt) zählen mit.
BUDGET = {
    'grathorn': dict(lod0=9000, lod1=2200, textur=1024, kampf='kampf/grathorn.glb'),
    'spuerfuchs': dict(lod0=7000, lod1=1800, textur=1024, kampf='kampf/spuerfuchs.glb'),
    # Keiler: Borsten stehen steif und licht — als Volumen halb, sonst wird der Leib zum Ballon (Formprüfung D576)
    'wurzelkeiler': dict(lod0=8000, lod1=2000, textur=1024, kampf=None, welt='wurzelkeiler.glb', fellvolumen=0.5),
}
# Knochen des Kampfskeletts ↔ Punkt des Zielbilds: (Teil, Index, Versatz in z in Metern Zielbild). {s} = L/R ↔ l/r.
# Das Skelett ist das des Quaternius Animal Pack (D172): Schulter `FrontUpperLeg`, darunter `FrontLowerLeg` (Hirsch: Karpus,
# Fuchs: Ellbogen), Hüfte `BackLeg`, Knie `BackUpperLeg`, Sprunggelenk `BackLowerLeg`, Sohle unter `FF`/`FFB` (IK-Helfer).
LANDMARKEN = {
    'grathorn': {
        'FrontUpperLeg.{s}': ('v{s}', 0, 0.06), 'FrontLowerLeg.{s}': ('v{s}', 3, 0.0), 'FF.{s}': ('v{s}', -1, 0.0),
        'BackLeg.{s}': ('h{s}', 0, 0.0), 'BackUpperLeg.{s}': ('h{s}', 1, 0.0), 'BackLowerLeg.{s}': ('h{s}', 4, 0.0), 'FFB.{s}': ('h{s}', -1, 0.0),
        'Neck1': ('hals', 0, 0.0), 'Head': ('kopf', 0, 0.0), 'Tail2': ('schwanz', 0, 0.0), 'Tail3': ('schwanz', -1, 0.0),
    },
    'spuerfuchs': {
        'FrontUpperLeg.{s}': ('v{s}', 0, 0.0), 'FrontLowerLeg.{s}': ('v{s}', 1, 0.0), 'FF.{s}': ('v{s}', -1, 0.0),
        'BackLeg.{s}': ('h{s}', 0, 0.0), 'BackUpperLeg.{s}': ('h{s}', 1, 0.0), 'BackLowerLeg.{s}': ('h{s}', 3, 0.0), 'FFB.{s}': ('h{s}', -1, 0.0),
        'Neck1': ('rumpf', -2, 0.03), 'Head': ('kopf', 0, 0.0), 'Tail2': ('schwanz', 0, 0.0), 'Tail8': ('schwanz', -1, 0.0),
        'Ear1.{s}': ('ohr{s}', 0, 0.0), 'Ear4.{s}': ('ohr{s}', -1, 0.0),
    },
}
# Befall (D578, Stilreferenz §1–§4, A-57): Gegner im Kampf sind befallene Wildlinge — der Körper ist der befallene des
# Zielbilds (Konsolen an Flanke und Hinterhand, Rinde am Keiler, Moos als Farbe, kahle alte Stellen um die Ansätze).
# `TIER_SPIEL_BEFALL=0` backt das reine Tier (z. B. für „gereinigt“, dann ohne Narben — offen, A-Zeile D576).
BEFALL = os.environ.get('TIER_SPIEL_BEFALL', '1') == '1'
SIGNAL = (0.62, 0.81, 0.89)   # '#cfe9f2' linear, wie hausframe.SIGNAL


def log(*a): print('TIERSPIEL', *a, flush=True)


def stufe(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def welt_punkte(objekte, je=1):
    dg = bpy.context.evaluated_depsgraph_get(); pts = []
    for o in objekte:
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(o.matrix_world)
        P = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', P); pts.append(P.reshape(-1, 3)[::je])
        bpy.data.meshes.remove(me)
    return np.vstack(pts)


def dreiecke(o):
    o.data.calc_loop_triangles(); return len(o.data.loop_triangles)


def waehle(objekte, aktiv=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objekte: o.select_set(True)
    bpy.context.view_layer.objects.active = aktiv or objekte[0]


# ───────────────────────────── 1. Hochnetz ─────────────────────────────
def hochnetz():
    sys.path.insert(0, HIER)
    import tierframe as TF
    bein_ = TF.bein
    TF.bein = lambda p, schritt: bein_(p, 0.0)          # Ruhelage: rechte Läufe nicht versetzt
    wurz, zahl, T = TF.tier(TIER, BEFALL, kurs=0.0)
    bpy.context.view_layer.update()
    T['signal_orte'] = []
    for o in list(wurz.children):   # Signalpunkte nicht backen: sie kommen als leuchtendes Material zurück
        if o.name.startswith('Signal'):
            T['signal_orte'].append((tuple(o.matrix_world.to_translation()), o.matrix_world.to_scale()[0])); bpy.data.objects.remove(o, do_unlink=True)
    W = T['W']; ko = next(o for o in wurz.children if o.name.endswith('_koerper'))
    me = ko.data
    deck = np.clip(W['dichte'] * stufe(W['laenge'], 0.0005, 0.003), 0, 1)                # wo Fell steht, sieht man Fell (auch kurzes am Lidrand)
    fell = 0.4 * W['farbe'] + 0.6 * W['spitze']                                           # Ansatz dunkel, Spitzen hell
    farbe = W['haut'] * (1 - deck[:, None]) + fell * deck[:, None]
    rau = np.clip(0.55 - 0.35 * W['nass'] + 0.30 * deck, 0.15, 0.95)
    # Fellvolumen: die Haut wandert um die getragene Felllänge nach aussen (anliegend 55 %, aufgestellt bis 100 %) — der
    # Umriss eines Tiers ist sein Fell (Fuchslunte 5–6 cm, Krause, Steinbockbart), nicht die Haut darunter.
    hub = W['laenge'] * deck * (0.55 + 0.45 * np.clip(W['heben'], 0, 1)) * float(os.environ.get('TIER_SPIEL_FELLVOLUMEN', BUDGET[TIER].get('fellvolumen', 1.0)))
    E_ = np.zeros(len(me.edges) * 2, int); me.edges.foreach_get('vertices', E_); E_ = E_.reshape(-1, 2)
    for _ in range(int(os.environ.get('TIER_SPIEL_FELLGLATT', '30'))):   # Felllänge trägt Rauschen je Haar — als Fläche geglättet
        su = np.zeros(len(hub)); zl = np.zeros(len(hub))
        np.add.at(su, E_[:, 0], hub[E_[:, 1]]); np.add.at(su, E_[:, 1], hub[E_[:, 0]]); np.add.at(zl, E_[:, 0], 1); np.add.at(zl, E_[:, 1], 1)
        hub = 0.5 * hub + 0.5 * su / np.maximum(zl, 1)
    P_ = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', P_); N_ = np.zeros_like(P_); me.vertices.foreach_get('normal', N_)
    me.vertices.foreach_set('co', (P_.reshape(-1, 3) + N_.reshape(-1, 3) * hub[:, None]).ravel()); me.update()
    log('Fellvolumen: Mittel %.1f mm, grösste %.1f mm' % (hub.mean() * 1000, hub.max() * 1000))
    me.attributes.new('spielfarbe', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.column_stack([np.clip(farbe, 0, 1), np.ones(len(farbe))]).astype(np.float32).ravel())
    me.attributes.new('spielrau', 'FLOAT', 'POINT').data.foreach_set('value', rau.astype(np.float32))
    m = bpy.data.materials.new('Spielkoerper'); m.use_nodes = True; nt = m.node_tree; b = nt.nodes['Principled BSDF']
    a = nt.nodes.new('ShaderNodeAttribute'); a.attribute_name = 'spielfarbe'; nt.links.new(a.outputs['Color'], b.inputs['Base Color'])
    r = nt.nodes.new('ShaderNodeAttribute'); r.attribute_name = 'spielrau'; nt.links.new(r.outputs['Fac'], b.inputs['Roughness'])
    me.materials.clear(); me.materials.append(m)
    for o in wurz.children:   # Deckel der Hörner (Mittelpunkte ohne Rille = 0 → fast schwarz) neutral: sonst färbt die Basis im
        a_ = o.data.attributes.get('rille') if o.type == 'MESH' else None   # Schädel beim Backen die Stirn schwarz
        if a_ is not None:
            v_ = np.zeros(len(a_.data), np.float32); a_.data.foreach_get('value', v_); v_[-2:] = 0.7; a_.data.foreach_set('value', v_)
    hoch = []
    for o in list(wurz.children):
        if o.type != 'MESH' or o.name.startswith(('Hornhaut', 'Vibrissen')):
            bpy.data.objects.remove(o, do_unlink=True); continue
        w = o.matrix_world.copy(); o.parent = None; o.matrix_world = w; hoch.append(o)
    bpy.data.objects.remove(wurz, do_unlink=True)
    waehle(hoch); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    log('Hochnetz', len(hoch), 'Teile,', sum(dreiecke(o) for o in hoch), 'Dreiecke')
    return hoch, T


def zielpunkt(T, spez, s):
    teil, i, dz = spez; teil = teil.format(s=s.lower())
    kand = [e for e in T['teile'] if e[0] == teil.rstrip('lr') or e[0] == teil] if teil.startswith('ohr') else [e for e in T['teile'] if e[0] == teil]
    if teil.startswith('ohr'):
        kand = [e for e in T['teile'] if e[0] == 'ohr' and (e[1][0][1] > 0) == (teil == 'ohrl')]
    x, y, z = kand[0][1][i][:3]
    return np.array([x, y, z + dz])


# ───────────────────────────── 2. Kampfmodell, Lage, Gelenke ─────────────────────────────
def lade_spielmodell():
    b = BUDGET[TIER]; pfad = os.path.join(REPO, 'public/creatures', b['kampf'] or b['welt'])
    vorher = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=pfad)
    neu = [o for o in bpy.data.objects if o not in vorher]
    arm = next((o for o in neu if o.type == 'ARMATURE'), None)
    netze = [o for o in neu if o.type == 'MESH']
    alt = next((o for o in netze if any(m.type == 'ARMATURE' for m in o.modifiers)), netze[0])
    if arm:
        ad = arm.animation_data
        if ad:
            for tr in ad.nla_tracks: tr.mute = True
            ad.action = None
        for pb in arm.pose.bones: pb.matrix_basis = Matrix()
    bpy.context.view_layer.update()
    return arm, alt, pfad


def aehnlich(T, arm, alt_pts):
    """Zielbild → Spielwelt: Drehung (Kopf zum Kopfknochen), ein Massstab (Abstand der Hufe vorn–hinten), Verschiebung."""
    tv = (zielpunkt(T, ('vl', -1, 0), 'l') + zielpunkt(T, ('vr', -1, 0), 'r')) / 2
    th = (zielpunkt(T, ('hl', -1, 0), 'l') + zielpunkt(T, ('hr', -1, 0), 'r')) / 2
    if arm:
        K = {b.name: np.array(arm.matrix_world @ b.head_local) for b in arm.data.bones}
        sv = (K['FF.L'] + K['FF.R']) / 2; sh = (K['FFB.L'] + K['FFB.R']) / 2
    else:   # ohne Skelett: Länge der Hülle des Weltmodells gegen die Länge des Zielbild-Körpers (Rüssel bis Keule)
        lo, hi = alt_pts.min(0), alt_pts.max(0); lang = int(np.argmax((hi - lo)[:2])); mitte = (lo + hi) / 2
        rumpf = [e[1] for e in T['teile'] if e[0] in ('rumpf', 'kopf')]; xs = [q[0] for p in rumpf for q in p]
        L = (hi - lo)[lang] / (max(xs) - min(xs)); r_ = np.zeros(3); r_[lang] = 1.0
        kopf_vorn = 1.0   # Quaternius-Modelle schauen nach dem Import nach +Y (wie die Kampfskelette)
        sv = mitte + r_ * kopf_vorn * 0.5 * (tv - th)[0] * L; sh = mitte - r_ * kopf_vorn * 0.5 * (tv - th)[0] * L
    ziel = sv - sh; quelle = tv - th
    w = math.atan2(ziel[1], ziel[0]) - math.atan2(quelle[1], quelle[0])
    w = round(w / (math.pi / 2)) * (math.pi / 2)                  # Achsen bleiben Achsen
    s = float(np.hypot(*ziel[:2]) / np.hypot(*quelle[:2]))
    R = np.array(Matrix.Rotation(w, 3, 'Z'))
    mitte_t = (tv + th) / 2; mitte_s = (sv + sh) / 2
    t = np.array([mitte_s[0], mitte_s[1], alt_pts[:, 2].min()]) - s * (R @ np.array([mitte_t[0], mitte_t[1], 0.0]))
    M = Matrix.Translation(Vector(t)) @ Matrix.Diagonal(Vector((s, s, s, 1))) @ Matrix.Rotation(w, 4, 'Z')
    log('Lage: Drehung %.0f°, Massstab %.3f' % (math.degrees(w), s))
    return M, dict(drehung_grad=round(math.degrees(w)), massstab=round(s, 4))


class Verformung:
    """Affine Ausgleichung plus Gauss-RBF auf den Resten: Quelle (Gelenke des Skeletts) → Ziel (Punkte des Zielbilds)."""
    def __init__(s, Q, P, sigma):
        Qh = np.column_stack([Q, np.ones(len(Q))]); s.A = np.linalg.lstsq(Qh, P, rcond=None)[0]
        s.Q = Q; s.sigma = sigma
        R = P - Qh @ s.A; Phi = s.phi(Q)
        s.w = np.linalg.solve(Phi + 1e-6 * np.eye(len(Q)), R)

    def phi(s, X): return np.exp(-(np.linalg.norm(X[:, None, :] - s.Q[None, :, :], axis=2) / s.sigma) ** 2)

    def __call__(s, X):
        X = np.atleast_2d(X); return np.column_stack([X, np.ones(len(X))]) @ s.A + s.phi(X) @ s.w


def gelenke(T, arm, M):
    K = {b.name: np.array(arm.matrix_world @ b.head_local) for b in arm.data.bones}
    Q, P, paare = [], [], []
    M3 = np.array(M)
    for name, spez in LANDMARKEN[TIER].items():
        for s in (('L', 'R') if '{s}' in name else ('',)):
            kn = name.format(s=s)
            if kn not in K: log('  Knochen fehlt', kn); continue
            p = zielpunkt(T, spez, s or 'l'); pw = (M3 @ np.append(p, 1))[:3]
            Q.append(K[kn]); P.append(pw); paare.append(kn)
    Q, P = np.array(Q), np.array(P)
    hoehe = max(K[k][2] for k in K) - min(K[k][2] for k in K)
    V = Verformung(Q, P, 0.35 * hoehe)
    neu = {k: V(v)[0] for k, v in K.items()}
    for kn, q, p in zip(paare, Q, P):
        log('  %-16s %s → %s (%.1f cm)' % (kn, np.round(q, 3), np.round(p, 3), np.linalg.norm(p - q) * 100))
    return V, K, neu


# ───────────────────────────── 3. Spielnetz und Backen ─────────────────────────────
def spielnetz(hoch, ziel, name):
    kopien = []
    for o in hoch:
        c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c); kopien.append(c)
    waehle(kopien); bpy.ops.object.join(); lo = bpy.context.view_layer.objects.active; lo.name = name
    for a in [a.name for a in lo.data.attributes if a.name in ('spielfarbe', 'spielrau', 'farbe', 'nass', 'rille')]:
        lo.data.attributes.remove(lo.data.attributes[a])
    n = dreiecke(lo)
    d = lo.modifiers.new('Dezimieren', 'DECIMATE'); d.decimate_type = 'COLLAPSE'; d.ratio = min(1.0, ziel / max(1, n)); d.use_collapse_triangulate = True
    waehle([lo]); bpy.ops.object.modifier_apply(modifier=d.name)
    log(name, n, '→', dreiecke(lo), 'Dreiecke')
    lo.data.materials.clear()
    return lo


def uv_und_backen(lo, hoch, kante):
    waehle([lo]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.004, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(margin=0.004, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    for p in lo.data.polygons: p.use_smooth = True
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 1
    sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('TIER_SPIEL_FAEDEN', '2'))   # vier Agenten teilen die CPU
    bk = sc.render.bake; bk.use_selected_to_active = True; bk.use_cage = False
    gr = max(lo.dimensions); bk.cage_extrusion = 0.005 * gr; bk.max_ray_distance = 0.04 * gr; bk.margin = 8
    m = bpy.data.materials.new('tier_' + TIER); m.use_nodes = True; nt = m.node_tree
    lo.data.materials.append(m); knoten = {}
    for art, typ, farbraum in (('farbe', 'DIFFUSE', 'sRGB'), ('normale', 'NORMAL', 'Non-Color'), ('rau', 'ROUGHNESS', 'Non-Color')):
        img = bpy.data.images.new('%s_%s' % (TIER, art), kante, kante, alpha=False, float_buffer=False)
        img.colorspace_settings.name = farbraum
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = img; nt.nodes.active = tn
        waehle(hoch + [lo], lo)
        if typ == 'DIFFUSE':
            bk.use_pass_direct = False; bk.use_pass_indirect = False; bk.use_pass_color = True
        t0 = time.time(); bpy.ops.object.bake(type=typ); log('  gebacken', art, '%.0f s' % (time.time() - t0))
        fuelle(img)
        if art == 'normale': glaette_umkehr(img)
        img.filepath_raw = os.path.join(ORDNER, '%s_%s.png' % (TIER, art)); img.file_format = 'PNG'; img.save()
        knoten[art] = tn
    b = nt.nodes['Principled BSDF']; b.inputs['Metallic'].default_value = 0.0
    nt.links.new(knoten['farbe'].outputs['Color'], b.inputs['Base Color'])
    nm = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(knoten['normale'].outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(knoten['rau'].outputs['Color'], sp.inputs['Color']); nt.links.new(sp.outputs['Green'], b.inputs['Roughness'])
    return m


def fuelle(img, schritte=48):
    """Fehlstellen des Backens (Strahl ohne Treffer = genau 0) aus den Nachbarn füllen — innen wie am Inselrand.
    Echte dunkle Stellen (Nüstern, Pupille) liegen über 0 (lineare 0,002 → 7/255)."""
    n = img.size[0]; A = np.empty(n * n * 4, np.float32); img.pixels.foreach_get(A); A = A.reshape(n, n, 4)
    leer = A[:, :, :3].max(2) <= 0.0
    log('    Fehlstellen %.1f %%' % (leer.mean() * 100))
    for _ in range(schritte):
        if not leer.any(): break
        summe = np.zeros_like(A[:, :, :3]); zahl = np.zeros((n, n))
        for ax, d in ((0, 1), (0, -1), (1, 1), (1, -1)):
            v = ~np.roll(leer, d, ax); summe += np.roll(A[:, :, :3], d, ax) * v[:, :, None]; zahl += v
        neu = leer & (zahl > 0)
        A[neu, :3] = summe[neu] / zahl[neu][:, None]; leer = leer & ~neu
    A[:, :, 3] = 1.0; img.pixels.foreach_set(A.ravel())


def glaette_umkehr(img):
    """Wo das Spielnetz im Hochnetz liegt (Stirn unter der Hornbasis), trifft der Strahl eine Rückseite: die Normale zeigt
    in den Körper (Tangentenraum z < 0,15) und die Stelle wird schwarz. Dort flach (0,5 0,5 1)."""
    n = img.size[0]; A = np.empty(n * n * 4, np.float32); img.pixels.foreach_get(A); A = A.reshape(n, n, 4)
    um = A[:, :, 2] * 2 - 1 < 0.15
    log('    Normale nach innen %.2f %%' % (um.mean() * 100))
    A[um, 0] = 0.5; A[um, 1] = 0.5; A[um, 2] = 1.0; img.pixels.foreach_set(A.ravel())


def signalpunkte(lo, T, M):
    """Die Signalpunkte des Zielbilds (`tierframe.signalpunkte`: auf Pilzhüten und im Moos, Stilreferenz §4 — nur am
    Befall, nie auf dem Fell) als kleine Kugeln mit eigenem Material. Halbmesser ×1,5 gegen das Zielbild: unter 4 mm fällt
    ein Punkt im Spiel (Nahkampf 2–6 m) unter einen Bildpunkt — benannte Abweichung zugunsten der Lesbarkeit."""
    punkte = T.get('signal_orte', [])
    if not punkte: return 0
    teile = []
    for ort, r in punkte:
        p = M @ Vector(ort); rr = r * M.to_scale()[0] * 1.5
        # Ikosaeder mit einer Teilung (20 Dreiecke): auf 4–8 mm Halbmesser im Spiel rund genug, ein Zehntel einer UV-Kugel
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rr, location=p); teile.append(bpy.context.view_layer.objects.active)
    waehle(teile); bpy.ops.object.join(); k = bpy.context.view_layer.objects.active
    m = bpy.data.materials.get('tier_signal') or bpy.data.materials.new('tier_signal'); k.data.materials.clear(); k.data.materials.append(m)
    waehle([lo, k], lo); bpy.ops.object.join()
    return len(punkte)


# ───────────────────────────── 4. Gewichte ─────────────────────────────
def gewichte(lo, alt, V):
    """Altes Netz mit derselben Verformung auf die neuen Gelenke legen, dann die Gewichte übertragen."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(alt.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    me.transform(alt.matrix_world)
    P = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', P)
    me.vertices.foreach_set('co', V(P.reshape(-1, 3)).astype(np.float32).ravel()); me.update()
    quelle = bpy.data.objects.new('alt_verformt', me); bpy.context.scene.collection.objects.link(quelle)
    for g in alt.vertex_groups: quelle.vertex_groups.new(name=g.name)
    for v in alt.data.vertices:
        for g in v.groups: quelle.vertex_groups[g.group].add([v.index], g.weight, 'REPLACE')
    waehle([lo])
    dt = lo.modifiers.new('gewichte', 'DATA_TRANSFER'); dt.object = quelle; dt.use_object_transform = True
    dt.use_vert_data = True; dt.data_types_verts = {'VGROUP_WEIGHTS'}; dt.vert_mapping = 'POLYINTERP_NEAREST'
    dt.layers_vgroup_select_src = 'ALL'; dt.layers_vgroup_select_dst = 'NAME'
    bpy.ops.object.datalayout_transfer(modifier=dt.name); bpy.ops.object.modifier_apply(modifier=dt.name)
    bpy.ops.object.vertex_group_limit_total(limit=4); bpy.ops.object.vertex_group_normalize_all(lock_active=False)
    bpy.data.objects.remove(quelle, do_unlink=True)


def schreibe_netz(o, pfad):
    """Netz als JSON: je Material ein Teil mit Ecken (an UV-Nähten getrennt), Normalen, UV, vier Knochen und Gewichten."""
    me = o.data; me.calc_loop_triangles()
    uv = me.uv_layers.active.data if me.uv_layers else None
    namen = [g.name for g in o.vertex_groups]
    VW = []
    for v in me.vertices:
        gs = sorted(((g.weight, namen[g.group]) for g in v.groups if g.weight > 1e-4), reverse=True)[:4]
        VW.append(gs)
    teile = {}
    for tri in me.loop_triangles:
        t = teile.setdefault(tri.material_index, dict(index={}, P=[], N=[], UV=[], J=[], W=[], I=[]))
        for li, vi in zip(tri.loops, tri.vertices):
            u = tuple(round(c, 5) for c in uv[li].uv) if uv else (0.0, 0.0)
            key = (vi, u)
            if key not in t['index']:
                t['index'][key] = len(t['P']); v = me.vertices[vi]
                t['P'].append([round(c, 5) for c in v.co]); t['N'].append([round(c, 4) for c in v.normal]); t['UV'].append([u[0], 1 - u[1]])
                gs = VW[vi]; t['J'].append([g[1] for g in gs]); t['W'].append([round(g[0], 4) for g in gs])
            t['I'].append(t['index'][key])
    aus = []
    for mi, t in sorted(teile.items()):
        aus.append(dict(material=me.materials[mi].name if mi < len(me.materials) else '', P=t['P'], N=t['N'], UV=t['UV'], J=t['J'], W=t['W'], I=t['I']))
    json.dump(dict(achsen='blender_welt_z_oben', teile=aus), open(pfad, 'w'))
    return sum(len(t['I']) // 3 for t in aus)


def lod1_teilweise(o, ziel):
    """LOD1 Teil für Teil: das Spielnetz besteht aus vielen losen Schalen (Rumpf, Glieder, Hufe, Konsolen, Flechten, Augen).
    Als Ganzes dezimiert, fiel der Körper zu wenigen Riesendreiecken zusammen (D576, Formprüfung); je Teil mit gleichem
    Verhältnis bleibt jede Schale in Form. Kleinteile unter 3,5 cm Ausdehnung (Augen, Flechtenschuppen) fallen weg — Hufe bleiben —
    auf LOD1-Abstand kleiner als ein Bildpunkt. Jedes andere Teil behält mindestens 8 Dreiecke; das Verhältnis wird
    nachgestellt, bis die Summe im Ziel liegt."""
    n = dreiecke(o)
    waehle([o]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
    teile = list(bpy.context.selected_objects); weg = 0
    for t in list(teile):
        lo_, hi_ = welt_punkte([t]).min(0), welt_punkte([t]).max(0)
        if float(np.linalg.norm(hi_ - lo_)) < 0.035 and len(teile) > 1: teile.remove(t); bpy.data.objects.remove(t, do_unlink=True); weg += 1
    groesse = {t.name: dreiecke(t) for t in teile}
    r = min(1.0, ziel / max(1, sum(groesse.values())))
    for _ in range(8):   # Verhältnis nachstellen: kleine Teile bremsen (Mindestmass), grosse müssen mehr abgeben
        if sum(max(8, k * r) for k in groesse.values()) <= ziel * 0.97: break
        r *= 0.9
    for t in teile:
        d = t.modifiers.new('Dezimieren', 'DECIMATE'); d.ratio = max(r, min(1.0, 8 / max(1, groesse[t.name]))); d.use_collapse_triangulate = True
        waehle([t]); bpy.ops.object.modifier_apply(modifier=d.name)
    haupt = max(teile, key=dreiecke)
    waehle(teile, haupt); bpy.ops.object.join()
    log('LOD1 je Teil', n, '→', dreiecke(haupt), 'Dreiecke, Verhältnis %.3f,' % r, weg, 'Kleinteile weg')
    return haupt


def modus_bau():
    os.makedirs(ORDNER, exist_ok=True); t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    b = BUDGET[TIER]; ziel0 = int(os.environ.get('TIER_SPIEL_DREIECKE', b['lod0'])); kante = int(os.environ.get('TIER_SPIEL_TEXTUR', b['textur']))
    hoch, T = hochnetz()
    arm, alt, pfad = lade_spielmodell()
    M, lagemass = aehnlich(T, arm, welt_punkte([alt]))
    for o in hoch: o.data.transform(M); o.data.update()
    V = None; knochen = {}
    if arm:
        V, alt_k, neu_k = gelenke(T, arm, M)
        knochen = {k: dict(alt=[round(float(c), 5) for c in alt_k[k]], neu=[round(float(c), 5) for c in neu_k[k]]) for k in alt_k}
        json.dump(dict(achsen='blender_welt_z_oben', knochen=knochen), open(os.path.join(ORDNER, '%s-knochen.json' % TIER), 'w'), indent=1)
    # Signalpunkte zählen ins Budget (20 Dreiecke je Punkt): der Körper bekommt, was übrig bleibt
    sig = 20 * len(T.get('signal_orte', []))
    lo = spielnetz(hoch, ziel0 - sig, '%s_zielbild' % TIER)
    uv_und_backen(lo, hoch, kante)
    # LOD1 aus dem Körper vor den Signalpunkten: zusammen dezimiert fielen die Kugeln und dünnen Konsolen zu großen Fehlflächen
    lo1 = lo.copy(); lo1.data = lo.data.copy(); bpy.context.scene.collection.objects.link(lo1); lo1.name = '%s_zielbild_lod1' % TIER
    lo1 = lod1_teilweise(lo1, b['lod1'] - sig); lo1.name = '%s_zielbild_lod1' % TIER
    n_signal = signalpunkte(lo, T, M); signalpunkte(lo1, T, M)
    for o in hoch: bpy.data.objects.remove(o, do_unlink=True)
    if arm: gewichte(lo, alt, V); gewichte(lo1, alt, V)
    n0 = schreibe_netz(lo, os.path.join(ORDNER, '%s-lod0.json' % TIER))
    n1 = schreibe_netz(lo1, os.path.join(ORDNER, '%s-lod1.json' % TIER))
    if not arm:   # ohne Skelett: Netz mit Karten als GLB zur Formprüfung (nicht im Spiel, bis es ein Skelett hat)
        bpy.data.objects.remove(alt, do_unlink=True)
        for o, s_ in ((lo, 'lod0'), (lo1, 'lod1')):
            waehle([o]); bpy.ops.export_scene.gltf(filepath=os.path.join(ORDNER, '%s-%s.glb' % (TIER, s_)), export_format='GLB', use_selection=True,
                                                  export_normals=True, export_texcoords=True, export_materials='EXPORT')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ORDNER, '%s-spiel.blend' % TIER))
    mass = dict(tier=TIER, quelle=os.path.relpath(pfad, REPO), skelett=bool(arm), lage=lagemass, textur=kante,
                lod0_dreiecke=n0, lod1_dreiecke=n1, befall=BEFALL, signalpunkte=n_signal, feinheit=os.environ.get('TIER_FEIN', 'tierframe'), sekunden=round(time.time() - t0))
    json.dump(mass, open(os.path.join(ORDNER, '%s-mass.json' % TIER), 'w'), indent=1, ensure_ascii=False)
    log('fertig', json.dumps(mass, ensure_ascii=False))


# ───────────────────────────── Formprüfung (Cycles CPU, kein Zielbild) ─────────────────────────────
def kamera_auf(objekte, breite, hoehe, seite=True, rahmen=None):
    pts = welt_punkte(objekte); lo_, hi_ = (pts.min(0), pts.max(0)) if rahmen is None else rahmen
    mitte = Vector((lo_ + hi_) / 2); gr = float(max(hi_ - lo_))
    sc = bpy.context.scene; cam = bpy.data.objects.new('Kamera', bpy.data.cameras.new('Kamera')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = gr * 1.1 * max(1.0, breite / hoehe)
    richtung = Vector((-1.0, 0.35, 0.18)).normalized() if seite else Vector((0, 1, 0.1)).normalized()
    cam.location = mitte + richtung * gr * 3; cam.rotation_euler = (mitte - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.resolution_x, sc.render.resolution_y = breite, hoehe
    return cam


def pruefbuehne():
    """Formprüfung ohne GPU (kein EGL in der Cloud): Cycles auf der CPU, 16 Proben, graue Welt und eine Sonne von links
    vorn — Licht zum Lesen der Form, kein Zielbild."""
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 16
    sc.cycles.use_denoising = False; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('TIER_SPIEL_FAEDEN', '2'))
    sc.view_settings.view_transform = 'Standard'
    w = sc.world or bpy.data.worlds.new('Welt'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.35, 0.36, 0.38, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
    if not bpy.data.objects.get('Sonne'):
        so = bpy.data.objects.new('Sonne', bpy.data.lights.new('Sonne', 'SUN')); sc.collection.objects.link(so)
        so.data.energy = 3.0; so.rotation_euler = (math.radians(50), 0, math.radians(-120))


def render(pfad):
    bpy.context.scene.render.filepath = pfad; bpy.context.scene.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)


def modus_pruef():
    """vorher (altes Kampfmodell, Vertexfarbe) │ nachher (LOD0) │ LOD1, gleiche Kamera (Rahmen aus dem alten Modell);
    dazu `Walk` in acht Bildern am neuen Modell. Form und Grösse, keine Look-Abnahme."""
    b = BUDGET[TIER]; aus = os.environ.get('TIER_SPIEL_BILDER', ORDNER); os.makedirs(aus, exist_ok=True)
    k = b['kampf']
    dateien = [('vorher', os.path.join(REPO, 'public/creatures', k or b['welt']), False)]
    if not k: dateien += [('nachher', os.path.join(ORDNER, '%s-lod0.glb' % TIER), True), ('lod1', os.path.join(ORDNER, '%s-lod1.glb' % TIER), True)]
    if k: dateien += [('nachher', os.path.join(REPO, 'public/creatures', k.replace('.glb', '-zb.glb')), True),
                      ('lod1', os.path.join(REPO, 'public/creatures', k.replace('.glb', '-zb.glb')), True)]
    rahmen = None
    for _, datei, _t in dateien:   # gemeinsamer Rahmen aus allen Dateien: gleiche Kamera für vorher und nachher
        if not os.path.exists(datei): continue
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=datei)
        arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
        if arm and arm.animation_data:
            arm.animation_data.action = None
            for pb in arm.pose.bones: pb.matrix_basis = Matrix()
        bpy.context.view_layer.update()
        pts = welt_punkte([o for o in bpy.data.objects if o.type == 'MESH' and (any(m.type == 'ARMATURE' for m in o.modifiers) or not arm)])
        r = (pts.min(0) - 0.1, pts.max(0) + 0.1); rahmen = r if rahmen is None else (np.minimum(rahmen[0], r[0]), np.maximum(rahmen[1], r[1]))
    for art, datei, textur in dateien:
        if not os.path.exists(datei): log('fehlt', datei); continue
        bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=datei)
        arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
        if arm and arm.animation_data:
            arm.animation_data.action = None
            for pb in arm.pose.bones: pb.matrix_basis = Matrix()
        netze = [o for o in bpy.data.objects if o.type == 'MESH' and (any(m.type == 'ARMATURE' for m in o.modifiers) or not arm)
                 and (o.name.endswith('_LOD1') == (art == 'lod1') or art == 'vorher' or not k)]
        for o in bpy.data.objects:
            if o.type == 'MESH' and o not in netze: o.hide_render = True
        pruefbuehne(); bpy.context.view_layer.update()
        for seite in (True, False):
            kamera_auf(netze, 900, 640, seite, rahmen); render(os.path.join(aus, '%s-%s-%s.png' % (TIER, art, 'schraeg' if seite else 'vorn')))
        if art == 'nachher' and arm:
            walk = next((a for a in bpy.data.actions if a.name.split('|')[-1].startswith('Walk')), None)
            if walk:
                arm.animation_data.action = walk
                if getattr(walk, 'slots', None): arm.animation_data.action_slot = walk.slots[0]
                f0, f1 = walk.frame_range; kamera_auf(netze, 600, 420, True, rahmen)
                for i in range(8):
                    bpy.context.scene.frame_set(int(round(f0 + (f1 - f0) * i / 8))); render(os.path.join(aus, '%s-gang-%d.png' % (TIER, i)))


if __name__ == '__main__':
    {'bau': modus_bau, 'pruef': modus_pruef}[MODUS]()
