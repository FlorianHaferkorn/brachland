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
    if n.stufe == 2:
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
            n.box('glas',(s*(licht+r)/2,y,(h+a)/2),(licht,f['glas'],hoch))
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
    # Balkenstärke und Schalung wie im Holzbausatz. Keine erfundenen Zimmer.
    b = n.b
    l,w,m = b['laenge'],b['breite'],b['mauer']
    d = b['holz']['schalung']
    balken = b['dach']['sparren']
    feld = w-2*m
    anzahl = math.ceil(feld/b['dach']['abstand'])
    for z in (d,b['geschoss'],b['traufe']-b['dach']['schalung']):
        n.box('brett',(l/2,0,z-d/2),(l-2*m,feld,d))
        if z>d:
            for i in range(anzahl):
                y = (i+.5)*feld/anzahl-feld/2
                n.box('holz',(l/2,y,z-d-balken/2),(l-2*m,balken,balken))



def efeublatt(n: Netz, grund: tuple, laenge: float, winkel: float) -> None:
    """Faltung und Lappen aus teile.efeu, nur an der Eingangswand."""
    x,y,z = grund
    c,s = math.cos(winkel),math.sin(winkel)
    def punkt(dx,dz,aus):
        return x+laenge*(dx*c+dz*s),y-laenge*aus,z+laenge*(dx*s-dz*c)
    def blatt(punkte):
        def uv(p):
            dx,dz = (p[0]-x)/laenge,(p[2]-z)/laenge
            return .5+dx*c+dz*s,1-(dx*s-dz*c)
        n.flaeche('efeu',punkte,[uv(p) for p in punkte])
    spitze = punkt(0,.92,.44)
    for k in (-1,1):
        d = punkt(k*.43,.56,.52)
        if n.stufe:
            blatt([grund,d,spitze])
            continue
        b = punkt(k*.27,.33,.41)
        blatt([grund,punkt(k*.38,.1,.32),b])
        blatt([grund,b,spitze])
        blatt([b,d,spitze])


def efeu(n: Netz, am_rohr=False) -> None:
    v = n.b['efeu']
    r,blatt = v['trieb'],v['blatt']
    # Haftwurzeln reichen auch im Wellental durch die Kalkhaut.
    haft = n.b['putz']['welle']+n.b['putz']['oberputz']
    knoten,haftstellen = set(),set()
    for nr,tr in enumerate(v['rohrM' if am_rohr else 'triebeM']):
        if nr and tuple(tr[0]) not in knoten:
            raise ValueError('Efeutrieb ohne Anschluss')
        for i,((x,z),(u,h)) in enumerate(zip(tr,tr[1:])):
            p,q = (x,-r,z),(u,-r,h)
            radius = r*(1-.77*i/len(tr))*(.51 if nr else 1)
            n.stab('rinde',p,q,radius,3)
            knoten.add((u,h))
            if (i%2 or i == len(tr)-2) and (u,h) not in haftstellen:
                n.stab('rinde',q,(u,haft,h),r*.32,3)
                haftstellen.add((u,h))
            # Försterhaus: sieben wechselständige Blätter pro Triebabschnitt.
            # Dieselben Ansatzpunkte in beiden Stufen, mittel ohne Seitenlappen.
            for j in range(7):
                t = (j+n.rng.uniform(.28,.78))/7
                grund = (x+(u-x)*t,-r,z+(h-z)*t)
                if grund[2] >= 2*blatt:
                    efeublatt(n,grund,blatt*n.rng.uniform(.82,1.48),
                              (-1)**j*n.rng.uniform(.18,1.27))


