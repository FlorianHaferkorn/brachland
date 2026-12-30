"""Zuschnitt und Fügefolge. Keine Blender-Abhängigkeit, auch die Fernstufen sind Netze."""
from __future__ import annotations

import math
import random
from collections import Counter
from dataclasses import dataclass

import teile
from netz import Netz, Lage, X, Y, Z, mal, plus
from wand import wand


@dataclass
class Einbau:
    art: str
    fassung: str
    netz: Netz
    lage: Lage
    traeger: tuple
    fuellung: int | None


class Bau:
    def __init__(self, blatt: dict, stufe: int):
        self.b = blatt
        self.stufe = stufe
        self.teile = []
        self.vorrat = {}
        self.anzahl = Counter()
        self.deckung = random.Random(blatt['saat'])
        self.oeffnungen = []
        self.laeden = []
        self.last = []
        self.muster = {}

    def setze(self, art, ort, traeger, funktion, *masse, achsen=(X,Y,Z), fuellung=None):
        """Gleiche Zuschnitte einer Fassung teilen sich genau ein Netz."""
        b = self.b
        if art in b['fassungen']:
            self.muster.setdefault(art,(funktion,masse))
        liste = b['fassungen'].get(art, ['heil'])
        # Die Pfannenliste gibt Häufigkeiten an, keine diagonalen Wiederholungen.
        fassung = self.deckung.choice(liste) if art == 'Falzziegel' else liste[self.anzahl[art] % len(liste)]
        if fassung not in ('heil','geflickt','kaputt'):
            raise ValueError(f'{art}: unbekannte Fassung {fassung}')
        self.anzahl[art] += 1
        schluessel = art, fassung, repr(masse[1:] if funktion is wand else masse)
        if schluessel not in self.vorrat:
            netz = Netz(b,self.stufe,fassung,f"{b['saat']}/{schluessel}")
            funktion(netz,*masse)
            if not netz.flaechen:
                raise ValueError(f'{art} ohne Geometrie')
            self.vorrat[schluessel] = netz
        teil = Einbau(art, fassung, self.vorrat[schluessel], Lage(ort,achsen),
                      traeger if isinstance(traeger,tuple) else (traeger,), fuellung)
        self.teile.append(teil)
        return len(self.teile)-1

    def quader(self, art, ort, traeger, stoff, mass, achsen=(X,Y,Z)):
        return self.setze(
            art,ort,traeger,lambda n,s,m: n.box(s,(0,0,0),m,True),stoff,mass,achsen=achsen)


def oeffnung(a, lage, x, z, wand_id, tuer=False, zu=False, dicke=None, ausgang=False):
    b = a.b
    f = b['tuer' if tuer else 'fenster']
    w = f['breite']
    ort = lage.punkt((x,0,z))
    nr = len(a.oeffnungen)
    unten = f['oben'] if ausgang else 0
    a.oeffnungen.append((Lage(plus(ort,(0,0,-unten)),lage.achsen), w, f['hoehe']+unten, dicke or b['mauer']))
    if tuer:
        a.setze('Haustuer',ort,wand_id,teile.haustuer,achsen=lage.achsen,fuellung=nr)
        return
    a.setze('Fenster',ort,wand_id,teile.fenster,zu,ausgang,achsen=lage.achsen,fuellung=nr)
    if zu or a.stufe == 2:
        return
    l = b['laden']
    h = f['hoehe']-f['bank']-3*l['luft']
    for s in (-1,1):
        p = lage.punkt((x+s*(w/2+l['anker']),-l['achse'],z+f['hoehe']-l['luft']-h/4))
        erdgeschoss = not a.stufe and b['spiel'].get('runde')==2 and z<b['geschoss']
        idx = a.setze('Klappladen',p,wand_id,teile.klappladen,s,erdgeschoss,achsen=lage.achsen)
        a.laeden.append((idx,nr,s))


