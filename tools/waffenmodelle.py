"""
BRACHLAND — alle Waffenmodelle in `waffen.glb`, eigene Arbeit, aus Grundformen gebaut: Hirschfänger, Langes Messer
und Räucherkanne (D414); seit D421 auch Klinge, Axt und Saufeder samt Stufe 3 (Ersatz der Fantasy-Formen aus dem
Medieval Weapons Pack und der Kastenspeer aus `baueSpeer`).

  blender --background --factory-startup --python tools/waffenmodelle.py -- .cache/d414/waffen-neu.glb
  node tools/waffenmodelle_pack.mjs .cache/d414/waffen-neu.glb public/figuren/kampf/waffen.glb

Achsen wie `tools/waffenbau.py` und `baueWaffen` in `RegionsSzene.tsx`: der Griff (die rechte Hand) im Ursprung,
Klinge nach −Z in Blender = −Y in three, die Schneide nach −X (= +Y des Handgelenks, die Finger: Sie führt, D171).
Massstab in Metern. Gestalt nach der Region (ADR-0004: keine fremden Motive): Jagd- und Hauswehr, wie sie im
Inntal in Forsthaus und Stube hängen.

**Gewicht (D398):** aus dem Modell gerechnet — Volumen je Teil × Dichte (Stahl 7,85, Messing 8,5, Hirschhorn 1,5 — kompakt 1,9, die Stange hat einen
schwammigen Kern —,
Buche 0,72, Esche 0,69, Leder 0,9 g/cm³); Blechteile als Fläche × Wandstärke. Die Zahl steht beim Bau im Protokoll
und wird gegen den Anker geprüft (`ANKER`): fällt sie heraus, bricht der Bau ab.

  * Hirschfänger: Klinge 50 cm (DHM W 70/71: 49,5 cm Klinge, 62,5 cm gesamt), Parierstange mit kleiner Muschel,
    Griff aus Hirschhorn mit Messingkappe. Anker 0,4–0,6 kg — Überschlag (das DHM nennt kein Gewicht).
  * Langes Messer: zweihändig, Klinge 82 cm, gesamt 1,17 m (Nachbau 15. Jh.: 82 / 111 cm), eine Schneide, die
    Spitze leicht aufgebogen, Rücken vorn abgesetzt; Kreuz mit Nagel (Wehrnagel) — Griffschalen aus Buche mit
    drei Nieten, gebogene Knaufkappe. Anker 1,2–1,6 kg — Überschlag (einhändige Stücke 0,9–1,1 kg bei 62 cm Klinge).
  * D421 — **Länge und Griffpunkt gleich wie vorher** (die Reichweite hängt an der Modelllänge, D403 §1): Spitze und
    Ende auf der Waffenachse sind aus den alten Modellen gemessen (`ALT`, `tests/waffenmodelle.test.ts` prüft ±1 cm),
    der Griff bleibt im Ursprung. Stufe 3 hat dieselbe Form; die bessere Güte zeigt sich in blank geschliffenem
    Stahl, einer helleren gehärteten Schneide, gebläuten Beschlägen und gepflegtem Griff — kein Gold, keine Zacken.
  * Klinge: schlichtes Einhandschwert (Seitschwert, 16. Jh.) — zweischneidig, gerade Parierstange, Birnknauf,
    Lederwicklung. Anker 0,9–1,3 kg (Einhandschwert im Mittel 1,1 kg bei 90 cm, Wikipedia „Knightly sword“,
    thearma.org — wie `content/waffenfamilien.json`).
  * Axt: Forst- und Fällaxt mit **einer** Schneide, leicht gebartet, Hickorystiel mit Knauf. Anker 1,8–2,6 kg
    (Gränsfors American Felling Axe, 90 cm: 2,2 kg gesamt, Kopf um 1,4 kg — Händlerangaben). **D429: Zweihand-Fällaxt**
    nach *An Ax to Grind* (USDA Forest Service 1999): Kopf 1,40 kg (Anker 1,3–1,5), Höhe an der Schneide 9,5 cm statt
    11,5 (schlanker, damit der Kopf das Vorbild wiegt — vorher 1,71 kg), Stiel 0,70 kg (Anker 0,6–0,8: Hickory-Ersatzstiel
    36 Zoll 0,61–0,68 kg, Händlerangaben Link Handles/Garant; Hickory 0,81 g/cm³ = spezifisches Gewicht 0,72 × 1,12 bei
    12 % Feuchte — Überschlag, die 0,72 aus einer Holztabelle der LSU, nicht am Wood Handbook geprüft; Esche wöge in
    derselben Form rund 0,6 kg). **Zwei Griffpunkte:** Der Ursprung ist die rechte Hand an der **vorderen** Griffstelle
    (¾ den Stiel hinauf, 65 cm vom Stielende — dort hält sie beim Ausholen), die linke Hand sitzt am Stielende
    (`griff_links` 0,62 m hinter der rechten auf der Waffenachse, 3 cm vor dem Ende, der kleine Finger auf dem Knauf).
    Wie weit die rechte Hand im Clip zum Ende gleitet, rechnet die Szene aus der linken Hand (`gleiteAmStiel`,
    `src/kampf/waffenhand.ts`). Länge bleibt 1,00 m (Stufe 3: 1,05 m), nur der Ursprung wandert (vorher 8 cm vom Ende).
  * Saufeder: zweischneidiges Blatt mit Mittelgrat auf einer Tülle, Knebel aus Horn mit Lederriemen quer zum Blatt,
    Eschenschaft mit zwei Lederwicklungen. Vorbild Schloss Rheydt Inv. W 40+41 (1600–1800): 203 cm gesamt, Eisen
    35,3 cm, kein Gewicht genannt → Anker 1,3–2,2 kg, Überschlag.
  * Räucherkanne: Blechzylinder 10 × 18 cm (4 × 7 Zoll, wie die gängigen Smoker), Deckel mit Tülle, Hitzeschutz,
    Blasebalg aus Buchenbrettchen und Leder, Feder innen. Anker 0,6–0,9 kg (Little Giant SM7, 4 × 7 Zoll,
    1,6 lb = 0,73 kg Herstellerangabe; mit einer Handvoll Zunder betriebsbereit um 0,8 kg).
"""
import bpy, bmesh, sys, os, math, random
from mathutils import Vector, Matrix

ARGS = sys.argv[sys.argv.index('--') + 1:]
AUS = ARGS[0]
# D575: zweites Argument = Ordner für die gebackenen Karten (PNG, `waffen-farbe/-normal/-orm`); ohne nur Geometrie + UV.
TEXTUREN = ARGS[1] if len(ARGS) > 1 else None
AUFLOESUNG = int(os.environ.get('WAFFE_AUFLOESUNG', '2048'))
PROBEN = int(os.environ.get('WAFFE_PROBEN', '8'))
DICHTE = {'Hickory': 0.81, 'HickoryGeoelt': 0.81, 'Steel': 7.85, 'Messing': 8.5, 'Hirschhorn': 1.5, 'DarkWood': 0.72, 'LightWood': 0.69, 'Leder': 0.9,
          'Blech': 7.9, 'DarkSteel': 7.85, 'Blank': 7.85, 'Schneide': 7.85, 'Geblaeut': 7.85, 'LederNeu': 0.9,
          'Esche': 0.69, 'EscheGeoelt': 0.69, 'Horn': 1.3}
# Farben linear, im Ton der vorhandenen Waffen (matt, ohne Metallik — der Look kommt vom Schmiedestufen-Tönen).
# D575: nur noch Rückfall — im Spiel tragen die Waffen die gebackenen Karten (`src/kampf/waffenstoff.ts`).
FARBE = {'Steel': (0.301, 0.322, 0.352), 'DarkSteel': (0.213, 0.213, 0.179), 'DarkWood': (0.130, 0.058, 0.029),
         'LightWood': (0.191, 0.084, 0.041), 'Messing': (0.38, 0.27, 0.09), 'Hirschhorn': (0.32, 0.25, 0.17),
         'Leder': (0.12, 0.06, 0.03), 'Blech': (0.26, 0.26, 0.25),
         # D421, Stufe 3: blank geschliffen, gehärtete Schneide heller, Beschläge gebläut, Griff gepflegt.
         'Blank': (0.42, 0.44, 0.47), 'Schneide': (0.60, 0.61, 0.62), 'Geblaeut': (0.05, 0.06, 0.09),
         'LederNeu': (0.21, 0.10, 0.045), 'Esche': (0.30, 0.20, 0.11), 'EscheGeoelt': (0.24, 0.12, 0.05),
         'Horn': (0.09, 0.075, 0.06),
         # D429: Hickory für den Axtstiel, im Ton der Esche (die Farbe zeigt das Holz, nicht die Art).
         'Hickory': (0.30, 0.20, 0.11), 'HickoryGeoelt': (0.24, 0.12, 0.05)}
