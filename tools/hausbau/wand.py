"""EG in Wandachsen (m). Außen ist −y. Die fertige Schale zählt zur Wandstärke."""
from math import exp, floor, hypot, sin
from typing import NamedTuple


class Knoten(NamedTuple):
    x: float
    z: float
    welle: float
    schaden: float


def _raster(grenzen, weite):
    """Erweitert das Öffnungsraster aus D360, behält die Schnittkanten exakt."""
    folge = sorted(grenzen)
    werte = [folge[0]]
    for a, b in zip(folge, folge[1:]):
        anzahl = max(1, round((b - a) / weite))
        werte.extend(a + (b - a) * i / anzahl for i in range(1, anzahl))
        werte.append(b)
    return werte


def _schnitt(a, b, wert):
    # Gleiche Rechenrichtung auf beiden Seiten einer Kante gegen Haarrisse.
    if b.schaden < a.schaden:
        a, b = b, a
    t = (wert - a.schaden) / (b.schaden - a.schaden)
    return Knoten(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t,
                  a.welle + (b.welle - a.welle) * t, wert)


def _teilen(ring, wert):
    """Ein Schnitt durchs Dreieck liefert zwei konvexe Teilflächen."""
    unten, oben = [], []
    for a, b in zip(ring, ring[1:] + ring[:1]):
        if a.schaden <= wert:
            unten.append(a)
        if a.schaden >= wert:
            oben.append(a)
        if min(a.schaden, b.schaden) < wert < max(a.schaden, b.schaden):
            p = _schnitt(a, b, wert)
            unten.append(p)
            oben.append(p)
    return unten, oben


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


def _kerbriss(n, ring, ursprung, raster, fein, kanten):
    """V-förmige Kerbe im Oberputz. Der Schnitt einer geteilten Kante
    wird auf beiden Dreiecken in derselben Richtung berechnet."""
    x, z, seite, richtung = ursprung
    # Wie in stoffe.putzrisse. Die Abweichung vom diagonalen Lauf ist
    # je nach Zuschlag auf ein Fünftel des Putzrasters begrenzt (Setzung).
    def abstand(p):
        weg = (p[2]-z)*richtung
        return p[0]-x-seite*.72*weg-.2*raster*sin(weg/raster*8)

    schnitte = {}
    for i, p in enumerate(ring):
        q = ring[(i+1)%3]
        if (q,p) not in kanten:
            continue  # Am Ausbruch und an der Laibung bleibt die Kante ungeteilt.
        a, b = sorted((p,q))
        da, db = abstand(a), abstand(b)
        if da*db >= 0:
            continue
        t = da/(da-db)
        weg = (a[2]+t*(b[2]-a[2])-z)*richtung
        if not 0 < weg < raster*1.6:
            continue
        auslauf = min(1,1.6-weg/raster)
        halb = min(.56*fein*auslauf/abs(db-da),.45*t,.45*(1-t))
        if halb*hypot(a[0]-b[0],a[2]-b[2]) < .001:
            continue
        def punkt(k, tiefe):
            return (a[0]+k*(b[0]-a[0]),a[1]+k*(b[1]-a[1])+tiefe,a[2]+k*(b[2]-a[2]))
        kerbe = [punkt(t-halb,0),punkt(t,fein*auslauf),punkt(t+halb,0)]
        schnitte[i] = kerbe if a == p else kerbe[::-1]
    if not schnitte:
        return False
    # Zwei geschnittene Kanten teilen sich eine Ecke. Wird nur eine
    # geschnitten, läuft die Kerbe am gegenüberliegenden Eckpunkt aus.
    i = next(i for i in schnitte if (i-1)%3 not in schnitte)
    a,b,c = ring[i],ring[(i+1)%3],ring[i-1]
    l,m,r = schnitte[i]
    u,v,w = schnitte.get((i+1)%3,[c,c,c])
    n.flaeche("putz",[a,l,c])
    n.flaeche("unterputz",[l,m,w])
    n.flaeche("unterputz",[m,r,v])
    n.flaeche("putz",[r,b,u])
    if len(schnitte) == 2:
        n.flaeche("putz",[l,w,c])
        n.flaeche("unterputz",[m,v,w])
        n.flaeche("unterputz",[r,u,v])
    return True


