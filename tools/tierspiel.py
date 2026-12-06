"""D576/D591: Zielbild-Tier → Spielmodell. Der Körper aus `tools/tierframe.py` (feines Voxelnetz, Hartteile, Augen) wird auf
Spielbudget gebracht, bekommt Farbe, Normale und Rauheit aus dem feinen Netz gebacken und wird an das vorhandene
Kampfskelett gebunden. Knochennamen, Hierarchie, Drehungen der Knochen und alle Clips bleiben; nur die **Lage der Gelenke**
folgt dem neuen Körper (Steinbock-Sprunggelenk auf 0,23 m statt Hirsch-Sprunggelenk auf 0,43 m — D398: die Anatomie stimmt,
nicht das Skelett der Vorlage). `tools/tierspiel_pack.ts` setzt Netz, Gelenke und Karten in die bestehende Kampfdatei ein.

    B=/opt/blender/blender-5.3.0-linux-x64/blender
    $B --background --factory-startup --python tools/tierspiel.py -- bau <tier> <ordner>
    npx tsx tools/tierspiel_pack.ts <tier> <ordner>     → public/creatures/kampf/<tier>-zb.glb (LOD0, LOD1 als `<Knoten>_LOD1`)
    $B --background --factory-startup --python tools/tierspiel.py -- pruef <tier> <ordner>   (Formprüfung, Cycles CPU)

<tier>: grathorn | spuerfuchs | wurzelkeiler. Der Wurzelkeiler bekommt seit D591 das **Wolfsskelett** (A-64 (1), Empfehlung:
Vierbeiner-Laufzeit D458 greift sofort; Clips des Wolfs, bis eigene da sind) — die Lage kommt aus seinem Weltmodell.

Ablauf von `bau`:
1. Hochnetz: `tierframe.tier(<tier>, rein)` ohne Fell und Szene, **Läufe gerade und symmetrisch** (Ruhelage des Skeletts,
   `TIER_POSE=0`, kein Versatz rechts). D591 (Flo: „Extremitäten wie aufgeklebt“): **Übergänge** — Achsel, Leiste und
   Halsansatz werden gefüllt (nur hohle Stellen wandern nach aussen, wie Haut und Unterhautfett über der Falte), dazu
   breite **Masse** über Schulter, Keule und Halsansatz (`masse`). Farbe je Körperpunkt aus den Fellwerten (Ansatz 40 %,
   Spitze 60 %), Rauheit aus Fell, Haut und Nässe. **Fellvolumen:** die Haut wandert um die Felllänge nach aussen; das
   Feld wird über ~8 % der Widerristhöhe geglättet (D576: 30 Schritte ≈ 1 cm — am Ansatz der Läufe stand eine Stufe).
2. Lage: Drehung zum Kopfknochen, **ein** Massstab aus dem Abstand Vorder- zu Hinterhuf (der Körper wird nicht verzerrt),
   Mitte der Hufe auf die Mitte der Sohlen des Skeletts, Boden auf Boden. Ohne eigenes Kampfmodell (Keiler): Hülle des
   Weltmodells.
3. Gelenke: Paare Knochen ↔ Punkt des Zielbilds (`LANDMARKEN`). Verformung = affine Ausgleichung + Gauss-RBF auf den Resten.
4. Spielnetz: **Budget verschoben** (D591) — der durchgehende Körper bekommt `koerper` (Anteil) des Budgets, symmetrisch
   dezimiert; Hartteile und Befallschalen teilen sich den Rest je Teil (D576: der Körper hatte nur ~37 % der Ecken, die
   Konsolen mehr als er — darum war er eckig). Smart-UV, Backen (Cycles CPU): Grundfarbe, Normale, Rauheit.
5. Gewichte: das alte Spielnetz mit derselben Verformung auf die neuen Gelenke gelegt, Datenübertragung, dann **weich
   verblendet** an Schulter, Ellbogen, Hüfte, Knie und Hals (Laplace auf den Gewichten); lose Teile (Hufe, Konsolen,
   Signalpunkte) nehmen die Gewichte des nächsten Hautpunkts — sie reiten auf der Haut. Höchstens vier je Ecke, normiert.
6. Atmung (D591): Verschiebung je Ecke für einen Formschlüssel `atmen` (Brustkorb und Flanke, Rücken fest; 1 = 1 cm).
7. Fellkarten (D591): Haarkarten an Rücken, Hals und Schwanz, wo das Fell am längsten ist (`fell`), mit Gewichten und
   Atmung des Hautpunkts darunter; Haaratlas als Alpha-Karte (`<tier>_haar.png`), Farbe je Karte.
8. LOD1: das Spielnetz weiter dezimiert, gleiche Karten, gleiche Gewichte, ohne Fellkarten. Netze als `<tier>-lod{0,1}.json`.

Umgebung: `TIER_FEIN`, `TIER_SPIEL_TEXTUR`, `TIER_SPIEL_DREIECKE` (LOD0), `TIER_SPIEL_FAEDEN` (2), `TIER_SPIEL_MASSE` (1),
`TIER_SPIEL_KARTEN` (Zahl der Fellkarten). Lizenz: Körper eigene Arbeit (CC0), Skelett und Clips Quaternius Animated
Animal Pack (CC0).
"""
import sys, os, math, json, time

import bpy, bmesh
import numpy as np
from mathutils import Vector, Matrix

HIER = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HIER)
ARGS = sys.argv[sys.argv.index('--') + 1:]
MODUS, TIER, ORDNER = ARGS[0], ARGS[1], os.path.abspath(ARGS[2])
os.environ.setdefault('TIER_OHNE', 'fell,szene')
os.environ.setdefault('TIER_POSE', '0')

