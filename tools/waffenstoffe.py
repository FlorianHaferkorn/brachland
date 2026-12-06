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
    # D599 (Flo 06.12.2026: Stiel „blassrosa, plastikhaft“): geölte Teilstiele dunkler und gesättigter. Bezug: geölte
    # Stiele im Foto `faellaxt-commons-takunawan.jpg` (REFERENZ_WAFFEN F; Tageslicht, überbelichtet) L* 79, a* 14,5, b* 27,4
    # — Farbwinkel 62°, also orange-gelb, nicht rosa (D598: a*/b* bei L* 59 bleich ⇒ rosa). Als Albedo: L* 45–48, Buntheit
    # C* ≈ 31 (Leinöl dunkelt und sättigt: L* −5…−10, b* +6…+10 — Überschlag, benannt). Hickory (Altbestand, Splint mit
    # Kernanteil, rötlicher), Esche (selbst gezogen, gelber). Griffzonen: Handschweiss und Fett dunkeln bis L* 34–36.
    'hickory_geoelt': dict(grund=(45, 11.0, 29.0), griff=(32, 12.0, 22.0), ring=0.0030, poren=True),
    'esche_geoelt':   dict(grund=(48, 8.0, 30.0), griff=(34, 9.5, 23.0), ring=0.0034, poren=True),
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


# ---------------------------------------------------------------- D598: gescannte Oberflächen statt Rauschen
# Ordner der abgeleiteten Graukarten aus `tools/waffenscans.py` (1 mm/px, Mittel 0,5, z-Wert × 0,18). Gesetzt nur von
# `tools/teilmodelle.py` (die Teil-Axt); `waffenmodelle.py` (D595) läuft ohne und bleibt beim Rauschen.
SCANS = None
# D599: Massstab der Zunderschollen gegen den Scan (`metal_plate_02`, Kachel 2 m) — 0,4 gibt im Testbild einen
# Autokorrelations-Halbwert um 2 mm (Foto 0,7–1,0 mm; Grenze R13); siehe `stahl_teil`
SCHOLLE_STRECK = 0.4


def _scan(k, name, streck=(1.0, 1.0, 1.0), versatz=(0.0, 0.0, 0.0), mischung=0.2):
    """Graukarte `name` als Würfelprojektion in **realer Grösse** (Objektkoordinaten in m; Kachel aus `karten.json`).
    `streck` dehnt die Struktur je Achse (Schleifriefen: längs gezogene Kratzer), `versatz` holt eine andere Stelle des
    Scans für ein zweites, unabhängiges Feld. Würfelprojektion: Fläche mit Normale x liest (y, z), mit y (x, z), mit z
    (x, y) — die Holzfaser liegt in den abgeleiteten Karten senkrecht (v), also entlang z. Ausgabe 0…1, Mittel 0,5."""
    import bpy, os, json
    info = json.load(open(os.path.join(SCANS, 'karten.json')))[name]
    img = bpy.data.images.get('scan-' + name)
    if img is None:
        img = bpy.data.images.load(os.path.join(SCANS, name + '.png')); img.name = 'scan-' + name
        img.colorspace_settings.name = 'Non-Color'
    t = k.k('ShaderNodeTexImage', projection='BOX', interpolation='Cubic', extension='REPEAT')
    t.projection_blend = mischung; t.image = img
    tc = k.k('ShaderNodeTexCoord'); mp = k.k('ShaderNodeMapping')
    kachel = info['kachel_m']
    mp.inputs['Scale'].default_value = tuple(1.0 / (kachel * s) for s in streck)
    mp.inputs['Location'].default_value = versatz
    k.nt.links.new(tc.outputs['Object'], mp.inputs['Vector']); k.nt.links.new(mp.outputs['Vector'], t.inputs['Vector'])
    return t.outputs['Color']


def _z(k, s):
    """z-Wert einer Scan-Graukarte (Mittel 0, Streuung 1)."""
    return k.math('DIVIDE', k.math('SUBTRACT', s, 0.5), 0.18)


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


