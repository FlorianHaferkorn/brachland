"""1018 · Einzelspreiten an einem durchgehend verwurzelten Gerüst (Meter)."""
from __future__ import annotations

import math
from functools import lru_cache

import bruch
from collections.abc import Iterator

import ranklaub303
from netz import Netz, Punkt

# BRACHLAND D358, tools/efeukarten.py, FORM und blattmesh (CC0).
# Hier mit Stielansatz im Ursprung, Mittelader nach unten und Einheitslänge.
FORM = ((0, -.44), (-.32, -.38), (-.45, -.15), (-.56, .13), (-.24, .16),
        (0, .68), (.23, .18), (.55, .20), (.43, -.15), (.29, -.40))
LAENGE = 1.12*math.hypot(1, .02)


def blatt(n: Netz, grund: Punkt, laenge: float, neigung: float, winkel: float, jung: bool) -> None:
    """Einheitsblatt. In Spielachsen erst um X mit −neigung, dann um Z mit winkel drehen."""
    s, c = math.sin(winkel), math.cos(winkel)
    a, b = math.sin(neigung), math.cos(neigung)
    k = laenge/LAENGE
    x, y, z = grund
    punkte = []
    karte = []
    for u, v in ((0., 0.), *FORM):
        h = v+.44
        aus = .02*h-.2*u*u
        fall = h*b-aus*a
        punkte.append((x+k*(u*c+fall*s), y-k*(h*a+aus*b), z+k*(u*s-fall*c)))
        karte.append((.5+u/1.12, 1-h/1.12))
    for i in range(1, len(punkte)):
        dreieck = (0, i, 1 if i == len(FORM) else i+1)
        n.flaeche('efeujung' if jung else 'efeu',
                  [punkte[j] for j in dreieck], [karte[j] for j in dreieck])


def wurzelhals(n: Netz, p: Punkt, q: Punkt, r: float) -> None:
    """Trostburg, Fußdurchmesser ab 10 cm. Obere Achse folgt dem ersten Trieb."""
    def ring(ort: Punkt, radius: float) -> list[Punkt]:
        x,y,z = ort
        return [(x+radius*math.cos(i*math.tau/8), y+radius*math.sin(i*math.tau/8), z)
                for i in range(8)]
    unten, oben = ring(p,.05), ring(q,r)
    n.flaeche('rinde', unten[::-1])
    n.flaeche('rinde', oben)
    for i in range(8):
        n.flaeche('rinde', [unten[i-1], unten[i], oben[i], oben[i-1]])


