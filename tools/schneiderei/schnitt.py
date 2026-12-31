"""Flachschnitt in Metern. Die zweite Koordinate läuft vom Hals zum Saum.
Die Aufstellung zum Heften ist getrennt von den Längen auf dem Zuschneidetisch.
Alle nicht am Modell abgenommenen Maße sind Setzungen für die erste Anprobe.
"""
from dataclasses import dataclass
from math import cos, dist, hypot, pi, sin, sqrt

import figur

KANTE = .006
GEWICHT = .180  # kg/m², Auftrag
MEHR = .025
BUND = .056
MANSCHETTE = .216  # m Umfang, zwei 12 mm tiefe Falten am Ansatz
HALSWINKEL = .26  # rad ab der vorderen Mitte
SCHULTERWINKEL = pi/2 + .175  # rad ab der vorderen Mitte bis zur Schulternaht
OEFFNUNG = 11  # freie Reihen der Leiste unterhalb des Stegs
DICKE = .0007
STEGREIHEN = 6
KRAGENREIHEN = 9
SPITZENSTICHE = 12  # je Seite ab der offenen Vorderkante
Punkt = tuple[float, float, float]


def kragenmasse(anzahl: int) -> list[tuple[float, float]]:
    """Streifenbreiten in m je Nahtmarke, Setzungen nach Flos Arbeitshemd."""
    masse = []
    M = figur.tafel('hemd')
    # Beim offen getragenen Kragen beginnt das Blatt erst neben dem V, davor nur die umgelegte Stegkante.
    beginn = round(M['blattbeginn']/M['halslaenge']*(anzahl-1))
    for i in range(anzahl):
        rand = min(i,anzahl-1-i)-beginn
        vorn = abs(2*i/(anzahl-1)-1)
        hinten = (1-vorn**2)**3
        steg = .029 + .007*hinten
        # 10 mm über den Steg hinaus, im Nacken 2 mm zusätzlich für
        # die Rundung über der Schulter. Nur vorn auf 64 mm verlängern.
        breite = steg + .010 + .002*hinten
        spitze = max(0., 1-rand/SPITZENSTICHE)
        kragen = breite + (M['kragenspitze']-breite)*spitze**2 if rand >= 0 else .007
        masse.append((steg, kragen))
    return masse


