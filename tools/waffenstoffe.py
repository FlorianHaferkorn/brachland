"""
BRACHLAND — Stoffe der Waffen zum Backen (D595). Wird nur von `tools/waffenmodelle.py` geladen (`backe`), läuft in
Blender; die Knotenhelfer kommen aus `tools/waffenframe.py` (`N`, `_nt`), dessen Zielbild-Stoffe unverändert bleiben.

Gebacken wird vom Hochnetz (Fasen 0,6 mm, echte Wicklungen und Drahtwindungen) auf das Spielnetz. Die Stoffe lesen
dabei zwei Masken, die es nur am Hochnetz gibt: **Kante** (Verdeckung nach innen, 0,8 mm: konvexe Kanten und dünne Schneiden
— dort ist Stahl blank gegriffen, Leder abgegriffen, Messing poliert) und **Tiefe** (Umgebungsverdeckung nur im eigenen Modell, 4 mm: Kehlen, Spalten
zwischen den Windungen, Ansätze — dort sitzen Rost, Schmutz und Patina). Kein Mikrorauschen (ADR-0018): die kleinsten
Muster sind Narben, Poren und Schleifspuren um 2–5 mm, alles darunter mittelt der Back mit 8 Strahlen je Pixel weg.

**Werte aus realen Stoffen** (linear; Quellen):
  * Eisen/Stahl blank: F0 (0,530 0,513 0,494) — physicallybased.info „Iron“ (CC0, nach refractiveindex.info). Bis D575
    lag blanker Stahl bei 0,78–0,88 und las sich hellweiss (Flo 06.12.2026: „Klingen flach und hellweiß“).
  * Messing: F0 (0,910 0,778 0,423) — physicallybased.info „Brass“. Horn/Geweih höchstens wie „Bone“ (0,793 0,793 0,664).
  * Holzkohle (Brandzeichen): 0,02 — physicallybased.info „Charcoal“.
  * Buche natur: L* 76,0 a* 6,6 b* 17,6 (Dzurenda 2023, Forests 14(6) 1103); Holz nach 200 °C (Vidholdová & Hýrošová
    2025, Acta Fac. Xylologiae 67(1) 5–12): Esche L* 55,2 a* 9,7 b* 21,8, Buche L* 40,7 a* 8,8 b* 16,6 — als Untergrenze
    für Holz, das Jahrzehnte geölt, gegriffen und verschmutzt ist. Gealtert liegt hier am unteren Rand (L* 44–50, Griffstellen 33–36; Überschlag:
    Leinöl dunkelt, Licht und Hand vergilben/bräunen); Esche und Hickory natur sind nicht gemessen, Überschlag wie Buche,
    etwas heller und gelber.
  * Zunder (Magnetit, schwarz), Rost (Lepidokrokit/Goethit, rotbraun bis braun), Bläuung, Leder: Überschlag nach
    Fotos (Commons-Referenzen D477), keine Messung — benannt, nicht still.
"""
import math
from waffenframe import N, _nt

EISEN = (0.530, 0.513, 0.494)
MESSING_F0 = (0.910, 0.778, 0.423)
ZUNDER = (0.032, 0.033, 0.038)
ROST_HELL, ROST_DUNKEL = (0.150, 0.046, 0.015), (0.055, 0.022, 0.010)
BLAU = (0.034, 0.039, 0.054)
KOHLE = (0.02, 0.02, 0.02)


def lab(L, a, b):
    """CIE L*a*b* (D65) → lineares sRGB."""
    fy = (L + 16) / 116; fx = fy + a / 500; fz = fy - b / 200
    f = lambda t: t ** 3 if t ** 3 > 0.008856 else (t - 16 / 116) / 7.787
    X, Y, Z = 0.95047 * f(fx), f(fy), 1.08883 * f(fz)
    rgb = (3.2406 * X - 1.5372 * Y - 0.4986 * Z, -0.9689 * X + 1.8758 * Y + 0.0415 * Z, 0.0557 * X - 0.2040 * Y + 1.0570 * Z)
    return tuple(max(0.0, c) for c in rgb)


def mal(c, f): return tuple(x * f for x in c)


