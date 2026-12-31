"""Bauteile in lokalen Achsen. x entlang der Wand, y ins Haus, z nach oben."""
from __future__ import annotations

import math
from netz import Lage, X, drehe_y, einheit, kreuz, minus, plus


def fenster(n, vernagelt=False, ausgang=False):
    f = n.b['fenster']
    b, h, t, r = (f[k] for k in ('breite','hoehe','tiefe','stock'))
    y = f['ruecksprung']+t/2
    if n.stufe == 2:
        n.box('dunkel', (0,-r/4,h/2), (b,r/2,h))
        return
    a, steg = f['bank'], f['sprosse']
    if ausgang:
        # Nach innen öffnende Fenstertür. Schwelle auf Höhe des Laubenbelags.
        unten = f['oben']
        schwelle = n.b['laube']['diele']
        n.box('holz',(0,y,-unten+schwelle/2),(b,t,schwelle),True)
        for seite in (-1,1):
            n.box('brett',(seite*(b-r)/2,y,(a-unten+schwelle)/2),(r,t,a+unten-schwelle),True)
        zahl = n.b['tuer']['bohlen'] if not n.stufe else 1
        w = (b-2*r)/zahl
        for i in range(zahl):
            n.box('holz',((i-(zahl-1)/2)*w,y,(a-unten+schwelle)/2),
                  (w-n.fugen,t,a+unten-schwelle),True,2)
        n.stab('eisen',(-b/2+r,y,-r),(-b/2+r,0,-r),steg*.5,6)
        n.stab('eisen',(-b/2+r,0,-r),(-b/2+3*r,0,-r),steg*.4,6)
    else:
        n.box('nagelfluh', (0,0,a/2), (b+2*r,2*(y+t/2),a), True)
    for seite in (-1,1):
        n.box('brett', (seite*(b-r)/2,y,(h+a)/2), (r,t,h-a), True)
        n.box('brett', (0,y,(h+a+seite*(h-a-r))/2), (b-2*r,t,r), True)
    if vernagelt:
        for i in range(6):
            if n.bruch and i == 3:
                continue
            n.box('frisch' if n.flick and i == 2 else 'brett', (0,f['ruecksprung']-r/2,a+(i+.5)*(h-a)/6),
                  (b,r,(h-a)/6-n.fugen), True)
        return
    hoch = h-a-2*r
    n.box('brett', (0,y,(h+a)/2), (r,t,hoch), True)
    if n.stufe:
        n.box('glas', (0,y+t/4,(h+a)/2), (b-2*r,f['glas'],hoch))
        return
    # Zwei Flügel mit je drei einzeln eingesetzten Scheiben. Kittfalz hinter
    # der Stockvorderkante. Das Ersatzholz sitzt anstelle der fehlenden Scheibe.
    licht = (b-3*r)/2
    feld = (hoch-2*steg)/3
    for seite in (-1,1):
        x = seite*(licht+r)/2
        for i in range(3):
            unten = a+r+i*(feld+steg)
            if i:
                n.box('brett',(x,y-f['falztiefe'],unten-steg/2),(licht,2*steg,steg))
            if i == 0 and seite == -1 and (n.bruch or n.flick):
                # Der Einsatz liegt im Falz. Auch der Flicken besteht aus
                # schmalen Brettern (Setzung wie die Giebelschalung).
                zahl = 4 if n.bruch else math.ceil(licht/n.b['holz']['giebelbrett'])
                for j in range(zahl):
                    n.box('holz' if n.bruch else 'frisch',
                          (x+((j+.5)/zahl-.5)*licht,y,unten+feld/2),
                          (licht/zahl-n.fugen,steg,feld),True,2)
            else:
                n.box('glas',(x,y,unten+feld/2),(licht,f['glas'],feld))
        # Die Gardine hängt an der in der Laibung gelagerten Stange.
        def falte(j):
            return (seite*(b/2-r-j*f['gardine']/10),
                    y+t+steg*math.cos(j*2.35), a+r+steg*(1+.35*math.sin(j)))
        for j in range(10):
            u,v = falte(j),falte(j+1)
            n.flaeche('leinen',[u,v,(v[0],y+t,h-r),(u[0],y+t,h-r)])
    n.stab('eisen',(-b/2+r/2,y+t,h-r),(b/2-r/2,y+t,h-r),steg/2,6)
    for seite in (-1,1):
        x = seite*(b-r)/2
        n.box('eisen',(x,y+t*.75,h-r),(steg,t/2,steg))


def ladennagel(b, seite):
    """Nagelmitten in der Ebene des eingehängten Flügels, in m."""
    l,f = b['laden'],b['fenster']
    breite = f['breite']/2+l['anker']-2*l['luft']
    h = f['hoehe']-f['bank']-3*l['luft']
    return tuple((seite*u*breite,z) for z in (0,-h/2) for u in (.14,.79))


def ladenlage(b, seite, bruch):
    if not bruch:
        return Lage()
    # Der obere Beschlag klemmt. Das untere Band ist auch in der Tiefe
    # vom Stift weggebogen, so dass der Stift nicht im Brett steckt.
    l = b['laden']
    w = math.radians(l['abstandLoseGrad'])
    def abheben(p):
        x,y,z = p
        return x,y*math.cos(w)+z*math.sin(w),z*math.cos(w)-y*math.sin(w)
    return Lage(achsen=tuple(abheben(p) for p in drehe_y(seite*math.radians(l['hang']))))


def _schwundriss(n, kopf, achse):
    """Gemeinsame Hirn-/Längskante ausschneiden. Zwei Flanken schließen die V-Kerbe."""
    _,ring,_ = n.flaechen[kopf]
    # Bei den Ladenbrettern die Außenseite, am Balken die Unterseite.
    def aussen(i):
        p,q = (n.brettlage.lokal(ring[j]) for j in (i-1,i))
        return (p[achse]+q[achse])*.5 if math.dist(p,q)>.06 else math.inf
    i = min(range(len(ring)),key=aussen)
    a,b = ring[i-1],ring[i]
    laengs,j = next((nr,j) for nr,(_,r,_) in enumerate(n.flaechen[kopf+1:],kopf+1)
                    for j in range(len(r)) if r[j-1]==b and r[j]==a)
    def zwischen(p,q,t):
        return tuple(v+(w-v)*t for v,w in zip(p,q))
    mitte = n.rng.uniform(.25,.72)
    halb = n.rng.uniform(.0016,.0032)/math.dist(a,b)
    links,rechts = [zwischen(a,b,mitte+d) for d in (-halb,halb)]
    spitzen = []
    for nr,ende,t,schnitt in ((kopf,i,mitte,(links,rechts)),(laengs,j,1-mitte,(rechts,links))):
        stoff,r,uv = n.flaechen[nr]
        r,uv = r[ende:]+r[:ende],uv[ende:]+uv[:ende]
        # Vom Rissmund längs der Faser zur Spitze, quer nur wenige Millimeter.
        ziel = .46 if nr==kopf else (.93 if achse==2 else n.rng.uniform(.05,.16))
        def spitze(punkte):
            gegen = zwischen(punkte[-2],punkte[1],t)
            return zwischen(zwischen(punkte[-1],punkte[0],t),gegen,ziel)
        # Die beiden Nachbarpunkte eines gefasten Hirns liegen direkt an
        # der Fase. Hier weist die Flächenmitte ins Innere des Balkens.
        def innen(punkte):
            if nr!=kopf:
                return spitze(punkte)
            ort = tuple(sum(p)/len(p) for p in zip(*punkte))
            return zwischen(zwischen(punkte[-1],punkte[0],t),ort,ziel)
        spitzen.append(innen(r))
        punkte = [schnitt[1],*r,schnitt[0]]
        karte = [zwischen(uv[-1],uv[0],t+halb),*uv,zwischen(uv[-1],uv[0],t-halb)]
        u,v = zip(*uv)
        for k in range(1,len(punkte)):
            idx = nr if k==1 else len(n.flaechen)
            texel = [innen(uv),karte[k-1],karte[k]]
            if stoff!='hirn':
                n.brettteile[idx] = (n.werkstueck.get(nr,nr),max(u)-min(u),max(v)-min(v))
                texel = [(x-min(u),y-min(v)) for x,y in texel]
            f = (stoff,[spitzen[-1],punkte[k-1],punkte[k]],texel)
            if idx==nr:
                n.flaechen[idx] = f
            else:
                n.flaechen.append(f)
    # Punkte bereits in der gedrehten Lage des Ladens.
    for e,p,q in ((links,*spitzen),(rechts,*reversed(spitzen))):
        n.flaechen.append(('hirn',[e,q,p],[(0,0),(.01,0),(0,math.dist(p,q))]))


