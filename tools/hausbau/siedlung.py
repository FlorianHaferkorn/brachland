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
    b.update(spiel={}, fassungen={}, raster=b['achsen']['eingang'])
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
    """Offener Stock oder zwei Scheiben. Raumabschluss erst an der Innenkante."""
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
    n.flaeche('dunkel',[(-w/2,innen,0),(w/2,innen,0),(w/2,innen,h),(-w/2,innen,h)])


def efeublatt(n: Netz, grund: tuple, laenge: float, winkel: float) -> None:
    """Faltung und Lappen aus teile.efeu, nur an der Eingangswand."""
    x,y,z = grund
    c,s = math.cos(winkel),math.sin(winkel)
    def punkt(dx,dz,aus):
        return x+laenge*(dx*c+dz*s),y-laenge*aus,z+laenge*(dx*s-dz*c)
    spitze = punkt(0,.92,.44)
    for k in (-1,1):
        d = punkt(k*.43,.56,.52)
        if n.stufe:
            n.flaeche('efeu',[grund,d,spitze])
            continue
        b = punkt(k*.27,.33,.41)
        n.flaeche('efeu',[grund,punkt(k*.38,.1,.32),b])
        n.flaeche('efeu',[grund,b,spitze])
        n.flaeche('efeu',[b,d,spitze])


def efeu(n: Netz) -> None:
    v = n.b['efeu']
    r,blatt = v['trieb'],v['blatt']
    # Haftwurzeln reichen auch im Wellental durch die Kalkhaut.
    haft = n.b['putz']['welle']+n.b['putz']['oberputz']
    knoten,haftstellen = set(),set()
    for nr,tr in enumerate(v['triebeM']):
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


def ausbruch(n: Netz) -> None:
    """Einsatz im ausgesparten Wandfeld. Zwei Abbruchkanten bis aufs Mauerwerk."""
    b = n.b
    fig = b['bruch']
    x0,x1,z0,z1 = fig['rahmenM']
    fein = b['putz']['oberputz']
    tief = fein+b['putz']['unterputz']
    def punkt(u,v,y):
        return x0+u*(x1-x0),y,z0+v*(z1-z0)
    ecken = [(0,0),(1,0),(1,1),(0,1)]
    rand = []
    for i,(u,v) in enumerate(ecken):
        a,c = ecken[(i+1)%4]
        rand.extend(punkt(u+(a-u)*j/4,v+(c-v)*j/4,0) for j in range(4))
    def ring(faktor,y):
        return [punkt(.42+(u-.42)*faktor,.36+(v-.36)*faktor,y) for u,v in fig['kontur']]
    def band(stoff, a, b):
        for j in range(len(a)):
            n.flaeche(stoff,[a[j-1],a[j],b[j],b[j-1]])
    band('putz',rand,ring(1,0))
    band('bruchkante',ring(1,0),ring(1,fein))
    band('unterputz',ring(1,fein),ring(.57,fein))
    band('bruchkante',ring(.57,fein),ring(.57,tief))
    innen = ring(.57,tief)
    for j in range(len(innen)):
        n.flaeche('bruchstein',[innen[j-1],innen[j],punkt(.42,.36,tief)])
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
    return nr


def dach(n: Netz) -> None:
    """Die Scherung verschiebt nur den Zuschnitt längs der Giebel.
    Höhen und x-Grenzen der Dachhaut bleiben in allen drei Stufen gleich.
    """
    b = n.b
    l,w,k = b['laenge'],b['breite']/2,b['schraege']
    d,t,f = b['dach'],b['traufe'],b['first']
    lauf = w+b['ueberstand']/2
    r = d['first'] if not n.stufe else 0
    fusspunkt = f-r-d['falz']/2 if r else f
    steigung = (fusspunkt-t)/(lauf-r)
    spitze = t+lauf*steigung
    schalung = d['schalung']

    def achse(x):
        return k*(x-l/2)

    def kopf(x,y):
        return x,y,spitze-abs(y-achse(x))*steigung-schalung

    # Außenhaut der beiden Giebel und der schmalen Zwickel über den Traufwänden.
    for x in (0,l):
        for y in (-w,w):
            ecke = kopf(x,y)
            first = kopf(x,achse(x))
            fuss = (x,y,t-schalung)
            mitte = (x,achse(x),t-schalung)
            ring = [fuss,mitte,first]
            if ecke[2]-fuss[2] > 1e-8:
                ring.append(ecke)
            n.flaeche('putz',ring if (x==l)==(y<0) else ring[::-1])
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
        oben = [ort(0,0,t),ort(l,0,t),ort(l,lauf,spitze),ort(0,lauf,spitze)]
        unten = [(x,y,z-schalung) for x,y,z in oben]
        n.flaeche('holz',unten[::-1])
        for j in (0,1,2):
            n.flaeche('brett',[unten[j-1],unten[j],oben[j],oben[j-1]])
        n.flaeche('ziegel',oben)
        if n.stufe:
            continue
        breite,hoehe,_ = d['ziegel']
        laenge = math.hypot(lauf-r,fusspunkt-t)
        nx,ny = round(l/breite),round(laenge/hoehe)
        dx,dy = l/nx,laenge/ny
        for i in range(nx):
            for j in range(ny):
                v = (lauf-r)*j/ny
                n.lage = Lage(ort(i*dx,v,t+v*steigung),
                              ((u,k*u,0),(0,-s*(lauf-r)/laenge,(fusspunkt-t)/laenge),Z))
                teile.falzziegel(n,dx,dy)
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
    if stufe < 2:
        a.setze('Efeu',(0,-w,0),mauern[0],efeu)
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
