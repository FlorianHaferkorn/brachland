"""D1720/D1721 · Reihenende 1018. Lokales x ab der Brandwand, y Richtung Ecke 0."""
from __future__ import annotations

import json
import math
import sys
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0, str(HIER))
import haus
import teile
from bau import Bau, oeffnung
from netz import Lage, Netz, X, Y, Z, mal
from pruefung import statistik
from wand import wand

WELT = HIER.parents[1] / 'public/world'
BLATT = haus.BLATT.parent / 'zuschnitte/siedlung-1018.json'


def lese() -> dict:
    b = json.loads(BLATT.read_text(encoding='utf8'))
    if b['teilesatz'] != haus.BLATT.name:
        raise ValueError('Unbekannter Teilesatz')
    satz = json.loads(haus.BLATT.read_text(encoding='utf8'))
    for k in ('mauer','putz','oberflaechen','holz','fenster','tuer','laden','dach','rinne','saat','licht','samples'):
        b[k] = satz[k]
    b['putz'].pop('schaeden')
    b['efeu'].update({k:satz['vorplatz']['efeu'][k] for k in ('blatt','trieb')})
    b.update(spiel={"umfeld":satz["spiel"]["umfeld"]}, fassungen={}, raster=b['achsen']['eingang'])
    b['dielenbreite'] = satz['laube']['brett']
    b['tuer']['x'] = b['raster'][1]
    welt = json.loads((WELT/'oental.json').read_text(encoding='utf8'))['welt']
    i = b['gebaeude']
    daten = welt['gebaeude'][i]
    p = daten['punkte']
    nachbar = welt['gebaeude'][b['nachbar']]['punkte']
    d = json.loads((WELT/'oental-lod2.json').read_text(encoding='utf8'))[i]
    if (len(p) != 5 or p[0] != p[4] or (p[0],p[3]) not in zip(nachbar,nachbar[1:])
            or daten['ebenen'] != 2 or d['d'] != 3100 or not 0 < d['t'] < d['f']):
        raise ValueError('Grundriss, Nachbar oder Dachtyp hat sich geändert')
    # terrain.ts und lod2import.py rechnen mit Ost und Süd. Die Trennlinie
    # bleibt exakt, die kurzen Wände stehen im Modell rechtwinklig dazu.
    mitte = (welt['bbox'][0]+welt['bbox'][2])/2
    def kante(j, k):
        return complex((p[k][1]-p[j][1])*math.cos(math.radians(mitte)),p[j][0]-p[k][0])*111320
    seite = kante(0,3)
    quer = -1j*seite/abs(seite)
    l = (kante(3,2)/quer).real
    tiefe = abs(seite)
    winkel = math.atan2(quer.imag,quer.real) - math.radians(d['w'])
    if abs(kante(0,1)/quer-l) > .01 or abs(kante(3,2)/quer-l) > .01 or abs(winkel) >= math.pi/4:
        raise ValueError('Kein rechtwinkliges Reihenende mit Querfirst')
    # Die beiden parallelen Traufen umschließen die vier Ecken gerade.
    b.update(laenge=l, breite=tiefe, first=d['f'], traufe=d['t'], richtung=d['w'],
             schraege=math.tan(winkel), ueberstand=l*abs(math.tan(winkel)),
             geschoss=d['t']/daten['ebenen'])
    return b


def fenster(n: Netz, verglast: bool) -> None:
    """Offener Stock oder zwei Scheiben. Innen umlaufende Schattenfuge."""
    f = n.b['fenster']
    w,h,r,t,a = (f[k] for k in ('breite','hoehe','stock','tiefe','bank'))
    neu = n.b.get('reihenbau')
    if n.stufe == 2 and not neu:
        teile.fenster(n)
        return
    y = f['ruecksprung']+t/2
    holz = 'fensterholz' if verglast else 'brett'
    n.box('nagelfluh',(0,0,a/2),(w+2*r,2*y+t,a),True)
    for s in (-1,1):
        n.box(holz,(s*(w-r)/2,y,(h+a)/2),(r,t,h-a),True)
        n.box(holz,(0,y,(h+a+s*(h-a-r))/2),(w-2*r,t,r),True)
    # Der Anschlag bleibt am leeren Stock. Bei erhaltenem Glas endet
    # er bündig vor der Scheibe und wirft Schatten auf deren Rand.
    steg = f['sprosse']
    vorne,hinten = f['ruecksprung']+f['falztiefe'],y-f['glas']/2
    mitte = (vorne+hinten)/2
    for s in (-1,1):
        n.box(holz,(s*(w-2*r-steg)/2,mitte,(h+a)/2),(steg,hinten-vorne,h-a-2*r))
        n.box(holz,(0,mitte,(h+a+s*(h-a-2*r-steg))/2),(w-2*r-2*steg,hinten-vorne,steg))
    if verglast:
        licht,hoch = (w-3*r)/2,h-a-2*r
        n.box(holz,(0,y,(h+a)/2),(r,t,hoch),True)
        for s in (-1,1):
            x = s*(licht+r)/2
            if neu:
                # Dieselben sechs Felder wie am Försterhaus, auch aus der Ferne.
                feld = (hoch-2*steg)/3
                for i in range(3):
                    unten = a+r+i*(feld+steg)
                    if i:
                        n.box(holz,(x,y-f['falztiefe'],unten-steg/2),(licht,2*steg,steg))
                    n.box('glas',(x,y,unten+feld/2),(licht,f['glas'],feld))
            else:
                n.box('glas',(x,y,(h+a)/2),(licht,f['glas'],hoch))
    innen = n.b['mauer']
    # Die innere Schattenfuge ist durchbrochen. Der Blick geht bis zur
    # echten Rückwand und kann Licht aus den übrigen Öffnungen aufnehmen.
    def rand(d):
        return [(-w/2+d,innen,d),(w/2-d,innen,d),(w/2-d,innen,h-d),(-w/2+d,innen,h-d)]
    a,b = rand(0),rand(f['falztiefe'])
    for i in range(4):
        n.flaeche('dunkel',[a[i-1],a[i],b[i],b[i-1]])


def geschossdecken(n: Netz) -> None:
    # Die Decken trennen die Geschosse auch im Blick durchs Dach. Gleiche
    # Balkenstärke und Schalung wie im Holzbausatz. Die Zwischenwände folgen separat.
    b = n.b
    l,w,m = b['laenge'],b['breite'],b['mauer']
    d = b['holz']['schalung']
    balken = b['dach']['sparren']
    feld = w-2*m
    anzahl = math.ceil(feld/b['dach']['abstand'])
    for z in (d,b['geschoss'],b['traufe']-b['dach']['schalung']):
        # Die Dielen laufen quer zu den Balken. Ein Brett je Streifen
        # des Holzscans, damit die Maserung nicht über das Zimmer gedehnt wird.
        zahl = 1 if n.stufe else math.ceil((l-2*m)/b['dielenbreite'])
        breite = (l-2*m)/zahl
        for j in range(zahl):
            n.box('brett',(m+(j+.5)*breite,0,z-d/2),(breite,feld,d))
        if z>d:
            for i in range(anzahl):
                y = (i+.5)*feld/anzahl-feld/2
                n.box('holz',(l/2,y,z-d-balken/2),(l-2*m,balken,balken))



def innenwaende(n: Netz) -> None:
    """Vordere Raumgruppe. Sichtmodell nach C6 Seifen und den Fensterachsen."""
    b = n.b
    m, l, w = b['mauer'], b['laenge'], b['breite']/2
    flur = b['raum']
    d = flur['staerkeM']
    anfang = m-w
    ende = anfang+flur['tiefeM']
    x0,tuer,x1 = b['achsen']['eingang']
    mitte = ((x0+tuer)/2,(tuer+x1)/2)
    if not b['achsen']['giebel'][0]+b['fenster']['breite']/2 < ende+w-d/2 < ende+w+d/2 < b['achsen']['giebel'][1]-b['fenster']['breite']/2:
        raise ValueError('Querwand trifft Fenster')
    durchgang = flur['durchgangM']
    sturz = b['tuer']['hoehe']
    for i in range(2):
        z = b['geschoss']*i if i else b['holz']['schalung']
        h = (i+1)*b['geschoss']-z-b['holz']['schalung']-b['dach']['sparren']
        # Zwei Türleibungen und ein Sturz in der Querwand. Oben sitzt der
        # Durchgang seitlich, damit das einzelne Frontfenster Licht einfängt.
        x = x1-.27 if i else tuer
        r = durchgang/2
        for a,c in ((m,x-r),(x+r,l-m)):
            n.box('innenkalk',((a+c)/2,ende,z+h/2),(c-a,d,h))
        n.box('innenkalk',(x,ende,z+(h+sturz)/2),(durchgang,d,h-sturz))
        # Diele im Erdgeschoss mit zwei seitlichen Türen.
        if not i:
            for x in mitte:
                y = ende-d/2
                n.box('innenkalk',(x,(anfang+y-durchgang)/2,z+h/2),(d,y-durchgang-anfang,h))
                n.box('innenkalk',(x,y-r,z+(h+sturz)/2),(d,durchgang,h-sturz))