# Holz je Art (L*, a*, b*): Grund (gealtert, geölt), Griffstelle (dunkel gegriffen). Stufe 3 = frisch nachgeölt und
# geschliffen: Grund +6 L*. Überschlag zwischen den Messungen oben.
HOLZ = {
    'esche':   dict(grund=(50, 8.5, 22.0), griff=(36, 9.0, 17.0), ring=0.0034, poren=True),    # Saufeder (Försterhof)
    'hickory': dict(grund=(47, 9.5, 22.0), griff=(33, 9.5, 16.0), ring=0.0030, poren=True),    # Ersatzstiel Altbestand
    'buche':   dict(grund=(44, 10.5, 18.0), griff=(33, 10.0, 15.0), ring=0.0026, poren=False), # Schalen, Brettchen
    'keil':    dict(grund=(64, 7.0, 21.0), griff=(64, 7.0, 21.0), ring=0.0020, poren=False),   # frischer Keil (Hartholz)
}


def _xyz(k):
    tc = k.k('ShaderNodeTexCoord'); xyz = k.k('ShaderNodeSeparateXYZ'); k.nt.links.new(tc.outputs['Object'], xyz.inputs[0])
    return xyz.outputs['X'], xyz.outputs['Y'], xyz.outputs['Z']


def _tiefe(k, abstand=0.004):
    """0 frei … 1 tief in Kehle oder Spalt (Verdeckung nur im eigenen Modell)."""
    ao = k.k('ShaderNodeAmbientOcclusion', only_local=True, samples=16)
    ao.inputs['Distance'].default_value = abstand
    return k.bereich(k.math('SUBTRACT', 1.0, ao.outputs['AO']), 0.12, 0.55)


def _kante(k, abstand=0.0008):
    """0 Fläche … 1 an einer konvexen Kante oder wo das Teil dünner als `abstand` wird (Schneide): Verdeckung nach
    innen — nahe einer Kante treffen die Strahlen ins Innere bald die Nachbarfläche. Ersetzt die Pointiness, die an
    dünnen, grob vernetzten Teilen (Klingen) überall anschlug."""
    ao = k.k('ShaderNodeAmbientOcclusion', only_local=True, inside=True, samples=16)
    ao.inputs['Distance'].default_value = abstand
    return k.bereich(k.math('SUBTRACT', 1.0, ao.outputs['AO']), 0.10, 0.45)


def _voronoi(k, skala, art='F1'):
    v = k.k('ShaderNodeTexVoronoi', feature=art); k.nt.links.new(k.ort(skala), v.inputs['Vector']); return v.outputs['Distance']


