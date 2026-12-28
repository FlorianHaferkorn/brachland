"""Besatz auf der gesetzten Stoffmittelfläche. Alle Maße in m, außer wo mm steht.

Die Stiche folgen den Spuren des verschweißten Netzes. Der Besatz selbst wird
nach der Rechnung angenäht und trägt daher weder zur Masse noch zur Biegung bei.
"""
from __future__ import annotations

from bisect import bisect_right
from math import ceil, cos, pi, sin
from random import Random
from typing import Callable

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


class Netz:
    """Ein gemeinsames Netz je Werkstoff, unabhängig von der Anzahl der Stiche."""

    def __init__(self) -> None:
        self.punkte = []
        self.flaechen = []
        self.uv = []

    def punkt(self, p: Vector) -> int:
        self.punkte.append(tuple(p))
        return len(self.punkte) - 1

    def verbinde(self, a: list[int], b: list[int]) -> None:
        for i in range(len(a)):
            self.flaechen.append((a[i-1], a[i], b[i], b[i-1]))

    def faden(self, a: Vector, b: Vector, n: Vector, radius: float, hub: float) -> None:
        """Ein Stich mit zwei Einstichen und leichter Aufwölbung des Garns."""
        quer = n.cross(b - a).normalized() * radius
        mitte = (a + b) * .5 + hub * n
        i, j = self.punkt(a), self.punkt(b)
        ring = [self.punkt(mitte + d) for d in (quer, n * radius, -quer, -n * radius)]
        for k in range(4):
            self.flaechen.extend(((i, ring[k], ring[k-1]), (j, ring[k-1], ring[k])))

    def objekt(self, name: str, stoffindex: int) -> bpy.types.Object:
        netz = bpy.data.meshes.new(name)
        netz.from_pydata(self.punkte, [], self.flaechen)
        netz.update()
        if self.uv:
            lage = netz.uv_layers.new(name='Leinen')
            lage.data.foreach_set('uv', [x for e in netz.loops for x in self.uv[e.vertex_index]])
        netz.polygons.foreach_set('use_smooth', [True] * len(netz.polygons))
        obj = bpy.data.objects.new(name, netz)
        obj['stoffindex'] = stoffindex
        bpy.context.scene.collection.objects.link(obj)
        return obj


class Spur:
    def __init__(self, indizes: list[int], stoff: bpy.types.Mesh, baum: BVHTree,
                 dicke: list[float]) -> None:
        self.dicke = dicke
        self.baum = baum
        self.s = [0.]
        self.p, self.n = [], []
        for i in indizes:
            v = stoff.vertices[i]
            if self.p:
                d = (v.co - self.p[-1]).length
                if d < 1e-7:
                    continue
                self.s.append(self.s[-1] + d)
            self.p.append(v.co.copy())
            self.n.append(v.normal.normalized())
        self.laenge = self.s[-1]
        # Auch am Schluss eines Manschettenrings dieselbe Querrichtung nehmen.
        # Bei 13 mm Abstand von der Mitte würde ein abrupter Wechsel der
        # Tangente die Kante des Übertritts versetzen.
        geschlossen = indizes[0] == indizes[-1] and len(self.p) > 1
        self.t = []
        for i, p in enumerate(self.p):
            links = self.p[i-1] if i else (self.p[-2] if geschlossen else p)
            rechts = self.p[i+1] if i+1 < len(self.p) else (self.p[1] if geschlossen else p)
            self.t.append(((p-links).normalized() + (rechts-p).normalized()).normalized())

    def ort(self, s: float, seitlich: float = 0.) -> tuple[Vector, Vector, Vector, float]:
        i = min(len(self.s) - 2, max(0, bisect_right(self.s, s) - 1))
        t = (s - self.s[i]) / (self.s[i+1] - self.s[i])
        p = self.p[i].lerp(self.p[i+1], t)
        n = self.n[i].lerp(self.n[i+1], t).normalized()
        richtung = self.t[i].lerp(self.t[i+1], t)
        dicke = .0007
        # Auf der Oberfläche in Schritten bis 5 mm gehen. Bei einem engen Knick
        # die letzte sichere Stelle behalten, statt den Faden in die Luft zu setzen.
        schritte = ceil(abs(seitlich) / .005)
        for _ in range(schritte):
            ziel = p + n.cross(richtung).normalized() * (seitlich / schritte)
            treffer = self.baum.find_nearest(ziel, .003)
            if not treffer or treffer[0] is None or treffer[1].dot(n) < .3:
                break
            p, n, dreieck, _ = treffer
            dicke = self.dicke[dreieck]
        return p, n, (richtung - richtung.dot(n) * n).normalized(), dicke