RAUH = {'Blank': 0.35, 'Schneide': 0.3, 'Geblaeut': 0.4}
ANKER = {'Hirschfaenger': (0.4, 0.6), 'Messer': (1.2, 1.6), 'Raeucherkanne': (0.6, 0.9),
         'Klinge': (0.9, 1.3), 'Klinge3': (0.9, 1.35), 'Axt': (1.8, 2.6), 'Axt3': (1.8, 2.7),
         'Speer': (1.3, 2.2), 'Speer3': (1.5, 2.6)}
# D421: Lage der alten Modelle auf der Waffenachse (three y = Blender z), Meter — Spitze und Ende. Gemessen aus
# `waffen.glb` vor D421 (Klinge, Axt, Stufe 3) und aus `baueSpeer` (`src/kampf/waffenhand.ts`) für den Speer.
# D575: auch Hirschfänger und Messer (Stand D414), damit die neue Form ihre Länge nicht verliert.
ALT = {'Klinge': (-0.765, 0.135), 'Klinge3': (-0.851, 0.099), 'Axt': (-0.350, 0.650), 'Axt3': (-0.400, 0.650),
       'Speer': (-1.81, 0.45), 'Speer3': (-2.10, 0.55), 'Hirschfaenger': (-0.582, 0.072), 'Messer': (-0.899, 0.268)}
# D429: Die Axt hat zwei Griffpunkte. Länge wie vor D429 (1,000 / 1,050 m, vorher −0,920…0,080 / −0,938…0,112), der
# Ursprung liegt jetzt an der vorderen Griffstelle der rechten Hand; die linke sitzt `GRIFF_LINKS` dahinter (+Y three).
GRIFF_LINKS = {'Axt': 0.62, 'Axt3': 0.62}
# D429: Kopf und Stiel je für sich im Anker (Kopf: Vorbild Fällaxt 1,4 kg; Stiel: Hickory-Ersatzstiel 0,61–0,68 kg).
TEILANKER = {'Axt': {'Kopf': (1.3, 1.5), 'Stiel': (0.6, 0.8)}, 'Axt3': {'Kopf': (1.3, 1.55), 'Stiel': (0.6, 0.85)}}
# D575: Stand vor der neuen Form (D421/D429, gemessen mit diesem Protokoll): Masse kg, Schwerpunkt auf der Achse m,
# Trägheit um die Hand kg·m². Die neue Form muss Masse ±2 % und Schwerpunkt ±1 cm halten (bricht sonst ab) — das
# Kampfregelwerk rechnet mit den Massen aus `content/waffenteile.json`, die an diesen Modellen gemessen sind.
# Zu- und Abzüge ohne eigenes Netz (Angel, Auge, hohle Tülle) zählen an ihrer Lage mit (`zusatz`).
VORHER = {'Hirschfaenger': (0.591, -0.1978, 0.046), 'Messer': (1.393, -0.2228, 0.233), 'Raeucherkanne': (0.802, 0.0144, 0.003),
          'Klinge': (1.211, -0.1703, 0.127), 'Klinge3': (1.225, -0.2319, 0.171), 'Axt': (2.085, -0.1531, 0.199),
          'Axt3': (2.120, -0.1904, 0.250), 'Speer': (1.566, -0.7800, 1.660), 'Speer3': (2.082, -0.6597, 2.555)}
TOL_MASSE, TOL_SCHWERPUNKT = 0.02, 0.01

bpy.ops.wm.read_factory_settings(use_empty=True)
MAT = {}
for n, c in FARBE.items():
    m = bpy.data.materials.new(n)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = RAUH.get(n, 0.69)
    b.inputs['Metallic'].default_value = 0.0
    MAT[n] = m

TEILE = {}   # Modell → [(Teil, Material, Masse kg)]
TRAEG = {}   # Modell → [(Masse, Mitte z, Länge z)] für die Trägheit um die Hand
STOFF = {}   # D575: Platzhaltermaterial je Teil → (Spielmaterial, Stoff zum Backen aus `waffenframe.py`)


def netz(modell, name, mat, bm, blech=None, zweit=None, stoff=None):
    """bmesh → Objekt am Modell; Masse aus Volumen (oder Fläche × `blech` m Wandstärke). `zweit` (alt, D421) wird
    seit D575 nicht mehr gebraucht — die Schneide liegt in der Karte. `stoff`: (Funktion, Argumente) aus
    `waffenframe.py`, mit dem dieses Teil gebacken wird; der Teil trägt bis zum Export ein eigenes Platzhaltermaterial."""
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if blech:
        masse = sum(f.calc_area() for f in bm.faces) * blech * DICHTE[mat] * 1000
    else:
        masse = abs(bm.calc_volume()) * DICHTE[mat] * 1000
    me = bpy.data.meshes.new(f'{modell}_{name}')
    bm.to_mesh(me)
    bm.free()
    platz = bpy.data.materials.new(f'{modell}|{name}')
    STOFF[platz.name] = (mat, stoff)
    me.materials.append(platz)
    o = bpy.data.objects.new(f'{modell}_{name}', me)
    bpy.context.scene.collection.objects.link(o)
    o.parent = bpy.data.objects[modell]
    zs = [v[2] for v in (vv.co for vv in me.vertices)]
    TRAEG.setdefault(modell, []).append((masse, (min(zs) + max(zs)) / 2, max(zs) - min(zs)))
    TEILE.setdefault(modell, []).append((name, mat, masse))
    return o


def zusatz(modell, name, mat, kg, z):
    """Masse ohne eigenes Netz (verdeckte Angel, Abzug für Auge oder Bohrung) an der Lage `z` auf der Achse."""
    TEILE[modell].append((name, mat, kg))
    TRAEG[modell].append((kg, z, 0.0))


def _naht_ring(bm, ring):
    for a, b in zip(ring, ring[1:] + ring[:1]):
        e = bm.edges.get((a, b))
        if e: e.seam = True


def loft(schnitte, deckel=(True, True), kanten=(), abschnitte=(), naht=(0,), stueck=0.35):
    """`schnitte` = [(z, [(x, y), …])] oder Ringe aus 3D-Punkten [(x, y, z), …]; gleiche Punktzahl je Schnitt, Spitzen
    (ein Punkt) erlaubt. D575: Nähte für die UV-Abwicklung — längs an den Punkten `naht`, rund um die Deckel und alle
    `stueck` m auf der Länge (lange Schäfte als mehrere Inseln, sonst bestimmt der Speerschaft den Massstab der Karte)."""
    bm = bmesh.new()
    ringe = []
    for s in schnitte:
        if isinstance(s[0], (int, float)):
            z, pkt = s
            ringe.append([bm.verts.new((x, y, z)) for x, y in pkt])
        else:
            ringe.append([bm.verts.new(q) for q in s])
    bm.verts.ensure_lookup_table()
    mitte = lambda r: sum((v.co for v in r), Vector()) / len(r)
    lauf, zuletzt = 0.0, None
    for k, (a, b) in enumerate(zip(ringe, ringe[1:])):
        if len(a) == 1 or len(b) == 1:
            spitze, ring = (a[0], b) if len(a) == 1 else (b[0], a)
            for i in range(len(ring)):
                bm.faces.new((ring[i], ring[(i + 1) % len(ring)], spitze))
            continue
        n = len(a)
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        for i in naht:
            e = bm.edges.get((a[i % n], b[i % n]))
            if e: e.seam = True
        lauf += (mitte(b) - mitte(a)).length
        if lauf >= stueck and k < len(ringe) - 2:
            _naht_ring(bm, b); lauf = 0.0
    if deckel[0] and len(ringe[0]) > 2:
        bm.faces.new(list(reversed(ringe[0]))); _naht_ring(bm, ringe[0])
    if deckel[1] and len(ringe[-1]) > 2:
        bm.faces.new(ringe[-1]); _naht_ring(bm, ringe[-1])
    return bm


def ring(r_x, r_y, n=8, dx=0.0, dy=0.0, phase=0.0):
    return [(dx + r_x * math.cos(phase + 2 * math.pi * i / n), dy + r_y * math.sin(phase + 2 * math.pi * i / n))
            for i in range(n)]


