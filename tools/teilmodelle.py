"""
BRACHLAND — Waffenteile als eigene Modelle (D596, A-72): ein Modell **je Teil** statt je Waffe, zur Laufzeit an Ankern
zusammengesetzt (`src/kampf/teilbau.ts`, `src/kampf/teilwaffe.ts`). Muster ist die Axt — vier Köpfe (Spaltkopf,
Bartaxt, Hammerkopf, Breitbeil) × zwei Stiele (Stiel, Langer Stiel) aus `content/waffenteile.json`, dazu die
Gestalten-Schicht (Wicklung Leder/Schnur/Kabel, Kerben, Hofzeichen, Schmiedmarke, Brand Ringe/Bänder/Spirale).

  blender --background --factory-startup --python tools/teilmodelle.py -- .cache/d596/teile-roh.glb [.cache/d596/karten]
  node tools/teilmodelle_pack.mjs .cache/d596/teile-roh.glb public/figuren/kampf/waffenteile.glb .cache/d596/karten 1024

Wiederverwendet aus `tools/waffenmodelle.py` (unverändert, die Abschnitte bis zum Hirschfänger und die Bauhelfer der
Axt werden hier ausgeführt): Querschnitte, `loft`/`stab`, Wicklung, Draht, Fasen, Massenabgleich `netz(ziel=…)`, Stoffe
aus `tools/waffenstoffe.py` (D596: `stahl_teil`, `kabel`, Holz mit Stempel, Aufkleber, Zugmesserfacetten).

**Rahmen je Teil** (Meter, three y = Blender z, die Waffenachse; Klinge/Kopf nach −):
  * Stiel: Ursprung = rechte Hand an der vorderen Griffstelle wie die Axt seit D429; Extras `anker_kopf_m` (Oberkante des
    Stiels mit Keil = Sitz des Kopfs), `griff_rechts` 0, `griff_links`, `ende_m`.
  * Kopf: Ursprung = Oberkante des Stiels mit Keilen (Auge ↔ Stielende). Extras `sitz_m` (wie weit der Kopf tiefer am
    Stiel sitzt; der Stiel wird dort bündig abgesägt), `oben_m` (höchster Punkt), `schwerpunkt_m`.
  * Gestalt: im Rahmen des Teils, an dem sie sitzt (`fuer`).

**Prüfungen (bricht ab):** Masse je Teil ±2 % gegen `waffenteile.json`, Kopfschwerpunkt ±1 cm gegen `schwerpunkt` (vor der
Schaftspitze, also z = −schwerpunkt im Kopfrahmen + Sitz), Reichweite: die sichtbare Spitze jedes Baus liegt um die
Δ-Spitze des Baukastens (`koerper().spitze`, §7) vor der Referenz (±5 mm); Referenzaxt Spaltkopf + Stiel gegen die Axt
aus `waffenmodelle.py` (im selben Lauf gebaut): Masse ±0,5 %, Schwerpunkt ±5 mm, Spitze, Ende ±1 mm, `griff_links` gleich.
Schwerpunkte hier **volumetrisch** (Tetraeder je Dreieck), nicht wie im D595-Protokoll aus der Mitte der Teilgrenzen.
"""
import bpy, bmesh, sys, os, math, json
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

HIER = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HIER)
_q = open(os.path.join(HIER, 'waffenmodelle.py'), encoding='utf8').read()
_a = _q.index('# ---------------------------------------------------------------- Hirschfänger')
_b = _q.index('# ---------------------------------------------------------------- D421: Klinge, Axt, Saufeder')
_c = _q.index("\nfor n, gu in (('Klinge', 1)")
exec(compile(_q[:_a] + '\n' * _q[_a:_b].count('\n') + _q[_b:_c], os.path.join(HIER, 'waffenmodelle.py'), 'exec'), globals())

DATEN = json.load(open(os.path.join(HIER, '..', 'content', 'waffenteile.json'), encoding='utf8'))
AXT = DATEN['familien']['axt']
def _teil(liste, i): return next(t for t in liste if t['id'] == i)
REF_KOPF, REF_STIEL = AXT['referenz']['kopf'], AXT['referenz']['schaft']
O_Z, E_Z = ALT['Axt']                         # Spitze (−0,35) und Ende (0,65) der Referenzaxt
G_LINKS = GRIFF_LINKS['Axt']
TOL_TEIL, TOL_SP, TOL_SPITZE = 0.02, 0.01, 0.005

# ---------------------------------------------------------------- volumetrischer Schwerpunkt
EXAKT = {}   # Modell → [(Teil, kg, z)]
_netz, _zusatz = netz, zusatz


def _sp_z(me):
    vol = cz = 0.0
    me.calc_loop_triangles()
    for t in me.loop_triangles:
        a, b, c = (me.vertices[i].co for i in t.vertices)
        v = a.dot(b.cross(c)) / 6.0
        vol += v; cz += v * (a.z + b.z + c.z) / 4.0
    return cz / vol if abs(vol) > 1e-12 else 0.0


def netz(modell, name, mat, bm, blech=None, stoff=None, hoch=None, masse=None, ziel=None, uv=1.0, wenden=True):
    o = _netz(modell, name, mat, bm, blech=blech, stoff=stoff, hoch=hoch, masse=masse, ziel=ziel, uv=uv, wenden=wenden)
    kg = TEILE[modell][-1][2]
    cz = (masse[1] + masse[2]) / 2 if masse else _sp_z(o.data)
    EXAKT.setdefault(modell, []).append((name, kg, cz))
    return o


def zusatz(modell, name, mat, kg, z):
    _zusatz(modell, name, mat, kg, z)
    EXAKT.setdefault(modell, []).append((name, kg, z))


def summe(m):
    kg = sum(t[1] for t in EXAKT[m])
    return kg, sum(t[1] * t[2] for t in EXAKT[m]) / kg


# ---------------------------------------------------------------- Referenz: die Axt aus waffenmodelle.py (D595)
axt('Axt', 1)
REF_MASSE, REF_SP = summe('Axt')
_ref = bpy.data.objects['Axt']
REF_LO = min((c.matrix_world @ Vector(b)).z for c in _ref.children for b in c.bound_box)
REF_HI = max((c.matrix_world @ Vector(b)).z for c in _ref.children for b in c.bound_box)
print(f'REFERENZ Axt (D595): {REF_MASSE:.4f} kg, Schwerpunkt {REF_SP:+.4f} m (volumetrisch), Achse {REF_LO:.4f}…{REF_HI:.4f}')

TEILMODELLE = []      # gebackene Teile (UV + Karte)
ABZIEHBILDER = []     # Gestalten ohne Karte (Brand, Kerben, Zeichen): eigene Farbe
EXTRAS = {}