# Setzungen in mm ab der simulierten Mittelfläche. Der Übertritt liegt mit
# 0,7 mm zusätzlichem Leinen auf der gedoppelten Leiste. Die Einstiche drücken
# den Umschlag um 0,2 mm zusammen. Keine vorgegebenen Falten längs der Naht.
LEISTE = ((-12.4, .3), (-13, .85), (-12.7, 1.5), (-11.6, 1.58),
          (-10.5, 1.2), (-9.3, 1.4), (-5, 1.4), (0, 1.4), (5, 1.4), (9.3, 1.4),
          (10.5, 1.2), (11.6, 1.58), (12.7, 1.5), (13, .85), (12.4, .3))
# Vom Ärmelansatz bzw. von der freien Kante aus zur Manschettenmitte.
BUNDNAHT = ((.7, 1.55), (1.8, 1.2), (3.3, 1.4), (4.9, 1.2), (5.8, 1.36), (7, .55))
ANSATZ = ((.4, .45), (-.2, 1.05), (0, 1.45)) + BUNDNAHT
HANDKANTE = ((.6, -.5), (0, -.7), (-.7, -.35), (-.95, .4), (-.65, 1.15)) + BUNDNAHT


def besatzband(netz: Netz, garn: Netz, spur: Spur, profil: tuple, innen: int = 1) -> None:
    """Den Einschlag und seine beiden Steppnähte an denselben Punkten führen."""
    vorher = []
    einstiche = {}
    leiste = profil is LEISTE
    naehte = (-10.5, 10.5) if leiste else (1.8, 4.9)
    for s in spur.s:
        reihe = []
        for quer, hoehe in profil:
            # Der Umschlag läuft außen um die Stoffkante.
            auflage = quer if leiste else max(quer, 0)
            p, n, t, _ = spur.ort(s, innen * auflage * .001)
            p += n.cross(t) * (innen * (quer-auflage) * .001)
            p = p + n * (hoehe * .001)
            reihe.append(netz.punkt(p))
            netz.uv.append((.001 * quer, s))
            if quer in naehte:
                if quer in einstiche:
                    a, lot = einstiche[quer]
                    zahl = max(1, round((p-a).length / .0033))
                    for j in range(zahl):
                        # Beide Enden stechen in den Umschlag ein. Zwischen
                        # ihnen liegt das Garn auf der gedrückten Naht.
                        anfang = a.lerp(p, (j+.04)/zahl)
                        ende = a.lerp(p, (j+.96)/zahl)
                        normal = lot.lerp(n, (j+.5)/zahl).normalized()
                        garn.faden(anfang-normal*.0001, ende-normal*.0001, normal, .00022, .00032)
                einstiche[quer] = p, n
        if vorher:
            for i in range(1, len(reihe)):
                feld = (vorher[i-1], reihe[i-1], reihe[i], vorher[i])
                netz.flaechen.append(feld if innen > 0 else feld[::-1])
        elif leiste:
            netz.flaechen.append(tuple(reihe))
        vorher = reihe
    if leiste:
        netz.flaechen.append(tuple(reversed(vorher)))


def umschlag(netz: Netz, spur: Spur, innen: int) -> None:
    """Der gedoppelte Rand ist im Stoff enthalten. Nur den Bruch ergänzen."""
    # Profil in mm. Eine halbe Stoffdicke Biegeradius außen, flach gepresst.
    profil = [(0, .65), (-.25, .48), (-.35, 0), (-.25, -.48), (0, -.65)]
    vorher = []
    for s in spur.s:
        reihe = []
        p, n, t, _ = spur.ort(s)
        for abstand, hoehe in profil:
            q = p + n.cross(t) * (innen * abstand * .001)
            reihe.append(netz.punkt(q + n * (hoehe * .001)))
            netz.uv.append((s, .001 * abstand))
        if vorher:
            for i in range(1, len(reihe)):
                feld = (vorher[i-1], reihe[i-1], reihe[i], vorher[i])
                netz.flaechen.append(feld if innen < 0 else feld[::-1])
        vorher = reihe