def holzstapel(a, lage, mitte, raster):
    """Scheite einzeln auflegen. Seitlich versetzte Fugen ohne freien Überhang."""
    zahl, reihen = raster
    r,_ = a.b['vorplatz']['scheit']
    zufall = random.Random(f"{a.b['saat']}/Scheite/{mitte}")
    vor = [None]*zahl
    spiel = a.b.get('spiel',{}).get('runde') == 2
    auflage = [0.]*zahl
    # Unterschiedliche Durchmesser versetzen die Lagerhöhen. Auch zu
    # Nachbarscheiten anderer Lagen bleibt deshalb mindestens 1/5 Fuge.
    schritt = math.sqrt(3)*r
    streuung = .4*a.b['holz']['fuge']/schritt if spiel else .032
    for j in range(reihen):
        # Versatz in der ganzen Lage, damit keine benachbarten Rinden
        # ineinanderlaufen. Höchstens 6,4 % Rastermaß zwischen zwei Lagen.
        versatz = zufall.uniform(-streuung,streuung)
        for i in range(zahl):
            # In den obersten Lagen einzelne Randstücke weglassen.
            if j >= reihen-2 and i in (0,zahl-1) and (vor[i] is None or zufall.random() < .6):
                vor[i] = None
                continue
            x = mitte + (i-(zahl-1)/2+versatz)*math.sqrt(3)*r
            y = -a.b['stein']['tiefe']-r*zufall.random()
            ort = lage.punkt((x,y,auflage[i] if spiel else j*1.5*r))
            variante = zufall.randrange(24 if spiel else 12)
            vor[i] = a.setze('Scheit',ort,vor[i],teile.scheit,variante,achsen=lage.achsen)
            if spiel:
                stirn = a.teile[vor[i]].netz.flaechen[0][1]
                auflage[i] += max(p[2] for p in stirn)