def zwischen(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def laenge(p):
    return sum(map(dist, p, p[1:]))


def teile(p, n):
    """Gleiche Bogenlängen auf einer abgetasteten Kurve."""
    schritt = laenge(p) / n
    ergebnis, j, s = [p[0]], 1, 0.
    for i in range(1, n):
        while s + dist(p[j - 1], p[j]) < i * schritt:
            s += dist(p[j - 1], p[j])
            j += 1
        ergebnis.append(zwischen(p[j - 1], p[j], (i * schritt - s) / dist(p[j - 1], p[j])))
    return ergebnis + [p[-1]]


@dataclass
class Naht:
    name: str
    links: list[int]
    rechts: list[int]
    kugel: bool = False


class Schnitt:
    def __init__(self):
        self.flach = []
        self.lage = []
        self.doppelt = set()
        self.flaechen = []
        self.teile = {}
        self.naehte = []
        self.wege = {}
        self.faltenlagen = []
        self.faltenauslauf = []
        self.bundlagen = {}
        self.bundmarken = {}
        self.saumlagen = []

    def reihe(self, name, punkte, lage, doppelt=False):
        assert len(punkte) == len(lage)
        nummern = list(range(len(self.flach), len(self.flach) + len(punkte)))
        self.flach.extend(punkte)
        self.lage.extend(lage)
        self.teile.setdefault(name, []).extend(nummern)
        if doppelt:
            self.doppelt.update(nummern)
        return nummern

    def streifen(self, a, b):
        """Wie ein Reißverschluss, mit jeweils der kürzeren nächsten Diagonale."""
        i = j = 0
        while i + 1 < len(a) or j + 1 < len(b):
            if j + 1 == len(b) or (i + 1 < len(a) and
                    self.abstand(a[i+1], b[j]) <= self.abstand(a[i], b[j+1])):
                self.flaechen.append((a[i], b[j], a[i+1]))
                i += 1
            else:
                self.flaechen.append((a[i], b[j], b[j+1]))
                j += 1

    def abstand(self, a, b):
        return dist(self.flach[a], self.flach[b])

    def naht(self, name, a, b, kugel=False):
        self.naehte.append(Naht(name, a, b, kugel))

    def mass(self, spur):
        return laenge([self.flach[i] for i in spur])

    def bruchkanten(self):
        """Nur die Rückwendungen innerhalb der flach genähten Falten."""
        for vz in (1, -1):
            for i in (2,4):
                spur = [r[i] for r,_ in self.faltenlagen if vz*self.flach[r[1]][0] > 0]
                yield from zip(spur,spur[1:])
        for z, marken in self.bundmarken.items():
            for marke, _ in marken:
                for i in (marke, marke+2):
                    spur = [r[i] for r in self.bundlagen[z][:4]]
                    yield from zip(spur,spur[1:])

    def heften(self) -> tuple[list[Punkt], list[tuple[int,int]]]:
        """Am Rand je 1,1 mm Luft lassen, damit die Nähfedern greifen."""
        stiche = sorted({tuple(sorted((i,j))) for n in self.naehte
                         for i,j in zip(n.links,n.rechts) if i != j})
        rand = {i: set() for paar in stiche for i in paar}
        for f in self.flaechen:
            for i in f:
                if i in rand:
                    rand[i].update(f)
        lage = self.lage.copy()
        for i, gruppe in rand.items():
            nachbarn = {k for k in gruppe if k not in rand} or gruppe
            p = self.lage[i]
            richtung = [sum(self.lage[k][j]-p[j] for k in nachbarn) for j in range(3)]
            norm = hypot(*richtung)
            if norm > 1e-9:
                lage[i] = tuple(x + .0011*d/norm for x,d in zip(p,richtung))
        return lage, stiche

    def verbund(self):
        """Nur die zugeordneten Stiche vereinigen, nie Nachbarn per Suchradius."""
        wurzel = list(range(len(self.lage)))

        def finde(i):
            while i != wurzel[i]:
                wurzel[i] = wurzel[wurzel[i]]
                i = wurzel[i]
            return i

        for n in self.naehte:
            if len(n.links) != len(n.rechts):
                raise ValueError(n.name)
            for i, j in zip(n.links, n.rechts):
                wurzel[finde(i)] = finde(j)
        neu = {}
        return [neu.setdefault(finde(i), len(neu)) for i in range(len(wurzel))]

    def flaeche(self):
        """Beide Lagen zählen für die Masse, anteilig am Übergang."""
        summe = 0.
        for f in self.flaechen:
            (x, y), (a, b), (c, d) = (self.flach[i] for i in f)
            summe += abs((a-x)*(d-y) - (b-y)*(c-x)) * (3 + len(self.doppelt.intersection(f))) / 6
        return summe


def zuschnitt(m):
    s = Schnitt()
    # D1767: `M` schneidet den Stoff für die Figur zu, `G` stellt ihn am Förster auf.
    M, G = figur.tafel('hemd'), figur.grund('hemd')
    schulter, elle, hand = (m[k] for k in ('schulter', 'ellenbogen', 'handgelenk'))
    arm = dist(schulter, elle) + dist(elle, hand)
    # Länge außen am Schulterdach, über dem Gelenk 30 mm länger als die Knochenachse.
    s.aermellaenge = arm + .030 + MEHR
    # Zwei gegenläufige 12-mm-Tiefen in der Rückenmitte verbrauchen zusammen 48 mm.
    viertel = (M['leib'] + M['mehrweite'] - .048) / 4
    # 15 mm tiefer als D1658. Den Saum dabei auf gleicher Höhe lassen.
    achsel, saum, tief, schulterende = M['achsel'], M['saum'], M['schulterfall'], M['schulter']
    achselhoehe = 1.578 - G['achsel']
    rumpflaenge = G['saum']-G['achsel']
    schulterhoehe = 1.482
    reihen, passe = 49, 22
    unterteil = round((saum-achsel)/.0053)
    # Zugabe über dem Schulterblatt. Ohne sie lag die Passe am Förster bis 37 % gedehnt (hemd-r8).
    def passenbogen(u):
        a = min(1., max(0., (u-.40)/.60))
        return M['passe']*(1-a*a*(3-2*a))
    breite = round(viertel / KANTE)
    hals, armloch, rand, mitte, seiten = {}, {}, {}, {}, {}
    # Nach außen ausrunden, damit das Armloch unten flacher in die
    # Ärmelnaht mündet und dort weniger Stoff in einem Punkt zusammenläuft.
    achselkurve = teile([(schulterende - .018*sin(pi*t) + (viertel-schulterende)*t**3,
                           tief + (achsel-tief)*t + .170*t**7*(1-t)) for t in (i/300 for i in range(301))], reihen)

    def loch(vorn, t):
        # Freiraum zwischen Schulterdach und Achsel, rings um den Oberarm.
        anteil = .55*(1+cos(pi*t))/2 + .45*(1-t)
        return (.216 - .025*t, .041 - .012*t + (-.073 if vorn else .088)*sin(pi*t),
                achselhoehe + (schulterhoehe-achselhoehe)*anteil)

    def rumpf(vorn, u, t):
        # Elliptische Aufstellung mit Platz für Becken und Gesäß.
        return ((.191 - .010*t)*sin(u*pi/2), .008 + .004*t + .021*u*u*(1-t)**3 +
                (-1 if vorn else 1)*(.150 - .004*t)*cos(u*pi/2), achselhoehe - rumpflaenge*t)

    for vorn in (True, False):
        # Auch am Körper die Stiche entlang des Bogens gleichmäßig verteilen.
        loch3 = teile([loch(vorn, i/300) for i in range(301)], reihen)
        # Vorderer Hals tiefer, hinterer flacher. Schulterlinie in beiden Schnitten gleich.
        bogen = [(M['hals']*a, (M['halstiefe'] if vorn else M['nackentiefe'])*(1-a*a))
                 for a in (i/200 for i in range(201))]
        nh = 18
        oben = teile(bogen, nh) + teile([bogen[-1], achselkurve[0]], breite-nh)[1:]
        # Beide Halsbögen treffen sich ohne Knick in der Höhe an der Schulter.
        # Die beiden vorderen Enden lassen 36 mm Platz für das offene V.
        start = HALSWINKEL if vorn else 0.
        ende = SCHULTERWINKEL if vorn else pi-SCHULTERWINKEL
        oben3 = [(.070*sin(a), .005 + (-.073 if vorn else .073)*cos(a),
                  1.538 - (.076 if vorn else .010)*cos((pi/2)*a/ende)**2)
                 for a in (start + (ende-start)*i/200 for i in range(201))]
        oben3 = teile(oben3, nh)
        oben3 += teile([oben3[-1], loch(vorn, 0)], breite-nh)[1:]
        for vz in (1, -1):
            zeichen = '+' if vz == 1 else '-'
            k = (vorn, vz)
            spalte, aussen = [], []
            saumreihen = []
            letzte = None
            for j in range(reihen + 1 + unterteil):
                # Passe und Rücken werden unabhängig zugeschnitten. Die Falte wird
                # nur an der Passe eingelegt und bleibt nach unten vollständig frei.
                for ruecken in ([False, True] if j == passe and not vorn else [j > passe and not vorn]):
                    name = 'Vorderteil'+zeichen if vorn else ('Rücken' if ruecken else 'Passe')
                    t = min(j/reihen, 1)
                    h = max(0, j-reihen)/unterteil
                    xy, xyz = [], []
                    for i in range(breite+1):
                        u = i/breite
                        x, y = zwischen(oben[i], (viertel*u, achsel), t)
                        if j < reihen:
                            dx, dy = zwischen(oben[-1], achselkurve[-1], t)
                            x += u**3*(achselkurve[j][0] - dx)
                            y += u**3*(achselkurve[j][1] - dy)
                        elif j % 2 == 0 and 0 < i < breite:
                            x += .0028 * min(1., i/3, (breite-i)/3)
                            u = x/viertel
                        y += h*(saum-achsel)
                        # Die inneren Maschenreihen dem Bogen anpassen.
                        # Außenkante und Nahtlängen bleiben unverändert.
                        if not vorn and not ruecken:
                            y += passenbogen(i/breite)*j/passe
                        y += .003*min(1., (breite-i)/1.5)*u**6*max(0.,1-abs(j-reihen)/8)
                        p = zwischen(oben3[i], rumpf(vorn, u, h), t)
                        # 14 mm Seitenrundung auf den letzten 90 mm auslaufen
                        # lassen. Beide Seiten der Naht gleich zurückschneiden.
                        hub_saum = .014 * max(0., 1-(1-u)*viertel/.090)**2 * max(0., 1-(saum-y)/.090)
                        y -= hub_saum
                        p = p[0], p[1], p[2]+hub_saum
                        if j < reihen:
                            basis = zwischen(oben3[-1], rumpf(vorn, 1, 0), t)
                            p = tuple(a + u**3*(b-c) for a,b,c in zip(p, loch3[j], basis))
                            # Raum über Brust und Schulterblatt beim Anlegen.
                            # Den Abstand über mehr Reihen aufbauen, damit die
                            # Passe beim Heften weniger Zug am Armloch bekommt.
                            x3,y3,z3 = p
                            w = min(1., (1-u)*2.2, u*2.9)
                            hub = min(1., t*(2.15 if vorn else 2.78))*(1-t**3)
                            p = x3, y3 + w*hub*(-.048 if vorn else .071), z3 + (0 if vorn else .013)*w*hub
                            if vorn and i < nh:
                                # Die offene Mitte geht am ersten Verschluss in
                                # eine durchgehende Naht über.
                                x3,y3,z3 = p
                                x3 -= oben3[0][0]*(1-i/nh)*(1-t)*min(1., j/OEFFNUNG)
                                p = x3,y3,z3
                        xy.append((x, y))
                        xyz.append(p)
                    if ruecken:
                        # Einfalten an zwei Marken links und rechts der Mitte.
                        a, b = xy[2], xyz[2]
                        frei = min(1., (j-passe)/12)
                        xy = xy[:3] + [(a[0]+i*KANTE, a[1]) for i in range(1,5)] + [
                            (x+.024, y) for x,y in xy[3:]]
                        # Drei Lagen in derselben Reihenfolge, auch auf der
                        # schrägen Rückenfläche. Maße der Heftabstände in m.
                        einlage = [(b[0] - dx*(1-frei) + i*.005*frei,
                                    b[1] - dy*(1-frei), b[2])
                                   for i,(dx,dy) in enumerate((
                                       (.005, .0045), (.010, .008), (.005, .0065), (0., .004)), 1)]
                        xyz = xyz[:3] + einlage + [
                            (x + .020*frei*(1-i/breite), y - .001*max(0,6-i)*(1-frei), z)
                            for i,(x,y,z) in enumerate(xyz[3:],3)]
                    r = s.reihe(name, [(vz*x,y) for x,y in xy], [(vz*x,y,z) for x,y,z in xyz])
                    if j >= reihen + unterteil-3:
                        saumreihen.append(r)
                    if j == reihen + unterteil:
                        # Eine Maschenreihe breit zurückgelegt.
                        s.saumlagen.append(saumreihen)
                        s.doppelt.update(r)
                        s.doppelt.update(letzte)
                    if ruecken and j <= passe+3:
                        # Vom Bruch aus nach innen, erst die Rücklage, dann
                        # die äußere Bahn unter der 12 mm tiefen Kellerfalte.
                        s.faltenlagen.append((r[:7], j-passe))
                    if ruecken and passe+3 < j <= passe+7:
                        s.faltenauslauf.append((r[:7], j-passe))
                    if vorn:
                        s.doppelt.update(r[:3])
                    if j == passe and ruecken:
                        s.naht('Kellerfalte'+zeichen, r[2:5], r[4:7][::-1])
                        s.naht('Passe Mitte'+zeichen, letzte[:3], r[:3])
                        s.naht('Passe'+zeichen, letzte[2:], r[6:])
                        armloch['Rücken',vz] = r[-1]
                        s.wege['Passe'+zeichen] = letzte
                    elif letzte is not None:
                        s.streifen(letzte, r)
                    if j == 0:
                        hals[k] = r[:nh+1]
                        rand[k] = r[nh:]
                    if not (j == passe and ruecken):
                        aussen.append(r[-1])
                    spalte.append(r[0])
                    letzte = r
            mitte[k], armloch[k], seiten[k] = spalte, aussen[:reihen+1], aussen[reihen:]
            rand['Saum', *k] = letzte
    s.lage = figur.lage(s.lage, 'a', rumpf=True)
    s.naht('Knopfleiste', mitte[True,1][OEFFNUNG:], mitte[True,-1][OEFFNUNG:])
    s.wege['Mitte'] = mitte[True,1][OEFFNUNG:]
    for vz, z in ((1,'+'), (-1,'-')):
        s.wege['Ausschnitt'+z] = mitte[True,vz][:OEFFNUNG+1]
    # Mittig im Stoffbruch zugeschnittene Rückenteile, ohne Ziernaht.
    s.naht('Bruch Passe', mitte[False,1][:passe+1], mitte[False,-1][:passe+1])
    s.naht('Bruch Rücken', mitte[False,1][passe+1:], mitte[False,-1][passe+1:])
    for vz, z in ((1,'+'), (-1,'-')):
        for name, spur in [('Schulter', rand), ('Seite', seiten)]:
            s.naht(name+z, spur[True,vz], spur[False,vz])
            s.wege[name+z] = spur[True,vz]
        _aermel(s, vz, z, schulter, hand, arm, armloch[True,vz], armloch[False,vz], passe, armloch['Rücken',vz])
    s.wege['Saum'] = (rand['Saum',True,1] + rand['Saum',False,1][::-1][1:] +
                      rand['Saum',False,-1][1:] + rand['Saum',True,-1][::-1][1:])
    _kragen(s, hals)
    # Außen am linken Vorderteil ist -Y. Spiegelung, Rückseite und Umschlag
    # kehren die Reihenfolge der Ecken jeweils einmal um.
    um = {i for name in ('Vorderteil-', 'Ärmel-', 'Manschette-', 'Steg', 'Kragen')
          for i in s.teile[name]}
    # Nach dem flachen Schnitt, nicht nach der Lage: Eine Figur steht selten auf den Millimeter in der Mitte.
    um.update(i for name in ('Passe', 'Rücken') for i in s.teile[name] if s.flach[i][0] > 0)
    s.flaechen = [(a,c,b) if b in um or a in um or c in um else (a,b,c)
                   for a,b,c in s.flaechen]
    return s


def _aermel(s, vz, z, schulter, hand, arm, vorn, hinten, passe, ruecken):
    M = figur.tafel('hemd')
    weite = M['aermel']
    # Kugelhöhe aus Bogenlänge lösen. Die 2,5 % Einhalteweite liegen im Schnitt.
    ziel, n = s.mass(vorn)*1.025, len(vorn)-1

    def kurve(h):
        return teile([((weite/2+.013)*t, h*(1-cos(pi*t))/2) for t in (i/240 for i in range(241))], n)

    a, b = 0., .30
    for _ in range(24):
        h = (a+b)/2
        if laenge(kurve(h)) < ziel:
            a = h
        else:
            b = h
    halb = kurve(h)
    kopf = [(-x,y) for x,y in halb[:0:-1]] + halb
    loch = vorn[::-1]+hinten[1:]
    s.wege['Armloch'+z] = loch
    ende = s.aermellaenge - BUND
    manschette = MANSCHETTE
    seiten = [[], []]
    letzte = None

    def ring(u, weg, radius, spalt=0.):
        x,y,h = zwischen(schulter, hand, weg/arm)
        w = (u-.5)*(2*pi-spalt)
        r = radius*cos(w)/sqrt(2)
        # Der Oberarm liegt vor der Geraden durch die Gelenke.
        return (vz*(x+r), y-.009*max(0.,1-abs(weg-.27)/.22)+radius*sin(w), h+r)

    # Erster Streifen bis zum Oberarm. Das flache Bogenmaß geht stetig
    # in die gerade Stoffbahn über, die räumliche Armkugel in den Ärmel.
    quer, weg_oben = M['oberarm'], M['oberarm']-.055
    m = round(weite/KANTE)
    anzahl = round((quer-h/2)/KANTE)
    for j in range(anzahl+1):
        t = j/anzahl
        k = round(2*n+(m-2*n)*t)
        xy, xyz = [], []
        for i in range(k+1):
            u = i/k
            l = min(int(u*2*n), 2*n-1)
            f = u*2*n-l
            p = zwischen(kopf[l], kopf[l+1], f)
            xy.append(zwischen(p, (weite*(u-.5), quer), t))
            q = zwischen(s.lage[loch[l]], s.lage[loch[l+1]], f)
            xyz.append(zwischen(q, ring(u, weg_oben, .065), t))
        r = s.reihe('Ärmel'+z, xy, xyz)
        if letzte is None:
            s.naht('Kugel vorn'+z, vorn, r[:n+1][::-1], True)
            s.naht('Kugel Passe'+z, hinten[:passe+1], r[n:n+passe+1], True)
            s.naht('Kugel Rücken'+z, [ruecken]+hinten[passe+1:], r[n+passe:], True)
        else:
            s.streifen(letzte, r)
        for spur, i in zip(seiten, (0,-1)):
            spur.append(r[i])
        letzte = r
    reihen = round((ende-quer)/.0052)
    schlitz = round(.079/.0052)
    # Zwei eingelegte Falten auf der Rückseite. Je vier
    # zusätzliche Kanten am Bündchen. Nur dort werden die Lagen fixiert.
    bundkanten = round(manschette/KANTE)
    falten = [bundkanten-11, bundkanten-5]
    s.bundlagen[z] = []
    s.bundmarken[z] = []
    for j in range(1,reihen+1):
        t = j/reihen
        # Bis zum Ellenbogen weit, dann zum Handgelenk einziehen.
        umfang = weite - (weite-manschette-8*KANTE)*t**1.85
        k = round(umfang/KANTE)
        spalt = .045*max(0, 1-abs(2*(reihen-j)/schlitz-1))
        weg = weg_oben+t*(arm-.008-BUND-weg_oben)
        xyz = [ring(i/k, weg, umfang/(2*pi)+.001, spalt) for i in range(k+1)]
        einlegen = max(0.,1-(reihen-j)/18)
        if einlegen:
            # Die Mehrweite am Ansatz senkrecht abstecken. An den übrigen
            # Ringen nur die Heftlage interpolieren, der Schnitt bleibt eben.
            erste = k-bundkanten-8
            for i in range(k+1):
                u = i-erste if i > erste+falten[0] else i*falten[0]/(erste+falten[0])
                r = u
                tiefe = 0.
                for marke in falten:
                    if r <= marke:
                        break
                    if r >= marke+4:
                        r -= 4
                        continue
                    d = r-marke
                    r = marke + (d-2)*.15
                    tiefe = -.0055*min(d,4-d)
                    break
                ziel = ring(r/bundkanten, weg, manschette/(2*pi)+.001-tiefe, spalt)
                xyz[i] = zwischen(xyz[i], ziel, einlegen)
        r = s.reihe('Ärmel'+z, [(umfang*(i/k-.5), quer+t*(ende-quer)) for i in range(k+1)], xyz)
        if reihen-j <= 4:
            # Vom Schlitz her zählen. Die Maschenzahl ändert sich am
            # vorderen Ärmel, die Faltenmarken hinten bleiben dieselben.
            s.bundlagen[z].insert(0,r)
        if j > reihen-schlitz:
            s.doppelt.update((r[0],r[1],r[-2],r[-1]))
        s.streifen(letzte, r)
        for spur, i in zip(seiten, (0,-1)):
            spur.append(r[i])
        letzte = r
    s.naht('Unterarm'+z, seiten[0][:-schlitz], seiten[1][:-schlitz])
    s.wege['Unterarm'+z] = seiten[0][:-schlitz]
    s.wege['Schlitz'+z] = seiten[0][:-schlitz-2:-1]+seiten[1][-schlitz:]
    links, rechts = [], []
    k = bundkanten
    for j in range(12):
        t = j/11
        r = s.reihe('Manschette'+z, [(manschette*(i/k-.5), t*BUND) for i in range(k+1)],
                    [ring(i/k, arm-.008-BUND*(1-t), manschette/(2*pi)+.001) for i in range(k+1)], True)
        if j == 0:
            start = 0
            for nr, marke in enumerate(falten+[k]):
                a,b = start+4*nr, marke+4*nr
                s.naht(f'Ansatz {nr+1}'+z, letzte[a:b+1], r[start:marke+1])
                if marke < k:
                    s.bundmarken[z].append((b-len(letzte), marke))
                    s.naht(f'Einlage {nr+1}'+z, letzte[b:b+3], letzte[b+2:b+5][::-1])
                start = marke
            s.wege['Ansatz'+z] = r
        else:
            s.streifen(letzte, r)
        links.append(r[0])
        rechts.append(r[-1])
        letzte = r
    s.naht('Manschettenverschluss'+z, links, rechts)
    s.wege['Manschette'+z] = letzte


def _kragen(s, hals):
    spur = (hals[True,1] + hals[False,1][::-1][1:] + hals[False,-1][1:] +
            hals[True,-1][::-1][1:])
    # Beim Wechsel vom Vorderteil zur Passe beginnt das nächste Teil wieder
    # im eigenen flachen Koordinatensystem. Bogenlängen daher vor dem Join.
    breiten = [s.mass(hals[k]) for k in ((True,1),(False,1),(False,-1),(True,-1))]
    laengs = [0.]
    for k,b in zip(((True,1),(False,1),(False,-1),(True,-1)), breiten):
        n = len(hals[k])-1
        laengs += [laengs[-1]+b*i/n for i in range(1,n+1)]
    s.wege['Hals'] = spur
    letzte = None
    masse = kragenmasse(len(spur))
    # Beim Heften bleibt der Umschlag unten offen, bis die Schulter fällt.
    # Der Steg folgt der nach vorn geneigten Halsachse mit 4,5 mm Versatz.
    versatz = .0045
    spreizung = .56  # Sinus des Öffnungswinkels beim Heften, Setzung
    radius = .146  # m, Setzung für die Mehrweite am Außenrand
    for name, anzahl in [('Steg', STEGREIHEN), ('Kragen', KRAGENREIHEN)]:
        for j in range(anzahl+1):
            t = j/anzahl
            xy, xyz = [], []
            for l,index,(steg,kragen) in zip(laengs,spur,masse):
                x,y,h = s.lage[index]
                a = t if name == 'Steg' else 1.
                b = t if name == 'Kragen' else 0.
                w = (l-laengs[-1]/2)/radius
                if name == 'Kragen':
                    xy.append(((radius+t*kragen)*sin(w), (radius+t*kragen)*cos(w)-radius))
                else:
                    xy.append((l-laengs[-1]/2, t*steg))
                # An beiden Vorderkanten denselben Öffnungswinkel wie am Hals.
                weg = min(l, laengs[-1]-l)
                if weg <= breiten[0]:
                    winkel = HALSWINKEL + (SCHULTERWINKEL-HALSWINKEL)*weg/breiten[0]
                else:
                    winkel = SCHULTERWINKEL + (pi-SCHULTERWINKEL)*(weg-breiten[0])/breiten[1]
                if l > laengs[-1]/2:
                    winkel = 2*pi-winkel
                radial = spreizung*kragen*b
                xyz.append((x + radial*sin(winkel), y - radial*cos(winkel) - versatz*a,
                            h + sqrt(steg**2-versatz**2)*a - sqrt(1-spreizung**2)*kragen*b))
            r = s.reihe(name, xy, xyz, True)
            if name == 'Steg' and j == STEGREIHEN//2:
                s.wege['Stegmitte'] = r
            if j == 0 and name == 'Steg':
                start = 0
                for k in ((True,1),(False,1),(False,-1),(True,-1)):
                    rand = hals[k] if k in ((True,1),(False,-1)) else hals[k][::-1]
                    s.naht('Hals '+str(k), rand, r[start:start+len(rand)])
                    start += len(rand)-1
            elif j == 0:
                s.naht('Steg', letzte, r)
            else:
                s.streifen(letzte, r)
            letzte = r
        s.wege[name] = letzte