def faecher(n: Netz) -> None:
    """Seitentriebe in mehreren Tiefen, getragen vom selben Wurzelnetz."""
    v = n.b['efeu']
    blatt,r = v['blatt'],v['trieb']
    frei = [(.442,1.858,.88,2.2),(2.23,3.97,0,2.57),(2.392,3.808,4.195,5.515)]
    for tr in v['triebeM']:
        for (x,z),(u,h) in zip(tr,tr[1:]):
            for j in range(5):
                t = (j+n.rng.uniform(.15,.85))/5
                a,b = x+t*(u-x),z+t*(h-z)
                f = (a,-r,b)
                seite = (-1)**j
                q = (a+seite*n.rng.uniform(.04,.235),-n.rng.uniform(.055,.185),b+n.rng.uniform(-.135,.12))
                m = 1.52*blatt
                l,re = min(a-.01,q[0]-m),max(a+.01,q[0]+m)
                unten,oben = min(b-.01,q[2]-m),max(b+.01,q[2]+m)
                if l<0 or unten<0 or oben>n.b['traufe']-.08 or any(
                        l<r1 and re>l1 and unten<o and oben>u1 for l1,r1,u1,o in frei):
                    continue
                n.stab('rinde',f,q,r*.17,3)
                for w in (-.87,.08,1.04):
                    efeublatt(n,q,blatt*n.rng.uniform(1,1.48),w*seite+n.rng.uniform(-.33,.33))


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
            t = ((u-.42)*dv-(v-.36)*du)/det
            h = ((u-.42)*dz-(v-.36)*dx)/det
            if 0<t<1 and -1e-9<=h<=1+1e-9:
                treffer.append(t)
        if not treffer:
            raise ValueError('Bruchkontur umschließt den Kern nicht')
        return min(treffer)

    strahlen = []
    for x,_,z in rand:
        dx,dz = (x-x0)/(x1-x0)-.42,(z-z0)/(z1-z0)-.36
        strahlen.append((dx,dz,schnitt(dx,dz)))

    def ring(faktor,y):
        punkte = []
        for dx,dz,t in strahlen:
            f = t*faktor
            if faktor<1 and not giebel:
                # Der Ziegel liegt unterhalb des größten Putzschadens.
                f *= 1-.61*max(0,dz)/math.hypot(dx,dz)
            x,_,z = punkt(.42+dx*f,.36+dz*f,y)
            korn = (hoehe(x,z)-.49)*.31+(hoehe(1.7*x,1.7*z)-.49)*.15
            f = min(.975,f*(1+max(-.086,min(.086,korn))))
            punkte.append(punkt(.42+dx*f,.36+dz*f,y))
        return punkte
    def band(stoff, a, b):
        for j in range(len(a)):
            n.flaeche(stoff,[a[j-1],a[j],b[j],b[j-1]])
    band('putz',rand,ring(1,0))
    band('bruchkante',ring(1,0),ring(1,fein))
    band('unterputz',ring(1,fein),ring(.57,fein))
    band('bruchkante',ring(.57,fein),ring(.57,tief))
    innen = ring(.57,tief)
    for j in range(len(innen)):
        n.flaeche('ziegelkern',[innen[j-1],innen[j],punkt(.42,.36,tief)])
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


def fassade(a: Bau, seite: str, lage: Lage, laenge: float, achsen: list) -> int:
    b = a.b
    f,t = b['fenster'],b['tuer']
    vorne = seite == 'sued'
    loecher, einbau = [], []
    for stock in range(2):
        for spalte,x in enumerate(b['achsen']['obenEingang'] if vorne and stock else achsen):
            tuer = vorne and not stock and x == t['x']
            teil = t if tuer else f
            z = 0 if tuer else stock*b['geschoss']+f['bruestung']
            r = teil['breite']/2
            loecher.append((x-r,x+r,z,z+teil['hoehe']))
            einbau.append((x,z,tuer,spalte in b['verglasung'][seite][stock]))
    if vorne and a.stufe == 0:
        loecher.append(tuple(b['bruch']['rahmenM']))
    if seite=='ost' and a.stufe==0:
        loecher.append(tuple(b['giebelbruch']['rahmenM']))
    for i,(x,y,u,v) in enumerate(loecher):
        if any(x<d and y>c and u<h and v>g for c,d,g,h in loecher[:i]):
            raise ValueError('Überlappende Wandfelder')
    wandblatt = dict(b,geschoss=b['traufe']-b['dach']['schalung'])
    nr = a.setze('Mauer',lage.ort,None,wand,wandblatt,laenge,loecher,seite,achsen=lage.achsen)
    for x,z,tuer,verglast in einbau:
        if tuer:
            oeffnung(a,lage,x,z,nr,tuer=True)
        else:
            ort = lage.punkt((x,0,z))
            a.setze('Fenster',ort,nr,fenster,verglast,achsen=lage.achsen,fuellung=len(a.oeffnungen))
            a.oeffnungen.append((Lage(ort,lage.achsen),f['breite'],f['hoehe'],b['mauer']))
    if vorne and a.stufe == 0:
        a.setze('Putzbruch',lage.ort,nr,ausbruch)
        for x,y,mass in b['bruch']['abplatzungenM']:
            a.setze('Putzstück',lage.punkt((x,-y,0)),None,splitter,mass)
    if seite=='ost' and a.stufe==0:
        a.setze('Giebelbruch',lage.ort,nr,ausbruch,True,achsen=lage.achsen)
    return nr