def schlitzband(netz: Netz, garn: Netz, links: Spur, rechts: Spur, innen: int) -> None:
    """Übertritt über beide freien Ränder mit je 6 mm Auflage (Setzung)."""
    letzte = []
    for i, (a,b) in enumerate(zip(links.s, rechts.s)):
        reihe = []
        for spur, s, seite in ((links,a,1),(rechts,b,-1)):
            # Beide Pfade laufen von der Manschette zur Schlitzspitze.
            for mm in ((6, 5, 2, 0) if seite == 1 else (0, 2, 5, 6)):
                if mm == 0 and (i == 0 or i == len(links.s)-1) and seite == -1:
                    reihe.append(reihe[-1])
                    continue
                p,n,_,_ = spur.ort(s, innen*seite*mm*.001)
                hub = {0:1.4, 2:1.35, 5:1.16, 6:.45}[mm]
                p += n*(hub*.001)
                reihe.append(netz.punkt(p))
                netz.uv.append((seite*mm*.001, s))
                if letzte and mm == 5:
                    anfang = Vector(netz.punkte[letzte[len(reihe)-1]])
                    for j in range(2):
                        garn.faden(anfang.lerp(p,j*.5), anfang.lerp(p,j*.5+.46), n, .0002, .00028)
        if letzte:
            for k in range(1,len(reihe)):
                feld = tuple(dict.fromkeys((letzte[k-1],reihe[k-1],reihe[k],letzte[k])))
                netz.flaechen.append(feld if innen < 0 else feld[::-1])
        letzte = reihe


def auflage(baum: BVHTree, p: Vector, n: Vector, t: Vector) -> float:
    """Höchste Stelle der Leiste unter der starren Scheibe, in mm."""
    quer = n.cross(t).normalized()
    hub = 0.
    for r in (.0028, .0054):
        for i in range(24):
            w = pi*i/12
            start = p + r*(cos(w)*t + sin(w)*quer) + .010*n
            ort, _, _, _ = baum.ray_cast(start, -n, .012)
            if ort is not None:
                hub = max(hub, (ort-p).dot(n)*1000)
    return hub


def knopfloch(garn: Netz, schlitz: Netz, p: Vector, n: Vector, t: Vector) -> None:
    """15 mm langer Spalt mit beidseitiger Raupe, auch am offenen Steg."""
    for seite in (1, -1):
        mitte = p + n.cross(t).normalized() * (seite * .0006)
        garn.faden(mitte - .0073*t, mitte + .0073*t, n, .00022, .00016)
    schlitz.faden(p - .0075*t, p + .0075*t, n, .00062, .00005)


def knopf(scheibe: Netz, garn: Netz, schlitz: Netz | None, p: Vector, n: Vector, t: Vector,
          steg: float = 0.) -> None:
    """11,6-mm-Zweilochknopf mit erhöhtem Rand, Bohrungen und unterlegtem Knopfloch."""
    quer = n.cross(t).normalized()
    def ort(x: float, y: float, z: float) -> Vector:
        return p + .001 * (x * t + y * quer + (z+steg) * n)

    # Maße in mm als Setzung. Beide Halbkreise teilen sich die Mitte der Deckfläche.
    ringe = []
    for r, z in ((5.3, .15), (5.8, .55), (5.8, 1.85), (5.4, 2.25), (4.7, 2.25), (4.2, 1.55)):
        ring = [scheibe.punkt(ort(r * sin(i*pi/16), -r * cos(i*pi/16), z)) for i in range(32)]
        if ringe:
            scheibe.verbinde(ringe[-1], ring)
        ringe.append(ring)
    linien = [[scheibe.punkt(ort(0, r * (1 - i/4), z)) for i in range(1, 8)]
              for r, z in ((4.2, 1.55), (5.3, .15))]
    for seite in (1, -1):
        start = 0 if seite == 1 else 16
        oben, unten = [[ring[(start+i) % 32] for i in range(17)] + linie[::seite]
                       for ring, linie in zip((ringe[-1], ringe[0]), linien)]
        loch = []
        for z in (1.55, .15):
            loch.append([scheibe.punkt(ort(seite * (1.55 + .72 * sin(a)), -seite * .72 * cos(a), z))
                         for a in ((i-2) * pi/12 for i in range(24))])
        scheibe.verbinde(oben, loch[0])
        scheibe.verbinde(loch[0], loch[1])
        scheibe.verbinde(loch[1], unten)
        for y in (-.16, .16):
            garn.faden(ort(seite * 1.55, y, -.4-steg), ort(seite * 1.55, y, 1.69), t, .00019, 0.)
    for y in (-.16, .16):
        garn.faden(ort(-1.55, y, 1.69), ort(1.55, y, 1.69), n, .00022, .00012)
    if schlitz is not None:
        knopfloch(garn, schlitz, p, n, t)


