"""Schichtgrenzen der Putzaufnahme in Wandmetern. Außen ist −y, oben +z."""
from __future__ import annotations

import math
import subprocess
from collections import defaultdict
from functools import lru_cache
from pathlib import Path


@lru_cache(maxsize=1)
def hoehenkarte() -> bytes:
    # Dieselbe lineare Displacement-Höhe wie im Spiel, 10 mm Tiefpass
    # gegen einzelne Körner. Die Alpha-Ebene hat keine WebP-Farbverluste.
    quelle = Path(__file__).resolve().parents[2]/'public/material/haus6/bruch-relief.webp'
    lese = """import sharp from 'sharp';
      const karte=sharp(process.argv[1]);
      if ((await karte.metadata()).width!==1850) throw Error('Maßstab damaged_plaster');
      process.stdout.write(await karte.extractChannel(3).resize(185,185).raw().toBuffer());"""
    return subprocess.check_output(['node','--input-type=module','-e',lese,str(quelle)],cwd=quelle.parents[2])


def hoehe(u: float, v: float) -> float:
    """OpenGL-Texelmitten mit Wiederholung und nach oben laufendem V."""
    bild = hoehenkarte()
    x, y = 100*u-.5, -100*v-.5
    i,j = math.floor(x),math.floor(y)
    return sum(bild[(j+b)%185*185+(i+a)%185]*wx*wy for a,wx in enumerate((1-x+i,x-i))
               for b,wy in enumerate((1-y+j,y-j)))/255


def raster(xs, zs, stellen, weite, oeffnungen):
    """Nur getroffene Grobfelder teilen. Nachbarfelder übernehmen die Randpunkte."""
    felder, waagrecht, senkrecht = [], defaultdict(set), defaultdict(set)
    for x,y in zip(xs,xs[1:]):
        for z,w in zip(zs,zs[1:]):
            if any(a<=x<b and c<=z<d for a,b,c,d in oeffnungen):
                continue
            fein = any((2*max(x-u,u-y,0)/b)**2+(2*max(z-v,v-w,0)/h)**2 <= 1
                       for (u,v),(b,h),_ in stellen)
            if not fein:
                felder.append((x,y,z,w))
                continue
            def teile(a,b):
                k = max(1,round((b-a)/weite))
                return [a]+[a+(b-a)*i/k for i in range(1,k)]+[b]
            xx,zz = teile(x,y),teile(z,w)
            for a in (z,w):
                waagrecht[a].update(xx)
            for a in (x,y):
                senkrecht[a].update(zz)
            for i,(a,b) in enumerate(zip(xx,xx[1:])):
                for j,(c,d) in enumerate(zip(zz,zz[1:])):
                    ring = [(a,c),(b,c),(b,d),(a,d)]
                    if (i+j)%2:
                        ring = ring[1:]+ring[:1]
                    yield ring[:3]
                    yield [ring[0],*ring[2:]]
    for x,y,z,w in felder:
        ring = [(x,z)]
        ring.extend((u,z) for u in sorted(waagrecht[z]) if x<u<y)
        ring.append((y,z))
        ring.extend((y,v) for v in sorted(senkrecht[y]) if z<v<w)
        ring.append((y,w))
        ring.extend((u,w) for u in sorted(waagrecht[w],reverse=True) if x<u<y)
        ring.append((x,w))
        ring.extend((x,v) for v in sorted(senkrecht[x],reverse=True) if z<v<w)
        if len(ring)==4:
            yield ring[:3]
            yield [ring[0],*ring[2:]]
        else:
            for i,p in enumerate(ring):
                yield [((x+y)/2,(z+w)/2),ring[i-1],p]


def schnitt(ring, schwelle):
    """Zwei konvexe Teile mit exakt denselben Schnittpunkten, auch am Nachbardreieck."""
    oben, unten = [], []
    for i,p in enumerate(ring):
        q = ring[i-1]
        if (p[2]<schwelle)!=(q[2]<schwelle):
            a,b = sorted((p,q))
            # Mindestens 5 % bis zum nächsten Knoten für das 16-Bit-Ortsraster.
            t = max(.05,min(.95,(schwelle-a[2])/(b[2]-a[2])))
            k = (a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),schwelle,a[3]+t*(b[3]-a[3]))
            oben.append(k)
            unten.append(k)
        (oben if p[2]<schwelle else unten).append(p)
    return oben,unten