def rumpf(a):
    b, setze = a.b, a.setze
    m, l, w, g = b['mauer'], b['laenge'], b['breite']/2, b['geschoss']
    f, t, holz = b['fenster'], b['tuer'], b['holz']
    d = holz['block']
    sued = Lage((0,-w,0))
    west = Lage((0,w,0),(mal(Y,-1),X,Z))
    nord = Lage((l,w,0),(mal(X,-1),mal(Y,-1),Z))
    ost = Lage((l,-w,0),(Y,mal(X,-1),Z))
    laengen = (l,2*w,l,2*w)
    seiten = (sued,west,nord,ost)
    mauern = []
    for i, (seite,lage) in enumerate(zip(('sued','west','nord','ost'),seiten)):
        rand = m if i%2 else 0
        xs = (b['raster'],[w],[],[])[i]
        loecher = []
        for x in xs:
            tuer = i == 0 and x == t['x']
            teil = t if tuer else f
            z = 0 if tuer else f['bruestung']
            r = teil['breite']/2
            loecher.append((x-r-rand,x+r-rand,z,z+teil['hoehe']))
        idx = setze('Mauer',lage.punkt((rand,0,0)),None,wand,b,laengen[i]-2*rand,
                    loecher,seite,achsen=lage.achsen)
        mauern.append(idx)
        for x, (_,_,z,_) in zip(xs,loecher):
            oeffnung(a,lage,x,z,idx,z == 0,x in b['vernagelt'])
        if a.stufe == 0:
            s = b['stein']['breite']
            if not i%2:
                setze('Hausecke',lage.ort,idx,teile.hausecke,achsen=lage.achsen)
                ecke = seiten[3-i]
                setze('Hausecke',ecke.ort,idx,teile.hausecke,achsen=ecke.achsen)
            for k in range(1,math.floor(laengen[i]/s)-1):
                u = (k+.5)*s
                if any(c-s/2 < u-rand < e+s/2 and z == 0 for c,e,z,_ in loecher):
                    continue
                setze('Sockelstein',lage.punkt((u,0,0)),idx,teile.sockelstein,achsen=lage.achsen)
    if a.stufe == 2:
        block = a.quader('Blockbau',(l/2,0,(g+b['traufe'])/2),mauern[0],'holz',(l,2*w,b['traufe']-g))
        for x in b['raster']:
            oeffnung(a,sued,x,g+f['oben'],block,dicke=d)
        a.quader('Laubenband',(l/2,-w-b['laube']['tiefe']/2,g),block,'brett',
                 (l,b['laube']['tiefe'],b['laube']['diele']))
        a.quader('Brüstung',(l/2,-w-b['laube']['tiefe'],g+b['laube']['bruestung']/2),block,
                 'brett',(l,b['laube']['holm'],b['laube']['bruestung']))
        # Die Giebellaube und ihr Fenster bleiben auch nachts beim Wechsel stehen.
        laube = b['laube']
        oeffnung(a,west,laube['zugang'][1],g+f['oben'],block,dicke=d)
        a.quader('Laubenband',(-laube['tiefe']/2,0,g),block,'brett',(laube['tiefe'],2*w,laube['diele']))
        a.quader('Brüstung',(-laube['tiefe'],0,g+laube['bruestung']/2),block,
                 'brett',(laube['holm'],2*w,laube['bruestung']))
        return [block]
    # Blocklagen laufen wechselweise durch die Ecke. Auf Fensterhöhe nur die Pfeiler.
    anzahl = holz['lagen']
    h = (b['traufe']-g)/anzahl
    if any(abs(u/h-round(u/h)) > 1e-6 for u in (f['oben'],f['hoehe'])):
        raise ValueError('OG-Fenster müssen auf ganzen Balkenlagen sitzen')
    oben = []
    zugang = b['laube']['zugang']
    if zugang[0] not in b['raster'] or not f['breite']/2+d < zugang[1] < 2*w-f['breite']/2-d:
        raise ValueError('Laubenzugänge passen nicht zum Raster oder zum Giebel')
    fensterreihen = (b['raster'],[zugang[1]],[],[])
    for i,lage in enumerate(seiten):
        vor = [mauern[i]]
        for k in range(anzahl):
            z = g+(k+.5)*h
            start = -holz['vorkopf'] if (k+i)%2 == 0 else d
            ende = laengen[i]-start
            kanten = [start]
            for x in fensterreihen[i]:
                if (x == zugang[i] or z-g > f['oben']) and z-g < f['oben']+f['hoehe']:
                    kanten.extend([x-f['breite']/2,x+f['breite']/2])
            kanten.append(ende)
            lage_ids = []
            for u,v in zip(kanten[::2],kanten[1::2]):
                lage_ids.append(setze('Blockbalken',lage.punkt((u,d/2,z)),tuple(vor),
                                      teile.blockbalken,round(v-u,8),h,achsen=lage.achsen))
            vor = lage_ids
        oben.append(vor[0])
        traeger = tuple(j for j,t in enumerate(a.teile) if t.art == 'Blockbalken'
                        and t.lage.achsen == lage.achsen)
        for x in fensterreihen[i]:
            oeffnung(a,lage,x,g+f['oben'],traeger,dicke=d,ausgang=x == zugang[i])
    if a.stufe == 0:
        v = b['vorplatz']
        setze('Bank und Hackstock',(v['bankachse'],-w,0),None,teile.vorplatz)
        setze('Regentonne',(b['rinne']['x'],-w-b['vorplatz']['fassstand'],0),None,teile.regentonne)
        setze('Geweih',(t['x']-t['breite'], -w,t['hoehe']-f['sturz']),mauern[0],teile.geweih)
        holzstapel(a,west,v['stapelachse'],v['stapel'])
        naechstes = min((x for x in b['raster'] if x > t['x']),default=l)
        links = t['x']+t['breite']/2+2*f['stock']
        rechts = naechstes-f['breite']-2*b['laden']['anker']
        if (v['tuerstapel'][0]+.1)*math.sqrt(3)*v['scheit'][0] > rechts-links:
            raise ValueError('Holzstapel passt nicht zwischen Haustritt und Laden')
        holzstapel(a,sued,(links+rechts)/2,v['tuerstapel'])
        for x in v['efeu']['wurzeln']:
            setze('Efeu',sued.punkt((x,0,0)),None,teile.efeu,x)
    for i in (0,1):
        lage = seiten[i]
        laenge = laengen[i]
        felder = round(laenge/b['laube']['feld'])
        feld = laenge/felder
        koepfe = []
        for j in range(felder+1):
            # Die Eckbalken liegen noch auf dem Mauerwerk der Längsseite auf.
            u = j*feld
            traeger = mauern[i] if not i or 0 < j < felder else mauern[2 if j == 0 else 0]
            koepfe.append(setze('Balkenkopf',lage.punkt((u,0,g)),traeger,
                                teile.balkenkopf,achsen=lage.achsen))
        # Außenständer des Westgiebels. Jeder Kopf bleibt auch in der
        # Mauer eingebunden. Der Stein trennt das Hirnholz vom nassen Boden.
        lbc = b['laube']
        if i == 1:
            p = lbc['pfosten']
            x = b['ueberstand']-p
            h = b['stein']['hoehe']
            obenauf = g-lbc['balken']
            for j in (0,felder//2,felder):
                u = j*feld
                stein = a.quader('Ständerfuß',lage.punkt((u,-x,h/2)),None,
                                 'nagelfluh',(2*p,2*p,h),lage.achsen)
                stuetze = a.quader('Laubenständer',lage.punkt((u,-x,(h+obenauf)/2)),stein,
                                    'holz',(p,p,obenauf-h),lage.achsen)
                a.last.append((koepfe[j],(stuetze,)))
        for j in range(felder):
            # Nur die freien Stirnseiten der durchgehenden Falzbohlen schließen.
            anfang = (j == 0, a.anzahl['Laubenfeld']) if b.get('spiel',{}).get('runde') == 2 else ()
            idx = setze('Laubenfeld',lage.punkt((j*feld,0,g)),tuple(koepfe[j:j+2]),
                        teile.laubenfeld,feld,j == felder-1,*anfang,achsen=lage.achsen)
            a.last.append((idx,tuple(koepfe[j:j+2])))
            if j in (0,felder-1):
                # Stirngeländer mit eigenem inneren und äußeren Pfosten.
                p,tiefe,holm = lbc['pfosten'],lbc['tiefe'],lbc['holm']
                u = p/2 if not j else laenge-p/2
                h = lbc['bruestung']
                pfosten = a.quader('Endpfosten',lage.punkt((u,-d-p/2,g+lbc['diele']+h/2)),
                                   idx,'holz',(p,p,h),lage.achsen)
                if i == 1:
                    # An beiden äußeren Fußpfetten bis zur Unterkante anschließen.
                    grund = g+lbc['diele']
                    quer = 1.5*p if not j else laenge-1.5*p
                    a.quader('Giebelstütze',lage.punkt((quer,-x,(grund+b['traufe'])/2)),idx,
                             'holz',(p,p,b['traufe']-grund),lage.achsen)
                for anteil in (.48,1):
                    a.quader('Querholm',lage.punkt((u,-(tiefe+d)/2,g+lbc['diele']+h*anteil-holm/2)),
                             (idx,pfosten),'brett',(holm,tiefe-d-2*p,holm),lage.achsen)
    return oben


def pfannen(a, i, flaeche, last, durchlass, nx, ny, dx, dy, ix, iy, bx, by):
    """Gemeinsame Fugen je Reihe und Seitenfalz. Blech- und Randanschlüsse bleiben fest."""
    d = a.b['dach']
    z = d['sparren']+d['schalung']
    zufall = random.Random(f"{a.b['saat']}/Pfannen/{i}")
    # Setzungen: um höchstens eine halbe Falzbreite versetzen, im Raster
    # von 1 mm. An den Rändern liegen zugeschnittene Pfannen.
    toleranz = int(d['falz']*500)
    def versatz():
        return zufall.randint(-toleranz,toleranz)/1000
    reihen = [j*dy+(0 if j in (0,iy,iy+by,ny) else versatz()) for j in range(ny+1)]
    kandidaten = []
    for j in range(ny):
        x = versatz()
        spalten = [k*dx+(0 if k in (0,ix,ix+bx,nx) else x) for k in range(nx+1)]
        for k in range(nx):
            if i < 0 and ix <= k < ix+bx and iy <= j < iy+by:
                continue
            for x0,x1,y0,y1 in teile.aussparen(spalten[k],spalten[k+1],reihen[j],reihen[j+1],durchlass):
                ort = flaeche.punkt((x0,y0,z))
                masse = round(x1-x0,8),round(y1-y0,8)
                # Im Spiel bleiben die zwei unteren Reihen und beide Ortgänge
                # im Profil. In der Fläche übernimmt die Höhenkarte den Falz.
                innen = (True,) if (a.b['spiel'].get('runde') == 2 and j >= 2 and 0 < k < nx-1
                                    and masse[0] > dx*.9 and masse[1] > dy*.9) else ()
                idx = a.setze('Falzziegel',ort,last,teile.falzziegel,*masse,*innen,achsen=flaeche.achsen)
                if j and masse[0] > dx*.9 and masse[1] > dy*.9 and a.teile[idx].fassung != 'geflickt':
                    # Nachbarpfannen trocknen ähnlich langsam. Eine feuchte
                    # Zone überspannt mehrere Fugen, bevorzugt unten am Dach.
                    feuchte = math.sin(k*.46+j*.77)+.65*math.cos(j*2.9+k*.14)+1-j/ny
                    kandidaten.append((feuchte+zufall.random(),idx,masse))
    # Die absonnige Nordseite trägt dreimal so viele größere Polster (Setzung).
    zahl = round(nx*ny*(.09 if i > 0 else .03))
    for _,idx,masse in sorted(kandidaten,reverse=True)[:zahl]:
        a.setze('Moospolster',a.teile[idx].lage.ort,idx,teile.moospolster,
                *masse,zufall.randrange(8),achsen=flaeche.achsen)


def dach(a, oben):
    b, setze = a.b, a.setze
    d, holz = b['dach'], b['holz']
    l, w, v, z = b['laenge'], b['breite']/2, b['ueberstand'], b['traufe']
    p, s, t = d['pfette'], d['sparren'], d['schalung']
    winkel = math.radians(b['neigung'])
    c, sn, steigung = math.cos(winkel), math.sin(winkel), math.tan(winkel)
    # Sparrenunterkante liegt an den äußeren Kanten der Fußpfetten auf.
    first = z+p+w*steigung
    lauf, breite = (w+v)/c, l+2*v
    pfetten = {}
    kx,ky,bk,kh = d['kamin']
    if a.stufe < 2:
        for i in (-1,0,1):
            y = i*(w-p/2)
            h = z if i else first-p-steigung*p/2
            stuetzen = []
            if i:
                stuetzen.append(oben[0 if i < 0 else 2])
                stuetzen.extend(k for k,teil in enumerate(a.teile)
                                if teil.art == 'Giebelstütze' and i*teil.lage.ort[1] > 0)
            else:
                anzahl = math.ceil(l/d['stuetzweite'])
                for j in range(anzahl+1):
                    x = p/2+j*(l-p)/anzahl
                    # Giebelständer sitzen auf der Blockwand, innen bis zum Fundament.
                    basis = z if j in (0,anzahl) else 0
                    auf = oben[1 if j == 0 else 3] if basis else None
                    stuetzen.append(a.quader('Firststaender',(x,y,(h+basis)/2),auf,'holz',(p,p,h-basis)))
            pfetten[i] = setze('Pfette',(-v,y,h+p/2),tuple(stuetzen),teile.pfette,breite)
            a.last.append((pfetten[i],tuple(stuetzen)))
        for i in (-1,1):
            zahl = round(2*w/holz['giebelbrett']) if not a.stufe else 2
            zahl += zahl%2
            dx = 2*w/zahl
            if not a.stufe:
                # Querriegel auf der letzten Balkenlage hinter der Schalung.
                # Auch hinter abgestoßenen Brettenden bleibt Holz sichtbar.
                dicke = holz['schalung']
                for seite in (-1,1):
                    a.quader('Giebelriegel',((0 if i < 0 else l)-i*1.5*dicke,
                             seite*(w-p/2)/2,z+s/2),oben[1 if i < 0 else 3],
                             'holz',(dicke,w-1.5*p,s))
            for j in range(zahl):
                y = -w+j*dx
                setze('Giebelbrett',(0 if i == -1 else l,i*y,z),oben[1 if i == -1 else 3],
                      teile.giebelbrett,dx-holz['fuge'],first-z-abs(y)*steigung,
                      first-z-abs(y+dx)*steigung,achsen=(mal(Y,i),mal(X,-i),Z))
    else:
        def giebel(n):
            for x in (0,l):
                n.flaeche('holz',[(x,-w,z),(x,w,z),(x,0,first+s+t)])
        setze('Giebel',(0,0,0),oben[0],giebel)

    schalung = []
    for i in (-1,1):
        u, y, normal = mal(X,-i), (0,-i*c,sn), (0,i*sn,c)
        ort = (-v if i < 0 else l+v, i*(w+v), first-(w+v)*steigung)
        flaeche = Lage(ort,(u,y,normal))
        sparren = []
        durchlass = None
        if ky*i > 0 and not a.stufe:
            # Die lotrechte Kaminwange trifft die geneigte Schalung versetzt.
            mitte = kx+v if i < 0 else l+v-kx
            quer = (w+v-abs(ky)+sn*(s+t/2))/c
            rand = (bk+t*sn)/(2*c)+d['falz']
            durchlass = (mitte-bk/2-d['falz'],mitte+bk/2+d['falz'],quer-rand,quer+rand)
        if a.stufe < 2:
            zahl = math.ceil(breite/d['abstand'])
            for j in range(zahl+1):
                x = s/2+j*(breite-s)/zahl
                if durchlass and durchlass[0]-s*.39 < x < durchlass[1]+s*.39:
                    raise ValueError(f'Kamin trifft Sparren bei {x:.3f} m ab Ortgang')
                auf = pfetten[i],pfetten[0]
                idx = setze('Sparren',flaeche.punkt((x,0,s/2)),auf,teile.sparren,lauf,
                            achsen=(y,mal(u,-1),normal))
                a.last.append((idx,auf))
                sparren.append(idx)
        else:
            sparren = [oben[0]]
        last = setze('Schalung',ort,tuple(sparren),teile.schalung,breite,lauf,durchlass,
                     achsen=flaeche.achsen)
        schalung.append(last)
        if a.stufe == 2:
            continue
        for x in (0,breite):
            setze('Ortgang',flaeche.punkt((x,0,(s+t)/2)),last,teile.ortgang,lauf,
                  achsen=(y,mal(u,-1),normal))
        nx, ny = [round(m/r) for m,r in zip((breite,lauf),d['ziegel'])]
        dx, dy = breite/nx,lauf/ny
        fx,fy,bx,by = d['flicken']
        ix, iy = int(fx*nx),int(fy*ny)
        if ix+bx > nx or iy+by > ny:
            raise ValueError('Wellblechflicken ragt über die Dachkante')
        if i < 0:
            setze('Wellblechflicken',flaeche.punkt((ix*dx,iy*dy,s+t)),last,
                  teile.wellblechflicken,bx*dx,by*dy,achsen=flaeche.achsen)
        if not a.stufe:
            pfannen(a,i,flaeche,last,durchlass,nx,ny,dx,dy,ix,iy,bx,by)
        else:
            for j in range(ny):
                a.quader('Deckreihe',flaeche.punkt((breite/2,(j+.5)*dy,s+t+d['falz']/2)),
                         last,'ziegel',(breite,dy,d['falz']),flaeche.achsen)
        r = b['rinne']['radius']
        tropfe = flaeche.punkt((0,0,s+t))
        setze('Rinne',plus(tropfe,(0,i*r,0)),last,teile.rinne,breite,
              v+(s+t)*sn+r,tropfe[2],i < 0,achsen=(u,mal(Y,-i),Z))
    r = d['first']
    auf = first+(s+t)/c-r*steigung
    if r <= (s+t)*sn:
        raise ValueError('Firstziegel erreicht die Schalung nicht')
    if a.stufe < 2:
        zahl = round(breite/d['ziegel'][1]) if not a.stufe else 1
        for j in range(zahl):
            teil = setze('Firstziegel',(-v+j*breite/zahl,0,auf),tuple(schalung),
                         teile.firstziegel,breite/zahl,j == 0,j == zahl-1)
            a.last.append((teil,tuple(schalung)))
    else:
        a.quader('First',(l/2,0,auf+r/2),last,'ziegel',(breite,r*2,r))
    setze('Kamin',(kx,ky,0),None,teile.kamin,bk,first-abs(ky)*steigung+kh)


def baue(blatt: dict, stufe: int) -> Bau:
    if blatt['geschosse'] != 2 or not 0 < blatt['neigung'] < 90:
        raise ValueError('Bautyp verlangt zwei Geschosse und geneigtes Satteldach')
    if blatt['tuer']['x'] not in blatt['raster'] or sorted(set(blatt['raster'])) != blatt['raster']:
        raise ValueError('Tür muss im aufsteigenden Achsraster liegen')
    a = Bau(blatt,stufe)
    oben = rumpf(a)
    dach(a,oben)
    return a