def klappladen(n, seite, erdgeschoss=False):
    """Ursprung am oberen Drehstift. Der lose Flügel sackt um den oberen Beschlag ab."""
    l, f = n.b['laden'], n.b['fenster']
    sp, d, e, r, band = (l[k] for k in ('luft','dicke','eisen','stift','band'))
    h = f['hoehe']-f['bank']-3*sp
    b = f['breite']/2+l['anker']-2*sp
    if n.stufe:
        n.box('laden', (seite*(sp+b/2),0,-h/4), (b,d,h))
        return
    for i in (0,1):
        z = -i*h/2
        # Der untere Kloben bleibt am Mauerwerk, sein Band hängt frei.
        n.box('rost', (0,(l['achse']+l['anker'])/2,z-band/2-r),
              (2*r,l['achse']+l['anker']+2*r,2*r))
        n.stab('eisen',(0,0,z-band/2-r),(0,0,z+band*.8),r,6)
    n.lage = n.brettlage = ladenlage(n.b,seite,n.bruch)
    rand = 2*r+n.fugen
    w = (b+sp-rand)/l['bretter']
    for i in range(l['bretter']):
        kopf = len(n.flaechen)
        n.box('frisch' if n.flick and i == 1 else 'laden',
              (seite*(rand+(i+.5)*w),0,-h/4), (w-n.fugen,d,h-n.rng.random()*sp),True,nur_vorne=True)
        if n.b['spiel'].get('runde')==2 and i%2==int(n.bruch):
            _schwundriss(n,kopf,1)
    for z in (0,-h/2):
        # Die Bänder umfassen das Brett bis zur Rolle. Am heilen Flügel
        # bleibt außen die grün gestrichene Querleiste mit eisernem Ansatz.
        if n.b['spiel'].get('runde')==2:
            # Tragendes Bandeisen vor der Leiste. Die lose untere
            # Leiste hängt am inneren Nagel, nicht am freien Ende.
            lose = erdgeschoss and n.bruch and z<0
            start = len(n.flaechen)
            n.box('laden',(seite*.44*b,-(d+e)/2,z),(.88*b,e,band))
            if lose:
                # Starr um den verbliebenen Nagel, bis das lose Ende
                # am Band anschlägt. Der äußere Nagel greift nur ins Brett.
                winkel = math.radians(seite*l['hang'])
                c,s = math.cos(winkel),math.sin(winkel)
                nagel = seite*.14*b
                for _,ring,_ in n.flaechen[start:]:
                    for i,punkt in enumerate(ring):
                        u,v,w = n.lage.lokal(punkt)
                        x,hz = u-nagel,w-z
                        ring[i] = n.lage.punkt((nagel+c*x+s*hz,v,z-s*x+c*hz))
            n.box('rost',(seite*.44*b,-d/2-1.25*e,z),(.88*b,e/2,.38*band))
        else:
            n.box('rost' if n.bruch else 'laden', (seite*.44*b,-(d+e)/2,z), (.88*b,e,band))
        if not n.bruch and n.b['spiel'].get('runde')!=2:
            n.box('eisen',(seite*.1*b,-d/2-e,z),(.2*b,e,band*.68))
        # Hohle Bandrolle. Das Spiel der oberen Rolle lässt die Neigung zu.
        def ring(rad,dz):
            return [(rad*math.cos(j*math.tau/6),rad*math.sin(j*math.tau/6),z+dz)
                    for j in range(6)]
        a,c = ring(2*r,-band/2),ring(2*r,band/2)
        innen = r*(1.63 if n.bruch else 1.24)
        u,v = ring(innen,-band/2),ring(innen,band/2)
        for j in range(6):
            for links,rechts in ((a,c),(v,u),(c,v),(u,a)):
                n.flaeche('bandrolle',[links[j-1],links[j],rechts[j],rechts[j-1]])
    for x,z in ladennagel(n.b,seite):
        ansatz = -d/2+e if n.b['spiel'].get('runde')==2 else -d/2-e
        n.stab('eisen',(x,ansatz,z),(x,-d/2-2*e,z),e*1.35,4)
    n.lage = Lage()


def trittstein(n, breite, tiefe, hoehe):
    """Gerade Lagerfuge unter der Schwelle, behauene Vorderkante mit Antrittsmulde."""
    # Profil von links nach rechts entlang der Außenkante. Die Oberseite
    # läuft vom trockenen Türanschlag nach außen ab.
    rand = [(-.5,.5),(-.5,0),(-.5,-.77),(-.44,-.95),(-.25,-1),(-.07,-.98),
            (.14,-.94),(.36,-1),(.48,-.9),(.5,-.73),(.5,0),(.5,.5)]
    sockel,bruch,deck = [],[],[]
    for x,y in rand:
        a,b = x*breite,y*tiefe
        k = n.rng.uniform(.09,.24) if y < 0 else 0
        verschleiss = .09+.08*math.exp(-40*x*x) if y < 0 else 0
        sockel.append((a,b,0))
        bruch.append((a,b,hoehe*(1-verschleiss-k)))
        deck.append((a*(1-k*.19),b+k*hoehe,hoehe*(1-verschleiss)))
    # An der Rückkante schließen Sockel und Deckfläche ohne Fase an.
    stoff = 'nagelfluh'
    for i in range(len(rand)):
        j = i-1
        n.flaeche(stoff,[(0,0,0),sockel[i],sockel[j]])
        n.flaeche(stoff,[(0,0,hoehe),deck[j],deck[i]])
        n.flaeche(stoff,[sockel[j],sockel[i],bruch[i],bruch[j]])
        fase = list(dict.fromkeys([bruch[j],bruch[i],deck[i],deck[j]]))
        if len(fase) >= 3:
            n.flaeche(stoff,fase)