# ---------------------------------------------------------------- Köpfe
# Stützstellen wie `AXTKOPF` (D595): (x, halbe Dicke, Oberkante, Unterkante, Exponent des Querschnitts) im Kopfrahmen
# (z = 0 Oberkante Stiel/Keil). Das Auge ist für alle Köpfe gleich (34 × 22 mm, Augenmass des Ersatzstiels 36 Zoll —
# die Schmiedin schmiedet die Augen auf den Stiel, den es gibt); seine Höhe trägt der Kopf.
#   Spaltkopf D596 (A-71 (5)): Wangen bauchiger (Querschnitt näher an der Ellipse, Exponent 2,0–2,2 statt 2,3–2,8),
#   Absatz hinter dem Augenwulst tiefer, Bart tiefer gezogen (Unterkante an der Schneide 9,85 statt 9,55 cm) — Masse
#   über die Dicke abgeglichen wie D595 (Ziel 1,6958 kg vor dem Augenabzug), Oberkante unverändert (Spitze bleibt).
KOEPFE = {
    'spaltkopf': dict(
        profil=[(0.036, 0.0116, 0.0085, 0.0555, 6.0), (0.0335, 0.0130, 0.0068, 0.0582, 6.0), (0.026, 0.0142, 0.0058, 0.0605, 5.0),
                (0.0, 0.0157, 0.0048, 0.0630, 4.0), (-0.022, 0.0153, 0.0050, 0.0638, 3.6), (-0.030, 0.0118, 0.0050, 0.0650, 2.6),
                (-0.050, 0.0122, 0.0040, 0.0700, 2.2), (-0.080, 0.0094, 0.0026, 0.0800, 2.1), (-0.105, 0.0064, 0.0014, 0.0905, 2.05),
                (-0.128, 0.0036, 0.0006, 0.0965, 2.0), (-0.150, 0.0010, 0.0000, 0.0985, 2.0), (-0.156, 0.00028, 0.0002, 0.0978, 2.0)],
        anschliff=9, auge=(0.062, 0.037), bauch=0.10, ziel_fest=1.6958, keil=(0.0145, 0.0075),
        stoff=dict(zone=('sichel', -0.156, 0.0495, 0.0488, 0.005), rost=0.45, stempel=(-0.052, 0.040), auge_x=-0.030)),
    # Bartaxt: dünnes Blatt aus einer Kreissägescheibe an ein neu geschmiedetes Auge feuergeschweisst (Naht bei x = −0,034);
    # Auge kurz (4,8 cm), schmaler Hals, Bart als hohle Kurve nach unten, Bart oben 3 cm über das Auge gezogen (Δ Spitze).
    # D599 (Flo: „spektakulärer“): Bart lang und geschwungen wie die Bartäxte Mittel- und Nordeuropas (Schneide 18 statt
    # 13,9 cm, Bartspitze 10 cm unter dem Auge, tiefe Kehle hinter dem Bart) — die Silhouette liest auf 10 m als Haken. Das
    # Sägeblatt gibt die Fläche her (Scheibe Ø 60–80 cm). Masse wie in den Daten (Dicke abgeglichen); den Schwerpunkt hält
    # das dünner ausgezogene Blatt in der Toleranz (Ausgabe `KOPF bartaxt`).
    'bartaxt': dict(
        profil=[(0.024, 0.0105, 0.0060, 0.0400, 5.0), (0.021, 0.0120, 0.0035, 0.0425, 5.0), (0.012, 0.0132, 0.0020, 0.0440, 4.0),
                (0.0, 0.0138, 0.0010, 0.0445, 3.5), (-0.017, 0.0132, 0.0010, 0.0442, 3.0), (-0.026, 0.0090, 0.0018, 0.0435, 2.6),
                (-0.040, 0.0060, -0.0005, 0.0455, 2.3), (-0.065, 0.0044, -0.0090, 0.0500, 2.2), (-0.095, 0.0034, -0.0190, 0.0680, 2.2),
                (-0.125, 0.0024, -0.0272, 0.1050, 2.1), (-0.150, 0.0008, -0.0305, 0.1500, 2.1), (-0.156, 0.00025, -0.0300, 0.1470, 2.1)],
        anschliff=9, auge=(0.0435, 0.0225), bauch=0.10, keil=(0.0145, 0.0075),
        stoff=dict(zone=('sichel', -0.156, 0.0598, 0.090, 0.005), rost=0.35, walz_x=-0.034, auge_x=-0.026)),
    # Hammerkopf: Fäustel aus dem Baumarktbestand, Bahnen neu überschmiedet; flach (3,6 cm in Stielrichtung), sitzt 2 cm
    # tiefer am Stiel (kürzeres Auge, Stiel bündig abgesägt) — so liegt die Spitze 2 cm näher an der Hand (Δ Spitze −0,02).
    'hammerkopf': dict(
        profil=[(0.056, 0.0215, 0.0040, 0.0325, 8.0), (0.053, 0.0262, 0.0008, 0.0357, 8.0), (0.040, 0.0270, 0.0003, 0.0362, 8.0),
                (0.0, 0.0282, 0.0, 0.0365, 7.0), (-0.040, 0.0270, 0.0003, 0.0362, 8.0), (-0.053, 0.0262, 0.0008, 0.0357, 8.0),
                (-0.056, 0.0215, 0.0040, 0.0325, 8.0)],
        anschliff=None, auge=(0.0360, 0.0185), bauch=9.0, sitz=0.020, keil=(0.0145, 0.0075),
        stoff=dict(zone=('x', 0.044, 0.054), rost=0.3, lack=0.9)),
    # Breitbeil: Zimmermannsbeil vom Hof, einseitig geschliffen (Spiegelseite +y eben), alter Stempel; Blatt 12 cm hoch,
    # 1 cm über dem Auge (Δ Spitze +0,01).
    'breitbeil': dict(
        profil=[(0.030, 0.0145, 0.0060, 0.0520, 6.0), (0.027, 0.0168, 0.0040, 0.0555, 6.0), (0.018, 0.0182, 0.0020, 0.0575, 5.0),
                (0.0, 0.0190, 0.0010, 0.0585, 4.0), (-0.020, 0.0184, 0.0010, 0.0590, 3.5), (-0.030, 0.0120, 0.0005, 0.0610, 2.8),
                (-0.050, 0.0095, -0.0020, 0.0660, 2.5), (-0.090, 0.0080, -0.0060, 0.0820, 2.4), (-0.130, 0.0066, -0.0090, 0.0980, 2.3),
                (-0.165, 0.0044, -0.0103, 0.1080, 2.2), (-0.188, 0.0012, -0.0105, 0.1120, 2.2), (-0.194, 0.0003, -0.0100, 0.1110, 2.2)],
        anschliff=9, auge=(0.0580, 0.0295), bauch=0.13, einseitig=True, keil=(0.0145, 0.0075),
        stoff=dict(zone=('sichel', -0.194, 0.051, 0.0605, 0.005), rost=0.4, stempel=(-0.060, 0.045), auge_x=-0.030)),
}


def _kopfringe(d, n_glatt, n_um):
    """Querschnitte des Kopfs (D595/D596) in beliebiger Auflösung: Spielnetz (3, 10) und Hochnetz (12, 40, D598)."""
    ringe, dys = [], []
    for x, dy, oben, unten, e in _glatt(d['profil'], n_glatt):
        zt = 0.0005 + oben; hh = (unten - oben) / 2; zm = zt + hh
        bauch = min(1.0, max(0.0, (-x - d['bauch']) / 0.05))
        w = min(1.0, max(0.0, (-x - 0.02) / 0.02)) if d.get('einseitig') else 0.0
        ringe.append([(x - 0.005 * bauch * (1 - ((qz - zm) / hh) ** 2), qy + w * (0.0176 - dy), qz) for qy, qz in profil_ellipse(max(dy, 0.0002), hh, n_um, dy=zm, e=e)])
        dys.append(dy)
    return ringe, dys


