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


def stein(x,z,s,fuge):
    """Gewölbte Steinköpfe mit versetzten Stoßfugen und durchlaufendem Lager."""
    v = (z+.009*math.sin(11*x)+.004*math.sin(27*x))/s['hoehe']
    lage = math.floor(v)
    u = (x+.014*math.sin(18*z+lage))/s['breite']+.47*lage+.09*math.sin(13*x+lage)
    a,b = abs(2*(u%1)-1),abs(2*(v%1)-1)
    rand = (a**5+b**5)**.2
    # 4 mm Stich, der Fugenboden liegt um fuge unter dem Scheitel.
    tiefe = .004*min(1,rand**2)+(fuge-.004)*min(1,max(0,(rand-.78)/.19))
    return tiefe, 'fuge' if rand>.90 else 'bruchstein'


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
            y += fein+grob+stein(x,z,b['stein'],p['fugeM'])[0]
        return x,y,z

    def flaeche(ring,lage,du,dv):
        mitte = tuple(sum(k[i] for k in ring)/len(ring) for i in (3,1))
        stoff = ('putz','unterputz','bruchstein')[lage]
        if lage==2:
            stoff = stein(*mitte,b['stein'],p['fugeM'])[1]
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
            if teil:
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


def schutt(haus, hindernisse):
    """Statischer Rest auf dem Planum. Aufstandspolygon im Lot unter der Deckfläche."""
    from netz import Netz
    b = haus.b
    n = Netz(b,0,'heil',f"{b['saat']}/Kalkbruch")
    zufall = n.rng
    t = b['tuer']
    sperren = [*hindernisse,dict(x0=t['x']-t['breite']/2-.11,x1=t['x']+t['breite']/2+.11,
                               z0=b['breite']/2,z1=b['breite']/2+t['tritt'])]
    belegt = []
    for wand in haus.teile:
        if wand.art!='Mauer':
            continue
        for daten in wand.netz.schaeden:
            u,h = daten['ortM']
            verlust = daten['verlustM3']
            # Rest von älteren Abplatzungen, ausgewaschener Kalk und
            # fortgeräumte Teile zählen nicht. Streuweite ~ Fallzeit.
            ziel = .14*verlust
            zeit = math.sqrt(2*h/9.81)
            summe = 0.
            start = len(n.flaechen)
            for i in range(600):
                klein = i%3==0
                r = zufall.uniform(.004,.012) if klein else zufall.uniform(.014,.057)
                x,y,_ = wand.lage.punkt((u+zufall.gauss(0,.14+.35*zeit),
                                         -zufall.uniform(.09,.42+.98*zeit),0))
                if any(k['x0']-r<x<k['x1']+r and k['z0']-r<-y<k['z1']+r for k in sperren):
                    continue
                if any(math.hypot(x-a,y-c)<r+d for a,c,d in belegt):
                    continue
                # Konvexer, schräg gebrochener Kalkspan. Gleiche affine
                # Stauchung beider Querschnitte, ebene, kleinere Oberseite.
                zahl = zufall.randrange(3,7)
                phi = zufall.random()*math.tau
                quer = zufall.uniform(.38,.96)
                dicke = min(r*.78,zufall.uniform(.005,.023))
                k = zufall.uniform(.48,.96)
                winkel = [(j+zufall.uniform(-.17,.17))*math.tau/zahl for j in range(zahl)]
                fuss = [(r*math.cos(w),quer*r*math.sin(w)) for w in winkel]
                flaeche = sum(a*d-c*e for (a,c),(e,d) in zip(fuss,fuss[1:]+fuss[:1]))/2
                volumen = flaeche*dicke*(1+k+k*k)/3
                if summe+volumen>ziel:
                    continue
                def lage(skala,z):
                    return [(x+skala*(a*math.cos(phi)-c*math.sin(phi)),
                             y+skala*(a*math.sin(phi)+c*math.cos(phi)),z) for a,c in fuss]
                unten,oben = lage(1,0),lage(k,dicke)
                n.flaeche('brocken',unten[::-1])
                n.flaeche('brocken',oben)
                for j in range(zahl):
                    n.flaeche('brocken',[unten[j-1],unten[j],oben[j],oben[j-1]])
                belegt.append((x,y,r))
                summe += volumen
                if summe>.95*ziel:
                    break
            if not 0<summe<=verlust:
                raise ValueError(f'Keine gültige Schuttmenge bei {u,h}')
            daten.update(brockenM3=summe,bereich=(start,len(n.flaechen)))
    return n