# Budget je Tier (Begründung in docs/_INDEX.md D576/D591): Dreiecke LOD0 / LOD1, Kantenlänge der Karten. D591: Gesamtzahl
# unverändert, aber verschoben — `koerper` = Anteil des durchgehenden Körpers am LOD0 nach Abzug von Signalpunkten und
# Fellkarten (D576 gemessen: Fuchs 37 % der Ecken im Körper, der Rest in 46 losen Schalen), `karten` = Fellkarten (4 Dreiecke: Vorder- und Rückseite).
# LOD1 ist ein Ziel, keine Grenze (lose Befallschalen behalten je Teil eine Mindestform).
BUDGET = {
    'grathorn': dict(lod0=9000, lod1=2200, textur=1024, kampf='kampf/grathorn.glb', koerper=0.72, karten=200, verblenden=1.6),
    'spuerfuchs': dict(lod0=7000, lod1=1800, textur=1024, kampf='kampf/spuerfuchs.glb', koerper=0.74, karten=300),
    # Keiler: Borsten stehen steif und licht — als Volumen halb, sonst wird der Leib zum Ballon (Formprüfung D576).
    # D591: Skelett und Clips vom Wolf (A-64 (1)), Lage und Grösse aus dem Weltmodell; Fellkarten = Borstenkamm und Quaste.
    'wurzelkeiler': dict(lod0=8000, lod1=2000, textur=1024, kampf=None, skelett='kampf/k7-wolf.glb', welt='wurzelkeiler.glb',
                         fellvolumen=0.5, koerper=0.66, karten=240),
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
    # D591: Wolfsskelett im Keiler. Vorn wie beim Fuchs (`FrontLowerLeg` = Ellbogen, 0,36 m), hinten Knie und Sprunggelenk
    # (0,245 m); der Kopf hat keinen eigenen Teil (Rumpf läuft in den Kopf) — Genick am Rumpfpunkt hinter dem Ohr.
    'wurzelkeiler': {
        'FrontUpperLeg.{s}': ('v{s}', 0, 0.0), 'FrontLowerLeg.{s}': ('v{s}', 1, 0.0), 'FF.{s}': ('v{s}', -1, 0.0),
        'BackLeg.{s}': ('h{s}', 0, 0.0), 'BackUpperLeg.{s}': ('h{s}', 1, 0.0), 'BackLowerLeg.{s}': ('h{s}', 3, 0.0), 'FFB.{s}': ('h{s}', -1, 0.0),
        'Neck1': ('rumpf', 5, 0.0), 'Head': ('rumpf', 6, 0.0), 'Tail2': ('schwanz', 0, 0.0), 'Tail8': ('schwanz', -1, 0.0),
        'Ear1.{s}': ('ohr{s}', 0, 0.0), 'Ear4.{s}': ('ohr{s}', -1, 0.0),
    },
}
# D591: Knochen des Rumpfs (Atmung, Verblendung) — ohne die Läufe, deren Namen auch mit `Back` beginnen.
RUMPF = ('Body', 'Back', 'Torso', 'Torso2', 'Torso3')
# Gelenke, an denen die Gewichte weich verblendet werden (D591), mit Halbmesser in Anteilen der Skeletthöhe.
VERBLENDEN = {'FrontUpperLeg.{s}': 0.20, 'FrontLowerLeg.{s}': 0.10, 'BackLeg.{s}': 0.22, 'BackUpperLeg.{s}': 0.12, 'Neck1': 0.20, 'Tail1': 0.08}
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


def kanten(me):
    E = np.zeros(len(me.edges) * 2, np.int64); me.edges.foreach_get('vertices', E); return E.reshape(-1, 2)


def nachbarmittel(E, n, f):
    """Mittel der Nachbarn je Ecke (bincount statt add.at: 10× schneller bei 10⁵ Ecken). `f` (n,) oder (n, k)."""
    grad = np.bincount(E.ravel(), minlength=n).astype(float) + 1e-12
    if f.ndim == 1: return (np.bincount(E[:, 0], f[E[:, 1]], n) + np.bincount(E[:, 1], f[E[:, 0]], n)) / grad
    return np.column_stack([(np.bincount(E[:, 0], f[E[:, 1], k], n) + np.bincount(E[:, 1], f[E[:, 0], k], n)) / grad for k in range(f.shape[1])])


def strecke_abstand(P, a, b):
    a = np.asarray(a, float); b = np.asarray(b, float); ab = b - a
    t = np.clip(((P - a) @ ab) / max(ab @ ab, 1e-12), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)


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
    # D593: Kommt der Körper aus dem Abstandsfeld (`T['sdf']`), ist er eine Haut ohne Naht und trägt die Fellmasse schon
    # (Versatz des Felds je Zone) — kein Füllen, kein zweites Fellvolumen.
    if not T.get('sdf'): uebergaenge(T, me)
    hub = W['laenge'] * deck * (0.55 + 0.45 * np.clip(W['heben'], 0, 1)) * float(os.environ.get('TIER_SPIEL_FELLVOLUMEN', 0.0 if T.get('sdf') else BUDGET[TIER].get('fellvolumen', 1.0)))
    E_ = kanten(me)
    # D591: Felllänge trägt Rauschen je Haar — als Fläche geglättet. D576 glättete 30 Schritte (≈ 1 cm); zwischen Rumpffell
    # (3–6 cm) und Laufhaar (< 1 cm) blieb am Ansatz der Läufe eine Stufe, die Läufe sahen angesetzt aus. Jetzt über einen
    # Halbmesser von 8 % der Widerristhöhe (Fuchs 3 cm, Steinbock 7,6 cm): Schritte ≈ 2·(r/Kante)².
    r_ = float(os.environ.get('TIER_SPIEL_FELLRADIUS', '0.08')) * T['widerrist']
    schritte = int(os.environ.get('TIER_SPIEL_FELLGLATT', min(1500, max(30, int(2 * (r_ / T['voxel']) ** 2)))))
    for _ in range(schritte): hub = 0.5 * hub + 0.5 * nachbarmittel(E_, len(hub), hub)
    P_ = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', P_); N_ = np.zeros_like(P_); me.vertices.foreach_get('normal', N_)
    me.vertices.foreach_set('co', (P_.reshape(-1, 3) + N_.reshape(-1, 3) * hub[:, None]).ravel()); me.update()
    T['fellhub'] = hub
    log('Fellvolumen: Mittel %.1f mm, grösste %.1f mm, %d Glättschritte' % (hub.mean() * 1000, hub.max() * 1000, schritte))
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


def teilpunkt(T, teil, i):
    """Punkt `i` des Teils (Zielbild-Koordinaten, vor der Lage). Seiten der Läufe: vl/vr/hl/hr, Ohren über das Vorzeichen."""
    return np.array(zielpunkt(T, (teil, i, 0.0), 'l'))