def haustuer(n):
    t, f = n.b['tuer'], n.b['fenster']
    b, h, a, r = t['breite'], t['hoehe'], t['schwelle'], f['stock']
    y, d = f['ruecksprung'], f['tiefe']
    if n.stufe == 2 and not n.b.get('offeneTuer'):
        n.box('holz',(0,-r/4,h/2),(b,r/2,h))
        return
    if n.stufe:
        n.box('nagelfluh',(0,-t['tritt']/4,a/2),(b+4*r,1.5*t['tritt'],a), True)
    else:
        trittstein(n,b+4*r,t['tritt'],a)
    for s in (-1,1):
        n.box('holz',(s*(b-r)/2,y,(h+a)/2),(r,d,h-a), True)
    n.box('holz',(0,y,h-r/2),(b-2*r,d,r), True)
    if n.b.get('offeneTuer'):
        return
    anz = 1 if n.stufe else t['bohlen']
    w = (b-2*r)/anz
    for i in range(anz):
        n.box('brett' if n.flick and i == 1 else 'holz',
              ((i-(anz-1)/2)*w,y,(h+a-r)/2),(w-n.fugen,d,h-a-r), True)
    if n.stufe:
        return
    e = n.b['laden']['eisen']
    for z in (a+r*2, h-4*r):
        n.box('rost',(.31*b,y-d/2-e/2,z),(.32*b,e,r))
        for x in (.2,.4):
            n.stab('eisen',(x*b,y-d/2-e,z),(x*b,y-d/2-2*e,z),e,6)
    x, z = -.32*b, h*.49
    n.box('rost',(x,y-d/2-e,z),(2*r,2*e,5*r), True)
    for dx in (-r*.61,r*.61):
        for dz in (-2*r,2*r):
            n.stab('eisen',(x+dx,y-d/2-2*e,z+dz),(x+dx,y-d/2-3*e,z+dz),e,6)
    n.stab('eisen',(x,y-d/2,z),(x,-r,z),e*2)
    n.stab('eisen',(x,-r,z),(x-2*r,-r,z+r*.12),e*1.5,7)
    if not n.bruch:
        q = t['ring']
        for i in range(12):
            def punkt(j):
                return x+q*math.sin(math.tau*j/12), -r, z+q*(math.cos(math.tau*j/12)-1)
            n.stab('eisen',punkt(i),punkt(i+1),e,5)
    if t.get('bretterdach'):
        # Eigene Baugruppe, siehe bretterdach.
        return
    # Vordach auf zwei Streben, mit Gefälle vom Sturz weg.
    v = t['vordach']
    dach = Lage((0,0,h+3*r), (X,(0,.96,.28),(0,-.28,.96)))
    for s in (-1,1):
        x = s*(b/2+r)
        n.stab('holz',(x,r,h-6*r),dach.punkt((x,-.82*v,-r)),r*.6,5)
    n.lage = dach
    for u in (-v*.82,-r/2):
        n.box('holz',(0,u,-r*.8),(b*1.48,r,r),True)
    for i in range(9):
        n.box('brett',((i-4)*b/6,-v/2,0),(b/6-n.fugen,v,r*.6),True)
    n.lage = Lage()


def bretterdach(n):
    """Vordach aus Bodenbrettern mit Deckleisten auf zwei Sparren, wie auf ort-foersterhaus.jpg.

    Die Last geht über die Fußpfette in zwei Streben, die an der Wand auf je einem Holz stehen. Oben liegen
    die Sparren auf einer Wandpfette. Ursprung ist die Schwellenmitte in der Putzflucht, vorne ist -Y.
    """
    t, r = n.b['tuer'], n.b['fenster']['stock']
    d = t['bretterdach']
    breite, tiefe, oben, dicke = d['breite'], d['laenge'], d['oben'], d['brett']
    w = math.radians(d['neigung'])
    c, s = math.cos(w), math.sin(w)
    # Lokal: X quer, Y vom Rand (-tiefe) hinauf zur Wand (0), Z senkrecht zur Deckung, 0 = Unterseite der Bretter.
    dach = Lage((0,0,oben-2*dicke*c), (X,(0,c,s),(0,-s,c)))
    seite = t['breite']/2+r
    sparren, rand = 1.25*r, .1*tiefe
    # Unterkante der Sparren an der Fußpfette, dort setzt die Strebe an.
    knoten = dach.punkt((0,-tiefe+rand+r,-1.9*sparren))
    fuss = t['hoehe']-d['strebe']
    # Unterkante der Wandpfette. Die Wandhölzer reichen 1 cm hinein, damit sie wirklich trägt.
    pfette = dach.punkt((0,-r*.55,-sparren))[2]-1.1*r
    for k in (-1,1):
        x = k*seite
        n.box('holz',(x,-r*.45,(fuss-.12+pfette+.01)/2),(r*1.15,r*.9,pfette+.13-fuss),True)
        n.lage = dach
        n.box('holz',(x,-tiefe/2+.01,-sparren/2),(r,tiefe-.05,sparren),True,achse=1,hirn=True)
        n.lage = Lage()
        a, b = (x,-r*.5,fuss+.02), (x,knoten[1],knoten[2]+.02)
        laenge = math.dist(a,b)
        v = einheit(minus(b,a))
        n.lage = Lage(a,(X,v,kreuz(X,v)))
        n.box('holz',(0,laenge/2,0),(r*.95,laenge,r*.95),True,achse=1)
        n.lage = Lage()
    n.lage = dach
    n.box('holz',(0,-tiefe+rand+r,-sparren-.45*r),(breite-.10,r,r*.9),True,hirn=True)
    n.lage = Lage()
    n.box('holz',(0,-r*.55,pfette+r*.55),(breite-.06,r*1.1,r*1.1),True,hirn=True)
    # Bodenbretter mit Luft, darüber die Deckleisten auf jeder Fuge. Jedes Stück endet an der Traufe etwas anders.
    n.lage = dach
    zahl = d['zahl']
    feld = breite/zahl
    for i in range(zahl):
        ab = n.rng.uniform(-.022,.022)
        n.box('vordach',((i+.5)*feld-breite/2,-tiefe/2+ab/2,dicke/2),(feld-.016,tiefe-ab,dicke),True,achse=1,hirn=True)
    for i in range(zahl+1):
        ab = n.rng.uniform(-.03,.018)
        x = min(max(i*feld-breite/2,-breite/2+.035),breite/2-.035)+(n.rng.uniform(-.006,.006) if 0<i<zahl else 0)
        n.box('vordach',(x,-tiefe/2+ab/2,1.5*dicke),(.07+n.rng.uniform(-.008,.014),tiefe-ab,dicke),True,achse=1,hirn=True)
    n.lage = Lage()


def _falzbohlen(n, breite, tiefe, dicke, zahl, anfang, ende):
    """Geschlossene Oberfläche der überfälzten Bohlen zwischen zwei Köpfen.

    Die Außenkanten der Fuge tragen beidseits eine 45°-Fase. Der verdeckte
    Falz im Kern braucht keine Innenflächen. Alle Längen in m.
    """
    profil = [(-tiefe,0)]
    fase = min(n.fugen/2, dicke/4, tiefe/zahl/4)
    for i in range(1,zahl):
        y = (i/zahl-1)*tiefe
        if fase:
            profil.extend([(y-fase,0),(y,fase),(y+fase,0)])
        else:
            profil.append((y,0))
    profil.append((0,0))

    def schnitt(y, f):
        return [(0,y,f),(breite,y,f),(breite,y,dicke-f),(0,y,dicke-f)]

    links = schnitt(*profil[0])
    n.flaeche('holz',links,[(z,x) for x,_,z in links])
    for i, punkt in enumerate(profil[1:]):
        rechts = schnitt(*punkt)
        # Die Faser folgt auf beiden Seiten der Spannrichtung.
        uv = [(profil[i][0],0),(punkt[0],0),(punkt[0],breite),(profil[i][0],breite)]
        for j in range(4):
            ring = [links[j-1],rechts[j-1],rechts[j],links[j]]
            if j%2:
                n.werkstueck[len(n.flaechen)] = int((1+(profil[i][0]+punkt[0])/(2*tiefe))*zahl)
                n.flaeche('diele',ring,uv if j == 1 else uv[::-1])
            elif (j == 0 and anfang) or (j == 2 and ende):
                # Die Stirnseite zwischen zwei Feldern liegt vollständig
                # am Nachbarholz an. Am freien Ende das Hirn je Diele zentrieren.
                bahn = tiefe/zahl
                mitte = (math.floor((profil[i][0]+punkt[0])/(2*bahn))+.5)*bahn
                n.flaeche('hirn',ring,[(y-mitte,z-dicke/2) for _,y,z in ring])
        links = rechts
    n.flaeche('holz',links[::-1],[(z,x) for x,_,z in links[::-1]])