def entwaesserung(n: Netz, laenge: float, ausladung: float, hoehe: float) -> None:
    """Rinne vom Försterhaus. Der Anschluss liegt hier vor einer geraden Putzwand."""
    b = n.b
    x = b['dachbruch']['fallrohrM']
    g = dict(b['rinne'],x=x-b['ueberstand'])
    if not g['rohr'] < x < laenge-g['rohr']:
        raise ValueError('Fallrohr außerhalb der Traufe')
    # Kein Balkenkopf der Laube. Runde 2 setzt das Rinneisen auf das Blech.
    blatt = dict(b,rinne=g,laube={'balken':0},spiel={'runde':2})
    rinne = Netz(blatt,n.stufe,'heil','Rinne')
    teile.rinne(rinne,laenge,ausladung,hoehe,False)
    for stoff,ring,uv in rinne.flaechen:
        n.flaeche(stoff,ring,uv)


def vordach(n: Netz) -> None:
    """Die neun Bohlen und ihre Streben stehen bereits in teile.haustuer."""
    t,r = n.b['tuer'],n.b['fenster']['stock']
    breite,laenge = t['breite']*1.5,t['vordach']
    dx,dy,_ = n.b['dach']['ziegel']
    nx,ny = round(breite/dx),round(laenge/dy)
    dx,dy = breite/nx,laenge/ny
    lage = Lage((0,0,t['hoehe']+3*r),(X,(0,.96,.28),(0,-.28,.96)))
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