MATERIAL = Path(__file__).resolve().parents[2]/'public/material'


@lru_cache(None)
def karte(name: str, kante: int, kanaele: int) -> bytes:
    lese = """import sharp from 'sharp';
      const {data,info}=await sharp(process.argv[1]).raw().toBuffer({resolveWithObject:true});
      if (info.width!=process.argv[2] || info.height!=process.argv[2] || info.channels!=process.argv[3])
        throw Error('Unerwartete Scanabmessungen '+process.argv[1]);
      process.stdout.write(data);"""
    return subprocess.check_output(['node','--input-type=module','-e',lese,str(MATERIAL/(name+'.webp')),
                                    str(kante),str(kanaele)],cwd=MATERIAL.parents[1])


@lru_cache(None)
def mauerkarte() -> tuple[bytes,float]:
    # D365 unten rechts. Den Mittelwert nur als Rollengrenze verwenden.
    bild = karte('haus-scans-hoehe',512,3)
    daten = b''.join(bild[3*(512*j+256):3*(512*j+512):3] for j in range(256,512))
    return daten,sum(daten)/len(daten)


def mauerhoehe(u: float, v: float) -> float:
    """Meter im mittleren Quadratmeter der 2-m-Kachel. V wächst nach oben."""
    if not (0<=u<=1 and 0<=v<=1):
        raise ValueError(f'Mauerwerk außerhalb des Zuschnitts: {u,v}')
    bild,_ = mauerkarte()
    x,y = 128*(u+.5)-.5,128*(1.5-v)-.5
    i,j = math.floor(x),math.floor(y)
    return sum(bild[(j+b)*256+i+a]*wx*wy for a,wx in enumerate((1-x+i,x-i))
               for b,wy in enumerate((1-y+j,y-j)))


def steinraster(ring,grund):
    """Innenkanten halbieren. Die Kontur der beiden Putzlagen bleibt exakt stehen."""
    for j in range(2,len(ring)):
        ecken = [ring[0],ring[j-1],ring[j]]
        teile = [ecken]
        for i,a in enumerate(ecken):
            b = ecken[i-1]
            if a[2]==b[2]==grund or math.dist(a[:2],b[:2])<=2/128:
                continue
            m = tuple((u+v)/2 for u,v in zip(a,b))
            for t in teile:
                if a in t and b in t:
                    c = t[(t.index(a)+1)%3]
                    teile.remove(t)
                    teile.extend(([b,m,c],[m,a,c]))
                    break
        yield from teile