# D598: Hammerfacetten als Geometrie (Flo: „Formen weich geglättet“). Beim Überschmieden setzt die Schmiedin Schlag an
# Schlag mit einer leicht balligen Bahn (Radius ≈ 120 mm): jede Delle ist fast eben, 0,20–0,35 mm tief, um 2–4° geneigt;
# wo zwei Dellen aneinanderstossen, bleibt ein Grat. Fläche = tiefste aller Dellen (Minimum), nur nach innen, nur auf den
# Wangen (|Normale y| > 0,6) und nicht im Schliff (halbe Dicke < 3,5 mm). Abstand der Schläge ≈ 11 mm (Bahn eines
# 1-kg-Handhammers ≈ 30 mm, davon trifft beim Glätten etwa ein Drittel) — Überschlag nach Schmiedepraxis, benannt (D398).
# D599 (Flo: Facetten „unsichtbar“, A-75 (4)): 0,5–0,8 mm tief, flacher gewölbt (Radius 350 mm) und stärker geneigt
# (± 3,4°) — die Dellen werden fast ebene Flächen, an den Graten knickt die Normale um 3–7°: im Licht eine Lichtkante je
# Schlag. Reale Hammerdellen an handgeschmiedeten Köpfen 0,2–1 mm (Überschlag nach Fotos, benannt).
FACETTE = dict(abstand=0.012, tiefe=(0.00050, 0.00080), neigung=0.060, radius=0.35, staerke={'hammerkopf': 0.6})


def hammerfacetten(bm, d, kid):
    import random
    rnd = random.Random(598 + sum(map(ord, kid)))
    a = FACETTE['abstand']
    zellen = {}
    xs = [v.co.x for v in bm.verts]; zs = [v.co.z for v in bm.verts]
    for seite in (-1, 1):
        for i in range(int(min(xs) / a) - 2, int(max(xs) / a) + 3):
            for j in range(int(min(zs) / a) - 2, int(max(zs) / a) + 3):
                # D599: Reihen um eine halbe Zelle versetzt (Schlag neben Schlag, nicht im Raster — sonst lesen die Grate als Streifen)
                c = ((i + 0.5 * (j % 2) + 0.5 + rnd.uniform(-0.4, 0.4)) * a, (j + 0.5 + rnd.uniform(-0.4, 0.4)) * a)
                zellen.setdefault((seite, i, j), (c, rnd.uniform(*FACETTE['tiefe']), rnd.uniform(-1, 1) * FACETTE['neigung'], rnd.uniform(-1, 1) * FACETTE['neigung']))
    stark = FACETTE['staerke'].get(kid, 1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1, use_grid_fill=True)   # ≈ 0,7 × 1,2 mm Raster: Grate scharf
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.normal_update()
    dick = _interp([(x, dy) for x, dy, *_ in d['profil']][::-1]) if d['profil'][0][0] > d['profil'][-1][0] else _interp([(x, dy) for x, dy, *_ in d['profil']])
    n_verschoben = 0
    for v in bm.verts:
        ny = v.normal.y
        if abs(ny) < 0.6: continue
        w = min(1.0, (abs(ny) - 0.6) / 0.2) * min(1.0, max(0.0, (dick(v.co.x) - 0.0035) / 0.002)) * stark
        if w <= 0: continue
        seite = 1 if ny > 0 else -1
        i0, j0 = int(math.floor(v.co.x / a)), int(math.floor(v.co.z / a))
        tief = 0.0
        for di in (-1, 0, 1):
            for dj in (-1, 0, 1):
                z_ = zellen.get((seite, i0 + di, j0 + dj))
                if not z_: continue
                (cx, cz), t, gx, gz = z_
                px, pz = v.co.x - cx, v.co.z - cz
                h = -t + (px * px + pz * pz) / (2 * FACETTE['radius']) + gx * px + gz * pz
                tief = min(tief, h)
        if tief < 0:
            v.co.y += seite * tief * w      # nach innen (gegen die Normale der Wange)
            n_verschoben += 1
    print(f'FACETTEN {kid}: {n_verschoben} Punkte verschoben')


def kopf(kid, d):
    name = f'Teil_axt_kopf_{kid}'
    j = _teil(AXT['kopf'], kid)
    modell(name)
    # Keile (neu verkeilt: Hartholz längs im Sägeschnitt, quer ein Eisenkeil), Oberkante = 0
    netz(name, 'Keil', 'Esche', stab([(0.0004, profil_ellipse(d['keil'][0], 0.0019, 4, e=6)), (0.004, profil_ellipse(d['keil'][0] + 0.0005, 0.0022, 4, e=6))], fase=0.0004),
         stoff=holz(art='keil', stufe=3, stellen=(99.0,), mark=(0.0, 0.03)), uv=UV_BESCHLAG)
    netz(name, 'Eisenkeil', 'Steel', stab([(0.0, profil_ellipse(0.0016, d['keil'][1], 4, e=6)), (0.004, profil_ellipse(0.0019, d['keil'][1] + 0.0005, 4, e=6))], fase=0.0004),
         stoff=stahl(art='schmiede', rost=0.9), uv=UV_BESCHLAG)
    keile = sum(t[1] for t in EXAKT[name])
    h_auge, z_auge = d['auge']
    abzug = 0.034 * 0.022 * math.pi / 4 * h_auge * 7850
    ziel = d.get('ziel_fest') or (j['masse'] - keile + abzug)
    ringe, _ = _kopfringe(d, 3, 10)
    scharf = (3 * d['anschliff'],) if d['anschliff'] else ()
    spiel = loft(ringe, naht=(0, 10), scharf_ringe=scharf)
    # D598: eigenes Hochnetz — feiner (12 Schritte je Stützstelle, 40 Punkte je Halbschnitt, dazu 2 Teilungen) und mit
    # Hammerfacetten als Geometrie; in der Dicke wie das Spielnetz auf die Masse abgeglichen (`netz(ziel=…)` skaliert nur
    # das Spielnetz). Die Masse rechnet weiter das Spielnetz.
    s_ = ziel / (abs(spiel.calc_volume()) * DICHTE['Steel'] * 1000)
    hringe, hdy = _kopfringe(d, 12, 40)
    hoch = loft(hringe, naht=(0, 40), scharf_ringe=(12 * d['anschliff'],) if d['anschliff'] else ())
    for v in hoch.verts: v.co.y *= s_
    hammerfacetten(hoch, d, kid)
    netz(name, 'Kopf', 'Steel', spiel, hoch=hoch, ziel=ziel, uv=UV_KLINGE, stoff=('stahl_teil', d['stoff']))
    zusatz(name, 'Auge (Abzug)', 'Steel', -abzug, z_auge)
    kg, sp = summe(name)
    o = bpy.data.objects[name]
    oben_m = min((c.matrix_world @ Vector(b)).z for c in o.children for b in c.bound_box)
    sitz = d.get('sitz', 0.0)
    EXTRAS[name] = dict(familie='axt', art='kopf', teil=kid, masse_kg=round(kg, 4), schwerpunkt_m=round(sp, 4),
                        sitz_m=sitz, oben_m=round(oben_m, 4))
    TEILMODELLE.append(name)
    return name


# ---------------------------------------------------------------- Stiele
def _stielprofil(o_z):
    """Querschnitte des Ersatzstiels (D429/D595): (z, rx, ry, dx) — Oberteil an `o_z`, Unterteil am Ende `E_Z`."""
    return [(o_z + 0.0012, 0.0165, 0.0105, 0.0), (o_z + 0.006, 0.017, 0.011, 0.0), (o_z + 0.062, 0.0185, 0.0118, 0.0), (o_z + 0.085, 0.0225, 0.0152, 0.0),
            (o_z + 0.16, 0.021, 0.0146, -0.002), (o_z + 0.36, 0.0189, 0.013, -0.006), (E_Z - 0.30, 0.0203, 0.0144, -0.004), (E_Z - 0.10, 0.0205, 0.0146, 0.003),
            (E_Z - 0.045, 0.0225, 0.0158, -0.004), (E_Z - 0.018, 0.0250, 0.0173, -0.011), (E_Z, 0.0205, 0.0145, -0.015)]


STIELKERN = {}   # Stiel → (rx(z), ry(z), dx(z)) für Wicklungen und Abziehbilder
STIELOBJ = {}