def _bruestungsbrett(n, stoff, x, y, z, breite, dicke, hoehe):
    """Die Vorderkante ist entlang der Faser gesplittert, hinten bleibt
    eine durchgehende Auflage auf dem unteren Holm. Maße in m.
    """
    # Setzung: Ausbrüche bis vier Fasen tief, an Flicken nur leichter Abrieb.
    abrieb = n.fase*(.3 if stoff == 'frisch' else 1)
    stelle = n.rng.uniform(.13,.87)*breite
    kerbe = n.rng.uniform(.35,1.3)*abrieb
    if stoff == 'frisch' or n.rng.random() < .48:
        schnitte = [(0,n.rng.uniform(.3,2.1)),(stelle,.25),(breite,n.rng.uniform(.3,1.8))]
    else:
        schnitte = [(0,.75),(stelle-kerbe,.3),(stelle,n.rng.uniform(1.7,4)),
                    (stelle+kerbe,.25),(breite,.6)]
    nummer = len(n.flaechen)
    # Trocknungsverzug quer zur Faser. Beide Enden bleiben zwischen den
    # Holmen eingespannt. Zwei Zwischenringe nähern den Bogen an.
    stich = n.rng.uniform(-1,1)*n.b['spiel']['laubenholz']['stichM']
    if stoff == 'frisch':
        stich *= .25
    def schnitt(u, ausbruch):
        fuss = [(x+u,y+v,z+w) for v,w in (
            (-dicke/2,ausbruch*abrieb),(-.19*dicke,0),(dicke/2,0))]
        lagen = []
        for t in (1/3,2/3,1):
            bogen = 4*t*(1-t)*stich
            lagen.append([(x+u,y+v+bogen,z+t*hoehe) for v in (-dicke/2,dicke/2)])
        return fuss, lagen

    def laengs(ring, seite=False):
        n.brettteile[len(n.flaechen)] = (nummer,dicke if seite else breite,hoehe)
        uv = []
        for u,v,w in ring:
            t = (w-z)/hoehe
            quer = v-y+dicke/2-(4*t*(1-t)*stich if .25<t<.75 else 0)
            uv.append((quer if seite else u-x,w-z))
        n.flaeche(stoff,ring,uv)

    def kante(schnitt, links):
        fuss, lagen = schnitt
        unten = fuss
        for oben in lagen:
            ring = unten+oben[::-1]
            laengs(ring[::-1] if links else ring,True)
            unten = oben

    links = schnitt(*schnitte[0])
    kante(links,True)
    for punkt in schnitte[1:]:
        rechts = schnitt(*punkt)
        a,b = links[0],rechts[0]
        for i in (0,1):
            ring = [a[i],a[i+1],b[i+1],b[i]]
            n.flaeche('hirn',ring,[(u-x-breite/2,v-y) for u,v,_ in ring])
        for c,d in zip(links[1],rechts[1]):
            laengs([c[0],a[0],b[0],d[0]])
            laengs([a[-1],c[-1],d[-1],b[-1]])
            a,b = c,d
        ring = [a[-1],a[0],b[0],b[-1]]
        n.flaeche('hirn',ring,[(u-x-breite/2,v-y) for u,v,_ in ring])
        links = rechts
    kante(links,False)


def laubenfeld(n, breite, ende=False, anfang=False, feld=None):
    l = n.b['laube']
    t, d, a, p, h = (l[k] for k in ('tiefe','diele','holm','pfosten','bruestung'))
    y = -t+p/2
    if n.stufe == 2:
        n.box('brett',(breite/2,y,h/2),(breite,p,h))
        n.box('holz',(breite/2,-t/2,d/2),(breite,t,d))
        return
    count = 1 if n.stufe else round(t/l['brett'])
    if n.b.get('spiel',{}).get('runde') == 2:
        _falzbohlen(n, breite, t, d, count, anfang, ende)
    else:
        for i in range(count):
            n.box('holz',(breite/2,-(i+.5)*t/count,d/2),(breite,t/count-n.fugen,d))
    # Pfosten zwischen den durchlaufenden Holmen, keine deckungsgleichen Stirnflächen.
    n.box('holz',(p/2,y,d+h/2),(p,p,h-2*a),True)
    for z in (d+a/2,d+h-a/2):
        n.box('brett',(breite/2,y,z),(breite,p,a),True)
    if ende:
        n.box('holz',(breite-p/2,y,d+h/2),(p,p,h-2*a),True)
    frei = breite-(2 if ende else 1)*p
    holz = n.b['spiel']['laubenholz'] if feld is not None else None
    count = 1 if n.stufe and not holz else round(frei/l['brett'])
    fuge = holz['fugeM'] if holz else n.fugen
    fehlt = feld in holz['fehlstellen'] if holz else n.bruch
    w = frei/count
    for i in range(count):
        if fehlt and i == count//2 and count > 1:
            continue
        neu = n.flick and count*.2 <= i <= count*.8
        stoff = 'frisch' if neu else 'brett'
        mitte = y+n.rng.uniform(-1,1)*n.fugen
        if not n.stufe and holz:
            _bruestungsbrett(n,stoff,p+w*i+fuge/2,mitte,d+a,w-fuge,d,h-2*a)
        else:
            n.box(stoff,(p+w*(i+.5),mitte,d+h/2),(w-fuge,d,h-2*a),achse=2)


def balkenkopf(n):
    l = n.b['laube']
    b, t, a = l['balken'], l['tiefe']+l['kopf'], l['einband']
    if n.bruch:
        t -= l['kopf']*.65
    # Nach dem Hobeln auch das freie Ende unregelmäßig brechen. Am
    # beschädigten Kopf sitzt der größte Ausbruch an der feuchten Unterkante.
    rueck = n.fase*(3 if n.bruch else 1.4)
    n.box('holz',(0,(a-t+rueck)/2,-b/2),(b,a+t-rueck,b),True,1,True)
    if not n.stufe:
        _,ring,_ = n.flaechen[0]
        ende = []
        for x,_,z in ring:
            scharte = n.bruch and z < -b*.8 and x < 0
            k = 1-(.24 if scharte else n.fase/b*n.rng.uniform(1,2.4))
            ende.append((x*k,-t,(z+b/2)*k-b/2))
        n.flaechen[0] = ('hirn',ende,[(x,z+b/2) for x,_,z in ende])
        for i in range(len(ring)):
            n.flaeche('holz',[ring[i-1],ring[i],ende[i],ende[i-1]])
        if n.b['spiel'].get('runde')==2:
            _schwundriss(n,0,2)
    if n.flick:
        n.box('eisen',(0,-t+b/2,-b/2),(b+n.fugen,b/4,b+n.fugen))


def balken(n, laenge, b, h, auflage=False):
    n.box('holz',(laenge/2,0,0),(laenge,b,h),True,0,True,nur_vorne=auflage)
    if n.flick:
        # Eingestemmtes Ersatzstück, mit zwei Holznägeln gesichert.
        w = min(b*2,laenge/3)
        n.box('frisch',(laenge*.18,-b*.48,0),(w,b*.14,h*.45))
        if not n.stufe:
            for x in (-w/3,w/3):
                n.box('hirn',(laenge*.18+x,-b*.55,0),(h*.08,n.fugen*2,h*.08))
    elif n.bruch:
        # Abgestoßene Ecke am freien Kopf, kein angesetzter dunkler Streifen.
        for _,ring,_ in n.flaechen:
            for i,(x,y,z) in enumerate(ring):
                if x == 0 and y < 0 and z < 0:
                    ring[i] = (min(laenge/5,b*.35),y,z)