def reste(n: Netz, glas: bool, anschlag: int, front: bool) -> None:
    """Kloben und schmaler Restflügel, bei Glas die Gardine des Försterhauses."""
    f = n.b['fenster']
    w,h,r,t,s = (f[k] for k in ('breite','hoehe','stock','tiefe','sprosse'))
    y = f['ruecksprung']+t
    if n.b.get('reihenbau') and front and not glas:
        # Am offenen Stock bleiben nur die Kloben. Die beiden Frontöffnungen
        # sind in der Vorlage vollständig leer.
        x = anschlag*(w/2-r)
        for z in (f['bank']+r*3,h-r*3):
            n.stab('eisen',(x,y,z-r/2),(x,y,z+r/2),s*.39,6)
        return
    if glas or anschlag>0:
        # Leinen am inneren Anschlag, beide Vorhänge bleiben hinter dem Glas.
        n.stab('eisen',(-w/2+r/2,y+s,h-r),(w/2-r/2,y+s,h-r),s/2,6)
        for k in (-1,1):
            n.box('eisen',(k*(w-r)/2,y+s/2,h-r),(s,s,s))
            if k>0 and (not glas or n.b.get('reihenbau') and front):
                continue
            def saum(j):
                return (k*(w/2-r-j*f['gardine']/10), y+s+s*.8*math.cos(j*2.35),
                        f['bank']+r+s*(1+.35*math.sin(j)))
            for j in range(10):
                a,c = saum(j),saum(j+1)
                n.flaeche('altleinen',[a,c,(c[0],y+s,h-r),(a[0],y+s,h-r)])
        if glas:
            return
    if front:
        # Gegenflügel am Falz wie am Försterhaus. Der offene Flügel bleibt
        # leer, die Gegenseite spiegelt den realen Außenraum in drei Feldern.
        breit = w/2-r
        hoch = h-f['bank']-2*r
        mitte = -anschlag*breit/2
        tiefe = f['ruecksprung']+t/2-f['glas']/2+s/2
        feld = (hoch-4*s)/3
        for k in (-1,1):
            n.box('brett',(mitte+k*(breit-s)/2,tiefe,(h+f['bank'])/2),(s,s,hoch))
        for i in range(4):
            unten = f['bank']+r+i*(feld+s)
            n.box('brett',(mitte,tiefe,unten+s/2),(breit-2*s,s,s))
            if i<3:
                n.box('glas',(mitte,tiefe,unten+s+feld/2),(breit-2*s,f['glas'],feld))
    x = anschlag*(w/2-r)
    for z in (f['bank']+r*3,h-r*3):
        n.stab('eisen',(x,y,z-r/2),(x,y,z+r/2),s*.39,6)
    # Der verbliebene Rahmen ist wie im Muster zweiflügelig angeschlagen.
    # Die Glasfüllung fehlt, der Flügel schwenkt in den Raum.
    winkel = math.radians(n.b['raum']['winkelGrad'])
    u = (-anschlag*math.cos(winkel),math.sin(winkel),0)
    v = (-math.sin(winkel),-anschlag*math.cos(winkel),0)
    n.lage = Lage((x,y+s/3,f['bank']+r),(u,v,Z))
    hoch,breit = h-f['bank']-2*r,w/2-r
    for px in (s/2,breit-s/2):
        n.box('brett',(px,0,hoch/2),(s,s,hoch))
    for pz in (s/2,hoch-s/2):
        n.box('brett',(breit/2,0,pz),(breit-2*s,s,s))
    n.lage = Lage()


def efeublatt(n: Netz, grund: tuple, laenge: float, winkel: float, breite: float | None = None) -> None:
    """Faltung und Lappen aus teile.efeu, nur an der Eingangswand."""
    x,y,z = grund
    c,s = math.cos(winkel),math.sin(winkel)
    quer = breite/(.86*laenge) if breite else 1
    def punkt(dx,dz,aus):
        dx *= quer
        return x+laenge*(dx*c+dz*s),y-laenge*aus,z+laenge*(dx*s-dz*c)
    def blatt(punkte,k):
        def uv(p):
            dx,dz = (p[0]-x)/laenge,(p[2]-z)/laenge
            if breite:
                return .5+(dx*c+dz*s)/quer,1-(dx*s-dz*c)
            return .5+dx*c+dz*s,1-(dx*s-dz*c)
        if k>0:
            punkte = [punkte[0],punkte[2],punkte[1]]
        n.flaeche('efeu',punkte,[uv(p) for p in punkte])
    spitze = punkt(0,.92,.44)
    for k in (-1,1):
        d = punkt(k*.43,.56,.52)
        if n.stufe:
            blatt([grund,d,spitze],k)
            continue
        b = punkt(k*.27,.33,.41)
        blatt([grund,punkt(k*.38,.1,.32),b],k)
        blatt([grund,b,spitze],k)
        blatt([b,d,spitze],k)


def wurzelhals(n: Netz, p, q, r):
    """Trostburg, untere Grenze 10 cm. Rückkante bleibt an der Wand."""
    x,_,z = p
    if z or q[0]!=x:
        raise ValueError('Kein senkrechter Stammfuß am Planum')
    def ring(radius,h):
        return [(x+radius*math.cos(i*math.tau/8),radius*(math.sin(i*math.tau/8)-1),h)
                for i in range(8)]
    unten,oben = ring(.10/2,0),ring(r,q[2])
    n.flaeche('rinde',unten[::-1])
    n.flaeche('rinde',oben)
    for i in range(8):
        n.flaeche('rinde',[unten[i-1],unten[i],oben[i],oben[i-1]])


def blattgruppe(n: Netz, p: tuple, q: tuple, art: str, blatt: float, breite: float | None = None) -> None:
    """Vorhandene Siebtelplätze und Dreierfächer, Lücken zwischen den Gruppen."""
    links,mitte,rechts = -.87,.08,1.04
    voll = (links,mitte,rechts)
    gegen = tuple(-w for w in voll)
    gruppen = {
        '-': (),
        's': ((5,(rechts if q[0]>p[0] else links,)),),
        'r': ((4,voll),),
        'b': ((1,gegen),(2,voll),(5,gegen)),
        'k': ((0,voll),(2,gegen),(4,voll),(5,gegen)),
    }
    for platz,winkel in gruppen[art]:
        t = (platz+.5)/7
        grund = tuple(a+(b-a)*t for a,b in zip(p,q))
        for w in winkel:
            efeublatt(n,grund,blatt,w,breite)


def efeu(n: Netz, am_rohr=False) -> None:
    v = n.b['efeu']
    r,blatt = v['trieb'],v['blatt']
    # Haftwurzeln reichen auch im Wellental durch die Kalkhaut.
    putz = n.b['putz']
    haft = putz['welle']+putz['oberputz']+putz['unterputz']
    knoten,haftstellen = set(),set()
    art = 'rohrM' if am_rohr else 'triebeM'
    gruppen = v.get('gruppen')
    tiefe = {(x,z):-d for x,z,d in gruppen['kreuzungenM']} if gruppen else {}
    aussen = {} if am_rohr else v.get('aussenlaub',{})
    polster = set(map(tuple,aussen.get('polsterM',[])))
    paare = aussen.get('wechselM',[])
    wechsel = {(x,z):(u,h) for x,z,u,h in paare}
    ziele = set(wechsel.values())
    if len(ziele)!=len(wechsel) or len(wechsel)!=len(paare):
        raise ValueError('Doppelter Blattwechsel')
    traufe = {}
    if gruppen and len(gruppen[art])!=len(v[art]):
        raise ValueError('Besatz je Trieb fehlt')
    for nr,tr in enumerate(v[art]):
        if gruppen and len(gruppen[art][nr])!=len(tr)-1:
            raise ValueError(f'Besatz je Abschnitt fehlt bei {art} {nr}')
        if nr and tuple(tr[0]) not in knoten:
            raise ValueError('Efeutrieb ohne Anschluss')
        for i,((x,z),(u,h)) in enumerate(zip(tr,tr[1:])):
            p,q = (x,tiefe.get((x,z),-r),z),(u,tiefe.get((u,h),-r),h)
            if (u,h) in ziele:
                traufe[u,h] = p,q
            radius = r*(1-.77*i/len(tr))*(.51 if nr else 1)
            if not nr and not i:
                wurzelhals(n,p,q,r)
            else:
                n.stab('rinde',p,q,radius,6 if gruppen and not nr and not n.stufe else 3)
            knoten.add((u,h))
            if (not nr or i%2 or i == len(tr)-2) and (u,h) not in haftstellen:
                n.stab('rinde',q,(u,haft,h),r*.32,3)
                haftstellen.add((u,h))
            if gruppen:
                besatz = gruppen[art][nr][i]
                if (u,h) in polster:
                    polster.remove((u,h))
                    blattgruppe(n,p,q,besatz,aussen['laengeM'],aussen['breiteM'])
                else:
                    blattgruppe(n,p,q,besatz,blatt)
                continue
            # Försterhaus: sieben wechselständige Blätter pro Triebabschnitt.
            # Dieselben Ansatzpunkte in beiden Stufen, mittel ohne Seitenlappen.
            for j in range(7):
                t = (j+.5)/7
                grund = (x+(u-x)*t,-r,z+(h-z)*t)
                if grund[2] > 2*blatt:
                    efeublatt(n,grund,blatt,1.04 if j%2 else -.87)

    if polster:
        raise ValueError('Blattpolster ohne tragenden Trieb')
    if not am_rohr and 'aussenlaub' in v:
        # Die Endpunkte zeichnen die Lappen der Silhouette nach. Alle
        # Blattbasen liegen auf dem Holz, auch am vorgelagerten Sockel.
        a = v['aussenlaub']
        anschluss = {(x,z):(x,tiefe.get((x,z),-r),z) for x,z in knoten}
        for x,z,u,h,d in a['zweigeM']:
            if (x,z) not in anschluss:
                raise ValueError('Außenlaub ohne Anschluss')
            if (u,h) in anschluss:
                raise ValueError('Mehrdeutiger Außenlaubknoten')
            # Fortsetzungen wachsen am räumlichen Ende des vorigen Holzes.
            p,q = anschluss[x,z],(u,-d,h)
            anschluss[u,h] = q
            n.stab('rinde',p,q,r*.17,3)
            # Drei Dreiergruppen wechseln aufs Traufholz. Die letzte bleibt
            # an der alten Spitze. Mittel behält jeweils jedes dritte Blatt.
            ziel = wechsel.pop((u,h),None)
            if ziel is None:
                aussenblaetter(n,a,p,q,0,12)
            else:
                if ziel not in traufe:
                    raise ValueError('Trauflaub ohne tragenden Trieb')
                aussenblaetter(n,a,*traufe[ziel],0,9)
                aussenblaetter(n,a,p,q,9,12)
        if wechsel:
            raise ValueError('Blattwechsel ohne Außenast')

    if not am_rohr and v.get('ecklaub34'):
        import ecklaub34
        ecklaub34.baue(n,efeublatt)
    if not am_rohr and v.get('ranklaub303'):
        import ranklaub303
        ranklaub303.baue(n,efeublatt)
    if not am_rohr and v.get('laubinseln307'):
        import laubinseln307
        laubinseln307.baue(n,efeublatt)
    if not am_rohr and v.get('blattkarte312'):
        import blattkarte312
        blattkarte312.baue(n,efeublatt)

    if am_rohr and not n.stufe:
        # Am Eingang hängen kurze Triebenden frei vor dem Putz. Ansatz
        # jeweils an einem vorhandenen Knoten, Spitze unter dem Ansatz.
        for x,z,dx in v['ueberhangM']:
            if (x,z) not in knoten:
                raise ValueError('Überhang ohne Anschluss')
            p = (x,-r,z)
            for j in range(1,4):
                q = (x+dx*j/3,-r-j*r,z-j*blatt)
                n.stab('rinde',p,q,r*.17,3)
                for w in (-.87,.08,1.04):
                    efeublatt(n,q,blatt,w)
                p = q