def stiel(sid):
    j = _teil(AXT['schaft'], sid)
    name = f'Teil_axt_schaft_{sid}'
    modell(name)
    # Δ Spitze (Baukasten §7): der Stiel wächst vor der Hand um (L − L_ref) · vorHand; Hände und Ende bleiben.
    o_z = O_Z - (j['laenge'] - _teil(AXT['schaft'], REF_STIEL)['laenge']) * AXT['vorHand']
    zs = _stielprofil(o_z)
    if sid == 'mittel':
        f = ABGLEICH['Axt']['stiel_r']
        schn = [(z, profil_ellipse(rx * f, ry * f, 7, dx=dx, e=2.3)) for z, rx, ry, dx in _glatt(zs, 2)]
        o = netz(name, 'Stiel', 'Hickory', stab(schn, fase=0.002),
                 stoff=holz(art='hickory_geoelt', stufe=1, stellen=GRIFFE['axt'], mark=(0.006, 0.019), risse_z=(o_z + 0.08, o_z + 0.19),
                            aufkleber=(0.20, 0.27), stempel=0.53))   # D599: geölt, dunkler und gesättigter statt `hell=12` (blassrosa)
        # Draht unter dem Kopf wie D595 (Reparatur gegen Fehlschläge)
        z0, z1 = o_z + 0.100, o_z + 0.140
        rx, ry = 0.0218 * f, 0.0146 * f
        spiel = stab([(z, profil_ellipse(rx + 0.0012, ry + 0.0012, 8, e=2.3)) for z in (z0, z1)], fase=0.0008)
        zopf(z1, rx, 0.002, bm=spiel)
        hb = windungen(z0, z1, rx, ry, 0.002, 28, 6)
        zopf(z1, rx, 0.002, n_quer=6, bm=hb)
        netz(name, 'Draht', 'DarkSteel', spiel, hoch=hb, masse=(0.0439, z0, z1), stoff=draht(1), uv=UV_DRAHT)
    else:
        # Langer Stiel: selbst gemacht — Esche vom Försterhof, gespalten und mit dem Zugmesser gezogen (12 Facetten, harte
        # Grate), dazu ein Lederkragen gegen Fehlschläge, gehalten von einer Schlauchschelle aus dem Altbestand.
        kragen = (o_z + 0.075, o_z + 0.135)
        zus = 0.0
        # Kragen (Leder 1,6 mm) und Schelle (Edelstahlband 9 × 0,6 mm, Gehäuse 10 × 8 × 7 mm): Masse aus dem Volumen
        def facetten(f):
            return [(z, profil_ellipse(rx * f, ry * f, 6, dx=dx, e=2.0)) for z, rx, ry, dx in _glatt(zs, 2)]
        roh = stab(facetten(1.0), fase=0.002); m1 = abs(roh.calc_volume()) * DICHTE['Esche'] * 1000; roh.free()
        rk = _interp([(z, rx) for z, rx, ry, dx in zs]); rky = _interp([(z, ry) for z, rx, ry, dx in zs])
        z_k = sum(kragen) / 2
        led = 0.0016 * (kragen[1] - kragen[0]) * math.pi * (rk(z_k) + rky(z_k)) * DICHTE['Leder'] * 1000
        schelle = 0.009 * 0.0006 * math.pi * (rk(z_k) + rky(z_k) + 0.004) * 7900 + 0.010 * 0.008 * 0.007 * 0.45 * 7900
        f = math.sqrt((j['masse'] - led - schelle) / m1)
        o = netz(name, 'Stiel', 'Esche', stab(facetten(f), fase=0.002, scharf=tuple(range(12))),
                 stoff=holz(art='esche_geoelt', stufe=3, stellen=GRIFFE['axt'], mark=(0.004, 0.016), zug=1.0))   # D599: geölt statt `hell=10`
        rx_ = lambda z: rk(z) * f; ry_ = lambda z: rky(z) * f
        schn = [(z, profil_ellipse(rx_(z) + 0.0018, ry_(z) + 0.0018, 8, e=2.0)) for z in (kragen[0], kragen[0] + 0.01, kragen[1] - 0.01, kragen[1])]
        netz(name, 'Kragen', 'Leder', stab(schn, fase=0.0008), masse=(led, *kragen), stoff=leder(stufe=3), uv=UV_WICKLUNG)
        zs0 = z_k - 0.0045
        bm = stab([(z, profil_ellipse(rx_(z_k) + 0.0026, ry_(z_k) + 0.0026, 10, e=2.0)) for z in (zs0, zs0 + 0.009)], fase=0.0003)
        geh = kasten(-0.005, 0.005, ry_(z_k) + 0.002, ry_(z_k) + 0.009, zs0 - 0.0005, zs0 + 0.0095, fase=0.0008)
        me_g = bpy.data.meshes.new('tmp'); geh.to_mesh(me_g); bm.from_mesh(me_g); bpy.data.meshes.remove(me_g); geh.free()
        netz(name, 'Schelle', 'Blech', bm, masse=(schelle, zs0, zs0 + 0.009), stoff=('blech', dict(hitze=0.0)), uv=UV_BESCHLAG)
        print(f'STIEL lang: Querschnitt × {f:.3f} (Esche statt Hickory bei der Masse aus den Daten)')
    STIELOBJ[sid] = o
    kg, sp = summe(name)
    EXTRAS[name] = dict(familie='axt', art='schaft', teil=sid, masse_kg=round(kg, 4), schwerpunkt_m=round(sp, 4),
                        anker_kopf_m=round(o_z, 4), griff_rechts=0.0, griff_links=G_LINKS, ende_m=E_Z)
    TEILMODELLE.append(name)
    fk = ABGLEICH['Axt']['stiel_r'] if sid == 'mittel' else f
    STIELKERN[sid] = (_interp([(z, rx * fk) for z, rx, ry, dx in zs]), _interp([(z, ry * fk) for z, rx, ry, dx in zs]), _interp([(z, dx) for z, rx, ry, dx in zs]))
    return name


# ---------------------------------------------------------------- Gestalten
def _helix(z0, z1, kern, d, steig, phase=0.0, n_um=20, n_quer=6, bm=None, auf=0.0):
    rx, ry, dx = kern
    pkt = []
    i = 0
    while True:
        t = i / n_um
        z = z0 + d / 2 + steig * t + phase
        if z > z1 - d / 2: break
        a = 2 * math.pi * t
        pkt.append((dx(z) + (rx(z) + auf + d / 2) * math.cos(a), (ry(z) + auf + d / 2) * math.sin(a), z))
        i += 1
    return rohr(pkt, d / 2 * 0.97, n_quer, bm)


def _huelle(z0, z1, kern, auf, n=8, schritte=6):
    rx, ry, dx = kern
    return stab([(z0 + (z1 - z0) * i / schritte, profil_ellipse(rx(z0 + (z1 - z0) * i / schritte) + auf, ry(z0 + (z1 - z0) * i / schritte) + auf, n, dx=dx(z0 + (z1 - z0) * i / schritte), e=2.0))
                 for i in range(schritte + 1)], fase=0.0006)