def pfette(n, laenge):
    p = n.b['dach']['pfette']
    balken(n, laenge, p, p)


def sparren(n, laenge):
    p = n.b['dach']['sparren']
    balken(n, laenge, p*.78, p, auflage=True)


def ortgang(n, laenge):
    d = n.b['dach']
    balken(n, laenge, d['ortgang'], d['sparren']+d['schalung']+d['ziegel'][2])


def blockbalken(n, laenge, hoehe):
    # Die wechselnde Auskragung an der Eckverkämmung steckt in der Zuschnittlänge.
    balken(n, laenge, n.b['holz']['block'], hoehe)


def giebelbrett(n, breite, links, rechts):
    d = n.b['holz']['schalung']
    kurz = min(d, min(links,rechts)*.12) if n.bruch else 0
    p = [(0,0,kurz),(breite,0,0),(breite,0,rechts),(0,0,links)]
    q = [plus(v,(0,d,0)) for v in p]
    stoff = 'frisch' if n.flick else 'brett'
    n.werkstueck.update(dict.fromkeys(range(6),0))
    n.flaeche(stoff,p)
    n.flaeche(stoff,q[::-1])
    for i in range(4):
        n.flaeche(stoff,[p[i-1],q[i-1],q[i],p[i]])


def sockelstein(n):
    s = n.b['stein']
    b, h, t = s['breite'], s['hoehe'], s['tiefe']
    stoff = 'nagelfluh' if n.flick else 'feldstein'
    # Gespaltene Stirn, abgeschlagene obere Kante, flaches Lager.
    hw = (b-n.fugen)/2
    def profil(x):
        oben = h*n.rng.uniform(.78,.97)
        if n.bruch and x > 0:
            oben *= .57
        vorn = -t*n.rng.uniform(.28,.50)
        return [(x,vorn,0),(x,t/2,0),(x,t/2,oben),(x,0,oben),(x,vorn,oben-t*.46)]
    links,rechts = profil(-hw),profil(hw)
    n.flaeche(stoff,links[::-1])
    n.flaeche(stoff,rechts)
    for i in range(len(links)):
        n.flaeche(stoff,[links[i-1],links[i],rechts[i],rechts[i-1]])


def hausecke(n):
    s = n.b['stein']
    t, h = s['tiefe'], s['hoehe']
    for i in range(2 if n.bruch else 3):
        a,b = s['breite'], t
        if i%2:
            a,b = b,a
        n.box('kalk' if n.flick and i == 1 else 'feldstein',
              ((a-t)/2,(b-t)/2,h*(i+.5)), (a,b,h),True)


def falzziegel(n, b, l, innen=False):
    """Seitlicher Falz, Deckfläche und freie Tropfnase. Rückseite liegt in der Schalung."""
    d = n.b['dach']
    h, f = d['ziegel'][2], d['falz']
    # Der Falz verläuft am überdeckten Kopf auf Null. Die vier Punkte
    # der Nase brauchen dort nur noch zwei Gegenpunkte auf der Schalung.
    spitze = f*(.19 if n.bruch else n.rng.uniform(.85,1.15))
    links,grat,kehle,rechts = (0,0,h),(b*.13,0,h+spitze),(b*.26,0,h),(b,0,h)
    oben,ende = (0,l,0),(b,l,0)
    stoff = 'ersatzton' if n.flick else 'ziegel'
    if innen:
        # Gleiche Deckebene und Tropfnase. Die Moospolster sitzen jenseits
        # des Falzes (u >= 0,3). UV der Deckfläche für den Grat im Spiel.
        n.flaeche(stoff,[links,rechts,ende,oben],[(0,0),(1,0),(1,1),(0,1)])
        n.flaeche(stoff,[(0,0,0),(b,0,0),rechts,links])
        return
    n.flaeche(stoff,[links,grat,oben])
    n.flaeche(stoff,[grat,kehle,oben])
    n.flaeche(stoff,[kehle,rechts,ende,oben])
    n.flaeche(stoff,[(0,0,0),(b,0,0),rechts,links])
    n.flaeche(stoff,[kehle,grat,links])


def firstziegel(n, laenge, anfang, ende):
    """Gewölbte Schale, die Muffe übergreift das schmale Ende des Nachbarn."""
    d = n.b['dach']
    r = d['first']
    # Die Aufstandslinien beiderseits bleiben durchgehend auf der Schalung.
    # Der Rand der Muffe steht eine halbe Falzhöhe über dem schmalen Ende.
    def bogen(x,h):
        return [(x,y*r,z*h) for y,z in ((-1,0),(-.69,.67),(0,1),(.69,.67),(1,0))]
    links,rechts = bogen(0,r+d['falz']/2),bogen(laenge,r)
    for i in range(4):
        n.flaeche('ziegel',[links[i],rechts[i],rechts[i+1],links[i+1]])
    if anfang:
        n.flaeche('ziegel',links)
    else:
        klein = bogen(0,r)
        n.flaeche('ziegel',[links[0],links[1],klein[1]])
        for i in (1,2):
            n.flaeche('ziegel',[links[i],links[i+1],klein[i+1],klein[i]])
        n.flaeche('ziegel',[links[3],links[4],klein[3]])
    if ende:
        n.flaeche('ziegel',rechts[::-1])


def moospolster(n, b, l, variante):
    """Gedrungene Polster an der Tropfnase. Der Saum folgt der Pfannenoberseite."""
    h = n.b['dach']['ziegel'][2]
    def punkt(u,v,z):
        return b*u,l*v,h*(1-v)+z
    mitte = punkt(n.rng.uniform(.49,.81),.07,h*n.rng.uniform(.6,1.56))
    ring = [punkt(n.rng.uniform(.3,.42),.001,0),punkt(.87,.001,0),
            punkt(.98,.06,0),punkt(.83,.14,0),punkt(.52,n.rng.uniform(.15,.26),0),
            punkt(.31,.09,0)]
    for i in range(len(ring)):
        n.flaeche('moos',[ring[i-1],ring[i],mitte])


def wellblechflicken(n, b, l):
    d = n.b['dach']
    t, h = d['blech'], d['falz']
    zahl = round(b/d['welle'])*4
    if n.stufe:
        n.box('rost',(b/2,l/2,h/2),(b,l,h))
        return
    def punkt(i,y):
        z = h*(1-math.cos(i*math.pi/2))
        if n.bruch and i < zahl*.2 and y == 0:
            z += h*4*(1-i/(zahl*.2))
        return i*b/zahl,y,z
    for i in range(zahl):
        stoff = 'zink' if n.flick and i > zahl*.65 else 'rost'
        p = [punkt(i,0),punkt(i+1,0),punkt(i+1,l),punkt(i,l)]
        q = [plus(v,(0,0,t)) for v in p]
        n.flaeche(stoff,q)
        n.flaeche(stoff,p[::-1])
        for a in (0,2):
            n.flaeche(stoff,[p[a],p[a+1],q[a+1],q[a]])
        if i in (0,zahl-1):
            a = 3 if i == 0 else 1
            n.flaeche(stoff,[p[a],p[(a+1)%4],q[(a+1)%4],q[a]])


def fassplatte(b):
    """Die oberen 4 cm des Steins liegen frei (halbe Steintiefe als Setzung)."""
    return b['stein']['tiefe']/2 if b.get('spiel',{}).get('runde') == 2 else 0


