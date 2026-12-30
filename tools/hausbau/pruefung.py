"""Geometrieprüfung am zusammengebauten Nahnetz, ohne Blender und ohne Dateien."""
from __future__ import annotations

import math
from collections import Counter

from netz import minus, kreuz

LUFT = .005  # m, D1720
GRENZEN = (60000,12000,1500)
SPIEL_NAH = 170_000  # Flo, D1721 Runde 7. Im Spiel zählt der Saum mit (hausblatt.test.ts).


def grenze(b, stufe):
    if b.get("reihenbau") and b["gebaeude"] == 1018:
        # Das instanzierte Blattwerk bleibt über beide Übergänge stehen.
        return SPIEL_NAH
    return SPIEL_NAH if stufe == 0 and b.get('spiel',{}).get('runde') == 2 else GRENZEN[stufe]


def statistik(a):
    zaehler = Counter()
    for teil in a.teile:
        zaehler[teil.art] += teil.netz.dreiecke
    zahl = sum(zaehler.values())
    limit = grenze(a.b, a.stufe)
    if zahl > limit:
        raise ValueError(f'Stufe {a.stufe}: {zahl} über {limit} Dreiecken')
    benutzung = Counter(t.netz for t in a.teile)
    zuschnitte = [dict(art=art, fassung=fassung, dreiecke=n.dreiecke, anzahl=benutzung[n])
                  for (art, fassung, _), n in a.vorrat.items()]
    return dict(dreiecke=zahl, jeTeil=dict(zaehler), netze=zuschnitte, eindeutig=len(a.vorrat),
                einbauten=len(a.teile), anzahl=dict(a.anzahl))


def hülle(punkte):
    return tuple((min(werte),max(werte)) for werte in zip(*punkte))


def nah(a,b,grenze=LUFT):
    return all(x-v <= grenze and u-y <= grenze for (x,y),(u,v) in zip(a,b))


def skalar(p,q):
    return p[0]*q[0]+p[1]*q[1]+p[2]*q[2]


def kontakt(p,q):
    """Trennachsen konvexer Flächen inkl. koplanarer Kanten, Toleranz in Metern."""
    def kanten(r):
        return [minus(b,a) for a,b in zip(r,r[1:]+r[:1])]
    a,b = kanten(p),kanten(q)
    u,v = kreuz(a[0],a[1]),kreuz(b[0],b[1])
    for achse in [u,v,*[kreuz(x,y) for x in a+[u] for y in b+[v]]]:
        toleranz = LUFT*math.hypot(*achse)
        links = [skalar(achse,x) for x in p]
        rechts = [skalar(achse,x) for x in q]
        if max(links)+toleranz < min(rechts) or max(rechts)+toleranz < min(links):
            return False
    return True


def schneidet(raum, polygon):
    # Schrägen an sechs Halbräumen beschneiden. Eine bloße Hüllbox würde
    # z.B. jeden Sparren bis in das darunterliegende Fenster verlängern.
    for i,(lo,hi) in enumerate(raum):
        for grenze,richtung in ((lo+1e-6,1),(hi-1e-6,-1)):
            rest = []
            for p,q in zip(polygon,polygon[1:]+polygon[:1]):
                a,b = (p[i]-grenze)*richtung, (q[i]-grenze)*richtung
                if a >= 0:
                    rest.append(p)
                if a*b < 0:
                    rest.append(tuple(x+(y-x)*a/(a-b) for x,y in zip(p,q)))
            if not rest:
                return False
            polygon = rest
    return True


def pruefe_stapel(teile, log):
    """Lot der Gesamtlast jeder Scheitsäule durch die tatsächliche Kontaktfläche.

    Gleiche Holzdichte als Setzung. Dichte und g kürzen sich im statischen
    Momentengleichgewicht heraus. Volumen in m³, erste Momente in m⁴.
    """
    lasten = {}
    anzahl = 0
    for i in reversed(range(len(teile))):
        teil = teile[i]
        if teil.art != 'Scheit':
            continue
        anzahl += 1
        # Der prismatische Querschnitt steht senkrecht zur Scheitlängsachse.
        vorne,hinten = [r for s,r,_ in teil.netz.flaechen if s == 'spaltholz']
        kreuze = [p[0]*q[2]-q[0]*p[2] for p,q in zip(vorne,vorne[1:]+vorne[:1])]
        flaeche = sum(kreuze)/2
        sx = sum((p[0]+q[0])*k for p,q,k in zip(vorne,vorne[1:]+vorne[:1],kreuze))/(6*flaeche)
        sy = (vorne[0][1]+hinten[0][1])/2
        x,y,_ = teil.lage.punkt((sx,sy,0))
        v = flaeche*(hinten[0][1]-vorne[0][1])
        oben,mx,my = lasten.get(i,(0,0,0))
        vges,mx,my = oben+v,mx+v*x,my+v*y
        j, = teil.traeger
        def lager(t, grenze):
            punkte = [p for _,ring,_ in t.netz.flaechen for p in ring]
            z = grenze(p[2] for p in punkte)
            return hülle(t.lage.punkt(p) for p in punkte if p[2] == z)
        fuss = lager(teil,min)
        auf = lager(teile[j],max) if j is not None else fuss
        if abs(fuss[2][0]-auf[2][0]) > LUFT:
            raise ValueError(f'Scheit {i} ohne flaches Auflager')
        for achse,lot in enumerate((mx/vges,my/vges)):
            if not all(rand[achse][0] < lot < rand[achse][1] for rand in (fuss,auf)):
                raise ValueError(f'Scheit {i} kippt über die Auflagekante')
        if j is not None:
            lasten[j] = vges,mx,my
    log(f'{anzahl} Scheite mit Lastlot innerhalb der Spaltflächen')