def wicklungen(sid):
    """Griffwicklung an der linken Hand (Stielende, z 0,46…0,60): Leder, Schnur, Kabel. Rein optisch (`gestalten`), die
    Masse steht in den Extras und zählt nicht ins Kampfregelwerk (A-66 (3) unberührt)."""
    kern = STIELKERN[sid]; z0, z1 = 0.46, 0.60
    rx, ry, dx = kern
    for var in ('leder', 'schnur', 'kabel'):
        name = f'Gestalt_axt_wicklung_{var}_{sid}'
        modell(name)
        if var == 'leder':
            T = 0.0012
            bm = wicklung(z0, z1, lambda z: rx(z) + 0.0004, 0.018, T, 0.25, 9, rxy=ry(0.53) / rx(0.53))
            hb = wicklung(z0, z1, lambda z: rx(z) + 0.0004, 0.018, T, 0.25, fein=True, rxy=ry(0.53) / rx(0.53))
            for b_ in (bm, hb):
                for v in b_.verts: v.co.x += dx(v.co.z)
            kg = math.pi * (rx(0.53) + ry(0.53)) * (z1 - z0) * T / (1 - 0.25) * DICHTE['Leder'] * 1000   # Umfang × Länge × Stärke, überlappt
            netz(name, 'Leder', 'Leder', bm, hoch=hb, masse=(kg, z0, z1), stoff=leder(stufe=3), uv=UV_WICKLUNG, wenden=False)
            for a, b_ in ((z0, z0 + 0.010), (z1 - 0.010, z1)):
                netz(name, f'Bund{a:+.3f}', 'Leder', _huelle(a, b_, kern, 0.0042, 8, 2), hoch=_helix(a, b_, kern, 0.002, 0.002, auf=0.0024, n_um=24),
                     masse=(0.0, a, b_), stoff=schnur(1), uv=UV_DRAHT)
        elif var == 'schnur':   # gepichte Hanfschnur 2,2 mm, Windung an Windung
            kg = (z1 - z0) / 0.0022 * math.pi * (rx(0.53) + ry(0.53)) * math.pi * 0.0011 ** 2 * 1.1 * 1000
            netz(name, 'Schnur', 'Leder', _huelle(z0, z1, kern, 0.0018), hoch=_helix(z0, z1, kern, 0.0022, 0.0022, auf=0.0004, n_um=24),
                 masse=(kg, z0, z1), stoff=schnur(1), uv=UV_DRAHT)
        else:   # drei Adern einer alten Leitung (braun, schwarz, grau), nebeneinander gewickelt
            d = 0.0029
            hb = bmesh.new()
            for k in range(3):
                _helix(z0, z1, kern, d, 3 * d, phase=k * d, n_um=24, bm=hb, auf=0.0004)
            kg = (z1 - z0) / d * math.pi * (rx(0.53) + ry(0.53)) * (math.pi * (d / 2) ** 2 * 1.35 + math.pi * 0.0007 ** 2 * 7.6) * 1000
            netz(name, 'Kabel', 'Leder', _huelle(z0, z1, kern, 0.0026), hoch=hb, masse=(kg, z0, z1),
                 stoff=('kabel3', dict(z0=z0 + d / 2, steig=3 * d)), uv=UV_DRAHT)
        kg_, sp_ = summe(name)
        EXTRAS[name] = dict(familie='axt', art='gestalt', gestalt='wicklung', variante=var, fuer=sid, masse_kg=round(kg_, 4))
        TEILMODELLE.append(name)


def _bvh(objekt):
    dg = bpy.context.evaluated_depsgraph_get()
    return BVHTree.FromObject(objekt, dg)


def _abziehbild(name, streifen, farbe, extras):
    """Streifen (Liste von Punktreihen auf der Fläche, je Reihe [(links, rechts)…]) als dünnes Netz 0,2 mm über der Fläche."""
    bm = bmesh.new()
    for reihe in streifen:
        vs = [(bm.verts.new(a), bm.verts.new(b)) for a, b in reihe]
        for (a0, b0), (a1, b1) in zip(vs, vs[1:]):
            bm.faces.new((a0, b0, b1, a1))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    mat = bpy.data.materials.get(farbe) or bpy.data.materials.new(farbe)
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    EXTRAS[name] = extras
    ABZIEHBILDER.append(name)


def _auf_stiel(bvh, kern, z, phi, hoehe=0.0002):
    rx, ry, dx = kern
    ziel = Vector((dx(z), 0.0, z)); start = ziel + Vector((math.cos(phi), math.sin(phi), 0.0)) * 0.06
    hit, n, i, dist = bvh.ray_cast(start, (ziel - start).normalized(), 0.1)
    return hit + n * hoehe if hit else None


def brand(sid):
    """Brandmuster auf dem Stiel zwischen Kopf und rechter Hand (z −0,18…−0,06): Ringe, Bänder, Spirale — mit dem Glüheisen
    über der Flamme gezogen, verkohlt (Holzkohle 0,02, physicallybased.info)."""
    obj = STIELOBJ[sid]; bvh = _bvh(obj); kern = STIELKERN[sid]
    n = 28
    muster = {'ringe': [(z, 0.0016) for z in (-0.165, -0.150, -0.135)] + [(-0.075, 0.0016)],
              'baender': [(-0.170, 0.005), (-0.120, 0.009), (-0.080, 0.005)]}
    for var in ('ringe', 'baender', 'spirale'):
        streifen = []
        if var == 'spirale':
            reihe = []
            for i in range(n * 3 + 1):
                t = i / n; z = -0.18 + 0.04 * t; phi = 2 * math.pi * t
                a = _auf_stiel(bvh, kern, z - 0.0018, phi); b = _auf_stiel(bvh, kern, z + 0.0018, phi)
                if a and b: reihe.append((a, b))
            streifen.append(reihe)
        else:
            for zm, hb in muster[var]:
                reihe = []
                for i in range(n + 1):
                    phi = 2 * math.pi * i / n
                    a = _auf_stiel(bvh, kern, zm - hb, phi); b = _auf_stiel(bvh, kern, zm + hb, phi)
                    if a and b: reihe.append((a, b))
                streifen.append(reihe)
        _abziehbild(f'Gestalt_axt_brand_{var}_{sid}', streifen, 'Kohle', dict(familie='axt', art='gestalt', gestalt='brennen', variante=var, fuer=sid))


def beschlag(sid):
    """D599: Ziernägel am Stiel, je Seite eine Reihe von sechs zwischen den Händen (z 0,08…0,38), Kopf Ø 7 mm, 1,6 mm hoch
    — Messing (aus alten Wasserhahn-Armaturen gegossen und gestaucht) oder Kupfer (aus Kupferrohr der Heizungen
    geschnitten und angestaucht). Rein optisch (Gestalt), Masse ≈ 6 × 2 × 1,5 g, nicht gezählt wie die Wicklung (A-66 (3))."""
    obj = STIELOBJ[sid]; bvh = _bvh(obj); kern = STIELKERN[sid]
    for var, farbe in (('messing', 'Messing'), ('kupfer', 'Kupfer')):
        bm = bmesh.new()
        for seite in (1, -1):
            for i in range(6):
                z = 0.08 + 0.06 * i
                p = _auf_stiel(bvh, kern, z, seite * math.pi / 2, 0.0)
                if p is None: continue
                kugel = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=6, radius=0.0035)
                vs = kugel['verts']
                for v in vs:
                    v.co.y = max(v.co.y * seite, -0.0002) * 0.46 * seite   # flache Kuppe 1,6 mm, Rest im Holz
                    v.co += p
        me = bpy.data.meshes.new(f'Gestalt_axt_beschlag_{var}_{sid}'); bm.to_mesh(me); bm.free()
        for pl in me.polygons: pl.use_smooth = True
        mat = bpy.data.materials.get(farbe) or bpy.data.materials.new(farbe)
        me.materials.append(mat)
        o = bpy.data.objects.new(me.name, me); bpy.context.scene.collection.objects.link(o)
        EXTRAS[me.name] = dict(familie='axt', art='gestalt', gestalt='beschlag', variante=var, fuer=sid, masse_kg=0.018)
        ABZIEHBILDER.append(me.name)


def _auf_wange(bvh, x, z, hoehe=0.0002):
    start = Vector((x, 0.08, z))
    hit, n, i, dist = bvh.ray_cast(start, Vector((0, -1, 0)), 0.2)
    return hit + n * hoehe if hit else None