def stahl(name, art='klinge', stufe=1, schneide=0.0, fase_x=None, ansatz=None, narben=0.0, rost=0.5, haut_x=None, blau=False):
    """Kohlenstoffstahl. `klinge`: geschliffen, Stufe 1 mit grauer Patina und Anlaufflecken, Stufe 3 satiniert;
    `schmiede`: Zunder auf den Flächen, an Kanten und Höhen abgegriffen, in den Hammerdellen gehalten. `schneide` =
    halbe Blattstärke (m), unter der die Anschliffzone blank ist; `fase_x` = (x0, x1) Anschliffzone der Axt; `ansatz` =
    z des Klingenansatzes (Feuchte, Rost); `narben` = Rostnarben (Fundstück); `haut_x` = Schmiedehaut am Rücken;
    `blau` = gebläut (Stufe 3, Beschläge)."""
    m, nt, b = _nt(name); k = N(nt)
    x, y, z = _xyz(k)
    tief = _tiefe(k); kante = _kante(k)
    wolke = k.rauschen((6, 6, 4), 1.0, 3.0, 0.5); fleck = k.rauschen((30, 30, 18), 1.0, 3.0, 0.55)
    delle = k.bereich(_voronoi(k, (28, 28, 28), 'SMOOTH_F1'), 0.0, 0.55)          # Hammerbahn ~3 cm, 0 = Delle
    if art == 'schmiede':
        scholle = k.math('ADD', k.math('MULTIPLY', wolke, 0.5), k.math('ADD', k.math('MULTIPLY', fleck, 0.5), k.math('MULTIPLY', k.math('SUBTRACT', 1.0, delle), 0.25)))
        if stufe == 1:   # Zunder platzt in Schollen ab; darunter braungrauer, gegriffener Stahl
            zunder = k.math('MULTIPLY', k.math('SUBTRACT', 1.0, k.math('MULTIPLY', kante, 0.95)), k.bereich(scholle, 0.38, 0.56), clamp=True)
            grau = k.mix(k.bereich(fleck, 0.3, 0.7), (0.20, 0.19, 0.18), (0.13, 0.12, 0.11))
        else:            # überholt: Flächen geschliffen und geschwärzt-geölt, Schmiedeschwarz nur in den Hammerdellen
            zunder = k.math('MULTIPLY', k.math('SUBTRACT', 1.0, delle), 0.35)
            grau = k.mix(k.bereich(wolke, 0.3, 0.7), mal(EISEN, 0.52), mal(EISEN, 0.44))
        farbe = k.mix(zunder, grau, ZUNDER)
        rau = k.mixf(zunder, 0.40 if stufe == 1 else 0.30, 0.66); metall = k.mixf(zunder, 1.0, 0.35)
        hoehe = k.math('ADD', k.math('MULTIPLY', delle, 1.0), k.math('MULTIPLY', zunder, 0.3)); staerke, abstand = 0.35, 0.0012
    else:
        zunder = 0.0
        # Stufe 1 (Fundstück): fast ganz unter grauer Patina, nur wo nachgeschliffen blank; Stufe 3: satiniert, wenig Patina
        patina = k.math('ADD', 0.80, k.math('MULTIPLY', k.bereich(wolke, 0.25, 0.7), 0.20)) if stufe == 1 else k.math('MULTIPLY', k.bereich(wolke, 0.35, 0.75), 0.35)
        streif = k.rauschen((70, 70, 1.5), 1.0, 2.0, 0.5)                           # Polierzüge längs, ~1 cm breit
        grund = mal(EISEN, 0.86 if stufe == 3 else 0.80)
        farbe = k.mix(patina, k.mix(k.bereich(streif, 0.3, 0.7), grund, mal(grund, 0.86)), k.mix(k.bereich(fleck, 0.3, 0.7), (0.155, 0.150, 0.145), (0.105, 0.100, 0.096)))
        if stufe == 1:
            farbe = k.mix(k.math('MULTIPLY', k.bereich(fleck, 0.62, 0.78), 0.55), farbe, (0.15, 0.115, 0.085))   # Anlaufflecken
        rau = k.math('ADD', 0.30 if stufe == 3 else 0.32, k.math('ADD', k.math('MULTIPLY', patina, 0.16), k.math('MULTIPLY', streif, 0.06)))
        metall = 1.0
        hoehe = k.math('MULTIPLY', streif, 0.15); staerke, abstand = 0.2, 0.0005
        try:
            b.inputs['Anisotropic'].default_value = 0.45
            tg = k.k('ShaderNodeTangent', direction_type='RADIAL', axis='Z'); nt.links.new(tg.outputs[0], b.inputs['Tangent'])
        except Exception as e: print('Anisotropie', e)
        if haut_x:   # Schmiedehaut am Rücken (Blattfeder)
            zunder = k.math('MULTIPLY', k.bereich(k.math('ADD', x, k.math('MULTIPLY', k.math('SUBTRACT', wolke, 0.5), 0.010)), haut_x[0], haut_x[1]), 0.92)
            farbe = k.mix(zunder, farbe, ZUNDER); rau = k.mixf(zunder, rau, 0.64); metall = k.mixf(zunder, metall, 0.4)
            hoehe = k.math('ADD', hoehe, k.math('MULTIPLY', zunder, k.math('MULTIPLY', delle, 2.0)))
    if blau:   # Bläuung: dünne Oxidschicht, an Kanten durchgegriffen
        farbe = k.mix(k.math('SUBTRACT', 1.0, k.math('MULTIPLY', kante, 0.8)), farbe, BLAU)
        rau = k.mixf(kante, 0.32, 0.22); metall = 0.9
    # Kantenabrieb: an konvexen Kanten blank
    abrieb = k.math('MULTIPLY', kante, 0.85 if stufe == 1 else 0.6)
    farbe = k.mix(abrieb, farbe, mal(EISEN, 0.9)); rau = k.mixf(abrieb, rau, 0.20); metall = k.mixf(abrieb, metall, 1.0)
    # Anschliff: Schneidenzone blank, Schleifspuren quer zur Schneide (~4 mm Bänder), einzelne Scharten
    blank = None
    if schneide:
        duenn = k.math('SUBTRACT', 1.0, k.bereich(k.math('ABSOLUTE', y), schneide * 0.6, schneide * 1.15))
        scharte = k.bereich(k.rauschen((40, 40, 160), 1.0, 1.0, 0.5), 0.70, 0.76)
        blank = k.math('MULTIPLY', duenn, k.math('SUBTRACT', 1.0, k.math('MULTIPLY', scharte, 0.8)))
    if fase_x:
        f = k.math('SUBTRACT', 1.0, k.bereich(k.math('ADD', x, k.math('MULTIPLY', k.math('SUBTRACT', fleck, 0.5), 0.004)), fase_x[0], fase_x[1]))
        blank = f if blank is None else k.math('MAXIMUM', blank, f)
    if blank is not None:
        quer = k.rauschen((5, 220, 220), 1.0, 1.0, 0.5)                             # Stein/Feile quer zur Schneide
        farbe = k.mix(blank, farbe, k.mix(k.bereich(quer, 0.3, 0.7), mal(EISEN, 0.78), mal(EISEN, 0.88)))
        rau = k.mixf(blank, rau, k.math('ADD', 0.22 if stufe == 3 else 0.26, k.math('MULTIPLY', quer, 0.06))); metall = k.mixf(blank, metall, 1.0)
        hoehe = k.mixf(blank, hoehe, k.math('MULTIPLY', quer, 0.15))
    # Rost: in Vertiefungen (Tiefe), am Ansatz (Feuchte), fleckig — nie auf frisch Geschliffenem
    pock = k.bereich(_voronoi(k, (90, 90, 90)), 0.05, 0.35)                         # Rostnester ~1 cm
    rmaske = k.math('MAXIMUM', tief, k.math('MULTIPLY', k.bereich(fleck, 0.64, 0.80), 0.7))
    if ansatz is not None:
        nah = k.math('SUBTRACT', 1.0, k.bereich(k.math('ABSOLUTE', k.math('SUBTRACT', z, ansatz)), 0.004, 0.03))
        rmaske = k.math('MAXIMUM', rmaske, k.math('MULTIPLY', nah, k.bereich(fleck, 0.35, 0.60)))
    rmaske = k.math('MULTIPLY', k.math('MULTIPLY', rmaske, k.math('SUBTRACT', 1.0, k.math('MULTIPLY', pock, 0.6))), rost, clamp=True)
    rmaske = k.math('MULTIPLY', rmaske, k.math('SUBTRACT', 1.0, abrieb))
    if blank is not None: rmaske = k.math('MULTIPLY', rmaske, k.math('SUBTRACT', 1.0, blank))
    farbe = k.mix(rmaske, farbe, k.mix(k.bereich(fleck, 0.3, 0.7), ROST_HELL, ROST_DUNKEL))
    if narben:
        narbe = k.math('MULTIPLY', k.math('SUBTRACT', 1.0, k.bereich(_voronoi(k, (150, 150, 150)), 0.10, 0.26)), k.math('MULTIPLY', k.bereich(fleck, 0.40, 0.62), narben), clamp=True)
        if blank is not None: narbe = k.math('MULTIPLY', narbe, k.math('SUBTRACT', 1.0, blank))
        farbe = k.mix(narbe, farbe, (0.045, 0.032, 0.024)); rau = k.mixf(narbe, rau, 0.8)
        hoehe = k.math('SUBTRACT', hoehe, k.math('MULTIPLY', narbe, 2.5))
    k.setze(b.inputs['Base Color'], farbe)
    k.setze(b.inputs['Metallic'], k.math('MULTIPLY', metall, k.math('SUBTRACT', 1.0, k.math('MULTIPLY', rmaske, 0.95))))
    k.setze(b.inputs['Roughness'], k.mixf(rmaske, rau, 0.88))
    k.relief(b, k.math('SUBTRACT', hoehe, k.math('MULTIPLY', rmaske, k.math('MULTIPLY', pock, -1.5))), staerke, abstand)
    return m