def geruest(n: Netz, am_rohr: bool) -> Iterator[tuple[Punkt, Punkt, str]]:
    """Stamm und Haftstellen aus dem Traufzuschnitt, Verzweigungen bis zum letzten Außenast."""
    b, v = n.b, n.b['efeu']
    g, r, mass = v['gruppen'], v['trieb'], v['blatt']
    putz = b['putz']
    haft = putz['welle']+putz['oberputz']+putz['unterputz']
    art = 'rohrM' if am_rohr else 'triebeM'
    kreuzung = {(x,z):d for x,z,d in g['kreuzungenM']}
    knoten = {}
    befestigt = set()

    def hefte(p: Punkt) -> None:
        if p not in befestigt:
            n.stab('rinde', p, (p[0], haft, p[2]), r*.32, 3)
            befestigt.add(p)

    # Seitentriebe und Kreuzungen aus dem Zuschnitt. Der innere Ast liegt
    # eine Triebstärke vor der Rinde, damit auch der Blattgrund frei bleibt.
    fern = b.get('reihenbau') and n.stufe == 2
    triebe = list(zip(v[art], g[art], strict=True))
    if b.get('reihenbau') and am_rohr:
        ecke = b['reihenlicht']['ecktriebM']
        triebe.append((ecke, 'r'*(len(ecke)-1)))
    for nr, (tr,besatz) in enumerate(triebe):
        if len(besatz) != len(tr)-1:
            raise ValueError('Unvollständiger Besatz')
        p = knoten[tuple(tr[0])] if nr else (tr[0][0], -.05, 0)
        for i, (x,z) in enumerate(tr[1:]):
            q = (x, -kreuzung.get((x,z), r)-r, z)
            if not nr and not i:
                # Trostburg, 10 cm Fuß. Gleicher Radius wie im Teilesatz
                # am ersten Knoten, Achse dort wie bei allen Folgestücken.
                wurzelhals(n, p, q, r)
            else:
                radius = r*(1-.77*i/len(tr))*(.51 if nr else 1)
                n.stab('rinde', p, q, radius, 3 if nr or fern else 6)
            knoten[x,z] = q
            if not nr or not fern and (i%2 or i == len(tr)-2):
                hefte(q)
            yield p, q, besatz[i]
            p = q

    if fern:
        return  # Hauptachsen, Gabeln und Wurzelfuß tragen die Karten weiter.
    # Ausladung des Holzes auf den Auftrag begrenzen. Eine um 45° geneigte
    # 7-cm-Spreite mit gewölbter Spitze muss vor der äußersten Lage Platz haben.
    aussen = .20-mass*math.sin(math.pi/4+math.atan(.02))
    if not am_rohr:
        zweige = v['aussenlaub']['zweigeM']
        tiefen = [d for _,_,_,_,d in zweige]
        innen = min(tiefen)

        def tiefe(d: float) -> float:
            # Gesamte Tiefenstaffel erhalten, nicht alle langen Zweige
            # auf dieselbe Ebene kürzen.
            return innen+(aussen-innen)*(d-innen)/(max(tiefen)-innen)

        for x,z,u,h,d in zweige:
            p, q = knoten[x,z], (u, -tiefe(d), h)
            knoten[u,h] = q
            n.stab('rinde', p, q, r*.17, 3)
            yield p, q, 'k'

        # Die Bildpunkte aus 303 liefern das Gerüst am Sturz und
        # unter der Traufe. Das alte Blattverfahren kommt nicht zum Einsatz.
        def lage(p: Punkt) -> Punkt:
            x,y,z = p
            return knoten[x,z] if y == -r else (x, -tiefe(-y), z)
        for start, ende, haftung in ranklaub303.holz(b):
            p, q = lage(start), lage(ende)
            if haftung:
                hefte(p)
            n.stab('rinde', p, q, r*.17, 3)
            yield p, q, 'k'

    # Dreigliedrige, unter dem Eigengewicht abwärts gerichtete freie Enden
    # wie siedlung.faecher. Ausgangspunkt immer die tatsächliche Kreuzung.
    for x,z,dx in (*g['faecherM'], *v['ueberhangM']):
        if (x,z) not in knoten:
            continue
        p = wurzel = knoten[x,z]
        for j in (1, 2, 3):
            t = j/3
            q = (x+dx*t, wurzel[1]*(1-t)-aussen*t, z-3*mass*t*t)
            if not frei(b, q, mass):
                break
            n.stab('rinde', p, q, r*.17, 3)
            yield p, q, 'r'
            p = q


def frei(b: dict, p: Punkt, l: float) -> bool:
    """Hülle einer Spreite, zugunsten der Fensterbank und des Vordachs vollständig freihalten."""
    x, _, z = p
    if x < l or x+l > b['laenge'] or z < l or z+l > b['traufe']-b['rinne']['radius']:
        return False
    f, t = b['fenster'], b['tuer']
    if abs(x-t['x']) < .75*t['breite']+l and z < t['hoehe']+3*f['stock']+f['bank']+l:
        return False
    for stock, achsen in enumerate((b['achsen']['eingang'][::2], b['achsen']['obenEingang'])):
        bank = stock*b['geschoss']+f['bruestung']
        if bank-l < z < bank+f['hoehe']+l and any(abs(x-u) < f['breite']/2+f['stock']+l for u in achsen):
            return False
    return True