def kasten(x0, x1, y0, y1, z0, z1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(x1 - x0, y1 - y0, z1 - z0), verts=bm.verts)
    bmesh.ops.translate(bm, vec=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), verts=bm.verts)
    for e in bm.edges: e.seam = True
    return bm


def zylinder(r, z0, z1, n=10, achse='Z', mitte=(0, 0, 0), r2=None):
    bm = loft([(z0, ring(r, r, n)), (z1, ring(r2 or r, r2 or r, n))])
    if achse == 'X':
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'Y'))
    elif achse == 'Y':
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 3, 'X'))
    bmesh.ops.translate(bm, vec=mitte, verts=bm.verts)
    return bm


def modell(name):
    o = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(o)
    return o


# ---------------------------------------------------------------- D575: Querschnitte wie `waffenframe.py` (Runde 2)
def _theta(i, n): return math.pi * (1 - (i + 0.5) / n)


def profil_klinge(b, d, art='zwei', kehle=0.0, rs=0.0, n=7):
    """Klingenquerschnitt als 2n Punkte (oben von −x nach +x, unten zurück). `zwei`: linsenförmig mit Hohlkehle in der
    Mitte; `ein`: Schneide bei −x, Rücken bei +x mit voller Stärke, Kehle unter dem Rücken, `rs` = Rückenschliff.
    Wie `waffenframe.profil_klinge`, nur gröber (n = 7 statt 12)."""
    oben = []
    for i in range(n):
        s = math.cos(_theta(i, n)); x = s * b / 2
        if art == 'zwei':
            t = d / 2 * (1 - abs(s) ** 1.7) - kehle * d / 2 * math.exp(-(s / 0.26) ** 2)
        else:
            u = (s + 1) / 2
            t = d / 2 * min(1.0, u / 0.62) ** 0.92 - kehle * d / 2 * math.exp(-((u - 0.80) / 0.09) ** 2)
            if rs: t *= 1 - rs * max(0.0, (u - 0.55) / 0.45) ** 1.5 * 0.93
        oben.append((x, max(t, 0.00012)))
    return oben + [(x, -t) for x, t in reversed(oben)]


def profil_ellipse(rx, ry, n=7, dx=0.0, dy=0.0, e=2.0):
    """Ellipse (Superellipse mit Exponent `e`) in derselben Punktfolge wie `profil_klinge` (2n Punkte)."""
    pkt = []
    for k in range(2 * n):
        th = _theta(k, n) if k < n else -_theta(2 * n - 1 - k, n)
        c, si = math.cos(th), math.sin(th)
        pkt.append((dx + rx * math.copysign(abs(c) ** (2 / e), c), dy + ry * math.copysign(abs(si) ** (2 / e), si)))
    return pkt


def blende(p, q, w): return [(a[0] * (1 - w) + b[0] * w, a[1] * (1 - w) + b[1] * w) for a, b in zip(p, q)]


def _glatt(punkte, n):
    """Stützstellen (t, wert…) mit Catmull-Rom auf n Schritte verfeinern — weiche Konturen statt Knicken."""
    aus = []
    P = [punkte[0]] + list(punkte) + [punkte[-1]]
    for i in range(1, len(P) - 2):
        for k in range(n):
            u = k / n; u2, u3 = u * u, u * u * u
            aus.append(tuple(0.5 * ((2 * P[i][j]) + (-P[i - 1][j] + P[i + 1][j]) * u + (2 * P[i - 1][j] - 5 * P[i][j] + 4 * P[i + 1][j] - P[i + 2][j]) * u2
                                    + (-P[i - 1][j] + 3 * P[i][j] - 3 * P[i + 1][j] + P[i + 2][j]) * u3) for j in range(len(P[i]))))
    aus.append(tuple(punkte[-1])); return aus