def schale(n, seite, xs, zs, oeffnungen, versatz):
    b = n.b
    p = b['putz']
    fein,grob = p['oberputz'],p['unterputz']
    stellen = [(s['ortM'],s['massM'],s['staerke']) for s in p['schaeden'] if s['seite']==seite]
    n.schaeden = [dict(ortM=ort,tiefeMm=0.,verlustM3=0.,schollenMm=0.) for ort,_,_ in stellen]
    rand, lippen = {}, {}
    # Setzungen für die normierte Scanvertiefung nach scans.mjs.
    kalk,grund = .365,.525

    @lru_cache(None)
    def profil(x,z):
        du,dv = versatz(x)
        h = sum(hoehe(x+du+i,z+dv+j) for i in (-.006,.006) for j in (-.006,.006))/4
        # Die Ursache begrenzt nur die Reichweite. Innerhalb des Kerns
        # schneiden wir direkt die Höhenlinien der Aufnahme.
        def wert(ort,mass,staerke):
            r2 = sum((2*(a-c)/d)**2 for a,c,d in zip((x,z),ort,mass))
            return (1-h)*staerke-max(0,r2-.25)
        return max(((wert(*s),i) for i,s in enumerate(stellen)),default=(-1,0))

    def welle(x,z):
        # 3 m Wellenlänge, am Auflager und an den Mauerecken auslaufend.
        rand = min(1,x/.35,(xs[-1]-x)/.35,z/.27,(zs[-1]-z)/.27)
        return p['welle']*rand*(.5+.5*math.sin(math.tau*x/3+1.6*math.sin(2*z)))

    def ausbruch(x,z):
        # Auch quer zur Wand fehlt Material. Am Eck und an den senkrechten
        # Laibungen läuft der Rücksprung über die ersten 7 cm aus.
        kanten = [(0,1),(xs[-1],-1)]
        for a,c,unten,oben in oeffnungen:
            if unten<=z<=oben:
                kanten.extend(((a,-1),(c,1)))
        for u,richtung in kanten:
            if abs(x-u)<.07:
                wert = profil(u,z)[0]
                return richtung*.017*max(0,min(1,(wert-kalk)/.28))*(1-abs(x-u)/.07)
        return 0.

    def mauerfeld(x,z):
        # Viertelmeter-Raster für ganze Scanabschnitte. Derselbe Bezug
        # gilt im gebackenen Wandabdruck der Mittelstufe.
        a,c = min((ort for ort,_,_ in stellen),key=lambda q:(q[0]-x)**2+(q[1]-z)**2)
        return .5-math.floor(4*a+.5)/4,.5-math.floor(4*c+.5)/4

    def punkt(k,lage):
        _,z,wert,x = k
        y = welle(x,z)
        if lage==0:
            # Nur an hohen Resten des Scans löst sich die Scholle. Ihr
            # Rücken bleibt mit dem unverletzten Außenputz verbunden.
            if wert==kalk:
                du,dv = versatz(x)
                h = hoehe(x+du,z+dv)
                if h>.63:
                    hub = .005+.010*min(1,(h-.63)/.24)
                    lippen[x,z] = hub
                    y -= hub
        elif lage==1:
            y += fein+.55*grob*(wert-kalk)/(grund-kalk)
        else:
            du,dv = mauerfeld(x,z)
            y += fein+grob+p['fugeM']*(1-mauerhoehe(x+du,z+dv)/255)
        return x,y,z

    def flaeche(ring,lage,du,dv):
        mitte = tuple(sum(k[i] for k in ring)/len(ring) for i in (3,1))
        stoff = ('putz','unterputz','bruchstein')[lage]
        if lage==2:
            du,dv = mauerfeld(*mitte)
            if any(mauerfeld(k[3],k[1])!=(du,dv) for k in ring):
                raise ValueError('Zuschnitt wechselt innerhalb eines Steins')
            if mauerhoehe(mitte[0]+du,mitte[1]+dv)<mauerkarte()[1]:
                stoff = 'fuge'
        vorne = [punkt(k,lage) for k in ring]
        n.flaeche(stoff,vorne,[(x+du,z+dv) for x,_,z in vorne])
        if lage:
            daten = n.schaeden[profil(*mitte)[1]]
            tiefen = [y-welle(x,z) for x,y,z in vorne]
            daten['tiefeMm'] = max(daten['tiefeMm'],1000*max(tiefen))
            # Exaktes Integral der stückweise linearen Schichtdicke.
            # Die Vertiefung der Mörtelfuge ist kein fehlender Putz.
            for j in range(2,len(ring)):
                (a,_,c),(d,_,e),(f,_,g) = vorne[0],vorne[j-1],vorne[j]
                q = abs((d-a)*(g-c)-(e-c)*(f-a))*.5
                daten['verlustM3'] += q*sum(min(fein+grob,tiefen[i]) for i in (0,j-1,j))/3
        for i,k in enumerate(ring):
            a,c = ring[i-1][:2],k[:2]
            u,v = vorne[i-1],vorne[i]
            nachbar = rand.pop((c,a),None)
            if nachbar is None:
                rand[a,c] = u,v
            elif nachbar!=(v,u):
                # Die Stufe hat eine eigene helle Schnittfläche quer zur Haut.
                n.flaeche('bruchkante' if k[2]==kalk else 'grobschnitt',[v,u,*reversed(nachbar)])

    for dreieck in raster(xs,zs,stellen,p['bruchrasterM'],oeffnungen):
        du,dv = versatz(sum(x for x,_ in dreieck)/3)
        ring = [(x,z,profil(u,z)[0],u) for x,z in dreieck for u in (x+ausbruch(x,z),)]
        for lage,schwelle in enumerate((kalk,grund,math.inf)):
            teil,ring = schnitt(ring,schwelle)
            if teil and lage==2:
                for t in steinraster(teil,grund):
                    flaeche(t,lage,du,dv)
            elif teil:
                flaeche(teil,lage,du,dv)
            if not ring:
                break
    for ort,hub in lippen.items():
        daten = n.schaeden[profil(*ort)[1]]
        daten['schollenMm'] = max(daten['schollenMm'],1000*hub)
    if any(s['verlustM3']<=0 for s in n.schaeden):
        raise ValueError(f'{seite}: Schadensstelle ohne Scanvertiefung')
    profil.cache_clear()
    return rand