def zeichen(kid):
    """Kerben (eine je Regent, bis sieben, je ein Knoten — das Spiel zeigt so viele, wie es braucht), Hofzeichen des
    Försterhofs (Ring mit Querstrich, wie der Brand an der Saufeder, D595) und Schmiedmarke (Dreieck, Vorschlag) auf der
    Wange (+y), eingeschlagen; als dünne Netze 0,2 mm über der Fläche."""
    name = f'Teil_axt_kopf_{kid}'
    o = bpy.data.objects[name]
    bvh = BVHTree.FromBMesh(_bm_aus(o))
    ex = EXTRAS[name]
    oben = ex['oben_m']
    hammer = kid == 'hammerkopf'
    # Kerben: kurze Striche quer zur Oberkante, 6 mm Abstand, hinter dem Auge
    for i in range(7):
        x = (-0.020 + 0.006 * i) if hammer else (-0.040 - 0.006 * i)
        top = 0.004 if hammer else _oberkante(kid, x)
        reihe = []
        for s in range(3):
            z = top + 0.004 + 0.009 * s / 2
            a = _auf_wange(bvh, x - 0.00045, z); b = _auf_wange(bvh, x + 0.00045, z)
            if a and b: reihe.append((a, b))
        _abziehbild(f'Gestalt_axt_kerbe{i + 1}_{kid}', [reihe], 'Kerbe', dict(familie='axt', art='gestalt', gestalt='gravur', variante='kerbe', nummer=i + 1, fuer=kid))
    # Hofzeichen: Ring Ø 9 mm, Linie 0,9 mm, mit Querstrich
    xm, zm = ((0.022, 0.018) if hammer else (-0.040 if kid != 'bartaxt' else -0.030, 0.034 if kid != 'bartaxt' else 0.030))
    if kid == 'breitbeil': xm, zm = -0.045, 0.040
    ring = []
    for i in range(25):
        a = 2 * math.pi * i / 24
        p = _auf_wange(bvh, xm + 0.0041 * math.cos(a), zm + 0.0041 * math.sin(a)); q = _auf_wange(bvh, xm + 0.0050 * math.cos(a), zm + 0.0050 * math.sin(a))
        if p and q: ring.append((p, q))
    strich = [r for r in ((_auf_wange(bvh, xm - 0.00045, zm + t), _auf_wange(bvh, xm + 0.00045, zm + t)) for t in (-0.0065, 0.0, 0.0065)) if r[0] and r[1]]
    _abziehbild(f'Gestalt_axt_hofzeichen_{kid}', [ring, strich], 'Kerbe', dict(familie='axt', art='gestalt', gestalt='gravur', variante='hofzeichen', fuer=kid))
    # Schmiedmarke: kleines Dreieck (7 mm) neben dem Hofzeichen
    xs, zs_ = xm - (0.014 if not hammer else -0.016), zm
    ecken = [(xs + 0.0035 * math.cos(math.pi / 2 + 2 * math.pi * k / 3), zs_ + 0.0035 * math.sin(math.pi / 2 + 2 * math.pi * k / 3)) for k in range(4)]
    seiten = []
    for (x0, z0), (x1, z1) in zip(ecken, ecken[1:]):
        nx, nz = -(z1 - z0), (x1 - x0); l = math.hypot(nx, nz); nx, nz = nx / l * 0.00045, nz / l * 0.00045
        r = [(_auf_wange(bvh, x0 + (x1 - x0) * t - nx, z0 + (z1 - z0) * t - nz), _auf_wange(bvh, x0 + (x1 - x0) * t + nx, z0 + (z1 - z0) * t + nz)) for t in (0.0, 0.5, 1.0)]
        seiten.append([p for p in r if p[0] and p[1]])
    _abziehbild(f'Gestalt_axt_schmiedmarke_{kid}', seiten, 'Kerbe', dict(familie='axt', art='gestalt', gestalt='gravur', variante='schmiedmarke', fuer=kid))


def _bm_aus(o):
    bm = bmesh.new()
    for c in o.children:
        if c.name.endswith('_Kopf') or c.name.endswith('Kopf'):
            t = bmesh.new(); t.from_mesh(c.data); t.transform(c.matrix_world)
            me = bpy.data.meshes.new('tmp'); t.to_mesh(me); bm.from_mesh(me); bpy.data.meshes.remove(me); t.free()
    return bm


def _oberkante(kid, x):
    pr = KOEPFE[kid]['profil']
    for (xa, _, oa, _, _), (xb, _, ob, _, _) in zip(pr, pr[1:]):
        if xb <= x <= xa:
            return 0.0005 + oa + (ob - oa) * (x - xa) / (xb - xa)
    return 0.0005


# ---------------------------------------------------------------- bauen
for kid in [t['id'] for t in AXT['kopf']]:
    kopf(kid, KOEPFE[kid])
for sid in [t['id'] for t in AXT['schaft']]:
    stiel(sid)
for sid in [t['id'] for t in AXT['schaft']]:
    wicklungen(sid)
for kid in [t['id'] for t in AXT['kopf']]:
    zeichen(kid)
for sid in [t['id'] for t in AXT['schaft']]:
    brand(sid)
for sid in [t['id'] for t in AXT['schaft']]:
    beschlag(sid)

# ---------------------------------------------------------------- prüfen
schlecht = []


def spitze_daten(kid, sid):
    k, s = _teil(AXT['kopf'], kid), _teil(AXT['schaft'], sid)
    return s['laenge'] * AXT['vorHand'] + k['laenge']


for kid in [t['id'] for t in AXT['kopf']]:
    n = f'Teil_axt_kopf_{kid}'; ex = EXTRAS[n]; j = _teil(AXT['kopf'], kid)
    sp_schaft = ex['schwerpunkt_m'] + ex['sitz_m']          # Kopfschwerpunkt unter der Schaftspitze (Oberkante Stiel)
    print(f'KOPF {kid}: {ex["masse_kg"]:.4f} kg (Daten {j["masse"]}: {100 * (ex["masse_kg"] / j["masse"] - 1):+.1f} %), '
          f'Schwerpunkt {-sp_schaft:+.4f} m vor der Schaftspitze (Daten {j["schwerpunkt"]:+.3f}: {1000 * (-sp_schaft - j["schwerpunkt"]):+.1f} mm), '
          f'oben {ex["oben_m"]:+.4f}, Sitz {ex["sitz_m"]}')
    for name, kg, z in EXAKT[n]: print(f'    {name:16} {kg * 1000:8.1f} g  z {z:+.4f}')
    if abs(ex['masse_kg'] / j['masse'] - 1) > TOL_TEIL: schlecht.append(f'{kid} Masse {ex["masse_kg"]:.3f} statt {j["masse"]}')
    if abs(-sp_schaft - j['schwerpunkt']) > TOL_SP: schlecht.append(f'{kid} Schwerpunkt {-sp_schaft:+.3f} statt {j["schwerpunkt"]}')
for sid in [t['id'] for t in AXT['schaft']]:
    n = f'Teil_axt_schaft_{sid}'; ex = EXTRAS[n]; j = _teil(AXT['schaft'], sid)
    print(f'SCHAFT {sid}: {ex["masse_kg"]:.4f} kg (Daten {j["masse"]}: {100 * (ex["masse_kg"] / j["masse"] - 1):+.1f} %), Schwerpunkt {ex["schwerpunkt_m"]:+.4f}, '
          f'Kopf bei {ex["anker_kopf_m"]:+.4f}, Ende {ex["ende_m"]}, links {ex["griff_links"]}')
    if abs(ex['masse_kg'] / j['masse'] - 1) > TOL_TEIL: schlecht.append(f'{sid} Masse {ex["masse_kg"]:.3f} statt {j["masse"]}')