def stab(schnitte, abb=None, zu=(True, True), naht=None):
    """Schnitte (z, [(x, y)…]) entlang z, optional mit `abb` (x, y, z) → (x, y, z) quer gelegt."""
    n = len(schnitte[0][1])
    ringe = [[(abb((x, y, z)) if abb else (x, y, z)) for x, y in p] for z, p in schnitte]
    return loft(ringe, zu, naht=naht if naht is not None else (0, n // 2))


def _quer(z0):
    """Teil entlang z gebaut → quer in die Klingenebene (x) legen, Mitte bei z0 auf der Waffenachse."""
    return lambda q: (q[2], q[1], z0 + q[0])


# Stoffe zum Backen (Namen und Argumente der Funktionen in `waffenframe.py`). Griffstellen der Waffen wie dort.
GRIFFE = {'hirschfaenger': (0.0,), 'klinge': (0.0,), 'messer': (0.0, 0.14), 'axt': (0.0, 0.62), 'speer': (0.0, -0.55)}


def stahl(**kw): return ('mat_stahl2', kw)
def holz(**kw): return ('mat_holz2', kw)
def leder(farbe, neu=False): return ('mat_leder', dict(farbe=farbe, neu=neu))
def horn(**kw): return ('mat_horn', kw)
MESSING = ('mat_messing', {})
BLAU = (0.05, 0.07, 0.16)
# D575: Abgleich auf Masse und Schwerpunkt vor D575 (`VORHER`): Faktoren auf Stärke und Querschnitt der neuen Formen.
ABGLEICH = {'Hirschfaenger': dict(klinge_d=1.15, kappe=0.62, parier=0.95), 'Messer': dict(klinge_d=1.056, angel_d=0.0015, knauf=0.9),
            'Klinge': dict(klinge_d=1.10, knauf_d=1.6), 'Klinge3': dict(klinge_d=1.08, knauf_d=1.0),
            'Axt': dict(kopf_dy=1.103, stiel_r=0.950), 'Axt3': dict(kopf_dy=1.103, stiel_r=0.964),
            'Speer': dict(blatt_d=0.5, schaft_r=0.98), 'Speer3': dict(blatt_d=0.5, schaft_r=0.98)}


# ---------------------------------------------------------------- Hirschfänger
# D575: Form nach `waffenframe.bau_hirschfaenger` (Vorbild CMA 1916.1626): einschneidig mit geradem Rücken, schmaler
# Kehle unter dem Rücken, Rückenschliff vor der Spitze; Messingkreuz mit Knöpfen, gerippte Muschel; Hirschhorngriff.
modell('Hirschfaenger')
L = 0.50; an = -0.07; sp = an - L - 0.012
st = [(0.0, 0.032, 0.0056, 0.0, 0.0), (0.05, 0.032, 0.0055, 0.30, 0.0), (0.5, 0.0295, 0.0044, 0.30, 0.0), (0.76, 0.0275, 0.0036, 0.25, 0.0),
      (0.82, 0.026, 0.0033, 0.0, 0.5), (0.93, 0.017, 0.0026, 0.0, 1.0), (1.0, 0.001, 0.0012, 0.0, 1.0)]
F = ABGLEICH['Hirschfaenger']
schn = [(an - u * (an - sp), [(x + 0.5 * (0.032 - br), y) for x, y in profil_klinge(br, d * F['klinge_d'], 'ein', kehle=max(0.0, ke), rs=min(1.0, max(0.0, rs)))])
        for u, br, d, ke, rs in _glatt(st, 3)]
netz('Hirschfaenger', 'Klinge', 'Steel', stab(list(reversed(schn))),
     stoff=stahl(art='klinge', hell=(0.55, 0.56, 0.58), schneide=0.0013, rost=0.25, ansatz=an))
zusatz('Hirschfaenger', 'Angel', 'Steel', 0.12 * 0.012 * 0.005 * 7850, 0.0)
netz('Hirschfaenger', 'Parierstange', 'Messing',
     stab([(t, profil_ellipse(rx * F['parier'], ry * F['parier'], 5)) for t, rx, ry in _glatt([(-0.050, 0.0030, 0.0030), (-0.046, 0.0062, 0.0062), (-0.040, 0.0040, 0.0040), (-0.012, 0.0048, 0.0052),
                                                                    (0.0, 0.0066, 0.0072), (0.012, 0.0048, 0.0052), (0.040, 0.0040, 0.0040), (0.046, 0.0062, 0.0062), (0.050, 0.0030, 0.0030)], 1)],
          abb=_quer(-0.063)), stoff=MESSING)
# Muschel: gewölbter Fächer mit Rippen, steht vom Kreuz auf der Aussenseite (+y) zur Klinge hin (Blech 1,4 mm).
bm = bmesh.new()
for d in (0.0, -0.0014):
    vr = []
    for i in range(6):
        t = i / 5; rr = 0.004 + 0.024 * t; reihe = []
        for kx in range(13):
            a = math.pi * (kx / 12 - 0.5) * 0.92
            rippe = 1 + 0.07 * math.cos(9 * a) * t
            reihe.append(bm.verts.new((rr * rippe * math.sin(a), d + 0.0075 + 0.006 * math.sin(math.pi * t * 0.5) + 0.0012 * math.cos(9 * a) * t,
                                       -0.064 - rr * rippe * math.cos(a) * 0.82)))
        vr.append(reihe)
    for a_, b_ in zip(vr, vr[1:]):
        for i in range(len(a_) - 1):
            bm.faces.new((a_[i], a_[i + 1], b_[i + 1], b_[i]))
netz('Hirschfaenger', 'Muschel', 'Messing', bm, blech=0.0007, stoff=MESSING)
# Griff aus Hirschhorn: oval, leicht gebogen, mit Perlung (wenige grobe Höcker, kein Mikrorauschen).
rnd = random.Random(414)
schn = []
for i in range(15):
    u = i / 14; z = -0.058 + u * 0.118
    rx, ry = 0.0135 + 0.002 * math.sin(math.pi * u), 0.0115 + 0.0015 * math.sin(math.pi * u)
    pk = profil_ellipse(rx, ry, 7, dx=0.004 * math.sin(math.pi * u))
    schn.append((z, [(x * (1 + (0.085 * rnd.random() if 0.08 < u < 0.95 else 0)), y * (1 + (0.085 * rnd.random() if 0.08 < u < 0.95 else 0))) for x, y in pk]))
netz('Hirschfaenger', 'Griff', 'Hirschhorn', stab(schn), stoff=horn(hell=(0.66, 0.56, 0.40), dunkel=(0.11, 0.065, 0.035), rillen=1.0, glanz=0.30))
zusatz('Hirschfaenger', 'Bohrung (Angel)', 'Hirschhorn', -0.12 * 0.012 * 0.005 * 1500, 0.0)
netz('Hirschfaenger', 'Kappe', 'Messing',
     stab([(z, profil_ellipse(r * F['kappe'], r * 0.9 * F['kappe'], 7)) for z, r in ((0.058, 0.0140), (0.061, 0.0146), (0.066, 0.0128), (0.070, 0.0085), (0.072, 0.0040))]), stoff=MESSING)

# ---------------------------------------------------------------- Langes Messer
# D575: Form nach `waffenframe.bau_messer`: breite einschneidige Klinge, Spitze zur Schneide gebogen, Rücken vorn
# abgesetzt; kräftiges Kreuz, deutlicher Wehrnagel; Angel zwischen den Buchenschalen sichtbar; drei Niete (der mittlere
# ein Eisennagel); Knaufkappe zur Schneide gebogen. Schmiedehaut am Rücken (aus einer Blattfeder geschmiedet).
modell('Messer')
L = 0.82; an = -0.065; sp = an - L - 0.014
st = [(0.0, 0.038, 0.0062, 0.0, 0.0), (0.4, 0.0362, 0.0052, 0.0, 0.0), (0.6, 0.0348, 0.0046, 0.0, 0.0), (0.78, 0.0330, 0.0039, 0.006, 0.0),
      (0.80, 0.0325, 0.0038, 0.008, 0.25), (0.92, 0.021, 0.0030, 0.011, 1.0), (1.0, 0.0012, 0.0014, 0.016, 1.0)]
F = ABGLEICH['Messer']
schn = [(an - u * (an - sp), [(x - bo, y) for x, y in profil_klinge(br, d * F['klinge_d'], 'ein', rs=min(1.0, max(0.0, rs)))]) for u, br, d, bo, rs in _glatt(st, 3)]
klinge_m = netz('Messer', 'Klinge', 'Steel', stab(list(reversed(schn))),
                stoff=stahl(art='klinge', schneide=0.0015, rost=0.4, ansatz=an, haut_x=(0.004, 0.015)))
# Herkunft (D477/D575): aus einer Blattfeder geschmiedet — die Bohrung des Federbolzens (8 mm) blieb am Ansatz stehen,
# 3,5 cm vor dem Kreuz nahe dem Rücken; dazu die Schmiedehaut am Rücken (`haut_x`). Die 2 g fehlen der Masse nicht.
loch = bmesh.new()
bmesh.ops.create_cone(loch, cap_ends=True, segments=10, radius1=0.004, radius2=0.004, depth=0.03)
bmesh.ops.rotate(loch, verts=loch.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.pi / 2, 3, 'X'))
bmesh.ops.translate(loch, vec=(0.006, 0.0, an - 0.035), verts=loch.verts)
me_l = bpy.data.meshes.new('Federbohrung'); loch.to_mesh(me_l); loch.free()
me_l.materials.append(klinge_m.data.materials[0])   # sonst bringt der Schnitt einen leeren Materialplatz mit
o_l = bpy.data.objects.new('Federbohrung', me_l); bpy.context.scene.collection.objects.link(o_l)
md = klinge_m.modifiers.new('Bohrung', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = o_l; md.solver = 'EXACT'
bpy.context.view_layer.objects.active = klinge_m
with bpy.context.temp_override(object=klinge_m, active_object=klinge_m):
    bpy.ops.object.modifier_apply(modifier=md.name)
bpy.data.objects.remove(o_l, do_unlink=True)
EISEN_M = stahl(art='schmiede', rost=0.6)
netz('Messer', 'Kreuz', 'DarkSteel',
     stab([(t, profil_ellipse(rx, ry, 5, e=4.0)) for t, rx, ry in _glatt([(-0.092, 0.0038, 0.0050), (-0.085, 0.0052, 0.0066), (-0.03, 0.0056, 0.0070), (0.0, 0.0066, 0.0080),
                                                                         (0.03, 0.0056, 0.0070), (0.085, 0.0052, 0.0066), (0.092, 0.0038, 0.0050)], 2)], abb=_quer(-0.0605)),
     stoff=EISEN_M)
netz('Messer', 'Nagel', 'DarkSteel',
     stab([(t, profil_ellipse(rx, rz, 5)) for t, rx, rz in ((0.0, 0.0062, 0.0062), (0.006, 0.0050, 0.0048), (0.024, 0.0046, 0.0040), (0.029, 0.0064, 0.0030), (0.031, 0.0050, 0.0018))],
          abb=lambda q: (q[0], 0.006 + q[2], -0.0605 + q[1])), stoff=EISEN_M)
netz('Messer', 'Angel', 'Steel',
     stab([(z, profil_ellipse(rx, F['angel_d'], 4, e=8)) for z, rx in ((-0.056, 0.0162), (0.05, 0.0164), (0.15, 0.0164), (0.236, 0.0168))]),
     stoff=stahl(art='klinge', rost=0.5, hell=(0.36, 0.36, 0.37)))
BUCHE = holz(hell=(0.30, 0.165, 0.085), dunkel=(0.10, 0.05, 0.025), stellen=GRIFFE['messer'], mark=(0.03, 0.04), ringbreite=0.0016, oel=0.6)
for sy, seite in ((1, 'aussen'), (-1, 'innen')):
    schn = []
    for z, br in _glatt([(-0.055, 0.0150), (0.0, 0.0158), (0.10, 0.0160), (0.20, 0.0158), (0.234, 0.0164)], 3):
        pk = [(x, y) for x, y in profil_ellipse(br, 0.0098, 7, e=3.0) if y >= -1e-9]
        schn.append((z, [(x, sy * (F['angel_d'] + y)) for x, y in pk]))
    netz('Messer', f'Schale_{seite}', 'DarkWood', stab(schn, naht=(0,)), stoff=BUCHE)
for z, mat, r, st_ in ((-0.02, 'Messing', 0.0036, MESSING), (0.09, 'DarkSteel', 0.0030, EISEN_M), (0.2, 'Messing', 0.0036, MESSING)):
    netz('Messer', f'Niet{z:+.2f}', mat,
         stab([(t, profil_ellipse(rr, rr, 4)) for t, rr in ((-0.0133, r * 0.6), (-0.0128, r), (0.0128, r), (0.0133, r * 0.6))], abb=lambda q, z=z: (q[0], q[2], z + q[1])), stoff=st_)
netz('Messer', 'Knauf', 'DarkSteel',
     stab([(z, profil_ellipse(rx * F['knauf'], ry * F['knauf'], 7, dx=dx, e=3.0)) for z, rx, ry, dx in _glatt([(0.234, 0.0172, 0.0132, 0.0), (0.246, 0.0170, 0.0130, -0.002), (0.257, 0.0150, 0.0118, -0.008),
                                                                                    (0.2655, 0.0105, 0.0095, -0.017), (0.268, 0.0050, 0.0050, -0.021)], 2)]), stoff=EISEN_M)

# ---------------------------------------------------------------- Räucherkanne
# Ursprung = Mitte des Blasebalgs (dort greift die Hand). Kanne aufrecht (+Z), Balg an ihrer Seite bei −x, die
# Tülle zeigt nach vorn (−y) und oben. Feuerraum hinter Hitzeschutz, Luft von unten aus dem Balg.
# D575: Form wie D414, Rundungen feiner (Kanne 24 statt 16 Ecken), gebackener Stoff.
modell('Raeucherkanne')
KX = 0.075                                  # Achse der Kanne
WAND = 0.0006                               # Edelstahlblech 0,6 mm
BLECH = ('mat_stahl', dict(hell=(0.50, 0.50, 0.50), haut=0.2, rost=0.6))
netz('Raeucherkanne', 'Kanne', 'Blech', zylinder(0.05, -0.09, 0.09, 24, mitte=(KX, 0, 0)), blech=WAND, stoff=BLECH)
# Hitzeschutz: Lochblech mit 6 mm Abstand, unten und oben offen; als Band in sechs Reihen Fenster.
bm = bmesh.new()
for k in range(20):
    a0, a1 = 2 * math.pi * k / 20, 2 * math.pi * (k + 1) / 20
    for j in range(6):
        if (k + j) % 2:
            continue
        z0, z1 = -0.075 + j * 0.026, -0.075 + j * 0.026 + 0.022
        pk = [Vector((KX + 0.057 * math.cos(a), 0.057 * math.sin(a), z)) for a, z in ((a0, z0), (a1, z0), (a1, z1), (a0, z1))]
        vs = [bm.verts.new(p) for p in pk]
        bm.faces.new(vs)
netz('Raeucherkanne', 'Hitzeschutz', 'Blech', bm, blech=WAND, stoff=BLECH)
# Deckel: Kegelstumpf, darauf die Tülle schräg nach vorn.
bm = loft([(0.09, ring(0.051, 0.051, 24, dx=KX)), (0.115, ring(0.03, 0.03, 24, dx=KX)), (0.122, ring(0.018, 0.018, 24, dx=KX))])
netz('Raeucherkanne', 'Deckel', 'Blech', bm, blech=WAND, stoff=BLECH)
bm = zylinder(0.012, 0.0, 0.045, 12, r2=0.008)
bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(55), 3, 'X'))
bmesh.ops.translate(bm, vec=(KX, -0.005, 0.118), verts=bm.verts)
netz('Raeucherkanne', 'Tuelle', 'Blech', bm, blech=WAND, stoff=BLECH)
# Blasebalg: zwei Buchenbrettchen 9 × 17 cm, 6 mm, unten am Gelenk 1 cm, oben 5 cm offen; Leder dazwischen.
BX = -0.005                                 # innere Brettfläche (an der Kanne)
BRETT = holz(hell=(0.42, 0.30, 0.18), dunkel=(0.16, 0.10, 0.05), stellen=(0.0,), ringbreite=0.0018, oel=0.2)
for name, x in (('Brett_innen', BX), ('Brett_aussen', BX - 0.045)):
    if name == 'Brett_innen':
        netz('Raeucherkanne', name, 'LightWood', kasten(x - 0.006, x, -0.045, 0.045, -0.085, 0.085), stoff=BRETT)
    else:
        bm = kasten(-0.006, 0.0, -0.045, 0.045, -0.085, 0.085)
        # unten fast zu (Gelenk), oben offen: um die untere Kante kippen
        bmesh.ops.rotate(bm, verts=bm.verts, cent=(0, 0, -0.085), matrix=Matrix.Rotation(math.radians(13), 3, 'Y'))
        bmesh.ops.translate(bm, vec=(BX - 0.012, 0, 0), verts=bm.verts)
        netz('Raeucherkanne', name, 'LightWood', bm, stoff=BRETT)