def aussenblaetter(n: Netz, a: dict, p: tuple, q: tuple, start: int, ende: int) -> None:
    """Ausladung gegen die Fallrichtung bis höchstens zur Waagerechten."""
    auslage = (q[0]-p[0])/math.dist(p,q)
    links,mitte,rechts = -.87,.08,1.04
    spielraum = math.pi/2-(rechts if auslage>0 else -links)
    folge = (rechts,mitte,links, rechts,links,mitte,
             links,mitte,rechts, links,rechts,mitte)
    schritt = 3 if n.stufe else 1
    for j in range(start+schritt,ende+1,schritt):
        t = j/ende
        grund = tuple(l+(m-l)*t for l,m in zip(p,q))
        winkel = folge[j-1]+spielraum*auslage*t
        efeublatt(n,grund,a['laengeM'],winkel,a['breiteM'])


def faecher(n: Netz) -> None:
    """Den dreiteiligen Überhang an den Knoten des Zuschnitts auffächern."""
    b,v = n.b,n.b['efeu']
    blatt,r = v['blatt'],v['trieb']
    f,t = b['fenster'],b['tuer']
    bank = f['breite']/2+f['stock']
    dach = t['breite']*1.5/2
    frei = [(t['x']-dach,t['x']+dach,0,t['hoehe']+3*f['stock']+f['bank'])]
    for stock,achsen in enumerate((b['achsen']['eingang'],b['achsen']['obenEingang'])):
        for x in achsen:
            if not stock and x==t['x']:
                continue
            z = stock*b['geschoss']+f['bruestung']
            frei.append((x-bank,x+bank,z,z+f['hoehe']))
    grenze = b['rinne']['wandabstand']-b['rinne']['rohr']
    gruppen = v.get('gruppen')
    ansaetze = {}
    abstand = {}
    if gruppen:
        for x,z,dx in gruppen['faecherM']:
            ansaetze.setdefault((x,z),[]).append(dx)
        abstand = {(x,z):d for x,z,d in gruppen['kreuzungenM']}
    benutzt = {(x,z) for x,z,_ in v['ueberhangM']}
    for tr in v['triebeM']+v['rohrM']:
        for (x,z),(u,h) in zip(tr,tr[1:]):
            if (u,h) in benutzt:
                continue
            benutzt.add((u,h))
            d = abstand.get((u,h),r)
            p0 = (u,-d,h)
            ausladung = 3*blatt-(d-r)
            for dx in ansaetze.pop((u,h),[]) if gruppen else [u-x]:
                p = p0
                # Pöggstall / Lebenberg, 10–30 cm. Die Länge des letzten
                # Abschnitts begrenzt die Ausladung. Am Rohr dahinter bleiben.
                tiefe = min(ausladung,math.hypot(u-x,h-z))
                if max(u,u+dx)+blatt>b['dachbruch']['fallrohrM']-b['rinne']['rohr']:
                    tiefe = min(tiefe,grenze-d-blatt)
                for j in range(1,4):
                    # Seitlich laut Zuschnitt oder letzter Kante, freie Spitze
                    # wie beim Überhang um drei Blattlängen gesenkt (Parabel).
                    anteil = j/3
                    q = (u+dx*anteil,p0[1]-tiefe*anteil,h-3*blatt*anteil**2)
                    l,re = q[0]-blatt,q[0]+blatt
                    unten,oben = q[2]-blatt,q[2]+blatt
                    if (l<=0 or re>=b['laenge'] or unten<=0 or
                            oben>=b['traufe']-b['rinne']['radius'] or any(
                            min(p[0],l)<r1 and max(p[0],re)>l1 and
                            unten<o and max(p[2],oben)>u1 for l1,r1,u1,o in frei)):
                        break
                    n.stab('rinde',p,q,r*.17,3)
                    for w in (-.87,.08,1.04):
                        efeublatt(n,q,blatt,w if dx>0 else -w)
                    p = q
    if ansaetze or abstand.keys()-benutzt:
        raise ValueError('Freier Fächer oder Kreuzung ohne Knoten')


def ausbruch(n: Netz, giebel=False) -> None:
    """Einsatz im ausgesparten Wandfeld. Zwei Abbruchkanten bis aufs Mauerwerk."""
    b = n.b
    fig = b['giebelbruch' if giebel else 'bruch']
    x0,x1,z0,z1 = fig['rahmenM']
    fein = b['putz']['oberputz']
    tief = fein+b['putz']['unterputz']
    def punkt(u,v,y):
        return x0+u*(x1-x0),y,z0+v*(z1-z0)
    ecken = [(0,0),(1,0),(1,1),(0,1)]
    from bruch import hoehe
    schritte = 16
    rand = []
    for i,(u,v) in enumerate(ecken):
        a,c = ecken[(i+1)%4]
        rand.extend(punkt(u+(a-u)*j/(4*schritte),v+(c-v)*j/(4*schritte),0) for j in range(4*schritte))
    # Alle Schichten laufen auf denselben Strahlen. So kann weder die
    # Außenkante noch die abgesenkte Ziegelfläche ein Dreieck umklappen.
    def schnitt(dx,dz):
        kontur = fig['kontur']
        treffer = []
        for (u,v),(a,c) in zip(kontur,kontur[1:]+kontur[:1]):
            du,dv = a-u,c-v
            det = dx*dv-dz*du
            if abs(det)<1e-10:
                continue
            t = ((u-.346)*dv-(v-.292)*du)/det
            h = ((u-.346)*dz-(v-.292)*dx)/det
            if 0<t<1 and -1e-9<=h<=1+1e-9:
                treffer.append(t)
        if not treffer:
            raise ValueError('Bruchkontur umschließt den Kern nicht')
        return min(treffer)

    strahlen = []
    for x,_,z in rand:
        dx,dz = (x-x0)/(x1-x0)-.346,(z-z0)/(z1-z0)-.292
        strahlen.append((dx,dz,schnitt(dx,dz)))

    def ring(faktor,y):
        punkte = []
        for dx,dz,t in strahlen:
            f = t*faktor
            if faktor<1 and not giebel:
                # Der Ziegel liegt unterhalb des größten Putzschadens.
                f *= 1-.76*max(0,dz)/math.hypot(dx,dz)
            x,_,z = punkt(.346+dx*f,.292+dz*f,y)
            # Echte Höhenunterschiede auf einige Zentimeter begrenzen.
            # Die Störung hängt nicht von der Länge des Strahls ab.
            meter = math.hypot(dx*(x1-x0),dz*(z1-z0))
            korn = ((hoehe(x,z)-.49)*.099+(hoehe(1.7*x,1.7*z)-.49)*.047)/(meter*f)
            f = min(.975,f*(1+max(-.086,min(.086,korn))))
            # Die Putzlippe ist ausgebrochen, keine rechtwinklige Fräskante.
            if (faktor==1 and y==fein) or y==tief:
                f += (.002+.005*hoehe(x,z))/meter
            punkte.append(punkt(.346+dx*f,.292+dz*f,y))
        return punkte
    def band(stoff, a, b):
        for j in range(len(a)):
            n.flaeche(stoff,[a[j-1],a[j],b[j],b[j-1]])
    band('putz',rand,ring(1,0))
    band('bruchkante',ring(1,0),ring(1,fein))
    band('unterputz',ring(1,fein),ring(.69,fein))
    band('bruchkante',ring(.69,fein),ring(.69,tief))
    innen = ring(.69,tief)
    for j in range(len(innen)):
        n.flaeche('ziegelkern',[innen[j-1],innen[j],punkt(.346,.292,tief)])
    n.flaeche('kalk',[punkt(u,v,b['mauer']) for u,v in reversed(ecken)])