def pruefe(a, log=print):
    teile = a.teile
    flaechen, grenzen = [], []
    for teil in teile:
        fs = []
        for _, punkte, _ in teil.netz.flaechen:
            p = [teil.lage.punkt(v) for v in punkte]
            fs.append((hülle(p),p))
        flaechen.append(fs)
        grenzen.append(hülle(p for _,ring in fs for p in ring))

    def sitzt(i,j):
        if j is None:
            return abs(grenzen[i][2][0]) <= LUFT
        if not nah(grenzen[i],grenzen[j]):
            return False
        return any(kontakt(p,q) for hp,p in flaechen[i] if nah(hp,grenzen[j])
                   for hq,q in flaechen[j] if nah(hp,hq))

    fehler = []
    for i,teil in enumerate(teile):
        if not any(sitzt(i,j) for j in teil.traeger):
            fehler.append(f'{i} {teil.art} ohne Kontakt zu {teil.traeger}')
    if fehler:
        raise ValueError('Auflager über 5 mm: '+', '.join(fehler[:20]))
    log(f'{len(teile)} Einbauten mit Träger- oder Bodenkontakt bis 5 mm')
    pruefe_stapel(teile,log)
    for i,auflager in a.last:
        for j in auflager:
            if not sitzt(i,j) or grenzen[i][2][1] <= grenzen[j][2][0]:
                raise ValueError(f'Lastpfad {i} {teile[i].art} → {j} unterbrochen')
    log('Beidseitige Laubenauflager und Sparren → Pfetten → Blockwand bzw. Ständer geprüft')
    for nr,(lage, breite, hoehe, tiefe) in enumerate(a.oeffnungen):
        raum = hülle([lage.punkt((-breite/2,0,0)),lage.punkt((breite/2,tiefe,hoehe))])
        for i,teil in enumerate(teile):
            if teil.fuellung == nr or not nah(raum,grenzen[i],-1e-6):
                continue
            if any(nah(raum,h,-1e-6) and schneidet(raum,p) for h,p in flaechen[i]):
                raise ValueError(f'Öffnung {nr}: {i} {teil.art} im Durchgang')
    log(f'{len(a.oeffnungen)} Rohöffnungen frei bis auf eigene Tür- und Fenstereinbauten')
    schwenkraum(a,grenzen,flaechen,log)


def schwenkraum(a, grenzen, flaechen, log):
    """Halbkreis als konservativer Quader. Flügel vor dem Schließen wieder einhängen."""
    f,l,g = a.b['fenster'], a.b['laden'], a.b['laube']
    # Bei geöffneten Flügeln zählt auch der Vorsprung vor der Wand.
    # Für beide Läufe die lokale y-Richtung ins Haus verwenden.
    lauf = g['tiefe']-g['pfosten']
    for i,teil in enumerate(a.teile):
        if teil.art not in ('Fenster','Klappladen') or teil.lage.ort[2] < a.b['geschoss']:
            continue
        innen = teil.lage.achsen[1]
        abstand = -a.b['breite']/2 if innen[1] else 0
        ausladung = abstand-min(skalar(p,innen) for _,ring in flaechen[i] for p in ring)
        lauf = min(lauf,g['tiefe']-g['pfosten']-ausladung)
    if lauf < 1:
        raise ValueError(f'Weniger als 1 m lichte Laubentiefe vor den Fenstern: {lauf:.3f} m')
    log(f'Lichte Laubentiefe vor Fenstern und offenen Läden mindestens {lauf:.3f} m')
    h = f['hoehe']-f['bank']-3*l['luft']
    radius = math.hypot(f['breite']/2+l['anker']-l['luft'],l['dicke']/2+l['eisen']*2)
    if radius >= f['breite']/2+l['anker'] or l['achse'] <= l['dicke']/2+l['eisen']*2:
        raise ValueError('Laden schlägt an Gegenflügel oder Wand')
    for i,nr,s in a.laeden:
        teil = a.teile[i]
        pin = teil.lage
        z = pin.ort[2]
        ort,_,hoehe,_ = a.oeffnungen[nr]
        bank = ort.ort[2]+hoehe-f['hoehe']+f['bank']
        # Auch offen muss die abgesackte Ecke dort frei sein, wo die Bank vorsteht.
        for stoff,punkte,_ in teil.netz.flaechen:
            if stoff in ('laden','frisch'):
                for x,y,dz in punkte:
                    if z+dz < bank and s*x < f['stock']-l['anker']:
                        raise ValueError(f'Laden {i} schneidet die Bank')
        raum = hülle([pin.punkt((-radius,-radius,-3*h/4)),
                       pin.punkt((radius,l['dicke']/2+2*l['eisen'],h/4))])
        if z-3*h/4 < bank:
            raise ValueError(f'Laden {i} schleift beim Schließen')
        for j,t in enumerate(a.teile):
            if j == i or not nah(raum,grenzen[j],-1e-6):
                continue
            if any(nah(raum,hp,-1e-6) and schneidet(raum,p) for hp,p in flaechen[j]):
                raise ValueError(f'Laden {i}: {j} {t.art} im Schwenkraum')
    log(f'{len(a.laeden)} Ladenbahnen frei, lose Bänder zum Schließen wieder eingehängt')