def efeu(n: Netz, am_rohr: bool = False) -> None:
    """Historische Gegenprobe und Spielbau aus demselben Gerüst."""
    n.blaetter = []
    aeste = list(geruest(n, am_rohr))
    if n.b.get('reihenbau'):
        if n.stufe < 2:
            vorlaub(n, aeste)
        return
    weiter = {p for p, _, _ in aeste}
    mass = n.b['efeu']['blatt']
    for p, q, besatz in aeste:
        # D358, alle 3 cm ein Büschel. Freigelegtes Holz, Einzelspitzen
        # und lockere Ränder nach dem Traufzuschnitt. Die örtliche Neigung
        # des Zweigs dreht jeden Fächer mit, ohne Streuung aus Zufallszahlen.
        anzahl = {'-':0, 's':1, 'r':2, 'b':3, 'k':3}[besatz]
        if not anzahl:
            continue
        dx, dy, dz = (b-a for a,b in zip(p,q))
        weg = math.dist(p,q)
        zahl = max(1, round(weg/.03))
        for i in range(zahl):
            t = (i+.5)/zahl
            grund = (p[0]+t*dx, p[1]+t*dy, p[2]+t*dz)
            jung = i == zahl-1 and q not in weiter
            # 41 mm halten auch die Breite der D358-Form über 40 mm
            # (VicFlora, content/massstab.json, efeublatt).
            laenge = .041 if jung else mass
            if not frei(n.b, grund, laenge):
                continue
            # Winkelfächer aus dem örtlichen Teilesatz, Drehung nach der
            # Triebachse. Ansatzseiten wechseln entlang der verholzten Ranke.
            seite = 1 if i%2 else -1
            for w in (-.87, 1.04, .08)[:anzahl]:
                winkel = math.atan2(dx, -dz)+seite*(w+math.copysign(t*math.pi/4, w))
                # Faltung aus siedlung.efeublatt bis zur größten Vorneigung
                # der D358-Karte. Größere Ausladung bei stärkerem Austrieb.
                flach = math.atan2(.44, .92)
                neigung = flach+(math.pi/4-flach)*abs(dy+t*dx)/math.hypot(weg, weg)
                instanz = (grund, laenge, neigung, winkel, jung)
                n.blaetter.append(instanz)
                blatt(n, *instanz)


def vorlaub(n: Netz, aeste: list) -> None:
    """Einzelne vorhängende Spreiten. Stellung aus Richtung und Ausladung
    der Gabel, Schwerkraftachse bleibt unten. Keine Fächer je Internodium."""
    weiter = {p for p, _, _ in aeste}
    klein, gross = n.b['reihenlicht']['blattM']
    for p,q,besatz in aeste:
        if besatz == '-':
            continue
        dx,dy,dz = (b-a for a,b in zip(p,q))
        weg = math.dist(p,q)
        # 30 mm Gliedabstand D358, nur eine Spreite je Blattlänge.
        anzahl = max(1, round(weg/gross))
        for i in range(anzahl):
            t = (i+.5)/anzahl
            grund = tuple(a+t*(b-a) for a,b in zip(p,q))
            jung = i == anzahl-1 and q not in weiter
            # Junge Spitzen am unteren Maß, ältere Blätter bis zum
            # Auftragsmaximum, begrenzt durch 20 cm Ausladung.
            winkel = math.atan2(dx+t*dy, abs(dz)+abs(dy)+t*weg)
            neigung = math.atan2(.44,.92)+(math.pi/4-math.atan2(.44,.92))*abs(dy+t*dx)/math.hypot(weg,weg)
            laenge = klein if jung else klein+(gross-klein)*abs(dz+t*dx)/math.hypot(weg,weg)
            laenge = min(laenge,(.199+grund[1])/math.sin(neigung+math.atan(.02)))
            if laenge < klein or not frei(n.b,grund,laenge):
                continue
            instanz = (grund,laenge,neigung,winkel,jung)
            n.blaetter.append(instanz)
            blatt(n,*instanz)