def splitter(n: Netz, mass: float) -> None:
    # Dreieckiger Abschnitt der abgefallenen Putzhaut, flach auf dem Boden.
    h = n.b['putz']['oberputz']
    unten = [(0,0,0),(mass,0,0),(.29*mass,.58*mass,0)]
    oben = [(x,y,h) for x,y,_ in unten]
    n.flaeche('putz',oben)
    n.flaeche('unterputz',unten[::-1])
    for i in range(3):
        n.flaeche('bruchkante',[unten[i-1],unten[i],oben[i],oben[i-1]])


def reihentuer(n: Netz) -> None:
    """Türblatt, innen an der rechten Zarge angeschlagen, der Flur bleibt frei."""
    b = n.b
    t,f = b['tuer'], b['fenster']
    r,h,z = f['stock'],t['hoehe'],t['schwelle']
    breit = t['breite']-2*r
    d = b['holz']['schalung']
    x,y = breit/2,f['ruecksprung']+f['tiefe']
    e = b['laden']['eisen']
    # 90° zur geschlossenen Tür, damit die freie Breite mindestens
    # dem hinteren Durchgang des Flurs entspricht.
    n.lage = Lage((x-d/2,y,0),(Y,mal(X,-1),Z))
    zahl = t['bohlen']
    for i in range(zahl):
        n.box('brett',((i+.5)*breit/zahl,0,(h+z-r)/2),
              (breit/zahl-n.fugen,d,h-z-r),True,2)
    for hoch in (z+2*r,h-4*r):
        n.box('holz',(breit/2,-d,hoch),(breit,d,r))
        n.box('rost',(.16*breit,-1.5*d-e/2,hoch),(.32*breit,e,r))
        n.stab('eisen',(0,-d/2,hoch-r),(0,-d/2,hoch+r),2*e,6)
    griff = breit-r*2
    n.box('rost',(griff,-(d/2+e),h*.49),(2*r,2*e,5*r),True)
    n.stab('eisen',(griff,-d/2,h*.49),(griff,-r,h*.49),2*e)
    n.stab('eisen',(griff,-r,h*.49),(griff-r*2,-r,h*.49+r*.12),1.5*e,7)
    n.lage = Lage()


def reihenwand(n: Netz, b: dict, laenge: float, loecher: list, seite: str) -> None:
    from reihenbruch import suedwand
    if seite=='sued':
        suedwand(n,b,laenge,loecher,seite)
    else:
        # Die grobe Wand mit Laibungen ersetzt auch fern den massiven Block.
        stufe = n.stufe
        n.stufe = min(1,stufe)
        wand(n,b,laenge,loecher,seite)
        n.stufe = stufe


def fassade(a: Bau, seite: str, lage: Lage, laenge: float, achsen: list) -> int:
    b = a.b
    f,t = b['fenster'],b['tuer']
    vorne = seite == 'sued'
    neu = b.get('reihenbau')
    loecher, einbau = [], []
    for stock in range(2):
        for spalte,x in enumerate(b['achsen']['obenEingang'] if vorne and stock else achsen):
            tuer = vorne and not stock and x == t['x']
            teil = t if tuer else f
            z = 0 if tuer else stock*b['geschoss']+f['bruestung']
            r = teil['breite']/2
            loecher.append((x-r,x+r,z,z+teil['hoehe']))
            einbau.append((x,z,tuer,spalte in b['verglasung'][seite][stock]))
    if vorne and a.stufe == 0 and not neu:
        loecher.append(tuple(b['bruch']['rahmenM']))
    if seite=='ost' and a.stufe==0 and not neu:
        loecher.append(tuple(b['giebelbruch']['rahmenM']))
    for i,(x,y,u,v) in enumerate(loecher):
        if any(x<d and y>c and u<h and v>g for c,d,g,h in loecher[:i]):
            raise ValueError('Überlappende Wandfelder')
    wandblatt = dict(b,geschoss=b['traufe']-b['dach']['schalung'])
    nr = a.setze('Mauer',lage.ort,None,reihenwand if neu else wand,wandblatt,laenge,loecher,seite,achsen=lage.achsen)
    for x,z,tuer,verglast in einbau:
        if tuer:
            oeffnung(a,lage,x,z,nr,tuer=True)
            if neu:
                # teile.haustuer rechnet ab der Stockmitte, Fenster ab der
                # Vorderkante. Gleiche äußere Laibung und hinterer Drehpunkt.
                stock = a.teile[-1].netz
                for stoff,ring,_ in stock.flaechen:
                    if stoff=='holz':
                        ring[:] = [(u,v+f['tiefe']/2,h) for u,v,h in ring]
                # Der vorgelagerte Trittstein reicht nur eine halbe Tritttiefe
                # ins Haus. Unter dem inneren Anschlag schließt die Schwelle
                # bündig an die Dielen an der inneren Mauerflucht an.
                y = t['tritt']/2
                h = t['schwelle']
                stock.box('nagelfluh',(0,(b['mauer']+y)/2,h/2),(t['breite'],b['mauer']-y,h))
                a.setze('Türblatt',lage.punkt((x,0,z)),len(a.teile)-1,reihentuer,
                        achsen=lage.achsen,fuellung=len(a.oeffnungen)-1)
        else:
            ort = lage.punkt((x,0,z))
            fenster_id = a.setze('Fenster',ort,nr,fenster,verglast,achsen=lage.achsen,fuellung=len(a.oeffnungen))
            if vorne and (neu or a.stufe==0) or a.stufe==0 and seite=='ost' and (verglast or x==achsen[-1]):
                a.setze('Fensterrest',ort,fenster_id,reste,verglast,1 if z>f['bruestung'] else -1,vorne,
                        achsen=lage.achsen,fuellung=len(a.oeffnungen))
            a.oeffnungen.append((Lage(ort,lage.achsen),f['breite'],f['hoehe'],b['mauer']))
    if vorne and neu and a.stufe==0:
        from reihenbruch import brocken
        a.setze('Putzstück',lage.ort,None,brocken)
    if vorne and a.stufe == 0 and not neu:
        a.setze('Putzbruch',lage.ort,nr,ausbruch)
        for x,y,mass in b['bruch']['abplatzungenM']:
            a.setze('Putzstück',lage.punkt((x,-y,0)),None,splitter,mass)
    if seite=='ost' and a.stufe==0 and not neu:
        a.setze('Giebelbruch',lage.ort,nr,ausbruch,True,achsen=lage.achsen)
    return nr


def rinnenlaub(n: Netz, g: dict, laenge: float, rohr: float) -> None:
    """Buchenblatt aus tools/streukarten.py, auf dem gefalteten Rinnenboden.
    Der Wasserlauf aus bemoosten Traufpfannen markiert die Ablagerungsorte.
    """
    refs = json.loads((HIER.parents[1]/'content/massstab.json').read_text(encoding='utf8'))
    mass = next(r['ziel'] for r in refs['referenzen'] if r['id']=='buchenblatt')
    traufe = n.b['dachbruch']['reihen'][0]
    neigung = math.tan(math.pi/12)  # Unterste Facette aus teile.rinne.
    for i,zeichen in enumerate(traufe):
        x = (i+.5)*laenge/len(traufe)
        if zeichen!='m' or abs(x-rohr)<g['rohr']+mass/2:
            continue
        def grund(u):
            return (abs(u-rohr)-(laenge-rohr))*g['gefaelle']-g['radius']
        rand = []
        for j in range(16):
            w = j*math.tau/16
            r = (.5+.02*math.sin(9*w))*mass
            u = x+r*math.cos(w)*(1.12 if math.cos(w)>0 else 1)
            v = .68*r*math.sin(w)
            rand.append((u,v,grund(u)+abs(v)*neigung+.72*v*v/mass))
        for j,v in enumerate(rand):
            # Braunton der Hornrolle im Hausatlas.
            n.flaeche('horn',[(x,0,grund(x)),rand[j-1],v])


def entwaesserung(n: Netz, laenge: float, ausladung: float, hoehe: float) -> None:
    """Rinne vom Försterhaus. Der Anschluss liegt hier vor einer geraden Putzwand."""
    b = n.b
    x = b['dachbruch']['fallrohrM']
    g = dict(b['rinne'],x=x-b['ueberstand'])
    if not g['rohr'] < x < laenge-g['rohr']:
        raise ValueError('Fallrohr außerhalb der Traufe')
    # Kein Balkenkopf der Laube. Runde 2 setzt das Rinneisen auf das Blech.
    blatt = dict(b,rinne=g,laube={'balken':0},spiel={'runde':2})
    laub = b.get('reihenbau') and n.lage.achsen[0][0]>0
    rinne = Netz(blatt,0 if laub else n.stufe,'heil','Rinne')
    teile.rinne(rinne,laenge,ausladung,hoehe,False)
    for stoff,ring,uv in rinne.flaechen:
        n.flaeche(stoff,ring,uv)
    if laub:
        rinnenlaub(n,g,laenge,x)