def holz(name, art='esche', stufe=1, stellen=(0.0,), mark=(0.004, 0.011), brand=(), risse_z=None, schmutz=1.0):
    """Holz mit Faser längs der Achse (z): Jahrringe als Zylinder um die Markröhre `mark` neben der Achse (der Stiel ist
    gespalten, die Ringe laufen als lange Streifen und zeigen sich am Hirnholz als Bögen). Ringporig (Esche, Hickory):
    Frühholz als dunkle Porenzeile am Ringanfang; zerstreutporig (Buche): Ringe schwach, Markstrahlen als kurze Spiegel.
    Griffstellen dunkel und glatt gegriffen, Schmutz in Poren und Ecken (Tiefe), Druckstellen."""
    m, nt, b = _nt(name); k = N(nt)
    x, y, z = _xyz(k)
    h = HOLZ[art]; plus = 6 if stufe == 3 else 0
    grund = lab(h['grund'][0] + plus, *h['grund'][1:]); griffc = lab(h['griff'][0] + plus * 0.5, *h['griff'][1:])
    frueh_c = lab(h['grund'][0] + plus - (16 if h['poren'] else 7), h['grund'][1] + 1, h['grund'][2] - 2)
    welle = k.rauschen((10, 10, 1.0), 1.0, 2.0, 0.5)
    dx = k.math('SUBTRACT', x, mark[0]); dy = k.math('SUBTRACT', y, mark[1])
    r = k.math('SQRT', k.math('ADD', k.math('MULTIPLY', dx, dx), k.math('MULTIPLY', dy, dy)))
    r = k.math('ADD', r, k.math('ADD', k.math('MULTIPLY', k.math('SUBTRACT', welle, 0.5), 0.005), k.math('MULTIPLY', z, 0.003)))
    band = k.math('FRACT', k.math('MULTIPLY', r, 1.0 / h['ring']))
    frueh = k.math('SUBTRACT', 1.0, k.bereich(band, 0.12, 0.34))
    ton = k.rauschen((5, 5, 0.8), 1.0, 2.0, 0.5)
    farbe = k.mix(k.bereich(ton, 0.3, 0.7), grund, mal(grund, 0.84))
    farbe = k.mix(k.math('MULTIPLY', frueh, 0.85 if h['poren'] else 0.35), farbe, frueh_c)
    if not h['poren']:   # Buche: Markstrahlen als kurze dunkle Spiegel längs
        strahl = k.bereich(k.rauschen((45, 900, 18), 1.0, 1.0, 0.5), 0.66, 0.72)
        farbe = k.mix(k.math('MULTIPLY', strahl, 0.4), farbe, mal(grund, 0.7))
    hand = k.griff(stellen, 0.10)
    farbe = k.mix(k.math('MULTIPLY', hand, 0.9 if stufe == 1 else 0.6), farbe, griffc)
    tief = _tiefe(k, 0.006)
    dreck = k.math('MULTIPLY', k.math('MAXIMUM', tief, k.math('MULTIPLY', hand, k.math('MULTIPLY', frueh, 0.6))), schmutz * (1.0 if stufe == 1 else 0.5), clamp=True)
    farbe = k.mix(dreck, farbe, mal(griffc, 0.45))
    delle = k.math('MULTIPLY', k.math('SUBTRACT', 1.0, k.bereich(_voronoi(k, (26, 26, 26)), 0.0, 0.08)), k.bereich(k.rauschen((7, 7, 7)), 0.55, 0.68))
    delle = k.math('MULTIPLY', delle, 1.0 if stufe == 1 else 0.3)
    farbe = k.mix(k.math('MULTIPLY', delle, 0.6), farbe, mal(griffc, 0.6))
    kante = _kante(k)
    farbe = k.mix(k.math('MULTIPLY', kante, 0.35), farbe, mal(grund, 1.15))       # Kanten blank gerieben
    rau = k.mixf(hand, 0.62 if stufe == 1 else 0.50, 0.30 if stufe == 1 else 0.36)
    rau = k.mixf(dreck, rau, 0.75)
    hoehe = k.math('SUBTRACT', k.math('MULTIPLY', frueh, -0.6 if h['poren'] else -0.2), k.math('MULTIPLY', delle, 1.5))
    if risse_z:
        riss = k.math('MULTIPLY', k.bereich(k.rauschen((60, 60, 1.0), 1.0, 0.0, 0.5), 0.735, 0.745), k.math('SUBTRACT', 1.0, k.bereich(z, risse_z[0], risse_z[1])))
        farbe = k.mix(riss, farbe, (0.02, 0.014, 0.01)); hoehe = k.math('SUBTRACT', hoehe, k.math('MULTIPLY', riss, 4.0))
    for bz in brand:   # Brandzeichen des Försterhofs: Ring mit Querstrich, eingebrannt, verkohlt
        u = k.math('DIVIDE', x, 0.009); v = k.math('DIVIDE', k.math('SUBTRACT', z, bz), 0.009)
        rr = k.math('SQRT', k.math('ADD', k.math('MULTIPLY', u, u), k.math('MULTIPLY', v, v)))
        ringm = k.math('SUBTRACT', 1.0, k.bereich(k.math('ABSOLUTE', k.math('SUBTRACT', rr, 1.0)), 0.10, 0.22))
        strich = k.math('MULTIPLY', k.math('SUBTRACT', 1.0, k.bereich(k.math('ABSOLUTE', u), 0.10, 0.20)), k.math('SUBTRACT', 1.0, k.bereich(k.math('ABSOLUTE', v), 0.9, 1.5)))
        zeichen = k.math('MULTIPLY', k.math('MAXIMUM', ringm, strich), k.bereich(y, 0.004, 0.009), clamp=True)
        farbe = k.mix(k.math('MULTIPLY', zeichen, 0.9), farbe, KOHLE); hoehe = k.math('SUBTRACT', hoehe, k.math('MULTIPLY', zeichen, 3.0)); rau = k.mixf(zeichen, rau, 0.8)
    k.setze(b.inputs['Base Color'], farbe); k.setze(b.inputs['Roughness'], rau)
    k.relief(b, hoehe, 0.35, 0.0006)
    return m