def bruchpfanne(n,dx,dy,h,links):
    """Der abgebrochene Rand liegt auf der noch vorhandenen Schalung."""
    rand = [(0,0),(.38,.025),(.30,.21),(.53,.43),(.51,.68),(.84,.9),(.73,1),(0,1)]
    if not links:
        rand = [(1-u,v) for u,v in reversed(rand)]
    oben = [(u*dx,v*dy,h*(1-v)+.003) for u,v in rand]
    unten = [(u*dx,v*dy,0) for u,v in rand]
    mitte = ((.14 if links else .86)*dx,.54*dy,h*.46+.003)
    for i,p in enumerate(oben):
        n.flaeche('ziegel',[oben[i-1],p,mitte])
        n.flaeche('ziegel',[unten[i-1],unten[i],p,oben[i-1]])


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
        if n.stufe:
            # Eine gemeinsame Tropfnase je ununterbrochener Deckreihe.
            links = 0
            for i,zeichen in enumerate(reihe+'x'):
                if zeichen in 'xh':
                    if i>links:
                        n.lage = Lage(lage.punkt((links*dx,j*dy,0)),lage.achsen)
                        teile.falzziegel(n,(i-links)*dx,dy,innen=True)
                    links = i+1
            continue
        for i,zeichen in enumerate(reihe):
            n.lage = Lage(lage.punkt((i*dx,j*dy,0)),lage.achsen)
            if zeichen in 'xh':
                if zeichen=='h' and j not in (0,3,7,9,13):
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
    r = d['first'] if n.stufe<2 else 0
    fusspunkt = f-r-d['falz']/2 if r else f
    steigung = (fusspunkt-t)/(lauf-r)
    spitze = t+lauf*steigung
    schalung = d['schalung']

    def achse(x):
        return k*(x-l/2)

    def kopf(x,y):
        return x,y,spitze-abs(y-achse(x))*steigung-schalung

    # Außenhaut der beiden Giebel und der schmalen Zwickel über den Traufwänden.
    for x in (0,l-d['ortgang'] if n.stufe<2 else l):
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
        if n.stufe==2:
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
    if stufe==0:
        tuer = next(i for i,teil in enumerate(a.teile) if teil.art=='Haustuer')
        a.setze('Vordach',(b['tuer']['x'],-w,0),tuer,vordach)
    if stufe < 2:
        a.setze('Geschossdecken',(0,0,0),mauern,geschossdecken)
        wurzel = a.setze('Efeu',(0,-w,0),mauern[0],efeu)
        if stufe==0:
            a.setze('Rohrefeu',(0,-w,0),mauern[0],efeu,True)
            a.setze('Seitentriebe',(0,-w,0),wurzel,faecher)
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
    from stoffe import Graph
    karten = {}
    # Der Dachscan liegt über der gesamten Fläche. Die dachparallelen
    # Koordinaten halten Flechten über mehrere einzelne Pfannen zusammen.
    g = Graph('Dachton',karten)
    r = g.rechne
    u = r('SUBTRACT',g.y,r('MULTIPLY',g.x,b['schraege']))
    ort = g.neu('CombineXYZ',g.x,u,0).outputs[0]
    uv = g.skala(ort,(.245,.23,1))
    scan = g.bild('dorf-1684-roof_tiles_14-Diffuse',uv)
    ton = g.mische(1,scan,(.46,.395,.36),'MULTIPLY')
    gruen = g.bild('waldboden-farbe',g.skala(ort,(.52,.47,1)))
    rot,gr,blau = g.neu('SeparateXYZ',gruen).outputs
    anteil = g.rampe(r('SUBTRACT',gr,blau),.015,.088,0,.78)
    farbe = g.mische(anteil,ton,g.mische(1,gruen,(.27,.238,.126),'MULTIPLY'))
    n = g.neu('Bump',Height=anteil,Strength=.57,Distance=.006)
    g.fertig(farbe,.88,n.outputs[0])
    material['ziegel'] = g.material
    g = Graph('Efeublatt',karten)
    blatt = g.bild('hof-efeu-farbe',g.uv)
    g.fertig(g.mische(1,blatt,(1.6,1.73,1.28),'MULTIPLY'),.65)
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
            farbe = g.mische(1,farbe,(.78,.51,.405),'MULTIPLY')
        else:
            kalk,n1 = kachel('worn_plaster_wall',1.80)
            narben,n2 = kachel('damaged_plaster',1.85)
            # Großflächiger Feuchtesaum an Traufe, Rohr und Erdanschluss.
            sockel = g.rampe(g.z,0,1.65,1,0)
            kante = r('SUBTRACT',b['breite']/2,r('ABSOLUTE',g.y))
            traufe = r('MULTIPLY',g.rampe(g.z,b['traufe']-1.1,b['traufe'],0,1),
                       g.rampe(kante,.01,1.,1,.16))
            streifen = r('ABSOLUTE',r('SUBTRACT',g.x,b['dachbruch']['fallrohrM']))
            rohr = r('MULTIPLY',g.rampe(streifen,.1,.76,1,0),r('LESS_THAN',g.y,0))
            nass = r('MAXIMUM',r('MAXIMUM',sockel,traufe),rohr)
            # Höhe und Rauheit aus derselben Abtastung wie der Putz.
            profil = g.bild('dorf11/damaged_plaster-hvr',g.skala(g.uv,(1/1.85,)*3),True)
            tiefe = g.neu('SeparateXYZ',profil).outputs[0]
            anteil = g.rampe(r('SUBTRACT',tiefe,r('MULTIPLY',nass,.29)),.29,.75,.93,.12)
            farbe = g.mische(anteil,kalk,narben)
            normal = g.mische(anteil,n1,n2)
            ton = {'putz':(.83,.78,.70),'unterputz':(.46,.395,.285),'bruchkante':(.31,.22,.11)}[name]
            farbe = g.mische(1,farbe,ton,'MULTIPLY')
            saum = g.bild('dorf11/damaged_plaster-hvr',g.skala(g.uv,(1.13,.32,1)),True)
            ablauf = g.neu('SeparateXYZ',saum).outputs[0]
            belag = g.rampe(r('ADD',ablauf,r('MULTIPLY',nass,.56)),.52,1.05)
            farbe = g.mische(belag,farbe,(.31,.33,.18),'MULTIPLY')
        relief = g.neu('NormalMap',Strength=1.,Color=normal)
        if name=='unterputz':
            rest = g.rampe(tiefe,.24,.68)
            farbe = g.mische(rest,farbe,(.45,.50,.61),'MULTIPLY')
        g.fertig(farbe,.88,relief.outputs[0])
        material[name] = g.material


def bilder(a: Bau, ziel: Path) -> None:
    import bpy
    import stoffe
    from mathutils import Matrix, Vector

    szene = bpy.context.scene
    for o in szene.objects:
        o.hide_render = True
    haus.cycles(bpy,szene,a.b,print)
    haus.beleuchte(bpy,szene,a.b['licht'],print)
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
        o = bpy.data.objects.new(teil.art,netze[teil.netz])
        szene.collection.objects.link(o)
        o.pass_index = i
        o.matrix_world = Matrix.Translation(teil.lage.ort) @ Matrix(teil.lage.achsen).transposed().to_4x4()
    if '--umfeld' in sys.argv:
        import siedlungsrand
        siedlungsrand.aufbau(a.b)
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