ref_spitze = spitze_daten(REF_KOPF, REF_STIEL)
for kid in [t['id'] for t in AXT['kopf']]:
    for sid in [t['id'] for t in AXT['schaft']]:
        k, s = EXTRAS[f'Teil_axt_kopf_{kid}'], EXTRAS[f'Teil_axt_schaft_{sid}']
        lage = s['anker_kopf_m'] + k['sitz_m']
        spitze = min(lage + k['oben_m'], lage)              # Keile und Kopf; der Stiel ist bis zur Keiloberkante gesägt
        soll = O_Z - (spitze_daten(kid, sid) - ref_spitze)
        masse = k['masse_kg'] + s['masse_kg']
        sp = (k['masse_kg'] * (lage + k['schwerpunkt_m']) + s['masse_kg'] * s['schwerpunkt_m']) / masse
        print(f'BAU {kid:10} + {sid:6}: Spitze {spitze:+.4f} (soll {soll:+.4f}, Reichweite {100 * (O_Z - spitze):+.1f} cm), {masse:.3f} kg, Schwerpunkt {sp:+.4f} m')
        if abs(spitze - soll) > TOL_SPITZE: schlecht.append(f'{kid}+{sid} Spitze {spitze:+.3f} statt {soll:+.3f}')
        if kid == REF_KOPF and sid == REF_STIEL:
            print(f'    REFERENZ gegen D595: Masse {100 * (masse / REF_MASSE - 1):+.2f} %, Schwerpunkt {1000 * (sp - REF_SP):+.1f} mm, Spitze {1000 * (spitze - REF_LO):+.1f} mm, Ende {1000 * (s["ende_m"] - REF_HI):+.1f} mm')
            if abs(masse / REF_MASSE - 1) > 0.005: schlecht.append(f'Referenz Masse {masse:.4f} statt {REF_MASSE:.4f}')
            if abs(sp - REF_SP) > 0.005: schlecht.append(f'Referenz Schwerpunkt {sp:+.4f} statt {REF_SP:+.4f}')
            if abs(spitze - REF_LO) > 0.001 or abs(s['ende_m'] - REF_HI) > 0.001: schlecht.append('Referenz Spitze/Ende')
for (m, teil), s in sorted(SKALA.items()):
    if m.startswith('Teil_'): print(f'DICKE {m} {teil}: × {s:.3f}')
if schlecht:
    raise SystemExit('TEILE ausserhalb: ' + '; '.join(schlecht))

# Referenz wieder weg (nur gemessen)
for o in list(bpy.data.objects):
    if o.name == 'Axt' or o.name.startswith('Axt_'):
        bpy.data.objects.remove(o, do_unlink=True)
for k in [k for k in list(HOCH) if k == 'Axt']: del HOCH[k]

# ---------------------------------------------------------------- vereinen, UV
MODELLE = []
for m in TEILMODELLE:
    obj = bpy.data.objects[m]
    kinder = list(obj.children)
    bpy.ops.object.select_all(action='DESELECT')
    for c in kinder: c.select_set(True)
    bpy.context.view_layer.objects.active = kinder[0]
    bpy.ops.object.join()
    j = bpy.context.view_layer.objects.active
    mw = j.matrix_world.copy(); j.parent = None; j.matrix_world = mw
    bpy.data.objects.remove(obj, do_unlink=True)
    j.name = j.data.name = m
    if 'hoch' in j.keys(): del j['hoch']
    bm = bmesh.new(); bm.from_mesh(j.data)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(40): e.smooth = False   # D598: 50° → 40°, härtere Kanten
        if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(60): e.seam = True
    bm.to_mesh(j.data); bm.free()
    MODELLE.append(j)
for m in ABZIEHBILDER:
    o = bpy.data.objects[m]
    for k, v in EXTRAS[m].items(): o[k] = v
for j in MODELLE:
    for k, v in EXTRAS[j.name].items(): j[k] = v

bpy.ops.object.select_all(action='DESELECT')
for j in MODELLE: j.select_set(True)
bpy.context.view_layer.objects.active = MODELLE[0]
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.unwrap(method='CONFORMAL', margin=0.002); bpy.ops.uv.average_islands_scale()
bpy.ops.object.mode_set(mode='OBJECT')
for j in MODELLE:
    uvl = j.data.uv_layers.active.data
    gruppen = {}
    for p in j.data.polygons: gruppen.setdefault(p.material_index, []).extend(p.loop_indices)
    for mi, schleifen in gruppen.items():
        w = UVG.get(j.data.materials[mi].name, 1.0)
        if w == 1.0: continue
        cx = sum(uvl[i].uv.x for i in schleifen) / len(schleifen); cy = sum(uvl[i].uv.y for i in schleifen) / len(schleifen)
        for i in schleifen: uvl[i].uv = ((uvl[i].uv.x - cx) * w + cx, (uvl[i].uv.y - cy) * w + cy)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.pack_islands(rotate=True, margin=0.003)
bpy.ops.object.mode_set(mode='OBJECT')
flaeche = sum(p.area for j in MODELLE for p in j.data.polygons)
uvf = 0.0
for j in MODELLE:
    uv = j.data.uv_layers.active.data
    for p in j.data.polygons:
        pts = [uv[i].uv for i in p.loop_indices]
        uvf += abs(sum(pts[i].x * pts[i - 1].y - pts[i - 1].x * pts[i].y for i in range(len(pts)))) / 2
print(f'UV: Oberfläche {flaeche:.4f} m², Karte zu {uvf * 100:.0f} % gefüllt, {math.sqrt(flaeche / uvf) / AUFLOESUNG * 1000:.2f} mm je Pixel bei {AUFLOESUNG} px')