@lru_cache(None)
def deckung() -> bytes:
    return bruch.karte('efeu-karten-farbe',2048,4)[3::4]


@lru_cache(None)
def streifen(kachel: int) -> list:
    """Sechzehn horizontale Schnitte am Alphaumriss von D358, Atlas-V nach oben."""
    alpha = deckung()
    grenzen = []
    for j in range(16):
        links,rechts = 1024,0
        for y in range(j*64,(j+1)*64):
            start = (2047-y-(1-kachel//2)*1024)*2048+kachel%2*1024
            zeile = alpha[start:start+1024]
            for i,a in enumerate(zeile):
                if a>=128:
                    links = min(links,i)
                    break
            for i,a in enumerate(reversed(zeile)):
                if a>=128:
                    rechts = max(rechts,1024-i)
                    break
        if links<rechts:
            grenzen.append((links/1024,rechts/1024,j/16,(j+1)/16))
    return grenzen


def karten(b: dict) -> list:
    """Eine Lage hinter dem Vorlaub. Zuschnitt bis zum Stock und zur Traufe.
    Je Rechteck Hausmeter und UV desselben Ausschnitts im D358-Atlas."""
    f,t = b['fenster'],b['tuer']
    halb = f['breite']/2+f['stock']
    frei = [(x-halb,x+halb,h-f['bank'],h+f['hoehe']) for i,achsen in
            enumerate((b['achsen']['eingang'][::2],b['achsen']['obenEingang']))
            for x in achsen for h in [i*b['geschoss']+f['bruestung']]]
    frei.append((t['x']-.75*t['breite'],t['x']+.75*t['breite'],0,t['hoehe']+3*f['stock']+f['bank']))
    # D358 hat bis 12 cm große Spreiten bei 1 m Kantenmaß.
    mass = b['reihenlicht']['blattM'][1]/.12
    knoten = {(q[0],q[2]):-q[1] for seite in (False,True)
              for _,q,_ in geruest(Netz(b,2,'heil','Efeu'),seite)}
    teile = []
    for x,z,k in b['reihenlicht']['kartenM']:
        u,v = x-mass/2,z-mass/2
        # Der Ansatz berührt das Gerüst. Um eine halbe Triebstärke
        # zwischen den vier Feldern staffeln, auch an Überdeckungen.
        tiefe = b['breite']/2+knoten[x,z]+b['efeu']['trieb']*k/6
        for a,c,d,e in streifen(k):
            l,r = max(0,u+mass*a),min(b['laenge'],u+mass*c)
            unten,oben = max(0,v+mass*d),min(b['traufe']-b['rinne']['radius'],v+mass*e)
            for x0,x1,z0,z1 in frei:
                if unten<z1 and oben>z0 and r>x0 and l<x1:
                    if x<x0:
                        r = x0
                    elif x>x1:
                        l = x1
                    elif z<z0:
                        oben = z0
                    else:
                        unten = z1
            if l>=r or unten>=oben:
                continue
            teile.append([(s,h,tiefe,((s-u)/mass+k%2)/2,((h-v)/mass+1-k//2)/2)
                          for s,h in ((l,unten),(r,unten),(r,oben),(l,oben))])
    return teile


def kartensicht(teile: list, b: dict) -> bytes:
    """Orthogonale Wandprojektion. Pro Zelle nur die erste deckende Lage."""
    alpha = deckung()
    bild = bytearray(256*256)
    dx,dz = b['laenge']/256,b['traufe']/256
    for ring in teile:
        x,z,_,u,v = ring[0]
        r,o,_,s,t = ring[2]
        for j in range(round(z/dz),round(o/dz)):
            zeile = int(2048*(1-v-(t-v)*((j+.5)*dz-z)/(o-z)))
            for i in range(round(x/dx),round(r/dx)):
                spalte = int(2048*(u+(s-u)*((i+.5)*dx-x)/(r-x)))
                if alpha[zeile*2048+spalte]>=128:
                    bild[256*j+i] = 255
    return bytes(bild)