# D1759: Kosinus und Sinus von i·30° als feste Zahlen. `math.cos` rundet je Prozessor anders, und an den 45° geneigten
# Rinneisen entscheidet die letzte Stelle über die UV-Achse. So entsteht überall die ausgelieferte Datei.
RINNENBOGEN = ((1, 0), (.8660254037844387, .49999999999999994), (.5000000000000001, .8660254037844386),
               (6.123233995736766e-17, 1), (-.49999999999999983, .8660254037844387),
               (-.8660254037844387, .49999999999999994), (-1, 1.2246467991473532e-16))


def rinne(n, laenge, ausladung, hoehe, zum_fass):
    """Öffnung nach oben. Beide Äste entwässern zur Fallrohrmündung."""
    g = n.b['rinne']
    r, x, a, t = g['radius'], g['x']+n.b['ueberstand'], g['schelle'], g['rohr']
    def z(u):
        return (abs(u-x)-(laenge-x))*g['gefaelle']
    if n.stufe:
        n.box('zink',(laenge/2,0,-r/2),(laenge,2*r,r))
    else:
        def bogen(u,i,rad):
            c, s = RINNENBOGEN[i]
            return u, -rad*c, z(u)-rad*s
        if not t < x < laenge-t:
            raise ValueError('Kein Platz für den Ablauf in der Rinne')
        for start,ende in [(0,x-t),(x-t,x),(x,x+t),(x+t,laenge)]:
            for i in range(6):
                if start in (x-t,x) and i in (2,3):
                    continue
                n.flaeche('rost' if n.bruch and i < 3 else 'zink',
                          [bogen(start,i,r),bogen(ende,i,r),bogen(ende,i+1,r),bogen(start,i+1,r)])
        for u,richtung in ((0,-1),(laenge,1)):
            n.flaeche('zink',[bogen(u,i,r) for i in range(7)][::richtung])
        zahl = math.ceil(laenge/g['abstand'])
        for j in range(zahl):
            u = (j+.5)*laenge/zahl
            # Das Rinneisen greift an der Schalung ein. Am tiefsten Punkt
            # liegt die Zinkrinne auf dem Eisen statt 4 mm darüber.
            def eisen(x,i):
                sitzt = i == 3 and n.b.get('spiel',{}).get('runde') == 2
                return bogen(x,i,r if sitzt else r+a/8)
            for i in range(6):
                n.flaeche('eisen',[eisen(u-a/2,i),eisen(u+a/2,i),
                                   eisen(u+a/2,i+1),eisen(u-a/2,i+1)])
            n.box('eisen',(u,r,z(u)/2),(a,a,abs(z(u))+a*2))
    # Das Fallrohr läuft außen am letzten Querbalken des Giebels vorbei.
    if g['wandabstand'] <= n.b['laube']['balken']/2+t:
        raise ValueError('Fallrohr schneidet den Balkenkopf an der Hausecke')
    ziel = ausladung-g['wandabstand']
    austritt = n.b['vorplatz']['fass'][1]+fassplatte(n.b)+2*t if zum_fass else g['knie']*.64
    mund = ausladung-n.b['vorplatz']['fassstand'] if zum_fass else ziel-t*3
    punkte = [(x,0,z(x)-r*1.7),(x,0,z(x)-g['knie']), (x,ziel,z(x)-2*g['knie']),
              (x,ziel,-hoehe+austritt+g['knie']), (x,mund,-hoehe+austritt)]
    if n.stufe:
        punkte[0] = (x,0,-r)
        for p,q in zip(punkte,punkte[1:]):
            n.stab('zink',p,q,t,5)
        return
    # Offener Trichter, anschließend Gehrungsschnitte in den Winkelhalbierenden.
    # Kein Deckel im Rohr oder an der Mündung über dem Fass.
    winkel = [math.atan2(q[1]-p[1],p[2]-q[2]) for p,q in zip(punkte,punkte[1:])]
    def ring(j,radius):
        vor = winkel[max(0,j-1)]
        nach = winkel[min(j,len(winkel)-1)]
        mitte = (vor+nach)/2
        def punkt(i):
            phi = math.tau*i/8
            abstand = radius*math.sin(phi)/math.cos((nach-vor)/2)
            return plus(punkte[j],(radius*math.cos(phi),abstand*math.cos(mitte),
                                    abstand*math.sin(mitte)))
        return [punkt(i) for i in range(8)]
    def mantel(stoff,oben,unten):
        for i in range(8):
            n.flaeche(stoff,[oben[i-1],unten[i-1],unten[i],oben[i]])
    rand = [bogen(x+t,3,r),bogen(x+t,4,r),bogen(x,4,r),bogen(x-t,4,r),
            bogen(x-t,3,r),bogen(x-t,2,r),bogen(x,2,r),bogen(x+t,2,r)]
    mantel('zink',rand,ring(0,t))
    for j,w in enumerate(winkel):
        mantel('rost' if n.flick and j == 1 else 'zink',ring(j,t),ring(j+1,t))
        if j:
            # Muffe vom Knick in Richtung des austretenden Rohres.
            manschette = ring(j,t+a/8)
            mantel('eisen',ring(j,t),manschette)
            mantel('eisen',manschette,[plus(p,(0,a*math.sin(w),-a*math.cos(w))) for p in manschette])
    for h in (.3,.65):
        n.stab('eisen',(x,ziel,-hoehe*h),
               (x-min(g['x'],0)+t,ausladung+t,-hoehe*h),a/2,6)


def kamin(n, breite, hoehe):
    h = n.b['dach']['hut']
    n.box('nagelfluh' if n.bruch else 'kalk',(0,0,hoehe/2),(breite,breite,hoehe),True)
    n.box('feldstein',(0,0,hoehe),(breite+h,breite+h,h),True)
    if not n.stufe:
        for s in (-1,1):
            n.box('rost',(s*breite*.39,0,hoehe+h),(h,breite*.75,h*2))
        n.box('zink' if n.flick else 'eisen',(0,0,hoehe+2*h),(breite+2*h,breite+2*h,h/3),True)