def vordach(n: Netz) -> None:
    """Deckung und bei offener Tür auch die Tragkonstruktion."""
    t,r = n.b['tuer'],n.b['fenster']['stock']
    breite,laenge = t['breite']*1.5,t['vordach']
    dx,dy,_ = n.b['dach']['ziegel']
    nx,ny = round(breite/dx),round(laenge/dy)
    dx,dy = breite/nx,laenge/ny
    lage = Lage((0,0,t['hoehe']+3*r),(X,(0,.96,.28),(0,-.28,.96)))
    if n.b.get('reihenbau'):
        # Die offene Variante von teile.haustuer endet schon am Stock.
        # Die Tragbohlen und beide Konsolen bleiben auch bei offener Tür.
        for s in (-1,1):
            x = s*(t['breite']/2+r)
            n.stab('holz',(x,r,t['hoehe']-6*r),lage.punkt((x,-.82*laenge,-r)),r*.6,5)
        n.lage = lage
        for u in (-laenge*.82,-r/2):
            n.box('holz',(0,u,-r*.8),(t['breite']*1.48,r,r),True)
        for i in range(9):
            n.box('brett',((i-4)*breite/9,-laenge/2,0),(breite/9-n.fugen,laenge,r*.6),True)
    for j in range(ny):
        for i in range(nx):
            ort = lage.punkt((i*dx-breite/2,j*dy-laenge,r*.3))
            n.lage = Lage(ort,lage.achsen)
            teile.falzziegel(n,dx,dy)
            # Am rechten Haus konzentriert sich der Bewuchs links am Vordach.
            if i < nx//2:
                teile.moospolster(n,dx,dy,i)
    n.lage = lage
    n.box('holz',(0,-laenge+r/2,-r*.8),(breite,r,r),True)
    n.lage = Lage()


def bruchpfanne(n: Netz, dx: float, dy: float, h: float, links: bool) -> None:
    """Abgeplatzte Ecken von roof_tiles_14 (Rob Tuytel, CC0), auf den
    bisherigen Bruch im Dachfeld vergrößert. Pixel ab (480,256) im
    1280er Scan dorf-1684-roof_tiles_14-Diffuse, Ausschnitt dreifach.
    """
    kante = ([(458,815),(466,807),(473,790),(493,771),(502,766),(507,754)] if links else
             [(230,246),(237,241),(246,226),(251,223),(277,222)])
    x0,y0 = kante[0]
    x1,y1 = kante[-1]
    rand = [((.38+.46*(x-x0)/(x1-x0))*dx,dy*((y0-y)/(y0-y1))) for x,y in kante]
    if not links:
        rand = [(dx-x,y) for x,y in rand]
    def seite(punkte):
        n.flaeche('ziegel',punkte if links else punkte[::-1])
    # Wie bei falzziegel läuft der Kopf auf der Schalung auf Null aus.
    # Die offene Unterseite liegt vollständig auf der Bohle.
    a = 0 if links else dx
    seite([(a,0,0),(rand[0][0],0,0),(rand[0][0],0,h),(a,0,h)])
    for (x,y),(u,v) in zip(rand,rand[1:]):
        z,w = h*(1-y/dy),h*(1-v/dy)
        seite([(a,y,z),(x,y,z),(u,v,w),(a,v,w)])
        seite([(x,y,0),(u,v,0)]+([(u,v,w)] if w else [])+[(x,y,z)])


def bruchbohle(n: Netz, anfang: float, ende: float, y: float, breite: float,
               profil: tuple) -> None:
    """Profil quer zur Faser, in beiden Achsen gleich auf Brettbreite skaliert.
    Die kürzeste Faser reicht noch bis zur letzten gedeckten Pfannenkante.
    """
    t = n.b['dach']['schalung']
    richtung = 1 if ende>anfang else -1
    mass = breite/(profil[-1][0]-profil[0][0])
    kurz = min(x for _,x in profil)
    laenge = abs(ende-anfang)+mass*(max(x for _,x in profil)-kurz)
    nummer = len(n.flaechen)
    def flaeche(stoff,ring):
        if richtung<0:
            ring = ring[::-1]
        if stoff=='hirn':
            n.flaeche(stoff,ring,[(v-y,z+t) for _,v,z in ring])
        else:
            # Ein durchgehender Zuschnitt aus haus6/holz (wood_planks_grey)
            # über alle Streifen. V in Metern entlang der Faser.
            quer = len({v for _,v,_ in ring})>1
            n.brettteile[len(n.flaechen)] = (nummer,breite if quer else t,laenge)
            n.flaeche(stoff,ring,[(v-y if quer else z+t,abs(x-anfang)) for x,v,z in ring])

    ringe = []
    for u,x in profil:
        v = y+mass*(u-profil[0][0])
        spitze = ende+richtung*mass*(x-kurz)
        ringe.append([(anfang,v,0),(spitze,v,0),(spitze,v,-t),(anfang,v,-t)])
    flaeche('brett',ringe[0][::-1])
    flaeche('brett',ringe[-1])
    for a,b in zip(ringe,ringe[1:]):
        for i in range(4):
            flaeche('hirn' if i in (0,2) else 'brett',[a[i-1],a[i],b[i],b[i-1]])


def dachausbruch(n: Netz, reihe: str, j: int, dx: float, dy: float) -> None:
    """Siedlung-1 rechts. Pro Öffnung bleibt eine schmale Latte durchgehend
    auf allen Sparren. Zwei getrennte Bohlen stoßen je Seite an den Bruch.
    """
    # Silhouetten der CC0-Scans unter public/props, Abtastung in mm.
    # totholz_bruchstamm.glb (J. van Heerden und R. Cilliers), Y gegen
    # -min X bzw. max X und Z gegen max X. Keine Stammtextur auf dem Brett.
    kurz = ((-40,1811),(-10,1863),(50,1839),(120,2001),(300,2068))
    flach = ((-40,2002),(-10,2057),(210,2003),(310,1845),(460,1747))
    schulter = ((-40,1450),(-10,1739),(0,2018),(140,2059),(310,1781))
    # totholz_moderstamm.glb (Rob Tuytel), Z gegen -min X bzw. max X.
    spalt = ((-130,1222),(-100,1125),(-60,1383),(-40,1338),(-30,1465),
             (20,1570),(80,1276))
    keil = ((-60,1255),(-50,1535),(0,1570),(70,1532),(120,1496))
    l = n.b['laenge']
    d = n.b['dach']
    links,rechts = reihe.index('x'),reihe.rindex('x')+1
    latte = d['ortgang'] if j in (4,10) else 0
    if latte:
        t = d['schalung']
        n.box('holz',(l/2,(j+.5)*dy,-t/2),(l,latte,t),achse=0)
    # Nur die breiten Fehlstellen nehmen zwei lange Splitter auf. Bei einer
    # einzelnen fehlenden Pfanne dürfen sich die Enden nicht berühren.
    if rechts-links==1:
        paare = ((kurz,flach),(flach,kurz))
    elif rechts-links==2:
        paare = ((keil,kurz),(flach,schulter))
    elif j in (3,5,9,11):
        paare = ((spalt,flach),(kurz,schulter))
    else:
        paare = ((schulter,keil),(spalt,kurz))
    breite = (dy-latte)/2
    for i,(a,b) in enumerate(paare):
        y = j*dy+i*(breite+latte)
        bruchbohle(n,0,links*dx,y,breite,a)
        bruchbohle(n,l,rechts*dx,y,breite,b)


