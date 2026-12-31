"""1018 · Werkstattprobe nach Leitung16/vorlage-siedlung90.jpg."""
from __future__ import annotations

import math
from collections.abc import Iterator

from netz import Netz

# Verläufe in der Ansicht 700 × 466. Einstieg am Stammknoten (ab 0)
# oder an einer vorigen Gabel (Bildpunkt). Danach x/y in px, Tiefe in cm
# aus dem Außenholz des Traufzuschnitts. Verdeckte Achsen sind Übertragung.
RANKEN = (
    # Austrieb über dem linken Sturz und schmaler Hals.
    (7, (240,284,17), (249,279,22), (259,281,19), (269,278,14), (279,279,18), (288,275,19)),
    ((249,279), (255,272,16), (264,268,21), (272,271,14)),
    ((259,281), (265,285,22), (274,283,17)),
    (8, (239,272,20), (237,262,16), (243,252,19), (240,241,12)),
    (9, (256,260,14), (263,252,22), (261,242,19), (270,235,16)),
    ((256,260), (248,254,21), (250,244,14), (246,235,20)),
    (10, (252,247,19), (258,238,22), (255,228,17)),
    # Zwei Arme unter der Bank, einer davon steigt vor der Laibung an.
    (11, (269,243,16), (278,237,21), (289,236,19), (299,230,17),
     (310,229,21), (319,225,14), (330,227,19), (341,226,17)),
    ((278,237), (286,244,14), (294,240,22)),
    ((299,230), (307,221,19), (310,211,14), (316,202,17)),
    (12, (267,228,22), (276,231,17), (284,225,14), (294,228,21)),
    ((310,229), (317,234,17), (326,231,22)),
    # Rücksprung zum Putz und einzelne nach unten auslaufende Spitzen.
    (12, (248,229,14), (239,222,19), (241,211,12), (237,201,17)),
    (13, (258,215,21), (265,207,16), (262,197,22), (270,190,19)),
    ((258,215), (269,219,14), (274,213,17)),
    (14, (244,199,12), (249,190,19), (247,179,21), (254,170,14)),
    (15, (256,193,22), (265,185,17), (275,183,14), (281,175,21)),
    (16, (238,182,17), (240,170,21), (236,161,14), (241,150,19), (238,138,22)),
    # Traufkeil. Die kurzen Gabeln enden auf verschiedenen Höhen.
    (16, (259,180,16), (264,169,21), (275,164,17), (285,166,19), (292,158,14)),
    ((275,164), (272,174,22), (282,179,17)),
    (17, (252,161,20), (249,152,14), (254,141,21), (249,135,17)),
    (18, (264,154,17), (274,149,22), (284,151,14), (295,145,19),
     (306,147,21), (317,142,16), (328,145,19), (338,139,14), (349,141,21), (358,135,17), (365,136,14)),
    ((284,151), (288,160,20), (298,163,17), (304,155,22)),
    ((306,147), (314,155,14), (319,165,19)),
    ((328,145), (335,152,22), (344,148,17)),
    (19, (258,144,21), (268,137,14), (279,140,19), (290,135,17),
     (301,138,22), (311,135,19), (322,137,14), (332,134,21)),
    ((264,154), (259,164,12), (251,172,17)),
)


def holz(b: dict, gruppen=(), *, innen_ab=None) -> Iterator[tuple]:
    """Äste in Anschlussfolge, Haftung spätestens nach zwei Stammabschnitten."""
    v = b['efeu']
    stamm = [(x,-v['trieb'],z) for x,z in v['triebeM'][0]]
    reichweite = 2*max(map(math.dist,stamm,stamm[1:]))
    f = b['fenster']
    bank = b['geschoss']+f['bruestung']
    sturz = f['bruestung']+f['hoehe']
    knoten = dict(enumerate(stamm))
    frei = dict.fromkeys(knoten,0.)
    def wege():
        yield from RANKEN
        for i,(start,(x,y)) in enumerate(gruppen):
            # Gleiche Ausladung wie der tragende Knoten.
            # 375 kehrt vom tragenden Außenknoten zur innersten
            # Ausladung der Traufranken zurück (z.B. 244,199).
            tiefe = -100*knoten[tuple(start)][1]
            if innen_ab is not None and i>=innen_ab:
                tiefe = min(d for _,*weg in RANKEN for _,_,d in weg)
            yield tuple(start),(x,y,tiefe)

    for start,*weg in wege():
        for x,y,d in weg:
            if (x,y) in knoten:
                raise ValueError('Mehrdeutige Rankengabel')
            p = knoten[start]
            z = (bank+(218-y)*(stamm[-1][2]-bank)/84 if y<=218 else
                 bank-(y-218)*(bank-sturz)/77)
            q = ((x-232)*b['laenge']/230,-d/100,z)
            laenge = math.dist(p,q)
            if laenge>reichweite:
                raise ValueError('Zu langer freier Trieb')
            heften = frei[start]+laenge>reichweite
            frei[x,y] = laenge if heften else frei[start]+laenge
            knoten[x,y] = q
            yield p,q,heften
            start = x,y


def faecher(p: tuple, q: tuple, breite: float) -> Iterator[tuple]:
    """Dreierfächer am Holz. Die seitliche Auslage folgt der Triebneigung."""
    dx = q[0]-p[0]
    auslage = dx/math.dist(p,q)
    zahl = min(4,math.ceil(math.hypot(dx,q[2]-p[2])/breite))
    # Siebtelplätze der dichten und lockeren Blattgruppen aus siedlung.py.
    plaetze = {4:(0,2,4,5),3:(1,2,5),2:(1,5),1:(4,)}
    for j in plaetze[zahl]:
        t = (j+.5)/7
        grund = tuple(a+t*(b-a) for a,b in zip(p,q))
        spielraum = math.pi/2-(1.04 if dx>0 else .87)
        yield grund,tuple(w+spielraum*auslage*t for w in (-.87,.08,1.04))


def baue(n: Netz, blatt) -> None:
    v = n.b['efeu']
    a = v['aussenlaub']
    l,b = a['laengeM'],a['breiteM']
    putz = n.b['putz']
    haft = putz['welle']+putz['oberputz']+putz['unterputz']
    befestigt = set()
    for p,q,heften in holz(n.b):
        n.stab('rinde',p,q,v['trieb']*.17,3)
        if heften and p not in befestigt:
            n.stab('rinde',p,(p[0],haft,p[2]),v['trieb']*.17,3)
            befestigt.add(p)
        for grund,winkel in faecher(p,q,b):
            if not n.stufe:
                for w in winkel:
                    blatt(n,grund,l,w,b)
                continue
            # Mittel nur die triebabgewandte Schulter und die drei Spitzen
            # von efeublatt. Drei Dreiecke mit derselben Basis auf dem Holz.
            def punkt(w: float, seite: int = 0) -> tuple:
                x,y,z = grund
                u = seite*b/2
                h = l*(.56 if seite else .92)
                c,s = math.cos(w),math.sin(w)
                return x+u*c+h*s,y-l*(.52 if seite else .44),z+u*s-h*c

            rand = [punkt(w) for w in winkel]
            if q[0]>p[0]:
                rand.insert(0,punkt(winkel[0],-1))
            else:
                rand.append(punkt(winkel[-1],1))
            n.flaeche('efeu',[grund,*rand])