def leder(name, stufe=1, farbe=None):
    """Pflanzlich gegerbtes Leder als gewickeltes Band: Narbung (Zellen ~2,5 mm, flach), an den Bandkanten abgegriffen
    (heller, glatter), Schmutz in den Spalten zwischen den Windungen (Tiefe), dunkle Schweissflecken. Stufe 3 neu."""
    m, nt, b = _nt(name); k = N(nt)
    c = farbe or ((0.075, 0.036, 0.018) if stufe == 1 else (0.15, 0.068, 0.030))
    tief = _tiefe(k, 0.003); kante = _kante(k)
    fleck = k.rauschen((25, 25, 25), 1.0, 3.0, 0.55)
    narbe = _voronoi(k, (380, 380, 380))
    f = k.mix(k.math('MULTIPLY', k.bereich(fleck, 0.55, 0.75), 0.6 if stufe == 1 else 0.2), c, mal(c, 0.6))
    f = k.mix(k.math('MULTIPLY', kante, 0.75 if stufe == 1 else 0.3), f, tuple(min(1.0, v * 2.0) for v in c))
    f = k.mix(k.math('MULTIPLY', tief, 0.85), f, mal(c, 0.35))
    k.setze(b.inputs['Base Color'], f)
    k.setze(b.inputs['Roughness'], k.mixf(k.math('MULTIPLY', kante, 0.8), 0.62 if stufe == 1 else 0.55, 0.36))
    k.relief(b, k.math('MULTIPLY', k.bereich(narbe, 0.0, 0.5), 0.25), 0.25, 0.0004)
    return m