def holz(name, art='esche', stufe=1, stellen=(0.0,), mark=(0.004, 0.011), brand=(), risse_z=None, schmutz=1.0, aufkleber=None, stempel=None, zug=0.0, hell=0):
    """Holz mit Faser längs der Achse (z): Jahrringe als Zylinder um die Markröhre `mark` neben der Achse (der Stiel ist
    gespalten, die Ringe laufen als lange Streifen und zeigen sich am Hirnholz als Bögen). Ringporig (Esche, Hickory):
    Frühholz als dunkle Porenzeile am Ringanfang; zerstreutporig (Buche): Ringe schwach, Markstrahlen als kurze Spiegel.
    Griffstellen dunkel und glatt gegriffen, Schmutz in Poren und Ecken (Tiefe), Druckstellen."""
    m, nt, b = _nt(name); k = N(nt)
    x, y, z = _xyz(k)
    h = HOLZ[art]; plus = ((2 if art.endswith('_geoelt') else 6) if stufe == 3 else 0) + hell   # `hell`: L* dazu (D596: Teilstiele, D597 R10)
    geoelt = art.endswith('_geoelt')   # D599: Teilstiele
    grund = lab(h['grund'][0] + plus, *h['grund'][1:]); griffc = lab(h['griff'][0] + plus * 0.5, *h['griff'][1:])
    frueh_c = lab(h['grund'][0] + plus - (16 if h['poren'] else 7), h['grund'][1] + 1, h['grund'][2] - 2)
    # D598: mit Scans die Faser aus `ash_veneer` (Esche; Hickory ringporig wie Esche, Überschlag) und das Altholz aus
    # `fine_grained_wood` statt Rauschen — Faser entlang der Stielachse z (Würfelprojektion, Karte senkrecht)
    faser = _scan(k, 'esche', versatz=(0.0, 0.0, 0.37)) if SCANS else None
    welle = faser if SCANS else k.rauschen((10, 10, 1.0), 1.0, 2.0, 0.5)
    dx = k.math('SUBTRACT', x, mark[0]); dy = k.math('SUBTRACT', y, mark[1])
    r = k.math('SQRT', k.math('ADD', k.math('MULTIPLY', dx, dx), k.math('MULTIPLY', dy, dy)))
    r = k.math('ADD', r, k.math('ADD', k.math('MULTIPLY', k.math('SUBTRACT', welle, 0.5), 0.005), k.math('MULTIPLY', z, 0.003)))
    band = k.math('FRACT', k.math('MULTIPLY', r, 1.0 / h['ring']))
    frueh = k.math('SUBTRACT', 1.0, k.bereich(band, 0.12, 0.34))
    ton = _scan(k, 'altholz', versatz=(0.21, 0.5, 0.0)) if SCANS else k.rauschen((5, 5, 0.8), 1.0, 2.0, 0.5)
    farbe = k.mix(k.bereich(ton, 0.3, 0.7), grund, mal(grund, 0.84))
    if SCANS:   # Faserbild: Spätholz hell, Porenzeilen dunkel (Esche L* ±6, Überschlag nach dem Scan)
        farbe = _mal_s(k, farbe, k.math('ADD', 1.0, k.math('MULTIPLY', _z(k, faser), 0.10)))
    farbe = k.mix(k.math('MULTIPLY', frueh, 0.85 if h['poren'] else 0.35), farbe, frueh_c)
    if not h['poren']:   # Buche: Markstrahlen als kurze dunkle Spiegel längs
        strahl = k.bereich(k.rauschen((45, 900, 18), 1.0, 1.0, 0.5), 0.66, 0.72)
        farbe = k.mix(k.math('MULTIPLY', strahl, 0.4), farbe, mal(grund, 0.7))
    hand = k.griff(stellen, 0.10)
    farbe = k.mix(k.math('MULTIPLY', hand, 0.9 if stufe == 1 else 0.6), farbe, griffc)
    if geoelt and SCANS:   # D599: Handschweiss fleckig in den Griffzonen (Altholz-Scan als Wolke), dunkler als der Griff selbst
        schweiss = k.math('MULTIPLY', hand, k.bereich(_scan(k, 'altholz', versatz=(0.61, 0.13, 0.4), streck=(0.5, 0.5, 0.5)), 0.42, 0.62), clamp=True)
        farbe = k.mix(k.math('MULTIPLY', schweiss, 0.7), farbe, mal(griffc, 0.72))
    tief = _tiefe(k, 0.006)
    dreck = k.math('MULTIPLY', k.math('MAXIMUM', tief, k.math('MULTIPLY', hand, k.math('MULTIPLY', frueh, 0.6))), schmutz * (1.0 if stufe == 1 else 0.5), clamp=True)
    farbe = k.mix(dreck, farbe, mal(griffc, 0.45))
    delle = k.math('MULTIPLY', k.math('SUBTRACT', 1.0, k.bereich(_voronoi(k, (26, 26, 26)), 0.0, 0.08)), k.bereich(k.rauschen((7, 7, 7)), 0.55, 0.68))
    delle = k.math('MULTIPLY', delle, 1.0 if stufe == 1 else 0.3)
    farbe = k.mix(k.math('MULTIPLY', delle, 0.6), farbe, mal(griffc, 0.6))
    kante = _kante(k)
    farbe = k.mix(k.math('MULTIPLY', kante, 0.35), farbe, mal(grund, 1.15))       # Kanten blank gerieben
    if SCANS:   # D598: geölt; Griffzonen mit Öl und Handfett glänzend 0,30, sonst 0,58 ± 0,06 aus der Rauheit des Scans
        # D599 geölt: Fläche 0,46 (Leinöl satiniert), Griffzonen 0,24 (Öl + Handfett glänzt)
        rau = k.mixf(hand, k.math('ADD', (0.46 if geoelt else 0.58) if stufe == 1 else (0.42 if geoelt else 0.50), k.math('MULTIPLY', _z(k, _scan(k, 'esche_rau', versatz=(0.0, 0.0, 0.37))), 0.06)),
                     k.math('ADD', 0.24 if geoelt else 0.30, k.math('MULTIPLY', _z(k, _scan(k, 'altholz_rau')), 0.04)))
    else:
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
    if stempel is not None:   # D596: Brandstempel des Herstellers (Altbestand): Rahmen mit drei Balken, unleserlich abgegriffen
        u = k.math('DIVIDE', x, 0.011); v = k.math('DIVIDE', k.math('SUBTRACT', z, stempel), 0.016)
        rahmen = k.math('MAXIMUM', k.math('ABSOLUTE', u), k.math('ABSOLUTE', v))
        linie = k.math('SUBTRACT', 1.0, k.bereich(k.math('ABSOLUTE', k.math('SUBTRACT', rahmen, 0.9)), 0.05, 0.12))
        balken = k.math('MULTIPLY', k.math('SUBTRACT', 1.0, k.bereich(k.math('ABSOLUTE', k.math('SUBTRACT', k.math('FRACT', k.math('MULTIPLY', k.math('ADD', v, 1.0), 2.0)), 0.5)), 0.12, 0.2)),
                        k.math('SUBTRACT', 1.0, k.bereich(rahmen, 0.62, 0.7)))
        zeichen = k.math('MULTIPLY', k.math('MAXIMUM', linie, balken), k.math('MULTIPLY', k.bereich(y, 0.002, 0.007), k.bereich(welle, 0.25, 0.55)), clamp=True)
        farbe = k.mix(k.math('MULTIPLY', zeichen, 0.75), farbe, KOHLE); hoehe = k.math('SUBTRACT', hoehe, k.math('MULTIPLY', zeichen, 2.0))
    if aufkleber is not None:   # D596: Rest des Lageraufklebers (Papier, vergilbt, abgerissen, Kleberrand dunkel)
        za, zb = aufkleber
        flaeche = k.math('MULTIPLY', k.bereich(z, za, za + 0.004), k.math('SUBTRACT', 1.0, k.bereich(z, zb - 0.004, zb)))
        riss = k.bereich(k.math('ADD', k.rauschen((40, 40, 40), 1.0, 2.0, 0.6), k.math('MULTIPLY', k.bereich(z, za, zb), 0.25)), 0.48, 0.52)
        papier = k.math('MULTIPLY', k.math('MULTIPLY', flaeche, riss), k.bereich(y, -0.004, 0.002), clamp=True)
        kleber = k.math('MULTIPLY', k.math('MULTIPLY', flaeche, k.math('SUBTRACT', 1.0, riss)), k.bereich(y, -0.004, 0.002), clamp=True)
        farbe = k.mix(k.math('MULTIPLY', kleber, 0.5), farbe, mal(griffc, 0.8))
        farbe = k.mix(papier, farbe, lab(70, 2.0, 16.0)); rau = k.mixf(papier, rau, 0.9)
    if zug:   # D596: Zugmesserfacetten (selbst gezogener Stiel): flache Bahnen, an den Graten heller gerieben
        kante_z = k.math('MULTIPLY', _kante(k, 0.0015), zug)
        farbe = k.mix(k.math('MULTIPLY', kante_z, 0.5), farbe, mal(grund, 1.12))
    k.setze(b.inputs['Base Color'], farbe); k.setze(b.inputs['Roughness'], rau)
    if SCANS:   # Faser als Relief (offene Poren der Esche ≈ 0,2–0,3 mm, gemittelt auf 1 mm)
        hoehe = k.math('ADD', hoehe, k.math('MULTIPLY', k.math('SUBTRACT', faser, 0.5), 0.6))
    k.relief(b, hoehe, 0.35, 0.0006)
    return m