def vorplatz(n):
    """Bank samt Wolldecke. Die Axt steckt mit der Schneide im Hackstock."""
    v = n.b['vorplatz']
    b, t, h = v['bank']
    a, d = v['spalt'], n.b['laube']['diele']
    y = -a-t/2
    for s in (-1,1):
        for k in (-1,1):
            n.box('holz',(s*b*.38,y+k*t*.34,(h-d)/2),(2*d,2*d,h-d),True,2,True)
        n.box('holz',(s*b*.38,-a,v['lehne']/2),(d,d,v['lehne']),True)
    # Je eine Sitzbohle über dem vorderen und hinteren Beinpaar.
    for seite in (-1,1):
        n.box('brett',(0,y+seite*t/4,h-d/2),(b,(t-n.fugen)/2,d),True,0,True)
    n.box('brett',(0,-a-d,v['lehne']-2*d),(b,d,4*d),True,0,True)
    # Versenkte Vierkantnägel in die Lehnenstützen.
    for seite in (-1,1):
        for hoehe in (1,3):
            n.stab('eisen',(seite*b*.38,-a-d,v['lehne']-hoehe*d),
                   (seite*b*.38,-a-1.6*d,v['lehne']-hoehe*d),d*.2,5)
    # Tuch über der Lehne, auf dem Sitz und über der vorderen Rundung.
    # Die Auflage begrenzt die Falten nach unten. Freie Enden hängen im Lot.
    l, w = v['lehne'], v['wolle']
    hinten, vorne, sitz = -a-d/2, -a-1.5*d, -a-t
    weg = [(hinten+2*w,h+d,1,0), (hinten+2*w,l-d/2,1,0),
           (hinten+w,l,1,0), (hinten,l,0,1), (vorne,l,0,1),
           (vorne-w,l,-1,0), (vorne-2*w,l-d/2,-1,0),
           (vorne-d,h+2*d,-1,.3), (vorne-2*d,h+d/2,-.7,.7),
           (vorne-3*d,h,0,1), (sitz+d,h,0,1), (sitz,h,0,1),
           (sitz-w,h,-1,0), (sitz-2*w,h-d,-1,0),
           (sitz-3*w,h*.65,-1,0), (sitz-2*w,h*.39,-1,0)]
    zahl = 24
    def falte(i,j):
        u,z,du,dz = weg[j]
        k = i/zahl
        f = w*(2.5+1.72*math.sin(22*k+j*.31)+.75*math.cos(39*k-j*.19))
        if j >= 13:
            f += d*(j-12)/3*(1+math.sin(16*k+.3*j))*.41
        if not du:
            f = max(0,f-w)  # Täler liegen auf, nur die Falten stehen ab.
        if j == len(weg)-1:
            z += d*(2.35*(k-.5)+.52*math.cos(k*6)+.25*math.sin(k*17))
        x = -b*.31+v['decke']*k+d*(.3*math.sin(k*9+j*.42)+j*.22)
        return x,u+du*f,z+dz*f
    for i in range(zahl):
        for j in range(len(weg)-1):
            n.flaeche('borte' if i in (2,4,19,21) else 'stoff',
                      [falte(i,j),falte(i+1,j),falte(i+1,j+1),falte(i,j+1)])
        x,u,z = falte(i,len(weg)-1)
        n.stab('stoff',(x,u,z),(x+n.rng.uniform(-w,w),u,z-v['fransen']*n.rng.uniform(.55,1)),w*.46,3)

    r,h = v['klotz']
    x = b/2+a+r
    # Der Stamm verjüngt sich. Fuß und Hirnschnitt behalten eine plane
    # Stand- bzw. Arbeitsfläche, die Rinde folgt denselben Mantellinien.
    beginn = len(n.flaechen)
    n.stab('rinde',(x,y,0),(x,y,h),r,19,True)
    for _,ring,_ in n.flaechen[beginn:]:
        for i,(u,vv,z) in enumerate(ring):
            phi = math.atan2(vv-y,u-x)
            faktor = 1+.08*math.sin(5*phi)+.045*math.cos(7*phi)-.1*z/h
            ring[i] = (x+(u-x)*faktor,y+(vv-y)*faktor,z)
    laenge, kopf = v['axt']
    # Vom Nacken über das Auge bis zur ausladenden dünnen Schneide.
    def querschnitt(hoehe, links, rechts, dicke):
        return [(x+u*kopf,y+k*d*dicke,h+hoehe*kopf)
                for u,k in ((links,-1),(rechts,-1),(rechts,1),(links,1))]
    schnitte = [querschnitt(*masse) for masse in (
        (-.09,-.13,.91,.05),(.12,-.14,.77,.17),(.46,-.20,.46,.39),
        (.84,-.32,.24,.52),(1.04,-.35,.17,.45))]
    n.flaeche('eisen',schnitte[0][::-1])
    for j,(unten,oben) in enumerate(zip(schnitte,schnitte[1:])):
        for i in range(4):
            n.flaeche('eisen' if j else 'schliff',[unten[i-1],unten[i],oben[i],oben[i-1]])
    n.flaeche('eisen',schnitte[-1])
    n.stab('frisch',(x,y,h+kopf*.71),(x+laenge,y,h+kopf*1.83),d*.46,9)
    for i in range(23):
        winkel = n.rng.random()*math.tau
        abstand = r*n.rng.uniform(1.2,2.1)
        u = x+abstand*math.cos(winkel)
        vorn = y+abstand*math.sin(winkel)
        if vorn > -d or (u < b/2+d and vorn > sitz):
            continue
        c,s = math.cos(2*winkel),math.sin(2*winkel)
        n.lage = Lage((u,vorn,0),((c,s,0),(-s,c,0),(0,0,1)))
        n.box('frisch',(0,0,w/2),(n.rng.uniform(.6,1.9)*d,d*.34,w))
    n.lage = Lage()


def _brennholz(n, variante, k, h):
    """Spielprofil in m. Die zwei ebenen Auflagen verhindern Wegrollen.

    Setzung nach den Zielbildern: ein Drittel Rundlinge, sonst radial
    gespaltene Keile mit gekappter Spitze. Rinde sitzt auf dem Kreisbogen,
    die Jahresringe laufen konzentrisch zum Mark des ursprünglichen Stamms.
    """
    if variante%3 == 0:
        # Zehneck, an Stand- und Lastseite bis zur Sehne abgeflacht.
        halber_winkel = math.pi/10
        radius = min(k,h/2/math.cos(halber_winkel))
        lager = math.sqrt(radius**2-(h/2)**2)
        profil = [(-lager,0),(lager,0)]
        for i in (-2,0,2):
            profil.append((radius*math.cos(i*halber_winkel),h/2+radius*math.sin(i*halber_winkel)))
        profil.extend([(lager,h),(-lager,h)])
        profil.extend([(-x,z) for x,z in profil[2:5][::-1]])
        return profil, {0,2,3,4,5,7,8,9}, h/2

    # Der Schnitt durch die Stammachse ergibt die seitlichen Spaltflächen.
    # An der Waldkante bleiben je zwei Facetten vor und nach dem Auflager.
    mark = -n.rng.uniform(.49,.85)*h
    oben = n.rng.uniform(.37,.54)*k
    radius = math.hypot(oben,h-mark)
    rand = math.sqrt(radius**2-k**2)
    unten = -mark*k/rand
    winkel = (math.asin(k/radius)+math.asin(oben/radius))/2
    x,z = radius*math.sin(winkel),mark+radius*math.cos(winkel)
    profil = [(-unten,0),(unten,0),(k,rand+mark),(x,z),(oben,h),
              (-oben,h),(-x,z),(-k,rand+mark)]
    if variante%2:
        profil = [(-u,h-v) for u,v in profil]
        mark = h-mark
    return profil, {3,4,6,7}, mark


def scheit(n, variante):
    """Seitlicher Rindenbogen, gegenüber ein glatter Spalt oder ein zweiter Bogen."""
    r,l = n.b['vorplatz']['scheit']
    h = r*1.5
    k = (math.sqrt(3)*r-n.fugen)/2
    # Die waagerechten Spaltflächen bleiben breit genug für die Last darüber.
    # Das Drehen des Scheits um die Hochachse vertauscht beide Waldkanten.
    def rand():
        return k*n.rng.uniform(.44,.72)
    if n.b.get('spiel',{}).get('runde') == 2:
        h *= n.rng.uniform(.81,1)
        profil, rinde, kern = _brennholz(n,variante,k,h)
        spiegel, mark = 1, 0
        laenge = l*n.rng.uniform(.81,1.13)
    else:
        rund = variante%3 == 0
        profil = [(-rand(),0),(rand(),0),(k,h*n.rng.uniform(.32,.67)),
                  (rand(),h),(-rand(),h)]
        if rund:
            profil.append((-k,h*n.rng.uniform(.31,.7)))
        spiegel = -1 if variante%2 else 1
        profil = [(spiegel*x,z) for x,z in profil]
        laenge = l*n.rng.uniform(.87,1.13)
        mark, kern = n.rng.uniform(-r,r), r
        rinde = {0,2,3,5} if rund else {2,3}
    vorne,hinten = [[(u,y,v) for u,v in profil] for y in (-laenge,0)]
    uv = [(u+mark,v-kern) for u,v in profil]
    n.flaeche('spaltholz',vorne[::spiegel],uv[::spiegel])
    n.flaeche('spaltholz',hinten[::-spiegel],uv[::-spiegel])
    for i in range(len(profil)):
        breite = math.dist(profil[i],profil[i-1])
        ring = [vorne[i],vorne[i-1],hinten[i-1],hinten[i]]
        uv = [(mark,0),(mark+breite,0),(mark+breite,laenge),(mark,laenge)]
        n.flaeche('rinde' if i in rinde else 'frisch',ring[::spiegel],uv[::spiegel])