def schnur(name, stufe=1):
    """Gepichte Hanfschnur (Abbindung der Wicklung): dunkel, halbmatt, Schmutz in den Gängen."""
    m, nt, b = _nt(name); k = N(nt)
    tief = _tiefe(k, 0.002)
    c = (0.040, 0.030, 0.020) if stufe == 1 else (0.060, 0.042, 0.026)
    k.setze(b.inputs['Base Color'], k.mix(tief, c, mal(c, 0.4)))
    k.setze(b.inputs['Roughness'], k.mixf(tief, 0.5, 0.8))
    return m


def draht(name, stufe=1):
    """Eisendraht aus dem Altbestand (Zink weitgehend ab): grau, an den Windungsrücken blank gegriffen, Rost in den
    Gängen. Stufe 3: gebläut."""
    m, nt, b = _nt(name); k = N(nt)
    tief = _tiefe(k, 0.002); kante = _kante(k); fleck = k.rauschen((40, 40, 40), 1.0, 2.0, 0.5)
    grund = mal(EISEN, 0.42) if stufe == 1 else BLAU
    f = k.mix(kante, grund, mal(EISEN, 0.8))
    rost = k.math('MULTIPLY', k.math('MAXIMUM', tief, k.bereich(fleck, 0.6, 0.75)), 0.9 if stufe == 1 else 0.0, clamp=True)
    f = k.mix(rost, f, ROST_HELL)
    k.setze(b.inputs['Base Color'], f)
    k.setze(b.inputs['Metallic'], k.math('SUBTRACT', 1.0, rost))
    k.setze(b.inputs['Roughness'], k.mixf(rost, k.mixf(kante, 0.48, 0.25), 0.88))
    return m