def leder(name, stufe=1, farbe=None):
    """Pflanzlich gegerbtes Leder als gewickeltes Band: Narbung (Zellen ~2,5 mm, flach), an den Bandkanten abgegriffen
    (heller, glatter), Schmutz in den Spalten zwischen den Windungen (Tiefe), dunkle Schweissflecken. Stufe 3 neu."""
    m, nt, b = _nt(name); k = N(nt)
    c = farbe or ((0.075, 0.036, 0.018) if stufe == 1 else (0.15, 0.068, 0.030))
    tief = _tiefe(k, 0.003); kante = _kante(k)
    fleck = k.rauschen((25, 25, 25), 1.0, 3.0, 0.55)
    narbe = _scan(k, 'leder_rau') if SCANS else _voronoi(k, (380, 380, 380))   # D598: Narbung aus `brown_leather`
    f = k.mix(k.math('MULTIPLY', k.bereich(fleck, 0.55, 0.75), 0.6 if stufe == 1 else 0.2), c, mal(c, 0.6))
    f = k.mix(k.math('MULTIPLY', kante, 0.75 if stufe == 1 else 0.3), f, tuple(min(1.0, v * 2.0) for v in c))
    f = k.mix(k.math('MULTIPLY', tief, 0.85), f, mal(c, 0.35))
    k.setze(b.inputs['Base Color'], f)
    if SCANS:   # D598: Leder halbmatt 0,52 ± 0,05 nach dem Scan, abgegriffene Kanten 0,34; Narbung und Falten als Relief
        k.setze(b.inputs['Roughness'], k.mixf(k.math('MULTIPLY', kante, 0.8), k.math('ADD', 0.52, k.math('MULTIPLY', _z(k, narbe), 0.05)), 0.34))
        k.relief(b, k.math('ADD', k.math('MULTIPLY', narbe, 0.25), k.math('MULTIPLY', _scan(k, 'leder'), 0.3)), 0.25, 0.0004)
    else:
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


