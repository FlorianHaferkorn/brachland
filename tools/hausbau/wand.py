"""EG in Wandachsen (m). Außen ist −y. Die fertige Schale zählt zur Wandstärke."""
from math import floor
from bruch import schale as bruchschale
from typing import NamedTuple


class Knoten(NamedTuple):
    x: float
    z: float
    welle: float


def _raster(grenzen, weite):
    """Erweitert das Öffnungsraster aus D360, behält die Schnittkanten exakt."""
    folge = sorted(grenzen)
    werte = [folge[0]]
    for a, b in zip(folge, folge[1:]):
        anzahl = max(1, round((b - a) / weite))
        werte.extend(a + (b - a) * i / anzahl for i in range(1, anzahl))
        werte.append(b)
    return werte


def _rueckwand(n, xs, zs, rand, dicke, oeffnungen):
    """Innen reichen ebene Felder zwischen den Öffnungen. Nur am Rand sind
    die Zwischenpunkte der feinen Schale auch hinten erforderlich."""
    punkte = sorted({(k.x, k.z) for k, _ in rand})
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(zs, zs[1:]):
            if any(x <= a < y and u <= c < v for x, y, u, v in oeffnungen):
                continue
            ring = []
            ecken = [(a,c), (a,d), (b,d), (b,c)]
            for p,q in zip(ecken,ecken[1:]+ecken[:1]):
                ring.append((p[0], dicke, p[1]))
                (x0,z0), (x1,z1) = sorted((p,q))
                for x,z in (punkte if p < q else reversed(punkte)):
                    if (x0 < x < x1 and z0 == z == z1) or (z0 < z < z1 and x0 == x == x1):
                        ring.append((x,dicke,z))
            if len(ring) == 4:
                n.flaeche("kalk",ring)
            else:
                mitte = ((a+b)/2,dicke,(c+d)/2)
                for i,p in enumerate(ring):
                    n.flaeche("kalk",[mitte, ring[i-1], p])


def wand(n, blatt, laenge, oeffnungen, seite):
    """Geschlossener Mauerkörper mit Laibungen, durchgehender Kalkhaut und Rückseite."""
    n.seite = seite
    dicke, hoehe = blatt["mauer"], blatt["geschoss"]
    p = blatt["putz"]
    fein, grob, welle, r = (p[k] for k in ("oberputz", "unterputz", "welle", "raster"))
    if not (0 < fein < fein + grob < dicke - welle and 0 <= welle and r > 0):
        raise ValueError(f"{seite}: Putzaufbau passt nicht in die Mauer")
    for a, b, c, d in oeffnungen:
        if not (0 < a < b < laenge and 0 <= c < d < hoehe):
            raise ValueError(f"{seite}: Öffnung außerhalb der Wand {(a,b,c,d)}")
    if n.stufe == 2:
        n.box("putz", (laenge/2, dicke/2, hoehe/2), (laenge, dicke, hoehe))
        return

    nah = n.stufe == 0
    wetter = seite == "west"
    # Vorder- und Wetterseite im Nahblick. Mittel behält nur die Rohbaukanten.
    faktor = 1 if seite == "sued" else 1.18 if wetter else 1.95
    weite = r * faktor if nah else max(laenge, hoehe)
    achsen = sorted({0, laenge, *(x for a, b, _, _ in oeffnungen for x in (a, b))})
    lagen = sorted({0, hoehe, *(z for _, _, c, d in oeffnungen for z in (c, d))})
    xs = _raster(achsen, weite)
    zs = _raster(lagen, weite)
    zufall = n.rng
    verteilung = blatt["oberflaechen"]["verteilung"]
    feld = verteilung["feldM"]
    # Versatz ausschließlich an Feldgrenzen. Die Grenzen sind echte
    # Netzkanten, damit kein Dreieck zwischen zwei Ausschnitten streckt.
    schnitte = {i*feld for i in range(1,1+floor(laenge/feld)) if i*feld < laenge-.001}
    xs = sorted(set(xs) | {a for a in schnitte if all(abs(a-x)>.001 for x in xs)})

    def versatz(x):
        nummer = floor(x/feld) + 7*("sued","west","nord","ost").index(seite)
        du,dv = verteilung["versatzM"]
        return (nummer*du)%3.7,(nummer*dv)%3.7

    if nah and blatt["spiel"].get("runde")==2:
        kanten = bruchschale(n,seite,xs,zs,oeffnungen,versatz)
        # Trifft eine Höhenlinie auf die Laibung, teilen sich die
        # Seitenflächen auch die kurze Kante durch die Putzstärke.
        rand = set()
        tief = {}
        for (a,b),(u,v) in kanten.items():
            rand.add((Knoten(*a,0),Knoten(*b,0)))
            for ort,k in ((a,u),(b,v)):
                tief[ort] = max(k,tief.get(ort,k))
        _rueckwand(n,achsen,lagen,rand,dicke,oeffnungen)
        for (a,b),(u,v) in kanten.items():
            ring = [v,u]
            if u!=tief[a]:
                ring.append(tief[a])
            ring.extend([(a[0],dicke,a[1]),(b[0],dicke,b[1])])
            if v!=tief[b]:
                ring.append(tief[b])
            if len(ring)==4:
                n.flaeche("kalk",ring)
            else:
                mitte = tuple(sum(k[i] for k in ring)/len(ring) for i in range(3))
                for i,k in enumerate(ring):
                    n.flaeche("kalk",[mitte,ring[i-1],k])
        return

    def knoten(i, j):
        x, z = xs[i], zs[j]
        if not nah or x in (0, laenge) or z == hoehe:
            return Knoten(x, z, 0)
        if any(a <= x <= b and c <= z <= d for a, b, c, d in oeffnungen):
            return Knoten(x, z, 0)
        # Unregelmäßiges Dreiecksnetz, ohne die Öffnungskanten zu verschieben.
        if x not in schnitte and (j or x not in achsen):
            x += zufall.uniform(-.19, .19) * min(x - xs[i-1], xs[i+1] - x)
        if j:
            z += zufall.uniform(-.19, .19) * min(z - zs[j-1], zs[j+1] - z)
        return Knoten(x, z, welle * zufall.random())

    def vorne(k):
        return k.x, k.welle, k.z

    def hinten(k):
        return k.x, dicke, k.z

    def schale(dreieck):
        du,dv = versatz(sum(k.x for k in dreieck)/3)
        n.flaeche("putz", [vorne(k) for k in dreieck],
                  [(k.x+du,k.z+dv) for k in dreieck])

    gitter = [[knoten(i, j) for j in range(len(zs))] for i in range(len(xs))]
    rand = set()
    for i, x in enumerate(xs[:-1]):
        for j, z in enumerate(zs[:-1]):
            if any(a <= x < b and c <= z < d for a, b, c, d in oeffnungen):
                continue
            a, b = gitter[i][j], gitter[i+1][j]
            c, d = gitter[i+1][j+1], gitter[i][j+1]
            if nah and zufall.random() < .5:
                a, b, c, d = b, c, d, a
            schale((a, b, c))
            schale((a, c, d))
            for u, v in ((a,b), (b,c), (c,d), (d,a)):
                if (v, u) in rand:
                    rand.remove((v, u))
                else:
                    rand.add((u, v))

    _rueckwand(n, achsen, lagen, rand, dicke, oeffnungen)
    for a, b in sorted(rand):
        n.flaeche("putz", [vorne(a), hinten(a), hinten(b)])
        n.flaeche("putz", [vorne(b), vorne(a), hinten(b)])