def dachfeld(n: Netz, lage: Lage, lauf: float, laenge: float, vorne: bool) -> None:
    """Im Pfannenraster sowohl Schalung als auch Deckung ausschneiden."""
    b,d = n.b,n.b['dach']
    l = b['laenge']
    breite,hoehe,h = d['ziegel']
    nx,ny = round(l/breite),round(laenge/hoehe)
    dx,dy = l/nx,laenge/ny
    reihen = b['dachbruch']['reihen'] if vorne else ['.'*nx]*ny
    if len(reihen) != ny or any(len(z)!=nx or not set(z)<=set('.mhx') for z in reihen):
        raise ValueError('Dachbruch passt nicht zum Pfannenraster')
    s,t,o = d['sparren'],d['schalung'],d['ortgang']
    n.lage = lage
    anzahl = math.ceil(l/d['abstand'])
    for j in range(anzahl+1):
        # Die beiden Dachhälften teilen die Sparrenachsen bis unter den First.
        x = o+s/2+j*(l-s-2*o)/anzahl
        n.lage = Lage(lage.punkt((x,0,-t-s/2)),(lage.achsen[1],mal(lage.achsen[0],-1),Z))
        teile.sparren(n,lauf)
    # Der freie Ortgang schließt bündig am Ostgiebel. Die Brandwand bleibt frei.
    x = l-o/2 if vorne else o/2
    n.lage = Lage(lage.punkt((x,0,-(t+s)/2)),(lage.achsen[1],mal(lage.achsen[0],-1),Z))
    teile.ortgang(n,lauf)
    n.lage = lage
    n.box('brett',(l/2,o/2,-t-s/2),(l-2*o,o,s),True)
    if lauf > laenge:
        n.box('holz',(l/2,(lauf+laenge)/2,-t/2),(l,lauf-laenge,t))

    for j,reihe in enumerate(reihen):
        n.lage = lage
        if not n.stufe and 'x' in reihe:
            dachausbruch(n,reihe,j,dx,dy)
            # Die wegfallenden Boxen zogen je zwei UV-Werte. Die folgenden
            # intakten Falzziegel und Moospolster behalten ihre bisherige Saat.
            for _ in range(2*(2+int(j%2==0)-int(j in (4,10)))):
                n.rng.random()
        else:
            # Durchgehende Bohlen bis zum Ausbruch, quer über den Sparren.
            links = 0
            for i,zeichen in enumerate(reihe+'x'):
                if zeichen!='x':
                    continue
                if i>links:
                    n.box('brett',((links+i)*dx/2,(j+.5)*dy,-t/2),((i-links)*dx,dy,t),achse=0)
                links = i+1
            if 'x' in reihe and j%2==0:
                # Einzelne Latten bleiben zwischen den abgebrochenen Brettenden.
                links,rechts = reihe.index('x'),reihe.rindex('x')+1
                n.box('holz',((links+rechts)*dx/2,(j+.5)*dy,-t/2),((rechts-links)*dx,o,t),True)
        if n.stufe and not (b.get('reihenbau') and vorne and j==0):
            # Eine gemeinsame Tropfnase je ununterbrochener Deckreihe.
            links = 0
            for i,zeichen in enumerate(reihe+'x'):
                if zeichen in 'xh':
                    if i>links:
                        n.lage = Lage(lage.punkt((links*dx,j*dy,0)),lage.achsen)
                        teile.falzziegel(n,(i-links)*dx,dy,innen=True)
                    links = i+1
            if b.get('reihenbau') and vorne:
                for i,zeichen in enumerate(reihe):
                    if zeichen=='m':
                        n.lage = Lage(lage.punkt((i*dx,j*dy,0)),lage.achsen)
                        teile.moospolster(n,dx,dy,i)
            continue
        for i,zeichen in enumerate(reihe):
            n.lage = Lage(lage.punkt((i*dx,j*dy,0)),lage.achsen)
            if zeichen in 'xh':
                if zeichen=='h' and (j not in (0,3,7,9,13) or b.get('reihenbau') and j==0):
                    bruchpfanne(n,dx,dy,h,reihe[i-1]!='x')
                continue
            teile.falzziegel(n,dx,dy)
            if zeichen=='m':
                teile.moospolster(n,dx,dy,i)
            # Ohne Nachbar ist der seitliche Querschnitt sichtbar.
            if not i or reihe[i-1] in 'xh':
                n.flaeche('ziegel',[(0,0,0),(0,0,h),(0,dy,0)])
            if i==nx-1 or reihe[i+1] in 'xh':
                n.flaeche('ziegel',[(dx,0,0),(dx,dy,0),(dx,0,h)])
    n.lage = Lage()


def dach(n: Netz) -> None:
    """Die Scherung verschiebt nur den Zuschnitt längs der Giebel.
    Höhen und x-Grenzen der Dachhaut bleiben in allen drei Stufen gleich.
    """
    b = n.b
    l,w,k = b['laenge'],b['breite']/2,b['schraege']
    d,t,f = b['dach'],b['traufe'],b['first']
    lauf = w+b['ueberstand']/2
    r = d['first'] if n.stufe<2 or b.get('reihenbau') else 0
    fusspunkt = f-r-d['falz']/2 if r else f
    steigung = (fusspunkt-t)/(lauf-r)
    spitze = t+lauf*steigung
    schalung = d['schalung']

    def achse(x):
        return k*(x-l/2)

    def kopf(x,y):
        return x,y,spitze-abs(y-achse(x))*steigung-schalung

    # Außenhaut der beiden Giebel und der schmalen Zwickel über den Traufwänden.
    for x in (0,l-d['ortgang'] if r else l):
        for y in (-w,w):
            ecke = kopf(x,y)
            first = kopf(x,achse(x))
            fuss = (x,y,t-schalung)
            mitte = (x,achse(x),t-schalung)
            ring = [fuss,mitte,first]
            if ecke[2]-fuss[2] > 1e-8:
                ring.append(ecke)
            n.flaeche('putz',ring if (x>0)==(y<0) else ring[::-1])
    for s in (-1,1):
        a,bx = (0,l) if s<0 else (l,0)
        y = s*w
        rand = [(a,y,t-schalung),(bx,y,t-schalung)]
        for x in (bx,a):
            if kopf(x,y)[2] > t-schalung+1e-8:
                rand.append(kopf(x,y))
        n.flaeche('putz',rand)
        # Lokale Richtung entlang der Traufe, dann bergauf.
        u = (1 if s < 0 else -1)
        def ort(x,v,z):
            xx = a+u*x
            return xx,achse(xx)+s*(lauf-v),z
        if n.stufe==2 and not b.get('reihenbau'):
            oben = [ort(0,0,t),ort(l,0,t),ort(l,lauf,spitze),ort(0,lauf,spitze)]
            unten = [(x,y,z-schalung) for x,y,z in oben]
            n.flaeche('holz',unten[::-1])
            for j in (0,1,2):
                n.flaeche('brett',[unten[j-1],unten[j],oben[j],oben[j-1]])
            n.flaeche('ziegel',oben)
            continue
        laenge = math.hypot(lauf-r,fusspunkt-t)
        quer = (u,k*u,0)
        bergauf = (0,-s*(lauf-r)/laenge,(fusspunkt-t)/laenge)
        lage = Lage(ort(0,0,t),(quer,bergauf,Z))
        dachfeld(n,lage,lauf/abs(bergauf[1]),laenge,s<0)
        radius = b['rinne']['radius']
        n.lage = Lage(ort(0,-radius,t),(quer,mal(Y,-s),Z))
        ausladung = lauf-w+radius-k*(b['dachbruch']['fallrohrM']-l/2)
        entwaesserung(n,l,ausladung,t)
        n.lage = Lage()
    if r:
        zahl = round(l/d['ziegel'][1])
        for i in range(zahl):
            x = l*i/zahl
            n.lage = Lage((x,achse(x),fusspunkt),((1,k,0),Y,Z))
            teile.firstziegel(n,l/zahl,i==0,i==zahl-1)
        n.lage = Lage()


def baue(b: dict, stufe: int) -> Bau:
    a = Bau(b,stufe)
    l,w,m = b['laenge'],b['breite']/2,b['mauer']
    achsen = b['achsen']
    mauern = (
        fassade(a,'sued',Lage((0,-w,0)),l,achsen['eingang']),
        fassade(a,'ost',Lage((l,-w+m,0),(Y,mal(X,-1),Z)),2*(w-m),[x-m for x in achsen['giebel']]),
        fassade(a,'nord',Lage((l,w,0),(mal(X,-1),mal(Y,-1),Z)),l,achsen['rueckseite']),
        fassade(a,'west',Lage((0,w-m,0),(mal(Y,-1),X,Z)),2*(w-m),[]))
    a.setze('Satteldach',(0,0,0),mauern,dach)
    if stufe==0 or b.get('reihenbau'):
        tuer = next(i for i,teil in enumerate(a.teile) if teil.art=='Haustuer')
        traeger = mauern[0] if b.get('reihenbau') else tuer
        a.setze('Vordach',(b['tuer']['x'],-w,0),traeger,vordach)
    if stufe < 2 or b.get('reihenbau'):
        boeden = a.setze('Geschossdecken',(0,0,0),mauern,geschossdecken)
        a.setze('Raumgruppe',(0,0,0),boeden,innenwaende)
        if b.get('reihenbau'):
            from wandefeu import efeu as wandlaub
            a.setze('Efeu',(0,-w,0),mauern[0],wandlaub)
            a.setze('Rohrefeu',(0,-w,0),mauern[0],wandlaub,True)
            return a
        wurzel = a.setze('Efeu',(0,-w,0),mauern[0],efeu)
        rohr = a.setze('Rohrefeu',(0,-w,0),mauern[0],efeu,True)
        if stufe==0:
            a.setze('Seitentriebe',(0,-w,0),(wurzel,rohr),faecher)
    return a


def pruefe(a: Bau) -> dict:
    b = a.b
    for teil in a.teile:
        for _,ring,_ in teil.netz.flaechen:
            for punkt in ring:
                x,y,z = teil.lage.punkt(punkt)
                if not (-1e-8 <= x and (teil.art == 'Fenster' or x <= b['laenge']+1e-8) and -1e-8 <= z <= b['first']+1e-8):
                    raise ValueError(f'{teil.art} außerhalb des Reihenendes bei {x,y,z}')
    return statistik(a)