# ---------------------------------------------------------------- D596: Teile der Axt (`tools/teilmodelle.py`)
# Ein Stoff je Teil im Zustand „Altbestand mit neuem Anschliff“; Material und Härtung legt das Spiel darüber
# (`src/kampf/teilstoff.ts`) und liest dafür die **Maske**: R = Nähe zur Schneide (0 Körper … 1 Schneide, weich),
# G = 0,5 + 0,5 · grosse Flecken (nur Stahl, sonst 0 — Muster für Bunthärten und Härtlingsbruch), B = Rost/Zunder (was
# eine Überholung wegnimmt). A-71 behoben: (1) Schneidenzone nicht mehr als weisses Band — schmaler (≈ 1,4 cm statt 2,2),
# satiniert (Rauheit 0,38 statt 0,22: Schleifbild Körnung 120–240, Ra 0,5–1 µm, Überschlag), Rand ausgefranst, der Schliff
# fasst in der Übergangszone nur die Höhen; (2) Pocken nicht mehr als Löcher: Rostnarben 1–2 mm, nur in Rostflecken, flach,
# rotbraun statt schwarz; (3) Körper dunkler (Zunder L* um 20, Patina um 30) — die Fläche liest als Eisen, nicht als Kreide.
def _maske(k, nt, r, g, b):
    """Emission 'Maske' (R, G, B) — nur für den Back der Maskenkarte, nicht an die Oberfläche gehängt."""
    cc = k.k('ShaderNodeCombineColor')
    k.setze(cc.inputs[0], r); k.setze(cc.inputs[1], g); k.setze(cc.inputs[2], b)
    em = k.k('ShaderNodeEmission'); em.name = 'Maske'; nt.links.new(cc.outputs[0], em.inputs['Color'])
    return em


def _mal_s(k, c, f):
    """Farbe (Sockel) × Zahl (Sockel)."""
    n = k.k('ShaderNodeVectorMath', operation='SCALE'); k.setze(n.inputs[0], c); k.setze(n.inputs['Scale'], f)
    return n.outputs[0]