def efeu(n, wurzel):
    """Eine Wurzel, Haftwurzeln an beiden Wänden und wechselständige Blätter."""
    v = n.b['vorplatz']['efeu']
    r,blatt = v['trieb'],v['blatt']
    h = n.b['geschoss']-n.b['laube']['balken']-blatt
    # Entlang der abgewickelten Ecke, u<0 läuft auf die Giebelwand.
    # Vor den geöffneten Läden bleibt nur der schmale Streifen ganz links.
    rand = min(n.b['raster'])-n.b['fenster']['breite']-2*n.b['laden']['anker']
    frei = rand-2*blatt
    def punkt(u,anteil):
        z = anteil*h
        aus = n.b['stein']['tiefe'] if z < 1.5*n.b['stein']['hoehe'] else r
        return (u-wurzel,-aus,z) if u >= 0 else (-aus-wurzel,-u,z)
    haupt = [(wurzel,0),(wurzel,.07),(.68*frei,.18),(.51*frei,.26),
             (.64*frei,.37),(.43*frei,.46),(.48*frei,.61),(.28*frei,.72),
             (.32*frei,.83),(.25*frei,.92),(.42*frei,1)]
    triebe = [
        haupt,
        [haupt[1],(.95*frei,.13),(1.2*frei,.20),(1.83*frei,.23),(2*frei,.28)],
        [haupt[2],(.26*frei,.25),(.11*frei,.31),(.18*frei,.46),(.06*frei,.51)],
        [haupt[4],(.91*frei,.45),(.83*frei,.52),(.97*frei,.64),(.76*frei,.73)],
        [haupt[6],(0,.64),(-.06*frei,.68),(-.45*frei,.72),(-.91*frei,.84),(-1.63*frei,.92)],
        [haupt[7],(.7*frei,.81),(.78*frei,.9),(1.24*frei,.91),(1.86*frei,.97)],
        [haupt[8],(0,.89),(-.09*frei,.92),(-.53*frei,.97)],
    ]
    for nr,tr in enumerate(triebe):
        for i,((u,v),(uu,vv)) in enumerate(zip(tr,tr[1:])):
            p,q = punkt(u,v),punkt(uu,vv)
            n.stab('rinde',p,q,r*(1-i/len(tr)*.77)*(.51 if nr else 1),3)
            if i%2 and v > .2:
                # Kurze Haftwurzeln laufen in den Putz.
                x,y,z = p
                a = n.b['putz']['oberputz']
                n.stab('rinde',p,(x,a,z) if u >= 0 else (a-wurzel,y,z),r*.32,3)
            for j in range(7):
                t = (j+n.rng.uniform(.28,.78))/7
                x,y,z = [a+(b-a)*t for a,b in zip(p,q)]
                if z < 2*blatt:
                    continue
                # Blattgrund sitzt am Trieb. D373, gefaltete Mittelrippe,
                # seitliche Lappen und eine durch das Eigengewicht geneigte Spitze.
                l = blatt*n.rng.uniform(.82,1.48)
                w = (-1)**j*n.rng.uniform(.18,1.27)
                c,s = math.cos(w), math.sin(w)
                def blattpunkt(dx,dz,aus):
                    a,b = l*(dx*c+dz*s),l*aus
                    return (*((x-b,y-a) if uu < 0 else (x+a,y-b)),z+l*(dx*s-dz*c))
                spitze = blattpunkt(0,.92,.44)
                for k in (-1,1):
                    a = blattpunkt(k*.38,.1,.32)
                    b = blattpunkt(k*.27,.33,.41)
                    d = blattpunkt(k*.43,.56,.52)
                    n.flaeche('efeu',[(x,y,z),a,b])
                    n.flaeche('efeu',[(x,y,z),b,spitze])
                    n.flaeche('efeu',[b,d,spitze])


def geweih(n):
    a = n.b['tuer']['geweih']
    n.stab('horn',(0,0,0),(0,-a*.25,-a*.2),a*.12,6)
    for s in (-1,1):
        def punkt(i):
            return s*a*math.sin(i*.27)*.73,-a*(.2+i*.05),a*(i/6)**2*.81
        for i in range(6):
            n.stab('horn',punkt(i),punkt(i+1),a*(.06-i*.009),5)
            if i in (1,3,4):
                n.stab('horn',punkt(i),plus(punkt(i),(s*a*.24,-a*.1,a*.22)),a*.023,5)


def regentonne(n):
    v = n.b['vorplatz']
    r,h = v['fass']
    t = n.b['laden']['eisen']
    fuss = fassplatte(n.b)
    if fuss:
        n.stab('nagelfluh',(0,0,0),(0,0,fuss),r+fuss,14)
    for i in range(14):
        w = i*math.tau/14
        c,s = math.cos(w), math.sin(w)
        n.lage = Lage((c*r,s*r,fuss),((-s,c,0),(-c,-s,0),(0,0,1)))
        n.box('daube',(0,0,h/2),(2*r*math.tan(math.pi/14),t*3,h))
        for z in (.14,.53,.9):
            n.box('eisen',(0,-t*1.5,z*h),(2*(r+2*t)*math.tan(math.pi/14),t,t*4))
    n.lage = Lage()
    n.stab('dunkel',(0,0,fuss),(0,0,fuss+h*.8),r-t,14)


def aussparen(x0,x1,y0,y1,loch):
    """Rechteckreste rings um den Kamin, in der geneigten Dachfläche."""
    if not loch or x1 <= loch[0] or x0 >= loch[1] or y1 <= loch[2] or y0 >= loch[3]:
        yield x0,x1,y0,y1
        return
    a,b,c,d = loch
    for links,rechts,unten,oben in ((x0,a,y0,y1),(b,x1,y0,y1),
                                     (max(x0,a),min(x1,b),y0,c),(max(x0,a),min(x1,b),d,y1)):
        if rechts > links and oben > unten:
            yield links,rechts,unten,oben


def schalung(n, breite, lauf, loch):
    d = n.b['dach']
    s,t = d['sparren'], d['schalung']
    for a,b,c,e in aussparen(0,breite,0,lauf,loch):
        # Geschlossene Brettlage quer über den Sparren. In den
        # Fernstufen vertritt weiterhin der Deckbelag die Dachhaut.
        zahl = 1 if n.stufe else math.ceil((e-c)/n.b['holz']['giebelbrett'])
        mass = (e-c)/zahl
        for i in range(zahl):
            n.box('ziegel' if n.stufe else 'holz',((a+b)/2,c+(i+.5)*mass,s+t/2),(b-a,mass,t),achse=0)
    if loch:
        a,b,c,e = loch
        # Aufgekantete Zinkschürze deckt den Rand der Aussparung ab.
        r = d['hut']
        for y in (c,e):
            n.box('zink',((a+b)/2,y,s+t+d['falz']),(b-a+2*r,r,2*d['falz']))
        for x in (a,b):
            n.box('zink',(x,(c+e)/2,s+t+d['falz']),(r,e-c,2*d['falz']))