def uebergaenge(T, me):
    """D591 (Flo: „Extremitäten aufgeklebt“): Bei Vierbeinern liegen Oberarm und Oberschenkel **in** der Rumpfhaut — der
    freie Lauf beginnt erst am Ellbogen und am Knie; Achsel, Kniefalte und Halsansatz sind mit Haut, Unterhautfett und
    Muskeln (Brustmuskel, Kniefaltenfett, Armkopfmuskel) gefüllt. Zwei Schritte auf dem Hautnetz:

    1. **Füllen:** in den Zonen Schulter→Ellbogen, Hüfte→Knie und Halsansatz wandern nur *hohle* Punkte (Nachbarmittel liegt
       aussen) zum Nachbarmittel — die Falte zwischen Lauf und Rumpf schliesst sich wie unter einem gespannten Tuch,
       Wölbungen bleiben (eingeschränkter Laplace, Halbmesser ≈ 8 % der Widerristhöhe).
    2. **Masse:** breite, flache Wölbung über Schulterblatt/Trizeps, Keule (Kruppe, Hinterbacke) und Halsansatz entlang der
       Normalen (Gauss, Halbmesser 18 % der Widerristhöhe, Höhe 1,8 %) — Masse, die den Lauf in den Rumpf zieht, keine Beule.
    Stärke `TIER_SPIEL_MASSE` (0 = aus, Vergleich)."""
    staerke = float(os.environ.get('TIER_SPIEL_MASSE', '1'))
    if staerke <= 0: return
    n = len(me.vertices); P = np.zeros(n * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    N = np.zeros(n * 3); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3)
    E = kanten(me); W_ = T['widerrist']; namen = [e[0] for e in T['teile']]
    zonen = []   # Strecken (a, b, Halbmesser)
    for s_ in ('l', 'r'):
        zonen.append((teilpunkt(T, 'v' + s_, 0), teilpunkt(T, 'v' + s_, 1), 0.26 * W_))
        zonen.append((teilpunkt(T, 'h' + s_, 0), teilpunkt(T, 'h' + s_, 1), 0.28 * W_))
    hals = teilpunkt(T, 'hals', 0) if 'hals' in namen else None
    vorn = (teilpunkt(T, 'vl', 0) + teilpunkt(T, 'vr', 0)) / 2
    if hals is None: hals = vorn + np.array([0.12 * W_, 0, 0.18 * W_])
    zonen.append((vorn, hals, 0.22 * W_))
    maske = np.zeros(n)
    for a, b, r in zonen: maske = np.maximum(maske, np.exp(-(strecke_abstand(P, a, b) / r) ** 2))
    Q = P.copy(); kante = T['voxel']
    schritte = int(min(1200, 2 * (0.08 * W_ / kante) ** 2) * staerke)
    for _ in range(schritte):
        L = nachbarmittel(E, n, Q) - Q
        hohl = np.clip((L * N).sum(1) / (np.linalg.norm(L, axis=1) + 1e-12), 0, 1)
        Q += (0.5 * maske * hohl)[:, None] * L
    gefuellt = np.linalg.norm(Q - P, axis=1)
    # Masse: Schulterblatt/Trizeps (zwischen Schulter- und Ellbogenpunkt, seitlich), Keule, Halsansatz
    feld = np.zeros(n)
    for s_ in ('l', 'r'):
        for a, b, f in ((teilpunkt(T, 'v' + s_, 0), teilpunkt(T, 'v' + s_, 1), 1.0), (teilpunkt(T, 'h' + s_, 0), teilpunkt(T, 'h' + s_, 1), 1.2)):
            m = 0.65 * a + 0.35 * b
            feld += f * np.exp(-(np.linalg.norm(Q - m, axis=1) / (0.18 * W_)) ** 2)
    feld += 0.8 * np.exp(-(strecke_abstand(Q, vorn + np.array([0, 0, 0.1 * W_]), hals) / (0.16 * W_)) ** 2)
    for _ in range(int(20 * T.get('k2', 1))): feld = 0.5 * feld + 0.5 * nachbarmittel(E, n, feld)
    feld = np.minimum(feld, 1.0) * 0.018 * W_ * staerke
    Q += N * feld[:, None]
    me.vertices.foreach_set('co', Q.ravel()); me.update()
    log('Übergänge: %d Füllschritte, gefüllt bis %.1f mm (Mittel in der Zone %.1f mm), Masse bis %.1f mm'
        % (schritte, gefuellt.max() * 1000, gefuellt[maske > 0.5].mean() * 1000, feld.max() * 1000))


def zielpunkt(T, spez, s):
    teil, i, dz = spez; teil = teil.format(s=s.lower())
    kand = [e for e in T['teile'] if e[0] == teil.rstrip('lr') or e[0] == teil] if teil.startswith('ohr') else [e for e in T['teile'] if e[0] == teil]
    if teil.startswith('ohr'):
        kand = [e for e in T['teile'] if e[0] == 'ohr' and (e[1][0][1] > 0) == (teil == 'ohrl')]
    x, y, z = kand[0][1][i][:3]
    return np.array([x, y, z + dz])


# ───────────────────────────── 2. Kampfmodell, Lage, Gelenke ─────────────────────────────
def lade_spielmodell():
    """Kampfmodell (Skelett, Clips, altes Netz für die Gewichte). D591, Keiler: Skelett und Netz vom Wolf (`skelett`),
    die Lage aus seinem Weltmodell (Punkte als vierter Rückgabewert, sonst None)."""
    b = BUDGET[TIER]; pfad = os.path.join(REPO, 'public/creatures', b['kampf'] or b.get('skelett') or b['welt'])
    welt_pts = None
    if b.get('skelett') and b.get('welt'):
        vorher = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(REPO, 'public/creatures', b['welt']))
        neu = [o for o in bpy.data.objects if o not in vorher]; bpy.context.view_layer.update()
        welt_pts = welt_punkte([o for o in neu if o.type == 'MESH'])
        for o in neu: bpy.data.objects.remove(o, do_unlink=True)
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
    return arm, alt, pfad, welt_pts