def stahl_teil(name, zone=('y', 0.0006, 0.0075), rost=0.4, stempel=None, walz_x=None, lack=0.0, eingeschliffen=1.0, auge_x=None):
    """Altbestand mit neuem Anschliff. `zone`: ('sichel', x0, zm, hh, bauch) — D597 R1: Schliffband als Sichel entlang
    der Schneide (Schneide bei x0 − bauch·(1 − u²), u = (z − zm)/hh); ('y', a, b) — Schneide, wo die halbe Dicke unter
    a … b fällt; ('x', a, b) — Bahn, wo |x| über a … b steigt (Hammer). `stempel` = (x, z): alter Herstellerstempel (Oval
    mit Balken, eingeschlagen, halb ausgeschliffen). `walz_x`: Blatt aus einer Kreissägescheibe hinter x (Walzhaut
    gealtert, Kreisschliff des Herstellers) mit Feuerschweissnaht zum Auge. `lack`: Reste des schwarzen Fabriklacks in
    Ecken (Fäustel). `auge_x`: Augenbereich ab hier (R11: Zunder über dem Auge dunkler, Wangenkuppen heller).

    Regeln aus `docs/referenz/REFERENZ_WAFFEN.md` (D597): R1 Sichel 12,5 mm Mitte / 6 mm Ecken, Innenrand unruhig,
    Feilzone bis 60 mm dahinter nur als Rauheit; R4 Patina/Zunder ≤ lin 0,25, Rauheit fleckig; R6 Narben als Sprenkel in
    Feldern, keine Löcher; R7 orangebrauner Rost nur in den Tiefen; R11 Auge dunkler und rauer, Wangenkuppen heller;
    R13 nichts unter 2 Texel als Relief (Hammerfacetten sind seit D598 Geometrie im Hochnetz, kein Rauschen).

    **D598 (Flo 06.12.2026: „zu matt und knetig“):** Felder und Feinstruktur aus Scans (`_scan`, `tools/waffenscans.py`)
    statt Rauschen — Schollen und Flecken aus `metal_plate_02`, grosse Felder aus `rust_coarse_01`, Korn und Sprenkel aus
    `Metal063`, Rauheitsflecken und Rostverteilung aus `rusty_metal_04`, Schleifriefen aus den Kratzern von
    `blue_metal_plate`, entlang x gestreckt (quer zur Schneide, die entlang z läuft). **Glanz nach realen Werten**
    (Quellen in `assets/HERKUNFT.md`): Schliffband 0,18–0,28 in Riefen, Abzug 0,15 (Schleifbild Körnung 120–400; TennoGen-
    Leitfaden 0,2 für glänzendes Metall, D597); Patina 0,42 ± 0,08, Zunder halbmatt 0,50 ± 0,08 (Walzzunder satiniert, nicht
    kreidig); Kanten −0,20, Wangenkuppen −0,12 (abgegriffen); Rost 0,88 matt. Ersetzt D597 R2 „Band 0,30–0,40“ (Flo
    06.12.2026: blank 0,15–0,30). Maske R = Nähe zur Schneide (1 an der Kante, 0,5 am Innenrand des Bands)."""
    m, nt, b = _nt(name); k = N(nt)
    x, y, z = _xyz(k)
    tief = _tiefe(k); kante = _kante(k)
    wolke = _scan(k, 'narben', versatz=(0.31, 0.17, 0.0))           # grosse weiche Felder 5–20 cm (rust_coarse_01)
    fleck = _scan(k, 'schollen')                                     # Schollen und Flecken 1–5 cm (metal_plate_02)
    gross = _scan(k, 'schollen', versatz=(0.47, 0.11, 0.23))        # Maske G (Bunthärten, Härtling): andere Stelle
    rflecken = _scan(k, 'rost_rau', versatz=(0.2, 0.6, 0.1))         # Rauheitsflecken 1–4 cm (rusty_metal_04)
    korn = _scan(k, 'zunder')                                        # Korn 1–3 mm (Metal063)
    zrau = _scan(k, 'zunder_rau'); zh = _scan(k, 'zunder_hoehe')
    rostfeld = _scan(k, 'rost', versatz=(0.05, 0.4, 0.7))           # Rotanteil (rusty_metal_04)
    # Zunder: Schollen, an Kanten abgegriffen; Patina darunter.
    # D599 (Flo: Schollen „großflächig wie Tarnflecken“): kleinteilig. Gemessen am Foto `axtkopf-nps-stahlschneide.jpg`
    # (REFERENZ_WAFFEN; Kopf 160 mm angenommen, 0,12 mm/px; `tools/schollenmass.py`): abgeplatzter Zunder als
    # Sprenkel Ø Median 0,8–0,9 mm, p90 1,8–2,4 mm, Autokorrelation-Halbwert 0,7–1,0 mm; D598 im Testbild 4,9 mm (p90 9 mm).
    # Gebaut: Schollen aus demselben Scan × SCHOLLE_STRECK (Halbwert ≈ 2 mm) — **doppelt so gross wie am Foto, benannt**:
    # R13, unter 2 Texel (≈ 1,8 mm im Spiel) flimmert es. Die cm-grossen Felder bleiben nur als **Dichte** (wo der Zunder
    # noch hält und wo er abgeplatzt ist), nicht als Fleck; Rand scharf (Schwelle ±0,015 statt ±0,05), Schollen als Stufe.
    klein = _scan(k, 'schollen', streck=(SCHOLLE_STRECK,) * 3, versatz=(0.29, 0.53, 0.17))
    dichte = k.math('SUBTRACT', k.math('ADD', k.math('MULTIPLY', wolke, 0.5), k.math('MULTIPLY', fleck, 0.5)), 0.5)
    scholle = k.math('ADD', klein, k.math('MULTIPLY', dichte, 1.2))
    # D599: Schwelle 0,53 statt 0,50 — mehr Zunder abgeplatzt (≈ 40 % Deckung), Patina darunter heller und brauner
    # (lin 0,09–0,13 statt 0,064–0,095): Stufe 1 ist das gefundene, rostig-graubraune Stück (NPS-Foto L 118 im Median),
    # Stufe 3 das schwarz geschmiedete — im Testbild lag Stufe 1 sonst so dunkel wie Stufe 3 (L 87 : 92)
    zunder = k.math('MULTIPLY', k.math('SUBTRACT', 1.0, k.math('MULTIPLY', kante, 0.9)), k.bereich(scholle, 0.515, 0.545), clamp=True)
    patina = k.mix(k.bereich(fleck, 0.3, 0.7), (0.130, 0.116, 0.098), (0.090, 0.080, 0.067))
    farbe = k.mix(zunder, patina, ZUNDER)
    farbe = _mal_s(k, farbe, k.math('ADD', 1.0, k.math('MULTIPLY', _z(k, korn), 0.09)))   # Korn ±9 % (R4: ≤ lin 0,25)
    rau = k.math('ADD', k.mixf(zunder, 0.42, 0.50), k.math('ADD', k.math('MULTIPLY', _z(k, zrau), 0.055), k.math('MULTIPLY', _z(k, rflecken), 0.05)))
    metall = k.mixf(zunder, 0.85, 0.40)
    # D599: die weiche Höhe des Zunderscans (`zh`, Ursache der „Wurmwülste“) nur noch schwach; Schollen als harte Stufe
    hoehe = k.math('ADD', k.math('MULTIPLY', zunder, 0.6), k.math('MULTIPLY', k.math('SUBTRACT', zh, 0.5), 0.08))
    if auge_x is not None:   # R11: über dem Auge Zunder dunkler und rauer, auf den Wangenkuppen abgegriffen heller und glatter
        auge = k.bereich(x, auge_x - 0.025, auge_x + 0.005)
        wange = k.math('MULTIPLY', k.bereich(x, auge_x - 0.09, auge_x - 0.07), k.math('SUBTRACT', 1.0, k.bereich(x, auge_x - 0.035, auge_x - 0.015)))
        farbe = k.mix(k.math('MULTIPLY', auge, 0.2), farbe, (0.0, 0.0, 0.0))
        farbe = k.mix(k.math('MULTIPLY', wange, 0.15), farbe, (0.30, 0.29, 0.28))
        rau = k.math('ADD', rau, k.math('SUBTRACT', k.math('MULTIPLY', auge, 0.06), k.math('MULTIPLY', wange, 0.12)))
    if walz_x is not None:   # Sägeblatt: glatter Walzstahl, Kreisschliff (Bögen um eine ferne Mitte, 3 mm), gealtert
        blatt = k.math('SUBTRACT', 1.0, k.bereich(x, walz_x - 0.004, walz_x + 0.004))
        dxm = k.math('SUBTRACT', x, 0.16); dzm = k.math('SUBTRACT', z, -0.25)
        rr = k.math('SQRT', k.math('ADD', k.math('MULTIPLY', dxm, dxm), k.math('MULTIPLY', dzm, dzm)))
        kreis = k.math('SUBTRACT', 1.0, k.math('ABSOLUTE', k.math('SUBTRACT', k.math('FRACT', k.math('DIVIDE', rr, 0.003)), 0.5)))
        sage = k.mix(k.bereich(kreis, 0.4, 0.9), (0.105, 0.100, 0.095), (0.135, 0.130, 0.124))
        farbe = k.mix(blatt, farbe, sage); rau = k.mixf(blatt, rau, k.mixf(k.bereich(rflecken, 0.3, 0.7), 0.28, 0.44)); metall = k.mixf(blatt, metall, 0.9)
        hoehe = k.mixf(blatt, hoehe, k.math('MULTIPLY', kreis, 0.05))
        naht = k.math('SUBTRACT', 1.0, k.bereich(k.math('ABSOLUTE', k.math('SUBTRACT', k.math('ADD', x, k.math('MULTIPLY', k.math('SUBTRACT', wolke, 0.5), 0.004)), walz_x)), 0.0007, 0.0014))
        farbe = k.mix(k.math('MULTIPLY', naht, 0.85), farbe, (0.022, 0.020, 0.018)); hoehe = k.math('SUBTRACT', hoehe, k.math('MULTIPLY', naht, 0.8))
    if lack:   # Fabriklack schwarz, in Ecken und Vertiefungen gehalten
        l = k.math('MULTIPLY', k.math('MAXIMUM', tief, k.bereich(wolke, 0.62, 0.70)), lack, clamp=True)
        l = k.math('MULTIPLY', l, k.math('SUBTRACT', 1.0, kante))
        farbe = k.mix(l, farbe, (0.022, 0.022, 0.024)); rau = k.mixf(l, rau, 0.45); metall = k.mixf(l, metall, 0.0)
    # R9 + D598: Kantenabrieb — Albedo +12 % Richtung Eisen × 0,3, Rauheit −0,20 (abgegriffen glänzt)
    abrieb = k.math('MULTIPLY', kante, 0.7)
    farbe = k.mix(k.math('MULTIPLY', abrieb, 0.12), farbe, mal(EISEN, 0.3))
    rau = k.math('SUBTRACT', rau, k.math('MULTIPLY', abrieb, 0.20))
    # Anschliff
    zunge = _scan(k, 'schollen', versatz=(0.13, 0.71, 0.4))
    if zone[0] == 'sichel':   # R1: Abstand zur Schneide, Band 12,5 mm Mitte → 6 mm Ecken, Innenrand unruhig
        x0, zm, hh, bauch = zone[1:]
        u = k.math('MINIMUM', k.math('ABSOLUTE', k.math('DIVIDE', k.math('SUBTRACT', z, zm), hh)), 1.0)
        u2 = k.math('MULTIPLY', u, u)
        xe = k.math('SUBTRACT', x0, k.math('MULTIPLY', bauch, k.math('SUBTRACT', 1.0, u2)))
        d = k.math('ADD', k.math('SUBTRACT', x, xe), k.math('MULTIPLY', k.math('SUBTRACT', zunge, 0.5), 0.010))
        w = k.math('ADD', 0.006, k.math('MULTIPLY', 0.0065, k.math('SUBTRACT', 1.0, u2)))
        innen = k.math('SUBTRACT', 1.0, k.math('MULTIPLY', 0.5, k.math('DIVIDE', d, w)))
        aussen = k.math('MAXIMUM', k.math('SUBTRACT', 0.5, k.math('DIVIDE', k.math('SUBTRACT', d, w), 0.12)), 0.0)
        naehe = k.math('MINIMUM', k.mixf(k.math('LESS_THAN', d, w), aussen, innen), 1.0, clamp=True)
        blank = k.math('MULTIPLY', k.bereich(naehe, 0.47, 0.53), eingeschliffen, clamp=True)
        feil = k.math('MULTIPLY', k.bereich(naehe, 0.02, 0.40), k.math('SUBTRACT', 1.0, blank))
        abzug = k.bereich(naehe, 0.90, 0.94)
        # D599: balliger Schliff (USDA: Schneide ≈ 25°, ballig) als Normalenwölbung über das Band — das Glanzlicht wandert
        # beim Drehen über die Sichel statt als Fläche aufzublitzen; nur Normalen, kein Leuchten
        ball = k.math('MULTIPLY', k.math('MAXIMUM', k.math('SUBTRACT', naehe, 0.5), 0.0), 2.0, clamp=True)
        ballig = k.math('MULTIPLY', k.math('MULTIPLY', ball, ball), -4.0)
    else:
        ballig = 0.0
        if zone[0] == 'y':
            naehe = k.math('SUBTRACT', 1.0, k.bereich(k.math('ABSOLUTE', y), zone[1], zone[2]))
        else:
            naehe = k.bereich(k.math('ABSOLUTE', x), zone[1], zone[2])
        rand = k.math('ADD', naehe, k.math('MULTIPLY', k.math('SUBTRACT', fleck, 0.5), 0.12))
        blank = k.math('MULTIPLY', k.bereich(rand, 0.57, 0.64), eingeschliffen, clamp=True)
        feil = k.math('MULTIPLY', k.bereich(rand, 0.30, 0.55), k.math('SUBTRACT', 1.0, blank))
        abzug = None
    # Schleifriefen: Kratzer des Scans `blue_metal_plate`, entlang x × 4 gestreckt — quer zur Schneide, Abstand 1–3 mm
    quer = _scan(k, 'kratzer', streck=(4.0, 1.0, 1.0), mischung=0.05)
    farbe = k.mix(blank, farbe, k.mix(k.bereich(quer, 0.3, 0.7), mal(EISEN, 0.85), mal(EISEN, 0.95)))
    rau = k.mixf(blank, rau, k.mixf(k.bereich(quer, 0.25, 0.75), 0.28, 0.18)); metall = k.mixf(blank, metall, 1.0)
    rau = k.math('SUBTRACT', rau, k.math('MULTIPLY', feil, 0.07))
    if abzug is not None:
        rau = k.mixf(abzug, rau, 0.15)
    hoehe = k.mixf(blank, hoehe, k.math('ADD', k.math('MULTIPLY', quer, 0.12), ballig))
    if stempel is not None:   # alter Herstellerstempel: Oval mit drei Balken, eingeschlagen, halb ausgeschliffen
        u_ = k.math('DIVIDE', k.math('SUBTRACT', x, stempel[0]), 0.010); v_ = k.math('DIVIDE', k.math('SUBTRACT', z, stempel[1]), 0.0055)
        rr = k.math('SQRT', k.math('ADD', k.math('MULTIPLY', u_, u_), k.math('MULTIPLY', v_, v_)))
        oval = k.math('SUBTRACT', 1.0, k.bereich(k.math('ABSOLUTE', k.math('SUBTRACT', rr, 1.0)), 0.06, 0.14))
        bal = k.math('MULTIPLY', k.math('SUBTRACT', 1.0, k.bereich(k.math('ABSOLUTE', k.math('SUBTRACT', k.math('FRACT', k.math('MULTIPLY', k.math('ADD', u_, 1.0), 2.0)), 0.5)), 0.10, 0.18)),
                      k.math('SUBTRACT', 1.0, k.bereich(rr, 0.55, 0.65)))
        st = k.math('MULTIPLY', k.math('MAXIMUM', oval, bal), k.math('MULTIPLY', k.bereich(y, 0.0, 0.003), k.bereich(wolke, 0.3, 0.6)), clamp=True)
        farbe = k.mix(k.math('MULTIPLY', st, 0.8), farbe, mal(ZUNDER, 0.8)); hoehe = k.math('SUBTRACT', hoehe, k.math('MULTIPLY', st, 1.5))
    # R6: Narbenfelder (weicher Rand), darin Sprenkel aus dem Korn des Scans (dunkle Körner von Metal063, 1–3 mm),
    # Grund dunkel (lin 0,02–0,04); nur Farbe und Rauheit, kein Relief (R13); im Schliffband bleiben die tiefen stehen (R7)
    feld = k.math('MULTIPLY', k.bereich(fleck, 0.62, 0.82), rost * 1.6, clamp=True)
    # D599 (Flo: Narben „weiche Wurmwülste, knetig“): Narben als **Krater mit Rand** statt Sprenkel. Zellen 4,5 mm
    # (Voronoi), Radius je Zelle aus dem Korn des Scans 0,7–1,7 mm (Ø 1,4–3,4 mm, R6: 0,5–3 mm, zusammengewachsen bis
    # 6 mm), Wand über ±0,1 mm (scharf), Rand 0,15–0,5 mm breit und erhaben (aufgeworfenes Oxid, abgegriffen heller).
    # Welche Zellen eine Narbe tragen, sagt die Felddeckung (bis 55 %). R13: Krater < 3,5 mm liegen damit unter der
    # Lesegrenze der Karte — benannt; sie lesen als harte Lichtpunkte, nicht als Löcher.
    vz = k.k('ShaderNodeTexVoronoi', feature='F1'); k.nt.links.new(k.ort((220, 220, 220)), vz.inputs['Vector'])
    zufall = k.k('ShaderNodeSeparateColor'); k.nt.links.new(vz.outputs['Color'], zufall.inputs[0])
    r0 = k.math('ADD', 0.16, k.math('MULTIPLY', k.bereich(korn, 0.25, 0.75), 0.22))
    dd = k.math('SUBTRACT', vz.outputs['Distance'], r0)
    traeger = k.math('MULTIPLY', k.math('LESS_THAN', zufall.outputs[0], k.math('MULTIPLY', feld, 0.55)),
                     k.math('SUBTRACT', 1.0, k.math('MULTIPLY', blank, 0.6)), clamp=True)
    narbe = k.math('MULTIPLY', k.math('SUBTRACT', 1.0, k.bereich(dd, -0.012, 0.012)), traeger)
    wulst = k.math('MULTIPLY', k.math('MULTIPLY', k.bereich(dd, 0.0, 0.025), k.math('SUBTRACT', 1.0, k.bereich(dd, 0.05, 0.11))), traeger)
    farbe = k.mix(k.math('MULTIPLY', narbe, 0.9), farbe, k.mix(k.bereich(rostfeld, 0.4, 0.8), (0.026, 0.021, 0.018), ROST_DUNKEL))
    farbe = k.mix(k.math('MULTIPLY', wulst, 0.45), farbe, mal(EISEN, 0.28))
    rau = k.mixf(k.math('MULTIPLY', narbe, 0.85), rau, 0.78)
    rau = k.mixf(k.math('MULTIPLY', wulst, 0.6), rau, 0.30)
    hoehe = k.math('ADD', k.math('SUBTRACT', hoehe, k.math('MULTIPLY', narbe, 1.6)), k.math('MULTIPLY', wulst, 0.45))
    # R7: orangebrauner Rost nur in den Tiefen, dort fleckig nach dem Scan; nie auf Band und Kanten, metallic 0
    rmaske = k.math('MULTIPLY', k.math('MULTIPLY', k.bereich(tief, 0.45, 0.75), rost * 1.4), k.math('SUBTRACT', 1.0, k.math('MAXIMUM', abrieb, blank)), clamp=True)
    rmaske = k.math('MULTIPLY', rmaske, k.math('ADD', 0.35, k.math('MULTIPLY', k.bereich(rostfeld, 0.40, 0.70), 0.9)), clamp=True)
    farbe = k.mix(rmaske, farbe, k.mix(k.bereich(rostfeld, 0.4, 0.75), ROST_DUNKEL, ROST_HELL))
    rau = k.mixf(rmaske, rau, 0.88)
    k.setze(b.inputs['Base Color'], farbe)
    k.setze(b.inputs['Metallic'], k.math('MULTIPLY', metall, k.math('SUBTRACT', 1.0, k.math('MAXIMUM', rmaske, k.math('MULTIPLY', narbe, 0.5)))))
    k.setze(b.inputs['Roughness'], k.math('MINIMUM', k.math('MAXIMUM', rau, 0.14), 0.95))
    k.relief(b, hoehe, 0.3, 0.0008)
    _maske(k, nt, naehe, k.math('ADD', 0.5, k.math('MULTIPLY', k.bereich(gross, 0.2, 0.8), 0.5)), k.math('MAXIMUM', rmaske, k.math('MULTIPLY', feld, 0.6)))
    # D599: Kante als eigene Karte (ORM-Rot, sonst ungenutzt) — für polierte Fasen (Meisterstück) und den Kantenglanz der
    # schwarzen Stufe 3 im Spiel (`src/kampf/teilwaffe.ts`)
    km = k.k('ShaderNodeEmission'); km.name = 'KanteMaske'; k.setze(km.inputs['Color'], abrieb)
    return m


def kabel(name, farbe):
    """D596: Ader aus einer alten Leitung (PVC-Isolierung, Farbe nach DIN EN 60446: braun, schwarz, grau), gegriffen
    glatter, Schmutz in den Gängen. PVC dielektrisch, Rauheit 0,45–0,6 (Überschlag nach Fotos)."""
    m, nt, b = _nt(name); k = N(nt)
    tief = _tiefe(k, 0.002); kante = _kante(k)
    f = k.mix(k.math('MULTIPLY', tief, 0.8), farbe, mal(farbe, 0.35))
    f = k.mix(k.math('MULTIPLY', kante, 0.3), f, tuple(min(1.0, v * 1.4) for v in farbe))
    k.setze(b.inputs['Base Color'], f)
    k.setze(b.inputs['Roughness'], k.mixf(kante, 0.58, 0.42))
    return m