def anfertigen(stoff: bpy.types.Object, wege: dict[str, list[int]], log: Callable) -> list[bpy.types.Object]:
    """Sichtbare Abschlüsse nach dem Fall, kein Eingriff in die simulierten Punkte."""
    zufall = Random(1656)
    netz = stoff.data
    dreiecke = [tuple(f.vertices) for f in netz.polygons]
    baum = BVHTree.FromPolygons([v.co.copy() for v in netz.vertices], dreiecke, all_triangles=True)
    richtung = {(a, b) for f in dreiecke for a, b in zip(f, (*f[1:], f[0]))}
    gruppe = stoff.vertex_groups.get('Doppelt')
    doppelt = {v.index for v in netz.vertices if gruppe and any(
        g.group == gruppe.index and g.weight > .5 for g in v.groups)}
    dicke = [.0007 * (1 + sum(i in doppelt for i in f) / 3) for f in dreiecke]
    garn, saum, scheiben, loecher, band = Netz(), Netz(), Netz(), Netz(), Netz()
    manschetten = {}
    anzahl = 0
    for name, weg in wege.items():
        spur = Spur(weg, netz, baum, dicke)
        if spur.laenge < .004:
            continue
        innen = 1 if (weg[0], weg[1]) in richtung else -1
        if name == 'Saum':
            umschlag(saum, spur, innen)
        if name == 'Mitte':
            besatzband(band, garn, spur, LEISTE)
            leiste = BVHTree.FromPolygons(band.punkte,band.flaechen)
            # Abstand der Knöpfe etwa 85 mm.
            zahl = max(2, round(spur.laenge / .085))
            for i in range(zahl):
                p, n, t, _ = spur.ort(spur.laenge * (i + .5) / zahl)
                p += n * .0014
                steg = auflage(leiste, p, n, t)
                knopf(scheiben, garn, loecher, p, n, t, steg)
                if i == 0:
                    log(f'Oberster geschlossener Knopf, Fadensteg über der Leistenmitte {steg:.2f} mm')
                anzahl += 1
            continue
        if name.startswith('Schlitz'):
            h = len(weg)//2
            schlitzband(band, garn, Spur(weg[:h+1],netz,baum,dicke),
                        Spur(weg[:h-1:-1],netz,baum,dicke), innen)
            continue
        if name.startswith('Ansatz'):
            # Beide Ringe laufen gleich herum. Am Ansatz zeigt die Richtung
            # zur Manschettenmitte gegen diejenige am freien Handgelenk.
            rand = wege['Manschette' + name[-1]]
            besatzband(band, garn, spur, ANSATZ, -1 if (rand[0], rand[1]) in richtung else 1)
            continue
        if name.startswith('Manschette'):
            besatzband(band, garn, spur, HANDKANTE, innen)
            p, n, t, _ = spur.ort(.009, innen * .026)
            manschetten[name] = Netz()
            knopf(manschetten[name], garn, loecher, p + n * .0007, n, t)
            anzahl += 1
            continue
        if name == 'Stegmitte':
            # Offener Halsknopf, 11 mm Randabstand am Steg als Setzung.
            # Der Träger hat den Knopf rechts und das freie Knopfloch links.
            p, n, t, _ = spur.ort(spur.laenge - .011)
            knopf(scheiben, garn, None, p + .0007*n, n, t)
            p, n, t, _ = spur.ort(.011)
            knopfloch(garn, loecher, p + .0007*n, n, t)
            anzahl += 1
            continue
        if name == 'Kragen':
            for _ in range(round(spur.laenge / .0028)):
                p, n, t, _ = spur.ort(zufall.uniform(0, spur.laenge))
                ende = p - innen * n.cross(t) * zufall.uniform(.0004, .0019)
                garn.faden(p, ende + t * zufall.uniform(-.001, .001), n, .00009, .00018)

        # Setzungen für die Stichreihen, je eine auf beiden Nahtseiten bzw. zwei innen.
        rand = name.startswith(('Saum', 'Kragen', 'Schlitz', 'Ausschnitt'))
        abstaende = (innen * .0017, innen * .0049) if rand else (-.0016, .0016)
        for abstand in abstaende:
            schritte = max(1, round(spur.laenge / .0033))
            schritt = spur.laenge / schritte
            for i in range(schritte):
                p, n, t, staerke = spur.ort((i + .5) * schritt, abstand)
                if name == 'Kragen':
                    # Nach dem Umschlagen zeigt die Flächennormale zum Steg.
                    n = -n
                basis = p + n * (.5 * staerke - .00006)
                halb = t * (schritt * .45)
                garn.faden(basis - halb, basis + halb, n, .00020, zufall.uniform(.00022, .00028))

    objekte = [teil.objekt(name, index) for teil, name, index in (
        (saum, 'Saumumschlag', 0), (band, 'Übertritt und Manschettenkanten', 0), (scheiben, 'Knöpfe', 1),
        (garn, 'Steppgarn', 2), (loecher, 'Knopflöcher', 3)) if teil.punkte]
    for name, teil in manschetten.items():
        obj = teil.objekt('Knopf ' + name, 1)
        obj['manschette'] = name.endswith('+')
        objekte.append(obj)
    log(f'Besatz mit 26 mm Übertritt, {anzahl} Knöpfen und {len(garn.punkte)//6} Garnabschnitten. '
        'Ohne zusätzliche Simulationsmasse.')
    return objekte