def aehnlich(T, arm, alt_pts, welt_pts=None):
    """Zielbild → Spielwelt: Drehung (Kopf zum Kopfknochen), ein Massstab (Abstand der Hufe vorn–hinten), Verschiebung.
    Mit `welt_pts` (Keiler, D591) zählt die Hülle des Weltmodells, nicht das fremde Skelett."""
    if welt_pts is not None: arm, alt_pts = None, welt_pts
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
    """D591: Budget verschoben. Der durchgehende Körper (`_koerper`) bekommt `koerper` × Ziel und wird für sich
    dezimiert (Kollaps, symmetrisch zur Längsachse — beide Seiten gleich fein); Hartteile und Befallschalen teilen sich den
    Rest je Teil mit gemeinsamem Verhältnis, jedes behält mindestens 10 Dreiecke. Der Körper trägt die Ecken-Gruppe
    `KOERPER` (für Verblendung, Atmung und Fellkarten; vor dem Schreiben entfernt)."""
    anteil = float(os.environ.get('TIER_SPIEL_KOERPER', BUDGET[TIER].get('koerper', 0.7)))
    kopien = []
    for o in hoch:
        c = o.copy(); c.data = o.data.copy(); bpy.context.scene.collection.objects.link(c); kopien.append(c)
        for a_ in [a_.name for a_ in c.data.attributes if a_.name in ('spielfarbe', 'spielrau', 'farbe', 'nass', 'rille')]:
            c.data.attributes.remove(c.data.attributes[a_])
    koerper = next(c for c in kopien if c.name.startswith(next(o.name for o in hoch if o.name.endswith('_koerper'))))
    rest = [c for c in kopien if c is not koerper]
    # Flechte: tausende Schuppen in einem Objekt (Fuchs 20 000 Dreiecke) — jede lose Schale behielt beim Dezimieren ihre
    # Mindestform und frass das halbe Budget. Sie liegt flach auf Haut und Horn und kommt über das Backen als Farbe und
    # Normale aufs Spielnetz (das Hochnetz behält sie); im Spielnetz fällt sie weg.
    for c in [c for c in rest if c.name.startswith('Flechte')]:
        rest.remove(c); bpy.data.objects.remove(c, do_unlink=True)
    g = koerper.vertex_groups.new(name='KOERPER'); g.add(list(range(len(koerper.data.vertices))), 1.0, 'REPLACE')
    nk = dreiecke(koerper); zk = int(ziel * anteil)
    d = koerper.modifiers.new('Dezimieren', 'DECIMATE'); d.decimate_type = 'COLLAPSE'; d.ratio = min(1.0, zk / max(1, nk))
    d.use_collapse_triangulate = True; d.use_symmetry = True; d.symmetry_axis = 'X'
    waehle([koerper]); bpy.ops.object.modifier_apply(modifier=d.name)
    groesse = {c.name: dreiecke(c) for c in rest}; zr = max(1, ziel - dreiecke(koerper))
    r = min(1.0, zr / max(1, sum(groesse.values())))
    for _ in range(12):
        if sum(max(10, k * r) if k > 10 else k for k in groesse.values()) <= zr: break
        r *= 0.9
    for c in rest:
        # Konsolen sind an der Naht ihres Rings nicht verschweisst (80 Randkanten): der Kollaps blieb dort stehen (2158 → 242
        # statt 88 Dreiecke). Erst verschweissen, dann dezimieren.
        bm = bmesh.new(); bm.from_mesh(c.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(c.data); bm.free()
        d = c.modifiers.new('Dezimieren', 'DECIMATE'); d.ratio = max(r, min(1.0, 10 / max(1, groesse[c.name]))); d.use_collapse_triangulate = True
        waehle([c]); bpy.ops.object.modifier_apply(modifier=d.name)
    nr = sum(dreiecke(c) for c in rest)
    log('  grösste Teile:', ', '.join('%s %d→%d' % (c.name, groesse[c.name], dreiecke(c)) for c in sorted(rest, key=dreiecke, reverse=True)[:6]))
    waehle([koerper] + rest, koerper); bpy.ops.object.join(); lo = bpy.context.view_layer.objects.active; lo.name = name
    log(name, 'Körper', nk, '→', dreiecke(lo) - nr, '(%.0f %%),' % (100 * (dreiecke(lo) - nr) / max(1, dreiecke(lo))), len(rest), 'Teile →', nr, '(Verhältnis %.3f)' % r)
    lo.data.materials.clear()
    mi = np.zeros(len(lo.data.polygons), np.int32); lo.data.polygons.foreach_set('material_index', mi)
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
def gewichte(lo, alt, V, neu_k=None, naehte=False):
    """Altes Netz mit derselben Verformung auf die neuen Gelenke legen, dann die Gewichte übertragen. D591: danach weich
    verblenden (`verblende`) und lose Teile an die Haut hängen."""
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
    bpy.data.objects.remove(quelle, do_unlink=True)
    verblende(lo, neu_k or {})
    # D593: nur am Körper aus dem Abstandsfeld (durchgehende Haut); Grathorn und Keiler (Loft) bleiben wie D591
    if neu_k and naehte and os.environ.get('TIER_SPIEL_NAEHTE', '1') != '0': schwanz_gewichte(lo, neu_k); mittelnaht_gewichte(lo, neu_k)


def mittelnaht_gewichte(lo, neu_k):
    """D593: Der SDF-Körper ist eine durchgehende Haut — zwischen den Keulen (Damm, Schenkelinnenseite) und zwischen den
    Vorderläufen (Brustbein) läuft sie über die Mittellinie. Die Übertragung gab jedem Punkt dort den Lauf seiner Seite;
    im Gang schwingen die Läufe gegenläufig und die Dreiecke über der Mitte rissen (Riss-Messung D593: Dreiecke mit Ecken
    an BackUpperLeg.L und .R). Wie an der echten Haut, die dort am Becken und Brustbein hängt, werden die Gewichte zur
    Mitte hin mit ihrem Spiegelbild gemittelt: Anteil 1 auf der Mittellinie, 0 ab 40 % des halben Laufabstands."""
    def partner(n):
        for a, b in (('.L', '.R'), ('.R', '.L')):
            if n.endswith(a): return n[:-2] + b
        return n
    if 'BackUpperLeg.L' not in neu_k or 'BackUpperLeg.R' not in neu_k: return
    me = lo.data; n = len(me.vertices); P = np.zeros(n * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    namen, Wm = gewichtsmatrix(lo); idx = {k: i for i, k in enumerate(namen)}
    spiegel = [idx.get(partner(k), i) for i, k in enumerate(namen)]
    L, R = np.asarray(neu_k['BackUpperLeg.L']), np.asarray(neu_k['BackUpperLeg.R'])
    e = (L - R) / np.linalg.norm(L - R); c = (L + R) / 2; halb = np.linalg.norm(L - R) / 2
    if 'FrontUpperLeg.L' in neu_k: halb = min(halb, abs(np.dot(np.asarray(neu_k['FrontUpperLeg.L']) - np.asarray(neu_k['FrontUpperLeg.R']), e)) / 2)
    m = (1 - stufe(np.abs((P - c) @ e), 0.0, 0.4 * halb)) * koerpermaske(lo)
    Wm = Wm * (1 - m[:, None] / 2) + Wm[:, spiegel] * (m[:, None] / 2)
    schreibe_gewichte(lo, namen, Wm)
    log('Mittelnaht: %d Hautpunkte mit gespiegelten Gewichten gemittelt (Band %.1f cm)' % (int((m > 0.5).sum()), 40 * halb))


def schwanz_gewichte(lo, neu_k):
    """D593: Die Lunte hängt im Stand dicht hinter den Hinterläufen; das alte Netz hatte sie waagrecht. Beim Übertragen
    erbte die hängende Lunte darum die Gewichte des Hinterlaufs (Riss-Messung D593: ≈ 90 Dreiecke der Lunte rissen im
    Gang mit dem Oberschenkel). Hautpunkte, die näher an der Schwanzkette (Tail1 → Spitze) liegen als an Hüfte, Knie und
    Sprunggelenk, bekommen Gewichte nur der Schwanzglieder (Gauss um jedes Glied, 0,6 × Gliedlänge), über 2 % der Skeletthöhe
    eingeblendet; läuft nach `verblende`, damit dessen Laplace die Lunte nicht wieder an die Keule zieht. Die Lunte ist mit Fell
    gut doppelt so dick wie der Lauf, darum zählt ihr Abstand nur zu 60 %."""
    kette = [k for k in sorted((k for k in neu_k if k.startswith('Tail') and k[4:].isdigit()), key=lambda k: int(k[4:]))]
    if len(kette) < 3: return
    me = lo.data; n = len(me.vertices); P = np.zeros(n * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    haut = koerpermaske(lo); namen, Wm = gewichtsmatrix(lo)
    if not all(k in namen for k in kette[:-1]): return
    hoehe = max(v[2] for v in neu_k.values()) - min(v[2] for v in neu_k.values())
    K = [np.asarray(neu_k[k]) for k in kette]
    d_s = np.min([strecke_abstand(P, K[i], K[i + 1]) for i in range(len(K) - 1)], 0)
    bein = [(neu_k['BackLeg.%s' % s], neu_k['BackUpperLeg.%s' % s], neu_k['BackLowerLeg.%s' % s], neu_k['FFB.%s' % s]) for s in ('L', 'R') if 'BackLeg.%s' % s in neu_k]
    d_b = np.min([strecke_abstand(P, a, b) for q in bein for a, b in zip(q[:-1], q[1:])], 0)
    m = stufe(d_b - 0.6 * d_s, 0.0, 0.02 * hoehe)   # die Lunte ist mit Fell gut doppelt so dick wie der Lauf * haut * (np.linalg.norm(P - K[0], axis=1) > 0.03 * hoehe)
    Wt = np.zeros_like(Wm)
    for i in range(len(K) - 1):
        lg = np.linalg.norm(K[i + 1] - K[i]); Wt[:, namen.index(kette[i])] = np.exp(-(strecke_abstand(P, K[i], K[i + 1]) / (0.6 * lg)) ** 2)
    Wt /= Wt.sum(1)[:, None] + 1e-12
    Wm = Wm * (1 - m[:, None]) + Wt * m[:, None]
    schreibe_gewichte(lo, namen, Wm)
    log('Schwanzgewichte: %d Hautpunkte der Lunte an die Schwanzglieder (%s … %s)' % (int((m > 0.5).sum()), kette[0], kette[-2]))


def gewichtsmatrix(o):
    namen = [g.name for g in o.vertex_groups if g.name != 'KOERPER']; idx = {n: i for i, n in enumerate(namen)}
    Wm = np.zeros((len(o.data.vertices), len(namen)))
    gi = {g.index: g.name for g in o.vertex_groups}
    for v in o.data.vertices:
        for g in v.groups:
            n = gi[g.group]
            if n in idx: Wm[v.index, idx[n]] = g.weight
    return namen, Wm


def koerpermaske(o):
    g = o.vertex_groups.get('KOERPER')
    if g is None: return np.ones(len(o.data.vertices), bool)
    m = np.zeros(len(o.data.vertices), bool)
    for v in o.data.vertices:
        for gg in v.groups:
            if gg.group == g.index and gg.weight > 0.5: m[v.index] = True
    return m


def schreibe_gewichte(o, namen, Wm, je=4):
    """Höchstens `je` Gewichte je Ecke, normiert; ersetzt alle Knochengruppen (die Gruppe KOERPER bleibt)."""
    for g in [g for g in o.vertex_groups if g.name != 'KOERPER']: o.vertex_groups.remove(g)
    gruppen = [o.vertex_groups.new(name=n) for n in namen]
    ordnung = np.argsort(-Wm, axis=1)[:, :je]
    for i in range(len(Wm)):
        k = ordnung[i]; w = Wm[i, k]; w = np.where(w > 1e-3, w, 0); s_ = w.sum()
        if s_ <= 0: continue
        for kk, ww in zip(k, w / s_):
            if ww > 0: gruppen[kk].add([i], float(ww), 'REPLACE')


def hautbaum(P, haut):
    from mathutils.kdtree import KDTree
    hi = np.where(haut)[0]; kd = KDTree(len(hi))
    for j, i in enumerate(hi): kd.insert(P[i], j)
    kd.balance()
    return kd, hi


def verblende(lo, neu_k):
    """D591: „Gewichte am Übergang weich verblendet, keine harte Knochen-Zuordnung.“ Laplace auf den Gewichten nur über
    Kanten der Haut: in den Zonen um Schulter, Ellbogen, Hüfte, Knie, Halsansatz und Schwanzwurzel 16 Schritte (Halbmesser
    `VERBLENDEN`, Anteil der Skeletthöhe), sonst 2. Lose Teile (Hufe, Hörner, Konsolen, Augen, Signalpunkte) übernehmen die
    Gewichte des nächsten Hautpunkts: sie bewegen sich mit der Haut, auf der sie sitzen (vorher: Gewichte des alten Netzes an
    ihrer Stelle — eine Konsole auf der Schulter folgte halb dem Oberarm, halb dem Rumpf)."""
    me = lo.data; n = len(me.vertices)
    P = np.zeros(n * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    haut = koerpermaske(lo); namen, Wm = gewichtsmatrix(lo)
    E = kanten(me); E = E[haut[E[:, 0]] & haut[E[:, 1]]]
    zone = np.zeros(n)
    if neu_k:
        hoehe = max(v[2] for v in neu_k.values()) - min(v[2] for v in neu_k.values())
        for name, r in {**VERBLENDEN, **BUDGET[TIER].get('verblenden_je', {}), **json.loads(os.environ.get('TIER_SPIEL_VERBLENDEN_JE', '{}'))}.items():
            for s_ in (('L', 'R') if '{s}' in name else ('',)):
                k = neu_k.get(name.format(s=s_))
                # Halbmesser je Tier (`BUDGET[...]['verblenden']`): Der Grathorn schwingt die langen Läufe im Galopp weit —
                # bei vollem Halbmesser zog die Brusthaut mit dem Oberarm (Riss-Anteil Galopp 6,5 %, `tierspiel.test.ts`).
                if k is not None: zone = np.maximum(zone, np.exp(-(np.linalg.norm(P - np.asarray(k), axis=1) / (r * hoehe * float(os.environ.get('TIER_SPIEL_VERBLENDEN', BUDGET[TIER].get('verblenden', 1.0))))) ** 2))
    vorher = Wm.max(1)[haut].mean()
    for i in range(16):
        f = 0.5 * (zone if i >= 2 else np.ones(n)) * haut
        Wm = Wm + f[:, None] * (nachbarmittel(E, n, Wm) - Wm)
    kd, hi = hautbaum(P, haut)
    lose = np.where(~haut)[0]
    for i in lose: Wm[i] = Wm[hi[kd.find(P[i])[1]]]
    schreibe_gewichte(lo, namen, Wm)
    nachher = gewichtsmatrix(lo)[1].max(1)[haut].mean()
    log('Gewichte verblendet: grösstes Gewicht je Hautpunkt im Mittel %.2f → %.2f, %d lose Ecken an der Haut' % (vorher, nachher, len(lose)))


def atem_feld(lo, neu_k):
    """D591: Formschlüssel `atmen` — Verschiebung je Ecke beim Einatmen, auf 1 cm grösste Verschiebung normiert (die
    Laufzeit setzt den Einfluss = Hub in m / 0,01). Beim Vierbeiner heben sich Brustkorb (Rippen nach aussen und vorn —
    Rippenbogen) und Flanke (das Zwerchfell schiebt die Eingeweide, die Bauchwand wölbt sich); die Rückenlinie liegt über
    der Wirbelsäule und bewegt sich kaum. Maske: Anteil der Rumpfknochen am Gewicht × Lage längs Hüfte→Schulter (Brustkorb
    vorn, Flanke hinten) × Normale (nicht nach oben). Lose Teile nehmen die Verschiebung des nächsten Hautpunkts."""
    me = lo.data; n = len(me.vertices)
    P = np.zeros(n * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    N = np.zeros(n * 3); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3)
    haut = koerpermaske(lo); namen, Wm = gewichtsmatrix(lo)
    rumpf = Wm[:, [i for i, k in enumerate(namen) if k in RUMPF]].sum(1)
    sch = (np.asarray(neu_k['FrontUpperLeg.L']) + np.asarray(neu_k['FrontUpperLeg.R'])) / 2
    hue = (np.asarray(neu_k['BackLeg.L']) + np.asarray(neu_k['BackLeg.R'])) / 2
    ach = sch - hue; t = ((P - hue) @ ach) / (ach @ ach)
    brust = np.exp(-((t - 0.72) / 0.22) ** 2); flanke = 0.8 * np.exp(-((t - 0.30) / 0.18) ** 2)
    unten = np.clip(1.0 - np.maximum(N[:, 2], 0) * 1.2, 0, 1)
    a = np.clip(rumpf, 0, 1) * np.maximum(brust, flanke) * unten * haut
    E = kanten(me); E = E[haut[E[:, 0]] & haut[E[:, 1]]]
    for _ in range(10): a = (0.5 * a + 0.5 * nachbarmittel(E, n, a)) * haut
    a = a / max(a.max(), 1e-9)
    D = N * (a * 0.01)[:, None]
    kd, hi = hautbaum(P, haut)
    for i in np.where(~haut)[0]: D[i] = D[hi[kd.find(P[i])[1]]]
    at = me.attributes.get('atmen') or me.attributes.new('atmen', 'FLOAT_VECTOR', 'POINT')
    at.data.foreach_set('vector', D.astype(np.float32).ravel())
    log('Atmung: %d von %d Ecken bewegt (> 2 mm bei Einfluss 1)' % (int((np.linalg.norm(D, axis=1) > 0.002).sum()), n))
    return D


def haaratlas(pfad, saat=591):
    """D591: Haaratlas für die Fellkarten — 4 Spalten, je Spalte 9–13 Strähnen von unten (Ansatz) nach oben (Spitze),
    leicht gebogen, verjüngt; Graustufe (Ansatz 0,55 → Spitze 1,0, die Farbe kommt je Karte aus der Ecke), Alpha deckend am
    Ansatz, zur Spitze aus. 256 × 512, eigene Arbeit (CC0)."""
    rng = np.random.default_rng(saat); B, H = 256, 512
    A = np.zeros((H, B)); L = np.zeros((H, B))
    yy, xx = np.mgrid[0:H, 0:B]
    for sp in range(4):
        x0 = sp * 64
        for _ in range(int(rng.integers(9, 14))):
            fx = x0 + rng.uniform(8, 56); lang = rng.uniform(0.6, 0.98) * H; bieg = rng.uniform(-14, 14); breite = rng.uniform(2.2, 4.0)
            for k in np.linspace(0, 1, 160):
                y = k * lang; x = fx + bieg * k * k; r = breite * (1 - 0.8 * k) + 0.4
                y0, y1 = int(max(0, y - r - 1)), int(min(H, y + r + 2)); xa, xb = int(max(x0, x - r - 1)), int(min(x0 + 64, x + r + 2))
                if y0 >= y1 or xa >= xb: continue
                d = np.hypot(yy[y0:y1, xa:xb] - y, xx[y0:y1, xa:xb] - x)
                al = np.clip(r - d + 0.5, 0, 1) * (1 - k ** 3)
                A[y0:y1, xa:xb] = np.maximum(A[y0:y1, xa:xb], al)
                L[y0:y1, xa:xb] = np.maximum(L[y0:y1, xa:xb], (0.55 + 0.45 * k) * (al > 0))
    img = bpy.data.images.new('haaratlas', B, H, alpha=True)
    # Grauwert überall als Verlauf, nicht nur unter der Strähne: sonst blutet beim Filtern Schwarz aus den leeren Pixeln
    # in den Rand jeder Strähne (Formprüfung: dunkle Stacheln)
    L = np.where(A > 0.02, L, (0.55 + 0.45 * yy / H))
    px = np.zeros((H, B, 4), np.float32); px[:, :, 0] = px[:, :, 1] = px[:, :, 2] = L; px[:, :, 3] = A
    img.pixels.foreach_set(px.ravel()); img.filepath_raw = pfad; img.file_format = 'PNG'; img.save()
    return img


def fellwurzeln(hoch, T, M, anzahl, saat=591):
    """D591: Wurzeln der Fellkarten auf dem Hochnetz — dort, wo das Fell am längsten ist (oberstes Fünftel der getragenen
    Felllänge: Rückenlinie, Halskrause/Mähne, Bart, Schwanz/Lunte, Borstenkamm). Wahrscheinlichkeit ∝ Länge^1,5.
    Rückgabe in Spielwelt-Koordinaten (das Hochnetz ist schon mit `M` verschoben): Ort, Normale, Strich (tangential), Länge
    (m, Spielmassstab), Aufstellen, Farbe (linear)."""
    ko = next(o for o in hoch if o.name.endswith('_koerper')); me = ko.data; W = T['W']; n = len(me.vertices)
    if len(W['laenge']) != n or anzahl <= 0: return None
    me.update()
    P = np.zeros(n * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    N = np.zeros(n * 3); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3)
    deck = np.clip(W['dichte'] * stufe(W['laenge'], 0.0005, 0.003), 0, 1); lg = W['laenge'] * deck
    schwelle = np.quantile(lg, 0.80); kand = np.where(lg >= max(schwelle, 1e-4))[0]
    if T.get('sdf'):
        # D593: Die Fellmasse trägt Halskrause und Brustlatz schon im Umriss (Feld). Karten nur noch als Saum, wo das Haar
        # vom Körper weg ins Licht steht: Rücken, Nacken, Flanke oben und Lunte — nicht an Brust und Kehle, wo sie im
        # Gegenlicht als schwarze Stacheln vor dem Körper standen (D591, Flo 06.12.2026).
        Mi = np.linalg.inv(np.array(M)); Pm = (np.column_stack([P, np.ones(n)]) @ Mi.T)[:, :3]
        Nm = N @ np.array(M.to_3x3().normalized())   # Normale ins Tiermodell (Drehung zurück)
        lunte = Pm[:, 0] < T['sdf']['skelett']['punkte']['sitzbein'][0] - 0.02
        oben = Nm[:, 2] > 0.20
        kand = kand[(oben | lunte)[kand]]
    if not len(kand): return None
    rng = np.random.default_rng(saat); p = lg[kand] ** 1.5; p /= p.sum()
    wahl = rng.choice(kand, size=min(anzahl, len(kand)), replace=False, p=p)
    R = np.array(M.to_3x3().normalized()); s_ = M.to_scale()[0]
    fl = W['fluss'][wahl] @ R.T; nn = N[wahl]
    fl = fl - (fl * nn).sum(1)[:, None] * nn; fl /= np.linalg.norm(fl, axis=1)[:, None] + 1e-9
    farbe = np.clip(0.4 * W['farbe'][wahl] + 0.6 * W['spitze'][wahl], 0, 1)
    return dict(P=P[wahl], N=nn, F=fl, L=lg[wahl] * s_, heben=np.clip(W['heben'][wahl], 0, 1), farbe=farbe, saum=bool(T.get('sdf')))


def fellkarten(lo, wurzeln, saat=591):
    """D591: Haarkarten (ein Viereck je Seite, einseitig gezeichnet, beide Seiten mit der Normale der Haut darunter —
    beidseitig gezeichnet kippt die Grafikkarte die Normale der Rückseite in den Körper, die Karte wird schwarz) an den Wurzeln. Die Wurzel liegt auf der Fellhülle (das Spielnetz trägt
    das Fellvolumen schon, 55–100 % der Länge): die Karte sitzt 35 % tief darin und ragt mit den Spitzen über den Umriss —
    der Saum, den die Hülle nicht zeigen kann. Länge 0,9 × Felllänge,
    Strich entlang `fluss`, um 8–28° aufgestellt nach `heben`, quer gedreht ±(15–40°) um die eigene Achse (von oben wie von
    der Seite sichtbar), Spitze sinkt (Schwere: 12 % der Länge). Gewichte und Atmung vom nächsten Hautpunkt des Spielnetzes —
    die Karte reitet auf der Haut. Material `tier_fell`, Farbe je Ecke (`kartenfarbe`)."""
    if wurzeln is None: return 0
    rng = np.random.default_rng(saat + 1)
    me0 = lo.data; n0 = len(me0.vertices)
    P0 = np.zeros(n0 * 3); me0.vertices.foreach_get('co', P0); P0 = P0.reshape(-1, 3)
    kd, hi = hautbaum(P0, koerpermaske(lo))
    namen, Wm = gewichtsmatrix(lo)
    at = me0.attributes.get('atmen'); D0 = np.zeros(n0 * 3, np.float32)
    if at: at.data.foreach_get('vector', D0)
    D0 = D0.reshape(-1, 3)
    V, F, UV, C, quelle, NK = [], [], [], [], [], []
    for k in range(len(wurzeln['P'])):
        p, nrm, f, lg, hb, col = (wurzeln[x][k] for x in ('P', 'N', 'F', 'L', 'heben', 'farbe'))
        Lc = 0.9 * float(lg); w = float(np.clip(0.6 * Lc, 0.012, 0.05))
        a = math.radians(8 + 20 * float(hb))
        if wurzeln.get('saum'):   # D593: Büschel statt Stift — kürzer, breiter, flach anliegend (3–13°), tiefer in der Fellmasse
            Lc = 0.75 * float(lg); w = float(np.clip(0.8 * Lc, 0.015, 0.05)); a = math.radians(3 + 10 * float(hb))
        d = math.cos(a) * f + math.sin(a) * nrm; d = d / np.linalg.norm(d)
        quer = np.cross(nrm, d); quer = quer / (np.linalg.norm(quer) + 1e-9)
        wink = math.radians(rng.uniform(15, 40)) * (1 if rng.random() < 0.5 else -1)
        quer = quer * math.cos(wink) + np.cross(d, quer) * math.sin(wink)
        tief = 0.50 if wurzeln.get('saum') else 0.35
        fuss = p - nrm * tief * Lc - d * 0.1 * Lc; spitze = p + d * Lc + np.array([0, 0, -0.12 * Lc])
        b = len(V)
        V += [fuss - quer * w / 2, fuss + quer * w / 2, spitze + quer * w * 0.35, spitze - quer * w * 0.35]
        F.append((b, b + 1, b + 2, b + 3)); F.append((b + 3, b + 2, b + 1, b))   # Vorder- und Rückseite, beide mit der Hautnormale
        sp = int(rng.integers(0, 4)); u0, u1 = sp / 4 + 0.01, (sp + 1) / 4 - 0.01
        UV += [(u0, 0.0), (u1, 0.0), (u1, 0.98), (u0, 0.98)]
        C += [tuple(col)] * 4; NK += [tuple(nrm)] * 4
        quelle += [hi[kd.find(p)[1]]] * 4
    me = bpy.data.meshes.new('fellkarten'); me.from_pydata([tuple(v) for v in V], [], F); me.update()
    uvname = lo.data.uv_layers.active.name if lo.data.uv_layers else 'UVMap'
    uvl = me.uv_layers.new(name=uvname)
    for poly in me.polygons:
        for li in poly.loop_indices: uvl.data[li].uv = UV[me.loops[li].vertex_index]
    # Normale der Haut darunter statt der Kartenebene: die Karte wird wie die Fellhülle beleuchtet (sonst schwarze Stacheln
    # im Streiflicht — Formprüfung D591)
    me.attributes.new('kartennormale', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', np.array(NK, np.float32).ravel())
    me.attributes.new('kartenfarbe', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', np.column_stack([np.array(C), np.ones(len(C))]).astype(np.float32).ravel())
    quelle = np.array(quelle)
    me.attributes.new('atmen', 'FLOAT_VECTOR', 'POINT').data.foreach_set('vector', D0[quelle].astype(np.float32).ravel())
    for pl in me.polygons: pl.use_smooth = True
    m = bpy.data.materials.get('tier_fell') or bpy.data.materials.new('tier_fell'); me.materials.append(m)
    o = bpy.data.objects.new('fellkarten', me); bpy.context.scene.collection.objects.link(o)
    gr = [o.vertex_groups.new(name=nm) for nm in namen]
    for i, q in enumerate(quelle):
        for kk in np.nonzero(Wm[q] > 1e-4)[0]: gr[kk].add([i], float(Wm[q, kk]), 'REPLACE')
    waehle([lo, o], lo); bpy.ops.object.join()
    log('Fellkarten:', len(F) // 2, '(%d Dreiecke), Länge %.1f–%.1f cm' % (2 * len(F), 0.9 * wurzeln['L'].min() * 100, 0.9 * wurzeln['L'].max() * 100))
    return len(F) // 2


def schreibe_netz(o, pfad):
    """Netz als JSON: je Material ein Teil mit Ecken (an UV-Nähten getrennt), Normalen, UV, vier Knochen und Gewichten;
    D591: dazu `A` (Formschlüssel `atmen`, m) und für Fellkarten `C` (Farbe je Ecke, linear)."""
    me = o.data; me.calc_loop_triangles()
    uv = me.uv_layers.active.data if me.uv_layers else None
    g_ = o.vertex_groups.get('KOERPER')
    if g_: o.vertex_groups.remove(g_)
    namen = [g.name for g in o.vertex_groups]
    n = len(me.vertices)
    A = np.zeros(n * 3, np.float32)
    if me.attributes.get('atmen'): me.attributes['atmen'].data.foreach_get('vector', A)
    A = A.reshape(-1, 3)
    C = np.ones(n * 4, np.float32)
    if me.attributes.get('kartenfarbe'): me.attributes['kartenfarbe'].data.foreach_get('color', C)
    C = C.reshape(-1, 4)
    NK = None
    if me.attributes.get('kartennormale'):
        NK = np.zeros(n * 3, np.float32); me.attributes['kartennormale'].data.foreach_get('vector', NK); NK = NK.reshape(-1, 3)
    VW = []
    for v in me.vertices:
        gs = sorted(((g.weight, namen[g.group]) for g in v.groups if g.weight > 1e-4), reverse=True)[:4]
        VW.append(gs)
    teile = {}
    for tri in me.loop_triangles:
        t = teile.setdefault(tri.material_index, dict(index={}, P=[], N=[], UV=[], J=[], W=[], I=[], A=[], C=[]))
        for li, vi in zip(tri.loops, tri.vertices):
            u = tuple(round(c, 5) for c in uv[li].uv) if uv else (0.0, 0.0)
            key = (vi, u)
            if key not in t['index']:
                t['index'][key] = len(t['P']); v = me.vertices[vi]
                nn_ = NK[vi] if (NK is not None and np.abs(NK[vi]).sum() > 0.5) else v.normal
                t['P'].append([round(c, 5) for c in v.co]); t['N'].append([round(float(c), 4) for c in nn_]); t['UV'].append([u[0], 1 - u[1]])
                gs = VW[vi]; t['J'].append([g[1] for g in gs]); t['W'].append([round(g[0], 4) for g in gs])
                t['A'].append([round(float(c), 5) for c in A[vi]]); t['C'].append([round(float(c), 4) for c in C[vi][:3]])
            t['I'].append(t['index'][key])
    aus = []
    for mi, t in sorted(teile.items()):
        name = me.materials[mi].name if mi < len(me.materials) else ''
        e = dict(material=name, P=t['P'], N=t['N'], UV=t['UV'], J=t['J'], W=t['W'], I=t['I'], A=t['A'])
        if name == 'tier_fell': e['C'] = t['C']
        aus.append(e)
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
    arm, alt, pfad, welt_pts = lade_spielmodell()
    M, lagemass = aehnlich(T, arm, welt_punkte([alt]), welt_pts)
    for o in hoch: o.data.transform(M); o.data.update()
    V = None; knochen = {}; neu_k = {}
    if arm:
        V, alt_k, neu_k = gelenke(T, arm, M)
        knochen = {k: dict(alt=[round(float(c), 5) for c in alt_k[k]], neu=[round(float(c), 5) for c in neu_k[k]]) for k in alt_k}
        json.dump(dict(achsen='blender_welt_z_oben', quelle=os.path.relpath(pfad, REPO), knochen=knochen),
                  open(os.path.join(ORDNER, '%s-knochen.json' % TIER), 'w'), indent=1)
    # Signalpunkte (20 Dreiecke je Punkt) und Fellkarten (2 je Karte) zählen ins Budget: der Rest teilt sich Körper und Teile
    sig = 20 * len(T.get('signal_orte', []))
    karten = int(os.environ.get('TIER_SPIEL_KARTEN', b.get('karten', 0)))
    wurzeln = fellwurzeln(hoch, T, M, karten)
    lo = spielnetz(hoch, ziel0 - sig - 4 * karten, '%s_zielbild' % TIER)
    uv_und_backen(lo, hoch, kante)
    # D593: Haaratlas aus Blender-Haarkurven (Büschel, `tools/haarkarten.py`) mit dem Feldkörper (`TIER_KOERPER=sdf`) oder
    # `TIER_SPIEL_HAAR=kurven`; sonst die gemalten Strähnen D591 — der Bau ohne Schalter gibt den D591-Fuchs wieder
    if os.environ.get('TIER_SPIEL_HAAR', 'kurven' if os.environ.get('TIER_KOERPER') == 'sdf' else 'alt') == 'kurven':
        sys.path.insert(0, HIER); import haarkarten
        haarkarten.atlas(os.path.join(ORDNER, '%s_haar.png' % TIER), **haarkarten.HAAR['fuchs'])
    else: haaratlas(os.path.join(ORDNER, '%s_haar.png' % TIER))
    # LOD1 aus dem Körper vor den Signalpunkten: zusammen dezimiert fielen die Kugeln und dünnen Konsolen zu großen Fehlflächen
    lo1 = lo.copy(); lo1.data = lo.data.copy(); bpy.context.scene.collection.objects.link(lo1); lo1.name = '%s_zielbild_lod1' % TIER
    lo1 = lod1_teilweise(lo1, b['lod1'] - sig); lo1.name = '%s_zielbild_lod1' % TIER
    n_signal = signalpunkte(lo, T, M); signalpunkte(lo1, T, M)
    for o in hoch: bpy.data.objects.remove(o, do_unlink=True)
    n_karten = 0
    if arm:
        gewichte(lo, alt, V, neu_k, bool(T.get("sdf"))); gewichte(lo1, alt, V, neu_k, bool(T.get("sdf")))
        atem_feld(lo, neu_k); atem_feld(lo1, neu_k)
        n_karten = fellkarten(lo, wurzeln)
    n0 = schreibe_netz(lo, os.path.join(ORDNER, '%s-lod0.json' % TIER))
    n1 = schreibe_netz(lo1, os.path.join(ORDNER, '%s-lod1.json' % TIER))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ORDNER, '%s-spiel.blend' % TIER))
    mass = dict(tier=TIER, quelle=os.path.relpath(pfad, REPO), skelett=bool(arm), lage=lagemass, textur=kante,
                lod0_dreiecke=n0, lod1_dreiecke=n1, befall=BEFALL, signalpunkte=n_signal, fellkarten=n_karten, feinheit=os.environ.get('TIER_FEIN', 'tierframe'), sekunden=round(time.time() - t0))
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
    # D591: `TIER_SPIEL_VORHER` = eine ältere `-zb.glb` (z. B. Stand D576) als „vorher“; sonst das alte Kampf-/Weltmodell.
    k = True
    zb = os.path.join(REPO, 'public/creatures/kampf/%s-zb.glb' % TIER)
    dateien = [('vorher', os.environ.get('TIER_SPIEL_VORHER') or os.path.join(REPO, 'public/creatures', b['kampf'] or b['welt']), False),
               ('nachher', zb, True), ('lod1', zb, True)]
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
                 and (o.name.endswith('_LOD1') == (art == 'lod1'))]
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
            # D591: Galopp nah an Schulter und Hüfte — Rahmen um den Rumpf (ohne Kopf und Lauf-Enden), acht Bilder
            gal = next((a for a in bpy.data.actions if a.name.split('|')[-1].startswith('Gallop')), None)
            if gal and os.environ.get('TIER_SPIEL_GALOPP', '1') == '1':
                arm.animation_data.action = gal
                if getattr(gal, 'slots', None): arm.animation_data.action_slot = gal.slots[0]
                lo_, hi_ = rahmen; mitte = (lo_ + hi_) / 2; gr = hi_ - lo_
                nah = (np.array([lo_[0], mitte[1] - 0.36 * gr[1], lo_[2] + 0.30 * gr[2]]), np.array([hi_[0], mitte[1] + 0.36 * gr[1], hi_[2] - 0.05 * gr[2]]))
                f0, f1 = gal.frame_range
                for i in range(8):
                    bpy.context.scene.frame_set(int(round(f0 + (f1 - f0) * i / 8)))
                    kamera_auf(netze, 600, 420, True, nah); render(os.path.join(aus, '%s-galopp-%d.png' % (TIER, i)))


if __name__ == '__main__':
    {'bau': modus_bau, 'pruef': modus_pruef}[MODUS]()