# ---------------------------------------------------------------- backen (wie `waffenmodelle.backe`, dazu die Maske)
def backe_teile(ordner):
    import numpy as np, time
    import waffenstoffe as ws
    # D598: gescannte Oberflächen (`tools/waffenscans.py`) statt Rauschen — ohne die abgeleiteten Karten kein Back
    ws.SCANS = os.environ.get('WAFFE_SCANS') or os.path.join(HIER, '..', '.cache', 'scans', 'abgeleitet')
    if not os.path.exists(os.path.join(ws.SCANS, 'karten.json')):
        raise SystemExit(f'Scans fehlen: {ws.SCANS} — zuerst python3 tools/waffenscans.py')
    # Hochnetze je Teil vereinen und fasen
    hoch = {}
    for m in TEILMODELLE:
        teile = HOCH[m]
        bpy.ops.object.select_all(action='DESELECT')
        for o in teile: o.select_set(True)
        bpy.context.view_layer.objects.active = teile[0]
        bpy.ops.object.join()
        h = bpy.context.view_layer.objects.active; h.name = m + '_hoch'
        # D598: schmale, ebene Fase 0,5 mm (ein Segment) statt der runden 0,6-mm-Kante aus zwei Segmenten (Flo: „knetig“)
        md = h.modifiers.new('Fase', 'BEVEL'); md.width = 0.0005; md.segments = 1; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(35)
        with bpy.context.temp_override(object=h, active_object=h):
            bpy.ops.object.modifier_apply(modifier=md.name)
        hoch[m] = h
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = PROBEN; sc.render.bake.margin = 0
    stoffe = {}
    for j in MODELLE + list(hoch.values()):
        for i, platz in enumerate(j.data.materials):
            if platz.name.startswith('stoff|'): continue
            if platz.name not in stoffe:
                fn, kw = STOFF[platz.name][1]
                if fn == 'kabel3':
                    stoffe[platz.name] = kabel3('stoff|' + platz.name, **kw)
                else:
                    stoffe[platz.name] = getattr(ws, fn)('stoff|' + platz.name, **kw)
            j.data.materials[i] = stoffe[platz.name]
    R = AUFLOESUNG
    bilder = {}
    for art in ('farbe', 'rau', 'metall', 'normal', 'maske', 'kante'):
        img = bpy.data.images.new('teile-' + art, R, R, alpha=True, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        img.pixels.foreach_set(np.zeros(R * R * 4, dtype=np.float32))
        bilder[art] = img
    for art in ('farbe', 'rau', 'metall', 'normal', 'maske', 'kante'):
        for m in stoffe.values():
            nt = m.node_tree; b = nt.nodes['Principled BSDF']; aus = nt.nodes['Material Output']
            tex = nt.nodes.get('Backbild') or nt.nodes.new('ShaderNodeTexImage'); tex.name = 'Backbild'
            tex.image = bilder[art]; nt.nodes.active = tex
            if art == 'normal':
                nt.links.new(b.outputs[0], aus.inputs['Surface']); continue
            em = nt.nodes.get('Backlicht') or nt.nodes.new('ShaderNodeEmission'); em.name = 'Backlicht'
            for l in list(em.inputs['Color'].links): nt.links.remove(l)
            if art in ('maske', 'kante'):
                mk = nt.nodes.get('Maske' if art == 'maske' else 'KanteMaske')
                if mk and mk.inputs['Color'].is_linked:
                    nt.links.new(mk.inputs['Color'].links[0].from_socket, em.inputs['Color'])
                else:
                    em.inputs['Color'].default_value = (0, 0, 0, 1)
            else:
                sockel = b.inputs[{'farbe': 'Base Color', 'rau': 'Roughness', 'metall': 'Metallic'}[art]]
                if sockel.is_linked: nt.links.new(sockel.links[0].from_socket, em.inputs['Color'])
                else:
                    w = sockel.default_value
                    em.inputs['Color'].default_value = (*w[:3], 1) if hasattr(w, '__len__') else (w, w, w, 1)
            nt.links.new(em.outputs[0], aus.inputs['Surface'])
        t0 = time.time()
        for j in MODELLE:
            bpy.ops.object.select_all(action='DESELECT')
            hoch[j.name].select_set(True); j.select_set(True)
            bpy.context.view_layer.objects.active = j
            kw = dict(use_selected_to_active=True, cage_extrusion=0.0015, max_ray_distance=0.004, use_clear=False, margin=0)
            if art == 'normal': bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', **kw)
            else: bpy.ops.object.bake(type='EMIT', **kw)
        print(f'GEBACKEN {art} in {time.time() - t0:.0f} s')
    os.makedirs(ordner, exist_ok=True)
    px = lambda art: np.array(bilder[art].pixels[:], dtype=np.float32).reshape(R, R, 4)

    def rand(a, maske, n=16):
        a = a.copy(); mm_ = maske.copy()
        for _ in range(n):
            s = np.zeros_like(a); c = np.zeros(mm_.shape, dtype=np.float32)
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
                m2 = np.roll(np.roll(mm_, dy, 0), dx, 1); aa = np.roll(np.roll(a, dy, 0), dx, 1)
                s += aa * m2[..., None]; c += m2
            neu = (~mm_) & (c > 0)
            a[neu] = s[neu] / c[neu][:, None]; mm_ = mm_ | neu
        a[~mm_] = a[mm_].mean(0)
        return a

    def schreibe(name, rgb):
        img = bpy.data.images.new(name, R, R, alpha=False)
        img.colorspace_settings.name = 'Non-Color'
        a = np.ones((R, R, 4), dtype=np.float32); a[..., :3] = np.clip(rgb, 0, 1)
        img.pixels.foreach_set(a.ravel())
        img.filepath_raw = os.path.join(ordner, name + '.png'); img.file_format = 'PNG'; img.save()
    roh = {art: px(art) for art in bilder}
    maske = roh['farbe'][..., 3] > 0.5
    print(f'KARTE belegt {maske.mean() * 100:.0f} %')
    lin = rand(roh['farbe'][..., :3], maske)
    schreibe('teile-farbe', np.where(lin <= 0.0031308, 12.92 * lin, 1.055 * np.power(np.clip(lin, 0, None), 1 / 2.4) - 0.055))
    schreibe('teile-normal', rand(roh['normal'][..., :3], roh['normal'][..., 3] > 0.5))
    rau = rand(roh['rau'][..., :1], roh['rau'][..., 3] > 0.5)[..., 0]; met = rand(roh['metall'][..., :1], roh['metall'][..., 3] > 0.5)[..., 0]
    # D599: Rot = Kante (Stahl, `KanteMaske`) statt 1 — three.js liest Rot nur als aoMap, die der Teilstoff nicht setzt
    kan = rand(roh['kante'][..., :1], roh['kante'][..., 3] > 0.5)[..., 0]
    schreibe('teile-orm', np.stack([kan, rau, met], axis=-1))
    schreibe('teile-maske', rand(roh['maske'][..., :3], roh['maske'][..., 3] > 0.5))
    print('KARTEN geschrieben', ordner)
    for h in hoch.values(): bpy.data.objects.remove(h, do_unlink=True)


def kabel3(name, z0, steig):
    """Drei Adern im Wechsel (braun, schwarz, grau nach DIN EN 60446/IEC 60445), Farbe aus der Phase der Wendel."""
    import waffenstoffe as ws
    from waffenframe import N, _nt
    m, nt, b = _nt(name); k = N(nt)
    x, y, z = ws._xyz(k)
    at = k.k('ShaderNodeMath', operation='ARCTAN2'); k.setze(at.inputs[0], y); k.setze(at.inputs[1], x)
    ph = k.math('FRACT', k.math('SUBTRACT', k.math('DIVIDE', k.math('SUBTRACT', z, z0), steig), k.math('DIVIDE', at.outputs[0], 2 * math.pi)))
    i = k.math('FLOOR', k.math('MULTIPLY', ph, 3.0))
    braun, schwarz, grau = (0.085, 0.040, 0.018), (0.018, 0.018, 0.019), (0.20, 0.20, 0.195)
    c = k.mix(k.bereich(i, 0.4, 0.6), braun, schwarz); c = k.mix(k.bereich(i, 1.4, 1.6), c, grau)
    tief = ws._tiefe(k, 0.002); kante = ws._kante(k)
    c = k.mix(k.math('MULTIPLY', tief, 0.8), c, (0.012, 0.010, 0.008))
    k.setze(b.inputs['Base Color'], c)
    k.setze(b.inputs['Roughness'], k.mixf(kante, 0.58, 0.40))
    return m


if TEXTUREN:
    backe_teile(TEXTUREN)
for o in [o for o in bpy.data.objects if o.name.endswith('_hoch')]:
    bpy.data.objects.remove(o, do_unlink=True)
# Ein Spielmaterial für alle gebackenen Teile (`Teilstoff`, die Karte), eins je Abziehbild-Farbe (`Kohle`, `Kerbe`).
teilstoff = bpy.data.materials.new('Teilstoff')
for j in MODELLE:
    for i in range(len(j.data.materials)): j.data.materials[i] = teilstoff
for o in [o for o in bpy.data.objects if o.type == 'EMPTY']:
    bpy.data.objects.remove(o, do_unlink=True)
bpy.ops.export_scene.gltf(filepath=AUS, export_format='GLB', export_yup=True, export_materials='EXPORT',
                          export_normals=True, export_texcoords=True, export_extras=True)
print('TEILE geschrieben', AUS, len(MODELLE), 'Teile,', len(ABZIEHBILDER), 'Abziehbilder')