def siedlungsstoffe(material, b):
    """Kalk, verwitterte Unterlage und Ziegel aus den drei lokalen Aufnahmen."""
    import stoffe
    from stoffe import Graph
    karten = {}
    g = Graph('Innenkalk',karten)
    uv = g.skala(g.uv,(1/1.8,)*3)
    kalk = g.bild('dorf11/worn_plaster_wall-diff',uv)
    relief = g.bild('dorf11/worn_plaster_wall-nor',uv,True)
    normal = g.neu('NormalMap',Color=relief)
    g.fertig(kalk,.93,normal.outputs[0])
    material['innenkalk'] = g.material
    g = Graph('Altleinen',karten)
    # Matte, lichtdurchlässige Restgardine aus gealtertem Flachs.
    farbe = (.19,.132,.093)
    stoff = g.neu('BsdfDiffuse',Color=farbe)
    licht = g.neu('BsdfTranslucent',Color=farbe)
    gewebe = g.neu('MixShader',.36,stoff.outputs[0],licht.outputs[0])
    g.neu('OutputMaterial',Surface=gewebe.outputs[0])
    material['altleinen'] = g.material
    # Der Dachscan liegt über der gesamten Fläche. Die dachparallelen
    # Koordinaten halten Flechten über mehrere einzelne Pfannen zusammen.
    g = Graph('Dachton',karten)
    r = g.rechne
    u = r('SUBTRACT',g.y,r('MULTIPLY',g.x,b['schraege']))
    ort = g.neu('CombineXYZ',g.x,u,0).outputs[0]
    uv = g.skala(ort,(.245,.23,1))
    scan = g.bild('dorf-1684-roof_tiles_14-Diffuse',uv)
    ton = g.mische(1,scan,(.355,.33,.31),'MULTIPLY')
    gruen = g.bild('waldboden-farbe',g.skala(ort,(.52,.47,1)))
    rot,gr,blau = g.neu('SeparateXYZ',gruen).outputs
    anteil = g.rampe(r('SUBTRACT',gr,blau),.012,.071,0,.74)
    farbe = g.mische(anteil,ton,g.mische(1,gruen,(.27,.238,.126),'MULTIPLY'))
    n = g.neu('Bump',Height=anteil,Strength=.57,Distance=.006)
    g.fertig(farbe,.88,n.outputs[0])
    material['ziegel'] = g.material
    # Braune, längs gemaserte Bohlen. Spuren von Nässe vor allem an
    # den offenen Stirnenden über der Schwelle und an der Traufe.
    for name in ('holz','brett'):
        g = Graph(name,karten)
        o = dict(b['oberflaechen'],braun=[1.28,1.03,.82],grau=[1.54,1.37,1.15])
        o['saettigung'] = dict(o['saettigung'],braun=.78)
        stoffe.holz(g,name,dict(b,oberflaechen=o))
        bsdf = next(k for k in g.baum.nodes if k.type=='BSDF_PRINCIPLED')
        grund = bsdf.inputs['Base Color']
        sockel = g.rampe(g.z,.04,.64,1,0)
        farbe = g.mische(sockel,grund.links[0].from_socket,(.38,.42,.29),'MULTIPLY')
        g.baum.links.new(farbe,grund)
        material[name] = g.material
    g = Graph('Efeublatt',karten)
    blatt = g.bild('hof-efeu-farbe',g.uv)
    # Lichtdurchlass wie an den Blattkarten des Försterhauses.
    farbe = g.mische(1,blatt,(1.2,1.54,1.15),'MULTIPLY')
    haut = g.neu('BsdfPrincipled',**{'Base Color':farbe,'Roughness':.59})
    durch = g.neu('BsdfTranslucent',Color=farbe)
    g.neu('OutputMaterial',Surface=g.neu('MixShader',.23,haut.outputs[0],durch.outputs[0]).outputs[0])
    material['efeu'] = g.material
    for name in ('putz','unterputz','bruchkante','ziegelkern'):
        g = Graph(name,karten)
        r = g.rechne
        def kachel(scan,m):
            uv = g.skala(g.uv,(1/m,)*3)
            # Die senkrechte Anschlussfuge wie in putzbruch.ts aussparen.
            if scan=='worn_plaster_wall':
                u,v,_ = g.neu('SeparateXYZ',uv).outputs
                u = r('PINGPONG',u,.61)
                uv = g.neu('CombineXYZ',u,v,0).outputs[0]
            return [g.bild('dorf11/'+scan+'-'+ende,uv,ende!='diff') for ende in ('diff','nor')]
        if name=='ziegelkern':
            farbe,normal = kachel('red_brick_plaster_patch_02',1.64)
            farbe = g.mische(1,farbe,(.71,.48,.41),'MULTIPLY')
        else:
            kalk,n1 = kachel('worn_plaster_wall',1.80)
            narben,n2 = kachel('damaged_plaster',1.85)
            # Großflächiger Feuchtesaum an Traufe, Rohr und Erdanschluss.
            sockel = g.rampe(g.z,0,1.65,1,0)
            kante = r('SUBTRACT',b['breite']/2,r('ABSOLUTE',g.y))
            traufe = r('MULTIPLY',g.rampe(g.z,b['traufe']-1.1,b['traufe'],0,1),
                       g.rampe(kante,.01,1.,1,.16))
            streifen = r('ABSOLUTE',r('SUBTRACT',g.x,b['dachbruch']['fallrohrM']))
            rohr = r('MULTIPLY',g.rampe(streifen,.1,.76,1,0),g.rampe(kante,.02,.28,1,0))
            nass = r('MAXIMUM',r('MAXIMUM',sockel,traufe),rohr)
            # Höhe und Rauheit aus derselben Abtastung wie der Putz.
            profil = g.bild('dorf11/damaged_plaster-hvr',g.skala(g.uv,(1/1.85,)*3),True)
            tiefe = g.neu('SeparateXYZ',profil).outputs[0]
            anteil = g.rampe(r('SUBTRACT',tiefe,r('MULTIPLY',nass,.29)),.29,.75,.93,.12)
            farbe = g.mische(anteil,kalk,narben)
            normal = g.mische(anteil,n1,n2)
            ton = {'putz':(.63,.53,.398),'unterputz':(.54,.467,.36),'bruchkante':(.18,.13,.084)}[name]
            farbe = g.mische(1,farbe,ton,'MULTIPLY')
            saum = g.bild('dorf11/damaged_plaster-hvr',g.skala(g.uv,(1.13,.32,1)),True)
            ablauf = g.neu('SeparateXYZ',saum).outputs[0]
            belag = g.rampe(r('ADD',ablauf,r('MULTIPLY',nass,.56)),.52,1.05)
            farbe = g.mische(belag,farbe,(.31,.33,.18),'MULTIPLY')
        relief = g.neu('NormalMap',Strength=1.,Color=normal)
        if name=='unterputz':
            # Der obere Rand ist noch verkalkt, die tiefer liegende
            # Lage darunter hat den kühlen Mörtelton der Vorlage.
            schwelle = r('ADD',g.z,r('MULTIPLY',g.x,-.73))
            grenze = r('ADD',schwelle,r('MULTIPLY',tiefe,.52))
            rest = g.rampe(grenze,1.30,1.385)
            farbe = g.mische(1,farbe,g.mische(rest,(.52,.59,.73),(1.42,1.52,1.69)),'MULTIPLY')
            # Ockerfarbene Restlage neben der Regenrinne wie an der
            # rechten Abbruchkante der Siedlungsvorlage.
            haut = r('SUBTRACT',g.x,r('MULTIPLY',g.z,.22))
            ocker = g.rampe(r('ADD',haut,r('MULTIPLY',tiefe,.28)),4.36,4.49)
            deckung = r('MULTIPLY',ocker,g.rampe(kante,.06,.24,1,0))
            farbe = g.mische(deckung,farbe,(1.28,.97,.45),'MULTIPLY')
            lippe = g.neu('Bump',Height=r('ADD',rest,deckung),Strength=.8,Distance=.009,Normal=relief.outputs[0])
            relief = lippe
        if name=='ziegelkern':
            hoehen = g.bild('dorf11/red_brick_plaster_patch_02-hvr',g.skala(g.uv,(1/1.64,)*3),True)
            fugen = g.neu('SeparateXYZ',hoehen).outputs[0]
            relief = g.neu('Bump',Height=fugen,Distance=.015,Strength=.85,Normal=relief.outputs[0])
            farbe = g.mische(g.rampe(fugen,.04,.47,.65,0),farbe,(.21,.17,.13))
        if name=='putz':
            relief = g.neu('Bump',Height=tiefe,Strength=.74,Distance=.009,Normal=relief.outputs[0])
        if name in ('putz','unterputz','ziegelkern'):
            # Streiflicht an der offenen Kante und Schmutz im tieferen Saum.
            # Die Distanz folgt dem tatsächlichen Schnitt auf jedem Dreieck.
            rand = g.neu('Attribute')
            rand.attribute_name = 'Abbruch'
            abstand = rand.outputs['Fac']
            if name=='putz':
                anteil = r('MULTIPLY',r('LESS_THAN',abstand,0),g.rampe(abstand,-.039,-.001,0,.59))
                farbe = g.mische(anteil,farbe,(.32,.22,.11),'MULTIPLY')
            else:
                ab = r('ABSOLUTE',abstand)
                anteil = g.rampe(ab,.003,.037,.77,0.)
                farbe = g.mische(anteil,farbe,(.16,.124,.081),'MULTIPLY')
        g.fertig(farbe,.88,relief.outputs[0])
        material[name] = g.material


def kantenabstand(mesh,netz):
    # Querabstand in Metern am Übergang von Ober- zu Unterputz. Bei den
    # Ziegeln läuft das Maß vom Rand zur Mitte der geöffneten Fläche.
    werte = []
    for stoff,r,_ in netz.flaechen:
        if stoff=='putz':
            werte.extend((-math.dist(r[0],r[3]),-math.dist(r[1],r[2]),-.0001,-.0001))
        elif stoff=='unterputz':
            werte.extend((0.,0.,math.dist(r[1],r[2]),math.dist(r[0],r[3])))
        elif stoff=='ziegelkern':
            werte.extend((0.,0.,math.dist(r[0],r[2])))
        else:
            werte.extend([1.]*len(r))
    mesh.attributes.new('Abbruch','FLOAT','CORNER').data.foreach_set('value',werte)