# Lederbalg: Keil zwischen den Brettern.
bm = bmesh.new()
oben_aussen = BX - 0.012 - 0.17 * math.sin(math.radians(13))
pk = [(BX - 0.006, -0.043, -0.083), (BX - 0.006, 0.043, -0.083), (BX - 0.006, 0.043, 0.083), (BX - 0.006, -0.043, 0.083),
      (BX - 0.012, -0.043, -0.083), (BX - 0.012, 0.043, -0.083), (oben_aussen, 0.043, 0.083), (oben_aussen, -0.043, 0.083)]
v = [bm.verts.new(p) for p in pk]
for f in ((0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
    bm.faces.new([v[i] for i in f])
for e in bm.edges: e.seam = True
netz('Raeucherkanne', 'Balg', 'Leder', bm, blech=0.0015, stoff=leder((0.085, 0.042, 0.02)))
# Düse vom Balg in den Feuerraum, Feder (als Masse), Aufhängehaken aus Draht hinten am äusseren Brett.
netz('Raeucherkanne', 'Duese', 'Blech', zylinder(0.006, BX, KX - 0.05, 8, achse='X', mitte=(0, 0, -0.075)), blech=WAND, stoff=BLECH)
zusatz('Raeucherkanne', 'Feder', 'Steel', 0.012, 0.0)
zusatz('Raeucherkanne', 'Rost und Nieten', 'Blech', 0.04, 0.0)
bm = zylinder(0.0018, 0.0, 0.05, 6, achse='X', mitte=(BX - 0.07, 0, 0.07))
netz('Raeucherkanne', 'Haken', 'DarkSteel', bm, stoff=stahl(art='schmiede', rost=0.8))


# ---------------------------------------------------------------- D421: Klinge, Axt, Saufeder (je Stufe 1 und 3)
# D575: Formen nach `waffenframe.bau_*` (Runde 2, D477). Die Spielmaterialien bleiben (Schmiedestufe tönt `Steel`,
# `tests/waffenmodelle.test.ts` liest sie); die Güte zeigt sich seit D575 im gebackenen Stoff: Stufe 1 = Fundstück,
# Zunder und Rost, Stufe 3 = blank geschliffen, helle Schneide, gebläute Beschläge, gepflegtes Holz und neues Leder.
GUETE = {1: dict(stahl='Steel', beschlag='DarkSteel', griff='Leder', holz='Esche', stiel='Hickory'),
         3: dict(stahl='Blank', beschlag='Geblaeut', griff='LederNeu', holz='EscheGeoelt', stiel='HickoryGeoelt')}


def schwert(name, guete):
    """Einhandschwert (Vorbild CMA 1916.1600): Klinge mit Hohlkehle über die halbe Länge, Parierstange zu den Enden
    verjüngt, lederner Griff über Schnurwulsten, Scheibenknauf mit Vernietknopf. Spitze und Ende aus `ALT`."""
    sp_z, e_z = ALT[name]
    g = GUETE[guete]; drei = guete == 3; F = ABGLEICH[name]
    modell(name)
    unter = -0.085                                   # Unterkante Parierstange = Klingenansatz
    st = [(0.0, 0.046, 0.0066, 0.55), (0.3, 0.041, 0.0056, 0.55), (0.55, 0.037, 0.0048, 0.35), (0.62, 0.0355, 0.0045, 0.0),
          (0.86, 0.030, 0.0034, 0.0), (0.95, 0.019, 0.0028, 0.0), (1.0, 0.0012, 0.0015, 0.0)]
    schn = [(unter - u * (unter - sp_z), profil_klinge(br, d * F['klinge_d'], 'zwei', kehle=max(0.0, ke))) for u, br, d, ke in _glatt(st, 3)]
    netz(name, 'Klinge', g['stahl'], stab(list(reversed(schn))),
         stoff=stahl(art='klinge', hell=(0.60, 0.61, 0.63), schneide=0.0016, rost=0.08, ansatz=unter) if drei else
         stahl(art='klinge', schneide=0.0016, rost=0.55, ansatz=unter, narben=0.8))
    zusatz(name, 'Angel', g['stahl'], 0.17 * 0.014 * 0.005 * 7850, 0.0)
    eisen = stahl(art='klinge', blau=BLAU, rost=0.05) if drei else stahl(art='schmiede', rost=0.7)
    netz(name, 'Parierstange', g['beschlag'],
         stab([(t, profil_ellipse(rx, ry, 5, e=3.2)) for t, rx, ry in _glatt([(-0.098, 0.0040, 0.0036), (-0.090, 0.0060, 0.0050), (-0.045, 0.0052, 0.0050), (0.0, 0.0080, 0.0068),
                                                                             (0.045, 0.0052, 0.0050), (0.090, 0.0060, 0.0050), (0.098, 0.0040, 0.0036)], 2)], abb=_quer(unter + 0.0068)),
         stoff=eisen)
    knauf = 0.045; go = e_z - knauf
    schn = []
    for i in range(17):                              # Leder über Schnurwulsten: drei Wülste, an denen die Hand Halt findet
        t = i / 16; z = unter + 0.014 + t * (go - unter - 0.014)
        r = 0.0128 + 0.0022 * math.sin(math.pi * t) + 0.0011 * max(0.0, math.cos(2 * math.pi * (t * 4 - 0.5))) ** 6
        schn.append((z, profil_ellipse(r, r * 0.80, 6)))
    netz(name, 'Griff', g['griff'], stab(schn), stoff=leder((0.11, 0.05, 0.022), neu=True))
    # Scheibenknauf: Scheibe in der Klingenebene (x–z), 4,5 cm, erhabene Mitte; oben der Vernietknopf der Angel.
    zk = go + knauf * 0.50; R = knauf * 0.50
    knauf_ = lambda q: (q[0], q[2], zk + q[1])
    netz(name, 'Knauf', g['beschlag'],
         stab([(t * F['knauf_d'], profil_ellipse(r, r, 8)) for t, r in ((-0.0085, R * 0.80), (-0.0060, R * 0.985), (-0.0030, R), (0.0030, R), (0.0060, R * 0.985), (0.0085, R * 0.80))], abb=knauf_),
         stoff=eisen)
    for vz in (-1, 1):
        netz(name, f'Knaufmitte{vz:+d}', g['beschlag'],
             stab([(t + 0.0085 * (F['knauf_d'] - 1), profil_ellipse(r, r, 6)) for t, r in ((0.0080, R * 0.52), (0.0105, R * 0.44), (0.0115, R * 0.2))], abb=lambda q, vz=vz: (q[0], vz * q[2], zk + q[1])),
             stoff=eisen)
    netz(name, 'Vernietung', g['beschlag'], stab([(e_z - 0.0035, profil_ellipse(0.0050, 0.0042, 4, e=4)), (e_z, profil_ellipse(0.0036, 0.0030, 4, e=4))]), stoff=eisen)
    if drei:                                         # gepflegter Griff: Drahtwicklung an beiden Enden
        for z in (unter + 0.018, go - 0.006):
            netz(name, f'Draht{z:+.3f}', 'Geblaeut', zylinder(0.0150, z - 0.004, z + 0.004, 12), stoff=stahl(art='klinge', blau=BLAU, rost=0.0))


def axt(name, guete):
    """Fällaxt (Vorbild axt-01, D477): Kopf mit Nacken, gewölbten Wangen und Bart, Schneide leicht gebaucht; Stiel aus
    Hickory mit Schwung und Knauf („Rehfuss“), oben im Auge mit Holzkeil und quer darüber einem Eisenkeil verkeilt; Draht
    unter dem Kopf gegen Fehlschläge. D429: Ursprung = rechte Hand an der vorderen Griffstelle; Kopf und Stiel gegen
    `TEILANKER`. Eine Schneide nach −x."""
    o_z, e_z = ALT[name]
    g = GUETE[guete]; drei = guete == 3; F = ABGLEICH[name]; KOPF_DY, STIEL_R = F['kopf_dy'], F['stiel_r']
    modell(name)
    st = [(0.036, 0.0128, 0.0075, 0.058, 5.0), (0.026, 0.0140, 0.0060, 0.061, 4.5), (0.0, 0.0150, 0.0050, 0.063, 3.4), (-0.028, 0.0140, 0.0052, 0.063, 3.0),
          (-0.060, 0.0088, 0.0040, 0.068, 2.6), (-0.100, 0.0046, 0.0018, 0.082, 2.3), (-0.135, 0.0021, 0.0002, 0.093, 2.1), (-0.152, 0.0007, 0.0, 0.096, 2.0), (-0.158, 0.00025, 0.0012, 0.0935, 2.0)]
    ringe = []
    for x, dy, oben, hoehe, e in _glatt(st, 3):
        dy *= KOPF_DY
        zt = o_z + 0.0005 + oben; zm = zt + hoehe / 2
        # Schneide gebaucht: zur Mitte der Höhe steht sie 3 mm weiter vor (über den Querschnitt verteilt)
        ringe.append([(x - 0.003 * max(0.0, (-x - 0.13) / 0.03) * (1 - ((qz - zm) / (hoehe / 2)) ** 2), qy, qz) for qy, qz in profil_ellipse(max(dy, 0.0002), hoehe / 2, 8, dy=zm, e=e)])
    netz(name, 'Kopf', g['stahl'], loft(ringe, naht=(0, 8)),
         stoff=stahl(art='schmiede', fase_x=(-0.128, -0.106), rost=0.15, schneide=0.0016) if drei else
         stahl(art='schmiede', fase_x=(-0.128, -0.106), rost=0.6, schneide=0.0016))
    # Auge: der Stiel steckt im Kopf — dessen Volumen ist kein Stahl.
    auge = 0.034 * 0.022 * math.pi / 4 * 0.062
    zusatz(name, 'Auge (Abzug)', g['stahl'], -auge * 7850, o_z + 0.037)
    # Stiel: Mittellinie mit Schwung (x) — Bauch zur Schneide, Knauf nach vorn gezogen; Querschnitte wie ein Ersatzstiel
    # 36 Zoll (Griff 41 × 29 mm, Hals 38 × 26 mm, Schulter 44 × 30 mm, Knauf 50 × 35 mm), Masse aus dem Volumen.
    zs = [(o_z + 0.0012, 0.0165, 0.0105, 0.0), (o_z + 0.006, 0.017, 0.011, 0.0), (o_z + 0.062, 0.0185, 0.0118, 0.0), (o_z + 0.085, 0.0225, 0.0152, 0.0), (o_z + 0.16, 0.021, 0.0146, -0.002),
          (o_z + 0.36, 0.0189, 0.013, -0.006), (e_z - 0.30, 0.0203, 0.0144, -0.004), (e_z - 0.10, 0.0205, 0.0146, 0.003), (e_z - 0.045, 0.0225, 0.0158, -0.004), (e_z - 0.018, 0.0250, 0.0173, -0.011), (e_z, 0.0205, 0.0145, -0.015)]
    netz(name, 'Stiel', g['stiel'], stab([(z, profil_ellipse(rx * STIEL_R, ry * STIEL_R, 7, dx=dx, e=2.3)) for z, rx, ry, dx in _glatt(zs, 2)]),
         stoff=holz(hell=(0.36, 0.25, 0.135), dunkel=(0.13, 0.075, 0.035), stellen=GRIFFE['axt'], mark=(0.006, 0.019), ringbreite=0.0026,
                    oel=0.6 if drei else 0.3, risse_z=None if drei else (o_z + 0.08, o_z + 0.19), frisch=0.3))
    # Keil im Auge: Hartholz längs im Sägeschnitt, quer dazu ein Eisenkeil
    netz(name, 'Keil', g['holz'], stab([(o_z + 0.0004, profil_ellipse(0.0145, 0.0019, 4, e=6)), (o_z + 0.004, profil_ellipse(0.0150, 0.0022, 4, e=6))]),
         stoff=holz(hell=(0.62, 0.50, 0.30), dunkel=(0.30, 0.2, 0.1), stellen=(99.0,), frisch=1.0, ringbreite=0.0012))
    eisenkeil = 'Geblaeut' if drei else 'Steel'
    netz(name, 'Eisenkeil', eisenkeil, stab([(o_z + 0.0, profil_ellipse(0.0016, 0.0075, 4, e=6)), (o_z + 0.004, profil_ellipse(0.0019, 0.008, 4, e=6))]),
         stoff=stahl(art='klinge', blau=BLAU, rost=0.0) if drei else stahl(art='schmiede', rost=0.9))
    # Draht unter dem Kopf (Stufe 1): Reparatur gegen Fehlschläge — die Forstaxt aus dem Altbestand ist schon oft am Hals
    # angeschlagen worden (D477, D575 Herkunft). 1 mm Eisendraht auf 4 cm, als Hülse; die Windungen sind zu fein fürs Spiel.
    # Seine ~45 g nimmt der Stiel (Querschnitt −1 %), damit die Axt wiegt wie im Regelwerk. Stufe 3: Stiel gepflegt, kein Draht.
    if not drei:
        netz(name, 'Draht', 'DarkSteel', stab([(z, profil_ellipse(0.0232 * STIEL_R, 0.0232 * 0.70 * STIEL_R, 7, e=2.3)) for z in (o_z + 0.100, o_z + 0.140)]),
             blech=0.0008, stoff=stahl(art='schmiede', rost=0.8))


def saufeder(name, guete):
    """Saufeder (Vorbild Met 14.25.323, D477): breites Blatt mit Grat, über einen Hals in die konische Tülle, Niet;
    Knebel aus Horn an der Tülle gebunden; Eschenschaft mit zwei Lederwicklungen; Stufe 3 mit Schuh."""
    sp_z, e_z = ALT[name]
    g = GUETE[guete]; drei = guete == 3; F = ABGLEICH[name]; BLATT_D, SCHAFT_R = F['blatt_d'], F['schaft_r']
    modell(name)
    blatt_l = 0.25; basis = sp_z + blatt_l; tuelle = 0.11
    st = [(0.0, 0.026, 0.021), (0.06, 0.036, 0.0125), (0.20, 0.058, 0.0100), (0.34, 0.064, 0.0092), (0.55, 0.054, 0.0078), (0.78, 0.034, 0.0058), (0.93, 0.014, 0.0042), (1.0, 0.0012, 0.0016)]
    schn = []
    for u, br, d in _glatt(st, 3):
        d *= BLATT_D
        pr = [(x, math.copysign(max(abs(y), 0.00012) * (1.0 + 0.55 * math.exp(-(x / (0.08 * br + 1e-6)) ** 2)), y)) for x, y in profil_klinge(br, d * 0.62, 'zwei')]   # Grat
        w = max(0.0, 1 - u / 0.07)                                                   # Hals: Blatt blendet in den Tüllenkreis
        schn.append((basis - u * blatt_l, blende(pr, profil_ellipse(0.0118, 0.0118), w)))
    netz(name, 'Blatt', g['stahl'], stab(list(reversed(schn))),
         stoff=stahl(art='klinge', hell=(0.60, 0.61, 0.63), schneide=0.0026, rost=0.08, ansatz=basis) if drei else
         stahl(art='klinge', schneide=0.0026, rost=0.45, ansatz=basis))
    eisen = stahl(art='klinge', blau=BLAU, rost=0.05) if drei else stahl(art='schmiede', rost=0.55)
    netz(name, 'Tuelle', g['beschlag'],
         stab([(z, profil_ellipse(r, r, 8)) for z, r in ((basis - 0.001, 0.0118), (basis + 0.03, 0.0132), (basis + tuelle - 0.006, 0.0176), (basis + tuelle - 0.002, 0.0186), (basis + tuelle, 0.0180))]),
         stoff=eisen)
    zusatz(name, 'Tülle hohl (Abzug)', g['beschlag'], -math.pi * 0.0135 ** 2 * (tuelle - 0.02) * 7850, basis + 0.065)
    netz(name, 'Niet', g['beschlag'],
         stab([(0.0, profil_ellipse(0.0042, 0.0042, 4)), (0.0022, profil_ellipse(0.0036, 0.0036, 4)), (0.0032, profil_ellipse(0.0016, 0.0016, 4))],
              abb=lambda q: (q[0], 0.0158 + q[2], basis + tuelle - 0.028 + q[1])), stoff=eisen)
    schuh = 0.10 if drei else 0.0
    netz(name, 'Schaft', g['holz'],
         stab([(z, profil_ellipse(r * SCHAFT_R, r * SCHAFT_R, 8)) for z, r in ((basis + 0.03, 0.0128), (basis + tuelle, 0.0148), (-0.5, 0.0150), (e_z - schuh - 0.012, 0.0158),
                                                                             (e_z - schuh - 0.003, 0.0150), (e_z - schuh, 0.0125))]),
         stoff=holz(hell=(0.36, 0.25, 0.13), dunkel=(0.12, 0.07, 0.035), stellen=GRIFFE['speer'], mark=(0.002, 0.019), oel=0.7 if drei else 0.5, brand=() if drei else (0.20,)))
    # Knebel: Hornstück (Sprosse), mit Riemen unter der Tülle angebunden — liegt quer zum Blatt (y), dicht am Schaft.
    kz = basis + tuelle + 0.016
    netz(name, 'Knebel', 'Horn',
         stab([(t, profil_ellipse(r, r * 0.9, 5)) for t, r in _glatt([(-0.048, 0.0038), (-0.040, 0.0062), (0.0, 0.0078), (0.040, 0.0066), (0.050, 0.0040)], 2)],
              abb=lambda q: (q[0] + 0.0215, q[2], kz + q[1] + 0.022)),
         stoff=horn(hell=(0.34, 0.27, 0.19), dunkel=(0.05, 0.035, 0.025), rillen=0.8, glanz=0.36))
    led = leder((0.075, 0.038, 0.018), neu=drei)
    netz(name, 'Riemen', g['griff'], zylinder(0.0171, kz + 0.006, kz + 0.036, 12), stoff=led)
    for z0, z1 in ((-0.08, 0.08), (-0.58, -0.42)):
        netz(name, f'Wicklung{z0:+.2f}', g['griff'], zylinder(0.0163, z0, z1, 12), stoff=led)
    if schuh:
        netz(name, 'Schuh', 'Geblaeut', zylinder(0.0165, e_z - schuh, e_z, 12, r2=0.009), stoff=stahl(art='klinge', blau=BLAU, rost=0.05))


for n, gu in (('Klinge', 1), ('Klinge3', 3)):
    schwert(n, gu)
for n, gu in (('Axt', 1), ('Axt3', 3)):
    axt(n, gu)
for n, gu in (('Speer', 1), ('Speer3', 3)):
    saufeder(n, gu)

# ---------------------------------------------------------------- Protokoll, Anker, Export
schlecht = []
for m, teile in TEILE.items():
    summe = sum(t[2] for t in teile)
    obj = bpy.data.objects[m]
    dreiecke = sum(sum(len(p.vertices) - 2 for p in c.data.polygons) for c in obj.children)
    lo = [min((c.matrix_world @ Vector(b))[i] for c in obj.children for b in c.bound_box) for i in range(3)]
    hi = [max((c.matrix_world @ Vector(b))[i] for c in obj.children for b in c.bound_box) for i in range(3)]
    # Trägheit um die Hand (Ursprung), quer zur Klinge: je Teil m·(d² + l²/12) — Überschlag als Stab.
    traeg = sum(kg * (d * d + l * l / 12) for kg, d, l in TRAEG.get(m, []))
    # D575: Schwerpunkt auf der Achse aus den gebauten Teilen (wie die Trägheit; Zu- und Abzüge ohne Lage zählen nicht).
    sp = sum(kg * d for kg, d, l in TRAEG[m]) / sum(kg for kg, d, l in TRAEG[m])
    vm, vs, vt = VORHER[m]
    print(f'MODELL {m}: {summe:.3f} kg, {dreiecke} Dreiecke, Mass {hi[0]-lo[0]:.3f} × {hi[1]-lo[1]:.3f} × {hi[2]-lo[2]:.3f} m, '
          f'Trägheit um die Hand {traeg:.3f} kg·m², Schwerpunkt {sp:+.4f} m '
          f'(vorher {vm:.3f} kg, {vs:+.4f} m, {vt:.3f} kg·m²: {100 * (summe / vm - 1):+.1f} %, {1000 * (sp - vs):+.1f} mm, {100 * (traeg / vt - 1):+.1f} %)')
    for name, mat, kg in teile:
        print(f'    {name:18} {mat:13} {kg * 1000:7.1f} g')
    a, b = ANKER[m]
    if not a <= summe <= b:
        schlecht.append(f'{m} {summe:.2f} kg ausserhalb {a}–{b}')
    if abs(summe / vm - 1) > TOL_MASSE:
        schlecht.append(f'{m} {summe:.3f} kg weicht mehr als {TOL_MASSE:.0%} vom Stand vor D575 ab ({vm} kg)')
    if abs(sp - vs) > TOL_SCHWERPUNKT:
        schlecht.append(f'{m} Schwerpunkt {sp:+.3f} m weicht mehr als {TOL_SCHWERPUNKT * 100:.0f} cm ab ({vs:+.3f} m)')
    for teil, (ta, tb) in TEILANKER.get(m, {}).items():
        kg = sum(t[2] for t in teile if t[0] == teil or (teil == 'Kopf' and t[0].startswith('Auge')))
        print(f'    TEIL {teil}: {kg:.3f} kg (Anker {ta}–{tb})')
        obj[f'masse_{teil.lower()}_kg'] = round(kg, 3)
        if not ta <= kg <= tb:
            schlecht.append(f'{m} {teil} {kg:.2f} kg ausserhalb {ta}–{tb}')
    if m in GRIFF_LINKS:
        obj['griff_rechts'] = 0.0
        obj['griff_links'] = GRIFF_LINKS[m]
        print(f'    GRIFF rechts 0 (Ursprung), links {GRIFF_LINKS[m]} m dahinter, Ende bei {ALT[m][1]} m')
    if m in ALT and (abs(lo[2] - ALT[m][0]) > 0.01 or abs(hi[2] - ALT[m][1]) > 0.01):
        schlecht.append(f'{m} Achse {lo[2]:.3f}…{hi[2]:.3f} statt {ALT[m][0]}…{ALT[m][1]} (Länge und Griff müssen bleiben)')
    obj['masse_kg'] = round(summe, 3)
if schlecht:
    raise SystemExit('Modell ausserhalb des Ankers: ' + '; '.join(schlecht))
obj_masse = {m: {k: v for k, v in bpy.data.objects[m].items() if k.startswith(('masse', 'griff'))} for m in TEILE}
# Teile je Modell zu einem Netz. D575: weich schattiert mit harten Kanten ab 40° (Schneide, Deckel, Kanten der Bretter)
# — die Normalen gehen jetzt mit in die Datei, dazu UV für die gebackenen Karten.
MODELLE = []
for m in TEILE:
    obj = bpy.data.objects[m]
    kinder = list(obj.children)
    bpy.ops.object.select_all(action='DESELECT')
    for c in kinder:
        c.select_set(True)
    bpy.context.view_layer.objects.active = kinder[0]
    bpy.ops.object.join()
    j = bpy.context.view_layer.objects.active
    mw = j.matrix_world.copy()
    j.parent = None
    j.matrix_world = mw
    bpy.data.objects.remove(obj, do_unlink=True)
    j.name = j.data.name = m
    for k, v in obj_masse[m].items():
        j[k] = v
    j.data.shade_smooth()
    j.data.set_sharp_from_angle(angle=math.radians(40))
    MODELLE.append(j)

# UV: Nähte aus dem Bau (längs, Deckel, alle 35 cm) und an allen Kanten über 60°; abgewickelt je Insel, gleicher
# Massstab (Millimeter je Pixel) für alle Modelle, gemeinsam in eine Karte gepackt.
for j in MODELLE:
    bm = bmesh.new(); bm.from_mesh(j.data)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(60):
            e.seam = True
    bm.to_mesh(j.data); bm.free()
bpy.ops.object.select_all(action='DESELECT')
for j in MODELLE:
    j.select_set(True)
bpy.context.view_layer.objects.active = MODELLE[0]
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.unwrap(method='CONFORMAL', margin=0.002)
bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(rotate=True, margin=0.004)
bpy.ops.object.mode_set(mode='OBJECT')
flaeche = sum(p.area for j in MODELLE for p in j.data.polygons)
uvflaeche = 0.0
for j in MODELLE:
    uv = j.data.uv_layers.active.data
    for p in j.data.polygons:
        pts = [uv[i].uv for i in p.loop_indices]
        uvflaeche += abs(sum(pts[i].x * pts[i - 1].y - pts[i - 1].x * pts[i].y for i in range(len(pts)))) / 2
mm = math.sqrt(flaeche / uvflaeche) / AUFLOESUNG * 1000
print(f'UV: Oberfläche {flaeche:.3f} m², Karte zu {uvflaeche * 100:.0f} % gefüllt, {mm:.2f} mm je Pixel bei {AUFLOESUNG} px')


def backe(ordner):
    """D575: Stoff aus `waffenframe.py` (Runde 2) in drei Karten backen — Farbe (sRGB), Normal (Tangentenraum, OpenGL),
    ORM (R = 1, G = Rauheit, B = Metall, wie glTF). Cycles CPU, `PROBEN` Strahlen je Pixel mitteln das Korn unter einem
    Pixel weg (ADR-0018: kein Mikrorauschen)."""
    import numpy as np
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    import waffenframe as wf
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = PROBEN
    sc.render.bake.margin = 8; sc.render.bake.margin_type = 'EXTEND'
    # Stoff je Teil bauen (ersetzt das Platzhaltermaterial bis zum Export)
    stoffe = {}
    for j in MODELLE:
        for i, platz in enumerate(j.data.materials):
            spiel, stoff = STOFF[platz.name]
            if platz.name not in stoffe:
                fn, kw = stoff
                stoffe[platz.name] = getattr(wf, fn)('stoff|' + platz.name, **kw)
            j.data.materials[i] = stoffe[platz.name]
    bilder = {}
    for art, farbraum in (('farbe', 'sRGB'), ('rau', 'Non-Color'), ('metall', 'Non-Color'), ('normal', 'Non-Color')):
        img = bpy.data.images.new('waffen-' + art, AUFLOESUNG, AUFLOESUNG, alpha=False, float_buffer=art != 'farbe')
        img.colorspace_settings.name = farbraum
        bilder[art] = img
    for art in ('farbe', 'rau', 'metall', 'normal'):
        for m in stoffe.values():
            nt = m.node_tree; b = nt.nodes['Principled BSDF']; aus = nt.nodes['Material Output']
            tex = nt.nodes.get('Backbild') or nt.nodes.new('ShaderNodeTexImage'); tex.name = 'Backbild'
            tex.image = bilder[art]; nt.nodes.active = tex
            if art == 'normal':
                nt.links.new(b.outputs[0], aus.inputs['Surface'])
                continue
            sockel = b.inputs[{'farbe': 'Base Color', 'rau': 'Roughness', 'metall': 'Metallic'}[art]]
            em = nt.nodes.get('Backlicht') or nt.nodes.new('ShaderNodeEmission'); em.name = 'Backlicht'
            for l in list(em.inputs['Color'].links): nt.links.remove(l)
            if sockel.is_linked:
                nt.links.new(sockel.links[0].from_socket, em.inputs['Color'])
            else:
                w = sockel.default_value
                em.inputs['Color'].default_value = (*w[:3], 1) if hasattr(w, '__len__') else (w, w, w, 1)
            nt.links.new(em.outputs[0], aus.inputs['Surface'])
        bpy.ops.object.select_all(action='DESELECT')
        for j in MODELLE: j.select_set(True)
        bpy.context.view_layer.objects.active = MODELLE[0]
        import time; t0 = time.time()
        if art == 'normal':
            bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', use_clear=True, margin=8)
        else:
            bpy.ops.object.bake(type='EMIT', use_clear=True, margin=8)
        print(f'GEBACKEN {art} in {time.time() - t0:.0f} s')
    os.makedirs(ordner, exist_ok=True)
    R = AUFLOESUNG
    px = lambda art: np.array(bilder[art].pixels[:], dtype=np.float32).reshape(R, R, 4)
    farbe = bilder['farbe']; farbe.filepath_raw = os.path.join(ordner, 'waffen-farbe.png'); farbe.file_format = 'PNG'; farbe.save()
    nrm = px('normal'); rau = px('rau'); met = px('metall')
    def schreibe(name, rgb):
        img = bpy.data.images.new(name, R, R, alpha=False)
        img.colorspace_settings.name = 'Non-Color'
        a = np.ones((R, R, 4), dtype=np.float32); a[..., :3] = np.clip(rgb, 0, 1)
        img.pixels.foreach_set(a.ravel())
        img.filepath_raw = os.path.join(ordner, name + '.png'); img.file_format = 'PNG'; img.save()
    schreibe('waffen-normal', nrm[..., :3])
    schreibe('waffen-orm', np.stack([np.ones((R, R)), rau[..., 0], met[..., 0]], axis=-1))
    print('KARTEN geschrieben', ordner)


if TEXTUREN:
    backe(TEXTUREN)
# Spielmaterialien zurück (eine Primitive je Spielmaterial, Namen wie vor D575 — die Szene tönt `Steel`).
for j in MODELLE:
    for i, platz in enumerate(j.data.materials):
        name = platz.name[len('stoff|'):] if platz.name.startswith('stoff|') else platz.name
        j.data.materials[i] = MAT[STOFF[name][0]]
bpy.ops.export_scene.gltf(filepath=AUS, export_format='GLB', export_yup=True, export_materials='EXPORT',
                          export_normals=True, export_texcoords=True, export_extras=True)
print('MODELLE geschrieben', AUS)