def messing(name):
    """Messing: F0 nach Messung, Patina in Vertiefungen und Flecken, an Kanten und Griffstellen blank gegriffen."""
    m, nt, b = _nt(name); k = N(nt)
    tief = _tiefe(k, 0.003); kante = _kante(k); wolke = k.rauschen((40, 40, 40), 1.0, 3.0, 0.55)
    patina = k.math('MULTIPLY', k.math('MAXIMUM', tief, k.bereich(wolke, 0.58, 0.75)), 0.9, clamp=True)
    patina = k.math('MULTIPLY', patina, k.math('SUBTRACT', 1.0, kante))
    f = k.mix(patina, mal(MESSING_F0, 0.82), (0.07, 0.055, 0.025))
    f = k.mix(k.math('MULTIPLY', kante, 0.7), f, MESSING_F0)
    k.setze(b.inputs['Base Color'], f)
    k.setze(b.inputs['Metallic'], k.mixf(patina, 1.0, 0.3))
    k.setze(b.inputs['Roughness'], k.mixf(patina, k.mixf(kante, 0.32, 0.20), 0.7))
    k.relief(b, wolke, 0.08, 0.0004)
    return m


def horn(name, hell, dunkel, rillen=1.0, glanz=0.4):
    """Hirschhorn/Horn: dunkle Längsrillen (Tiefe und Muster), Perlen und Rücken hell und glatt gegriffen."""
    m, nt, b = _nt(name); k = N(nt)
    tief = _tiefe(k, 0.003); kante = _kante(k)
    rille = k.rauschen((120, 120, 6), 1.0, 2.0, 0.55)
    dunkelzone = k.math('MAXIMUM', tief, k.math('MULTIPLY', k.math('SUBTRACT', 1.0, k.bereich(rille, 0.38, 0.6)), rillen), clamp=True)
    c = k.mix(dunkelzone, hell, dunkel)
    c = k.mix(k.math('MULTIPLY', kante, 0.6), c, tuple(min(0.79, v * 1.25) for v in hell))
    k.setze(b.inputs['Base Color'], c)
    k.setze(b.inputs['Roughness'], k.mixf(dunkelzone, glanz - 0.1, 0.7))
    k.relief(b, k.math('MULTIPLY', dunkelzone, -1.0), 0.4, 0.001)
    return m


def blech(name, hitze=0.0):
    """Edelstahlblech der Räucherkanne: stumpf, Russ am Deckel und an der Tülle (z hoch), Anlauffarben am Feuerraum."""
    m, nt, b = _nt(name); k = N(nt)
    x, y, z = _xyz(k)
    tief = _tiefe(k, 0.004); kante = _kante(k); wolke = k.rauschen((14, 14, 14), 1.0, 3.0, 0.55)
    edel = (0.669, 0.639, 0.598)                                                    # physicallybased.info „Stainless Steel“
    russ = k.math('MULTIPLY', k.math('MAXIMUM', k.bereich(z, 0.05, 0.12), tief), k.bereich(wolke, 0.3, 0.6), clamp=True)
    f = k.mix(k.bereich(wolke, 0.3, 0.7), mal(edel, 0.62), mal(edel, 0.48))
    f = k.mix(k.math('MULTIPLY', k.bereich(z, -0.06, 0.04), 0.5 * hitze), f, (0.16, 0.10, 0.05))   # Anlaufen (strohgelb–braun)
    f = k.mix(russ, f, (0.02, 0.018, 0.016))
    f = k.mix(k.math('MULTIPLY', kante, 0.5), f, edel)
    k.setze(b.inputs['Base Color'], f)
    k.setze(b.inputs['Metallic'], k.mixf(russ, 1.0, 0.1))
    k.setze(b.inputs['Roughness'], k.mixf(russ, 0.42, 0.85))
    return m