def siedlungslicht(bpy,szene,licht):
    """Himmelsaufnahme alps_field. Direkte Sonne nur einmal berücksichtigen."""
    from mathutils import Vector
    szene.view_settings.look = 'AgX - Base Contrast'
    # Zwei Glasflächen vor und zwei hinter dem Raum plus diffuse Streuung.
    szene.cycles.diffuse_bounces = 4
    szene.cycles.max_bounces = szene.cycles.transmission_bounces + szene.cycles.diffuse_bounces
    welt = bpy.data.worlds.new('Alpenlicht')
    szene.world = welt
    if welt.node_tree is None:
        welt.use_nodes = True
    nt = welt.node_tree
    nt.nodes.clear()
    def neu(art):
        return nt.nodes.new('ShaderNode'+art)
    ort = neu('TexCoord')
    lage = neu('Mapping')
    bild = neu('TexEnvironment')
    bild.image = bpy.data.images.load(str(HIER.parents[1]/'public/himmel/alps_field_1k.hdr'))
    # Sonnenscheibe in der HDR-Aufnahme bei (614,136). Die Ausrichtung
    # bleibt im Grundriss dieselbe wie am Försterhaus.
    x,y,_ = licht['richtung']
    azimut = math.atan2(y,x)
    lage.inputs['Rotation'].default_value[2] = math.tau*(.5-614.5/1024)-azimut
    nt.links.new(ort.outputs['Generated'],lage.inputs['Vector'])
    nt.links.new(lage.outputs[0],bild.inputs[0])
    grenze = neu('VectorMath')
    grenze.operation = 'MINIMUM'
    grenze.inputs[1].default_value = (2.,2.,2.)
    nt.links.new(bild.outputs[0],grenze.inputs[0])
    ton = neu('VectorMath')
    ton.operation = 'MULTIPLY'
    ton.inputs[1].default_value = (1.24,1.10,.96)
    nt.links.new(grenze.outputs[0],ton.inputs[0])
    himmel = neu('Background')
    himmel.inputs['Strength'].default_value = 2.45
    nt.links.new(ton.outputs[0],himmel.inputs[0])
    nt.links.new(himmel.outputs[0],neu('OutputWorld').inputs['Surface'])
    sonne = bpy.data.lights.new('Waldsonne','SUN')
    sonne.energy,sonne.angle = 4.1,math.radians(5.3)
    sonne.color = (1.,.844,.63)
    o = bpy.data.objects.new('Waldsonne',sonne)
    szene.collection.objects.link(o)
    richtung = Vector((math.cos(azimut),math.sin(azimut),math.tan(math.pi*(.5-136.5/512))))
    o.rotation_euler = (-richtung).to_track_quat('-Z','Y').to_euler()


def schafgarbe(n: Netz) -> None:
    """Hofsaum nach bergwiesenbau.ts, Schafgarbe mit vier Stängeln pro Horst."""
    for x,y,w in n.b['saum']['horste']:
        fuss = (x,y,0)
        for i in range(12):
            a = w+i*2.4
            c,s = math.cos(a),math.sin(a)
            n.flaeche('gruen',[fuss,(x+.1*c-.005*s,y+.1*s+.005*c,.08),
                               (x+.2*c,y+.2*s,.16),(x+.1*c+.005*s,y+.1*s-.005*c,.08)])
        for h,u,v in n.b['saum']['staengel']:
            dx,dy = u*math.cos(w)-v*math.sin(w),u*math.sin(w)+v*math.cos(w)
            kopf = (x+dx,y+dy,h)
            hals = (x+dx,y+dy,h-.05)
            n.stab('gruen',fuss,hals,.0045/2,4)
            # Die Körbchen sitzen auf Strahlen statt frei über dem Stängel.
            for k in range(15):
                a = w+k*2.4
                q = .04*math.sqrt((k+.5)/15)
                m = (kopf[0]+q*math.cos(a),kopf[1]+q*math.sin(a),h+.01-5*q*q)
                n.stab('gruen',hals,m,.0016/2,3)
                # Dichte Teilstände mit je sieben 6-mm-Körbchen statt drei
                # 9-mm-Strahlen. Die kurzen Zweige tragen die äußeren sechs.
                for j in range(7):
                    t = a+j*math.tau/6
                    d = .006 if j else 0
                    punkt = (m[0]+d*math.cos(t),m[1]+d*math.sin(t),m[2]+(.003 if j else .004))
                    n.stab('gruen',m,punkt,.00045,3)
                    for l in range(5):
                        def rand(seite):
                            u = t+(l+seite)*math.tau/5
                            return (punkt[0]+.003*math.cos(u),punkt[1]+.003*math.sin(u),punkt[2]+.001)
                        n.flaeche('weiss',[punkt,rand(-.48),rand(.48)])


def kamerafahrt(kameras: dict) -> dict:
    """Je 36 Bilder auf Augenhöhe für Gesamtansicht und Tür, Schnitt bei 036."""
    folge = {}
    for i in range(72):
        u = (i%36)/35
        if i<36:
            (x,y,h),blick,mm = kameras['ganz']
            ort = (x-5*u,y-2*u,h)
        else:
            (x,y,h),blick,mm = kameras['nah']
            ort = (x+1.5-4*u,y+.35*u,h)
            blick = (x+.1-2*u,blick[1],blick[2])
        folge[f'{i:03d}'] = (ort,blick,mm)
    return folge


def bilder(a: Bau, ziel: Path) -> None:
    import bpy
    import stoffe
    from mathutils import Matrix, Vector

    szene = bpy.context.scene
    for o in szene.objects:
        o.hide_render = True
    haus.cycles(bpy,szene,a.b,print)
    if '--fahrt' in sys.argv:
        szene.render.use_persistent_data = True
        szene.render.resolution_x,szene.render.resolution_y = 720,480
        szene.render.image_settings.compression = 8
    siedlungslicht(bpy,szene,a.b['licht'])
    material = stoffe.erzeuge(a.b,print)
    siedlungsstoffe(material,a.b)
    # Derselbe verwitterte Brettscan, hellerer Anstrich nur am erhaltenen Fenster.
    farben = a.b['oberflaechen']
    grau = [wert*a.b['verglasung']['aufhellung'] for wert in farben['grau']]
    rahmen = stoffe.Graph('fensterholz',{})
    stoffe.holz(rahmen,'brett',dict(a.b,oberflaechen=dict(farben,grau=grau)))
    material['fensterholz'] = rahmen.material
    netze = {}
    for i,teil in enumerate(a.teile):
        if teil.netz not in netze:
            netze[teil.netz] = haus.netzdaten(bpy,teil.art,teil.netz,material)
            if teil.art in ('Putzbruch','Giebelbruch'):
                kantenabstand(netze[teil.netz],teil.netz)
        o = bpy.data.objects.new(teil.art,netze[teil.netz])
        szene.collection.objects.link(o)
        o.pass_index = i
        o.matrix_world = Matrix.Translation(teil.lage.ort) @ Matrix(teil.lage.achsen).transposed().to_4x4()
    if '--umfeld' in sys.argv:
        import siedlungsrand
        siedlungsrand.aufbau(a.b)
        horste = Netz(a.b,0,'heil','Schafgarbe')
        schafgarbe(horste)
        siedlungsrand.blueten(horste)
    else:
        boden = Netz(a.b,0,'heil','Wiese')
        r = 5*a.b['breite']
        boden.flaeche('wiese',[(-r,-r,0),(r,-r,0),(r,r,0),(-r,r,0)])
        szene.collection.objects.link(bpy.data.objects.new('Boden',haus.netzdaten(bpy,'Boden',boden,material)))
    kamera = bpy.data.cameras.new('Vergleich')
    kamera.sensor_width = 36
    auge = bpy.data.objects.new('Vergleich',kamera)
    szene.collection.objects.link(auge)
    szene.camera = auge
    for name,(ort,blick,mm) in a.b['kameras'].items():
        kamera.lens = mm
        auge.location = ort
        auge.rotation_euler = (Vector(blick)-Vector(ort)).to_track_quat('-Z','Y').to_euler()
        pfad = ziel/(name+'.png')
        szene.render.filepath = str(pfad)
        if 'FINISHED' not in bpy.ops.render.render(write_still=True) or not pfad.is_file():
            raise RuntimeError(f'Ausgabe fehlgeschlagen für {pfad}')


def start() -> None:
    b = lese()
    if '--fahrt' in sys.argv:
        b['samples'] = 7
        b['kameras'] = kamerafahrt(b['kameras'])
    elif '--dachblick' in sys.argv:
        b['samples'] = 16
        b['kameras'] = {'dach':[(6.85,-15.5,12.25),(3.1,-3.15,6.85),50]}
    elif '--vorlage' in sys.argv:
        b['kameras']['vorlage'] = [(2.35,-25.5,1.58),(3.1,-6.1,3.8),39]
    stufen = [baue(b,i) for i in range(3)]
    info = {name:pruefe(a)['dreiecke'] for name,a in zip(('nah','mittel','fern'),stufen)}
    print(info)
    if '--' in sys.argv:
        ziel = Path(sys.argv[sys.argv.index('--')+1]).resolve()
        ziel.mkdir(parents=True,exist_ok=False)
        (ziel/'dreiecke.json').write_text(json.dumps(info)+'\n',encoding='utf8')
        bilder(stufen[0],ziel)


if __name__ == '__main__':
    start()