def wand(n, blatt, laenge, oeffnungen, seite):
    """Geschlossener Mauerkörper mit Laibungen, gestuften Ausbrüchen und Rückseite."""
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
    ecken = [(x, c) for a, b, c, _ in oeffnungen if c > 0 for x in (a, b)]
    zufall = n.rng
    phase = zufall.random() * 6.28
    tuere = blatt["tuer"]["x"]
    halbe_tuer = blatt["tuer"]["breite"]/2

    def schaden(x, z):
        # D373: Spritzwasser, Abläufe unter den Bankenden, Schlagregen von Westen.
        # Längen relativ zum Putzraster, Gewichte als gestalterische Setzung.
        u, v = x/r, z/r
        sockel = 1.86*exp(-v/1.45)
        lauf = max((exp(-((x-a)/r)**2 - ((z-c)/r+.9)**2)
                    for a, c in ecken), default=0)
        verschleiss = 0
        if seite == "sued":
            # Stoßstellen neben der Tür, mehr Abrieb neben dem Hackstock.
            rand = (abs(x-tuere) - halbe_tuer)/r
            griff = (z-.43*blatt["tuer"]["hoehe"])/r
            verschleiss = (1.02 if x < tuere else .88)*exp(
                -((rand-1.10)/1.37)**2 - (griff/1.52)**2)
        # Zusammenhängende feuchte Zonen mit kleineren Ausbrüchen am Rand.
        fleck = (.22*sin(phase + .63*u + v) + .13*sin(2*phase - u + .5*v)
                 + .09*sin(3*u + 2.7*v) + .05*sin(11*u - 5*v + phase))
        return sockel + .93*lauf + verschleiss + .12*wetter + fleck

    def knoten(i, j):
        x, z = xs[i], zs[j]
        if not nah or x in (0, laenge) or z == hoehe:
            return Knoten(x, z, 0, 0)
        if any(a <= x <= b and c <= z <= d for a, b, c, d in oeffnungen):
            return Knoten(x, z, 0, 0)
        # Unregelmäßiges Dreiecksnetz, ohne die Öffnungskanten zu verschieben.
        if j or x not in achsen:
            x += zufall.uniform(-.19, .19) * min(x - xs[i-1], xs[i+1] - x)
        if j:
            z += zufall.uniform(-.19, .19) * min(z - zs[j-1], zs[j+1] - z)
        return Knoten(x, z, welle * zufall.random(), schaden(x,z))

    # Zwei schmale Übergänge legen die Bruchflächen frei. Der Unterputz
    # bleibt zwischen beiden Kanten auf seiner eigenen Höhe erhalten.
    grenzen = (1, 1.024, 1.5, 1.54)
    risse = []
    absatz = fein
    if nah and blatt.get("spiel",{}).get("runde") == 2:
        # Setzung: Am Bruch löst sich das äußere Drittel des Grobputzes
        # mit der Decklage. Beim Försterhaus 8 + 6 mm, insgesamt weiter 26 mm.
        absatz += grob/3
        if seite == "sued":
            for i,(a,b,c,d) in enumerate(oeffnungen):
                if c == 0:
                    risse.append((a,d,-1,1))
                else:
                    risse.append((b if i%2 else a,c,1 if i%2 else -1,-1))
    ruecksprung = (0, absatz, absatz, fein + grob, fein + grob)

    def vorne(k):
        stufe = sum(k.schaden > g for g in grenzen)
        return k.x, k.welle + ruecksprung[stufe], k.z

    def hinten(k):
        return k.x, dicke, k.z

    mitten = {}
    # Im Bereich der Haustür und der Nachbarfenster feinere Bruchkanten.
    # Vom Kamerastand unabhängig.
    nachbar = min((abs(x-tuere) for x in blatt["raster"] if x != tuere), default=0)
    nahfeld = nachbar + blatt["fenster"]["breite"]
    tiefe = (3 if seite == "sued" else int(wetter)) if nah else 0
    steinmass = blatt["stein"]

    def schale(dreieck, stufe=0, randpunkte=None):
        # Nur die Bruchlinien ausfransen. Benachbarte Dreiecke entscheiden
        # über dieselbe Kante gleich und teilen sich den Zwischenpunkt.
        if stufe < tiefe:
            if randpunkte is None:
                randpunkte = dreieck
            for i, a in enumerate(dreieck):
                b = dreieck[(i+1)%3]
                if a not in randpunkte or b not in randpunkte:
                    continue
                u, v = sorted((a,b), key=lambda k: k.schaden)
                if u.z == v.z == 0 or not any(u.schaden < g < v.schaden for g in grenzen):
                    continue
                if stufe and abs((u.x+v.x)/2-tuere) > nahfeld:
                    continue
                # Die tiefen Ausbrüche am Boden sind hinter dem Steinsockel.
                if stufe and max(u.z,v.z) < steinmass["hoehe"]*.72:
                    continue
                if stufe == 2 and not u.schaden < grenzen[0] < v.schaden:
                    continue
                laenge_kante = hypot(u.x-v.x, u.z-v.z)
                if laenge_kante < weite*.2:
                    continue
                if (u,v) not in mitten:
                    k = zufall.uniform(.38,.62)
                    x,z,w,_ = (m + (n-m)*k for m,n in zip(u,v))
                    # Auch an Zwischenpunkten die Feuchte abtasten. Eine lineare
                    # Interpolation lässt die Dreiecke des Grundrasters stehen.
                    mitten[u,v] = Knoten(x,z,w,schaden(x,z)+zufall.uniform(-.13,.13))
                m = mitten[u,v]
                c = dreieck[i-1]
                schale((a,m,c), stufe, randpunkte)
                schale((m,b,c), stufe, randpunkte)
                return
            schale(dreieck, stufe+1)
            return
        ring = list(dreieck)
        # Materialwechsel in Größenordnung der Steine. Eine Zufallsauswahl
        # je Dreieck würde die Unterteilung des Netzes sichtbar machen.
        reihe = floor(sum(k.z for k in ring)/(3*steinmass["hoehe"]))
        spalte = floor(sum(k.x for k in ring)/(3*steinmass["breite"]) + .5*(reihe%2))
        stein = "feldstein" if sin(phase+spalte*5.7+reihe*2.9) > .52 else "nagelfluh"
        for wert, stoff in zip((*grenzen, float("inf")),
                               ("putz", "unterputz", "unterputz", "unterputz", stein)):
            teil, ring = _teilen(ring, wert)
            for i in range(1, len(teil)-1):
                n.flaeche(stoff, [vorne(teil[0]), vorne(teil[i]), vorne(teil[i+1])])
            if not ring:
                break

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

    if risse:
        # Nur gemeinsame Kanten zweier Außenflächen spalten. Der Grund
        # der V-Kerbe legt den gröberen Putz frei, ohne Löcher im Netz.
        front, n.flaechen = n.flaechen, []
        kanten = {(a,b) for s,ring,_ in front if s == "putz"
                  for a,b in zip(ring,ring[1:]+ring[:1])}
        for stoff,ring,uv in front:
            if stoff == "putz" and any(_kerbriss(n,ring,e,r,fein,kanten) for e in risse):
                continue
            n.flaechen.append((stoff,ring,uv))

    _rueckwand(n, achsen, lagen, rand, dicke, oeffnungen)
    # Nur die freien Kanten schließen, auch an der Türschwelle. Dieselben
    # Schnittpunkte wie vorne lassen keine T-Stöße an den Sockelausbrüchen.
    for a, b in sorted(rand):
        u, v = sorted((a,b), key=lambda k: k.schaden)
        kette = [u]
        for wert in grenzen:
            if u.schaden < wert < v.schaden:
                kette.append(_schnitt(kette[-1], v, wert))
        kette.append(v)
        if a != u:
            kette.reverse()
        n.flaeche("putz", [vorne(a), hinten(a), hinten(b)])
        for k, l in zip(kette, kette[1:]):
            n.flaeche("putz", [vorne(l), vorne(k), hinten(b)])