def huelle(punkte):
    """Konvexe Hülle aus Pixelmitten. Nur echte Randpunkte, keine neuen Ecken."""
    def kette(folge):
        rand = []
        for x,y in folge:
            while len(rand)>1:
                (a,b),(c,d) = rand[-2:]
                if (c-a)*(y-b)>(d-b)*(x-a):
                    break
                rand.pop()
            rand.append((x,y))
        return rand[:-1]
    p = sorted(punkte)
    return kette(p)+kette(reversed(p))


def hellgrenze(werte: bytes) -> int:
    """Otsu-Trennung der hellen Körner vom dunkleren Boden."""
    histogramm = [0]*256
    for v in werte:
        histogramm[v] += 1
    n,s = len(werte),sum(werte)
    k,t,best,grenze = 0,0,0.,0
    for v,zahl in enumerate(histogramm):
        k += zahl
        t += zahl*v
        if 0<k<n:
            varianz = (n*t-s*k)**2/(k*(n-k))
            if varianz>best:
                best,grenze = varianz,v
    return grenze


TEXEL = 2/1024  # rocks_ground_01, m


@lru_cache(maxsize=1)
def splitter():
    """Vierer-Nachbarschaft im Scan. Nur erhöhte, nach außen gewölbte Gruppen."""
    f = karte('schutt-farbe',1024,4)
    n = karte('schutt-normal',1024,3)
    hell = bytes((r+g+b)//3 for r,g,b in zip(f[::4],f[1::4],f[2::4]))
    grenze = hellgrenze(hell)
    frei = bytearray(v>grenze for v in hell)
    teile = []
    for i in range(len(frei)):
        if not frei[i]:
            continue
        gruppe,rand = [i],set()
        frei[i] = 0
        offen = False
        for j in gruppe:
            if j%1024 in (0,1023) or j//1024 in (0,1023):
                offen = True
                continue
            for k in (j-1,j+1,j-1024,j+1024):
                if frei[k]:
                    gruppe.append(k)
                    frei[k] = 0
                elif hell[k]<=grenze:
                    rand.add(k)
        if offen or len(gruppe)<3:
            continue
        ring = huelle((j%1024,j//1024) for j in gruppe)
        if len(ring)<3:
            continue
        x = sum(a for a,b in ring)/len(ring)
        y = sum(b for a,b in ring)/len(ring)
        r = max(math.hypot(a-x,b-y) for a,b in ring)*TEXEL
        # Größenfenster aus r7, keine Skalierung der gefundenen Formen.
        if not .004<=r<=.057:
            continue
        # OpenGL-Y zeigt gegen die Bildzeilen. Divergierende Normalen
        # trennen erhabene Stücke von hellen Mulden.
        if sum((a-x)*(n[3*(b*1024+a)]-127.5)-(b-y)*(n[3*(b*1024+a)+1]-127.5)
               for a,b in ring)<=0:
            continue
        oben = max(f[4*j+3] for j in gruppe)
        if oben<=sum(f[4*k+3] for k in rand)/len(rand):
            continue
        hub = oben-min(f[4*k+3] for k in rand)
        # 60 mm aus bodenpom.ts sind eine Modellannahme. Wie r7 auf
        # die Schicht begrenzen. Auf 0,1 mm wie COLOR_0.a runden.
        dicke = round(10000*min(.023,r*.78,max(.005,.06*hub/255)))/10000
        flaeche = TEXEL**2*sum(a*d-b*c for (a,b),(c,d) in zip(ring,ring[1:]+ring[:1]))/2
        teile.append((flaeche*dicke,r,dicke,x,y,ring))
    return sorted(teile,reverse=True)


def schutt(haus, hindernisse):
    """Eine Scanfläche je Schadensstelle, auf das freie Planum beschnitten."""
    from netz import Netz
    b = haus.b
    n = Netz(b,0,'heil',f"{b['saat']}/Kalkbruch")
    t = b['tuer']
    sperren = [*hindernisse,dict(x0=t['x']-t['breite']/2-.11,x1=t['x']+t['breite']/2+.11,
                               z0=b['breite']/2,z1=b['breite']/2+t['tritt'])]
    belegt = []
    genutzt = set()
    for wand in haus.teile:
        if wand.art!='Mauer':
            continue
        for daten in wand.netz.schaeden:
            u,h = daten['ortM']
            verlust = daten['verlustM3']
            ziel = .14*verlust
            zeit = math.sqrt(2*h/9.81)
            summe = 0.
            start = len(n.flaechen)
            # Ein ungeteilter Ausschnitt je Stelle. Alle Verschiebungen
            # liegen auf dem Texelraster, die Suchweite folgt dem größten
            # Kornradius. Zuerst die größten belegten Stücke prüfen.
            schaden = next(s for s in b['putz']['schaeden']
                           if s['ortM']==daten['ortM'] and s['seite']==wand.netz.seite)
            breite = schaden['massM'][0]/2+.14+.35*zeit
            tiefe = .42+.98*zeit
            schritt = math.ceil(max(k[1] for k in splitter())/TEXEL)
            frei = [k for k in splitter() if k[0]<=ziel and k[3:5] not in genutzt]

            def auswahl(i,j):
                menge,gruppe = 0.,[]
                for teil in frei:
                    volumen,r,_,cx,cy,_ = teil
                    dx = (cx-i)*TEXEL
                    if abs(dx)+r>breite:
                        continue
                    d = (cy-j)*TEXEL
                    if d-r<.09 or d+r>tiefe or menge+volumen>ziel:
                        continue
                    x,y,_ = wand.lage.punkt((u+dx,-d,0))
                    if any(k['x0']-r<x<k['x1']+r and k['z0']-r<-y<k['z1']+r for k in sperren):
                        continue
                    # Pfadkurve wie haussaumplan.ts, einschließlich der Hülle.
                    if abs(x-t['x']+.12*d*(1-math.exp(-d*.5)))<b['spiel']['umfeld']['pfadM']/2+2*r:
                        continue
                    if any(math.hypot(x-a,y-c)<r+rad for a,c,rad in belegt):
                        continue
                    if any(math.hypot(x-a,y-c)<r+k[1] for k,a,c,_,_ in gruppe):
                        continue
                    gruppe.append((teil,x,y,dx,d))
                    menge += volumen
                    if menge>.95*ziel:
                        break
                return menge,gruppe

            beste,ursprung = [],None
            for i in range(math.ceil(breite/TEXEL),1024-math.ceil(breite/TEXEL),schritt):
                for j in range(0,1024-math.ceil(tiefe/TEXEL),schritt):
                    menge,gruppe = auswahl(i,j)
                    if menge>summe:
                        summe,beste,ursprung = menge,gruppe,(i,j)
                    if summe>.95*ziel:
                        break
                if summe>.95*ziel:
                    break
            for (_,r,dicke,cx,cy,ring),x,y,dx,d in beste:
                unten = [wand.lage.punkt((u+dx+(a-cx)*TEXEL,-d-(b0-cy)*TEXEL,0))
                         for a,b0 in reversed(ring)]
                oben = [(a,c,dicke) for a,c,_ in unten]
                n.flaeche('brocken',unten[::-1])
                n.flaeche('brocken',oben)
                for j in range(len(ring)):
                    n.flaeche('brocken',[unten[j-1],unten[j],oben[j],oben[j-1]])
                belegt.append((x,y,r))
                genutzt.add((cx,cy))
            if not 0<summe<=verlust:
                raise ValueError(f'Keine gültige Schuttmenge bei {u,h}')
            daten.update(brockenM3=summe,bereich=(start,len(n.flaechen)),ausschnittPx=ursprung)
    return n
