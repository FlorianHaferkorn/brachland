"""Dach des Reihenendes 1018 nach siedlung-1.png. Ersetzt das flache Satteldach
aus siedlung.dach in der gespeicherten Szene, alle übrigen Teile bleiben.

Blender: blender -b szene.blend --python tools/hausbau/reihendach.py -- neu.blend [bild.png …]
"""
from __future__ import annotations

import importlib.util
import json
import math
import random
import sys
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0,str(HIER))
import teile
from netz import Lage, Netz, X, Y, Z

# `vorlage.py` hat schon die Fassung der Quellkopie geladen, ihr fehlt das Laub in der Rinne.
_spec = importlib.util.spec_from_file_location('siedlung_dach',HIER/'siedlung.py')
siedlung = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(siedlung)

# Hohlpfanne: Wulst links, Mulde rechts. Beide Ränder gleich hoch, die Reihe läuft durch.
WELLE = ((0,.040),(.10,.058),(.21,.045),(.32,.015),(.52,.004),(.74,.009),(.89,.027),(1,.040))
NASE = .026  # m, freie Vorderkante über der unteren Reihe


def welle(u):
    u %= 1
    for (a,p),(b,q) in zip(WELLE,WELLE[1:]):
        if a <= u <= b:
            return p+(q-p)*(u-a)/(b-a)
    return WELLE[0][1]


def pfanne(n, b, l, rng, rutsch=0.):
    """Obenauf die Welle, vorn die Dicke. Jede Pfanne liegt ein wenig anders."""
    hub,quer = rng.uniform(-.004,.006),rng.uniform(-.005,.005)
    dreh = rng.uniform(-.05,.05) if rutsch else quer
    vorn = [(u*b+quer,-rutsch,z+NASE+hub) for u,z in WELLE]
    kopf = [(u*b+dreh,l-rutsch,z) for u,z in WELLE]
    fuss = [(x,y+.004,z-NASE+.003) for x,y,z in vorn]
    for i in range(len(WELLE)-1):
        n.flaeche('ziegel',[vorn[i],vorn[i+1],kopf[i+1],kopf[i]])
        n.flaeche('ziegel',[fuss[i],fuss[i+1],vorn[i+1],vorn[i]])


def polster(n, b, l, rng):
    """Moos sitzt an der feuchten Nase und zieht sich quer über die Reihe. Der Rand ist ausgefranst
    und taucht unter die Pfanne, daneben bleiben kleine Ableger."""
    def grund(x,y):
        return welle(x/b)+NASE*(1-(y/l)%1)
    lang = rng.random()<.72
    flecken = [(rng.uniform(.2,.8)*b,(rng.uniform(.03,.16) if lang else rng.uniform(.1,.7))*l,
                rng.uniform(.4,.85 if lang else .55)*b,rng.uniform(.1,.24 if lang else .4)*l,rng.uniform(.02,.05))]
    for _ in range(rng.choice((0,1,1,2))):
        flecken.append((rng.uniform(0,1)*b,rng.uniform(.02,.9)*l,rng.uniform(.08,.2)*b,rng.uniform(.05,.12)*l,rng.uniform(.01,.022)))
    for nr,(mx,my,rx,ry,h) in enumerate(flecken):
        zahl = 5 if nr else 11
        innen,aussen = [],[]
        for i in range(zahl):
            a = i*math.tau/zahl+rng.uniform(-.2,.2)
            q = rng.uniform(.55,1.4)
            for ring,r,hoch in ((innen,.55*q,rng.uniform(.5,1.1)),(aussen,q,-.3)):
                x,y = mx+r*rx*math.cos(a),my+r*ry*math.sin(a)
                ring.append((x,y,grund(x,y)+h*hoch))
        mitte = (mx,my,grund(mx,my)+h)
        for i in range(zahl):
            if nr:
                n.flaeche('moos',[aussen[i-1],aussen[i],mitte])
                continue
            n.flaeche('moos',[innen[i-1],innen[i],mitte])
            n.flaeche('moos',[aussen[i-1],aussen[i],innen[i]])
            n.flaeche('moos',[aussen[i-1],innen[i],innen[i-1]])


def ranken(n, b, ort, dx, dy, reihen, rng):
    """Der Efeu der Wand steigt über die Rinne aufs Dach, am First hängt er von hinten herüber.
    Gleiches Blatt wie an der Wand; über offenen Feldern wächst nichts."""
    a,q,z = ort.achsen
    n.lage = Lage(ort.ort,(a,tuple(-k for k in z),q))
    breite,lang = dx*len(reihen[0]),dy*len(reihen)
    anfang = len(n.flaechen)
    for u,v,w,weite in b['dachform']['ranken']:
        x,y,richtung = u,v if v>=0 else lang+.03,w
        ab = v<0
        for i in range(round(weite/.02)):
            richtung += rng.uniform(-.24,.24)+(w-richtung)*.06
            x += .02*math.sin(richtung)
            y += .02*math.cos(richtung)*(-1 if ab else 1)
            if not -.05<x<breite+.05 or not -.1<y<lang+.06:
                break
            sx,sy = x+rng.gauss(0,.075),y+rng.gauss(0,.075)
            if reihen[min(len(reihen)-1,max(0,int(sy/dy)))][min(len(reihen[0])-1,max(0,int(sx/dx)))]=='x':
                continue
            hoehe = .055+rng.uniform(0,.075)
            siedlung.efeublatt(n,(sx,-hoehe,sy),rng.uniform(.055,.115),rng.uniform(-1.1,1.1))
    for i in range(anfang,len(n.flaechen)):
        stoff,ring,uv = n.flaechen[i]
        n.flaechen[i] = ('dachlaub',ring,uv)


def seite(n, b, vorne, breite, lauf, c, ort, rng):
    d,f = b['dach'],b['dachform']
    s,t,o = d['sparren'],d['schalung'],d['ortgang']
    lang = lauf/c
    reihen = f['reihen'] if vorne else [''.join(rng.choice('mm...' if j%3 else 'm.m..') for _ in f['reihen'][0]) for j in range(len(f['reihen']))]
    ny,nx = len(reihen),len(reihen[0])
    if any(len(r)!=nx or not set(r)<=set('.mhx') for r in reihen):
        raise ValueError('Dachbruch passt nicht zum Pfannenraster')
    dx,dy = breite/nx,(lang-.09)/ny
    if abs(dx-d['ziegel'][0])>.03 or abs(dy-d['ziegel'][1])>.03:
        raise ValueError(f'Pfannenraster {dx:.3f} × {dy:.3f} m weicht vom Ziegelmaß ab')
    def lage(u,v,z=0.):
        return Lage(ort.punkt((u,v,z)),ort.achsen)
    entlang = (ort.achsen[1],tuple(-k for k in ort.achsen[0]),ort.achsen[2])
    # Sparren mit freien Köpfen an der Traufe, kein Stirnbrett. Darüber die Schalung.
    zahl = math.ceil(breite/d['abstand'])
    for j in range(zahl+1):
        x = o+s/2+j*(breite-s-2*o)/zahl
        n.lage = Lage(ort.punkt((x,.045,-t-s/2)),entlang)
        teile.sparren(n,lang-.045)
    for x in (o/2,breite-o/2):
        n.lage = Lage(ort.punkt((x,0,-(t+s)/2+.02)),entlang)
        teile.ortgang(n,lang)
    alt,n.b = n.b,dict(b,laenge=breite)
    offen = [j for j,r in enumerate(reihen) if 'x' in r]
    for j,reihe in enumerate(reihen):
        n.lage = ort
        if 'x' in reihe:
            # Latte bleibt in der Mitte jedes offenen Felds stehen.
            mitte = j-1 in offen and j+1 in offen and (j-min(k for k in offen if set(range(k,j+1))<=set(offen)))%2==1
            siedlung.dachausbruch(n,reihe,4 if mitte else 3 if j%2 else 5,dx,dy)
        else:
            n.box('brett',(breite/2,(j+.5)*dy,-t/2),(breite,dy,t),achse=0)
    n.b = alt
    for j,reihe in enumerate(reihen):
        for i,zeichen in enumerate(reihe):
            if zeichen in 'xh':
                continue
            n.lage = lage(i*dx,j*dy)
            am_loch = any(0<=k<nx and reihe[k] in 'xh' for k in (i-1,i+1)) or j and reihen[j-1][i] in 'xh'
            los = rng.random() < (.34 if am_loch else .035)
            pfanne(n,dx,dy,rng,rng.uniform(.03,.13) if los and j else 0.)
            if zeichen=='m':
                polster(n,dx,dy,rng)
                if rng.random()<.6:
                    polster(n,dx,dy,rng)
    if vorne:
        # Abgerissene Dachlatten hängen schräg in den Feldern.
        for u,v,w,l in ((1.15,4.62,.13,1.7),(2.05,5.45,-.19,1.3),(2.75,2.35,.09,2.0),(3.4,3.25,-.24,1.5)):
            ca,sa = math.cos(w),math.sin(w)
            a,q,z = ort.achsen
            schraeg = (tuple(ca*i+sa*k for i,k in zip(a,q)),tuple(ca*k-sa*i for i,k in zip(a,q)),z)
            n.lage = Lage(ort.punkt((u,v,.018)),schraeg)
            n.box('holz',(l/2,0,0),(l,.052,.032),True,achse=0,hirn=True)
        module(n,f['module'],ort,f['brandwandM'])
        ranken(n,b,ort,dx,dy,reihen,rng)
    n.lage = Lage()


def module(n, m, ort, rand):
    w,h = m['mass']
    for x,v,grad in m['felder']:
        a = math.radians(grad)
        c,s = math.cos(a),math.sin(a)
        p,q,z = ort.achsen
        n.lage = Lage(ort.punkt((x+rand,v,m['abstand'])),
                      (tuple(c*i+s*k for i,k in zip(p,q)),tuple(c*k-s*i for i,k in zip(p,q)),z))
        n.box('modulrahmen',(0,0,0),(w,h,.038),achse=1)
        def glas(x0,x1,y0,y1,z,stoff):
            n.flaeche(stoff,[(x0,y0,z),(x1,y0,z),(x1,y1,z),(x0,y1,z)])
        glas(-w/2+.024,w/2-.024,-h/2+.024,h/2-.024,.0205,'solarglas')
        for i in range(1,6):
            u = -w/2+.024+i*(w-.048)/6
            glas(u-.0035,u+.0035,-h/2+.024,h/2-.024,.0212,'zellnaht')
        for j in range(1,10):
            y = -h/2+.024+j*(h-.048)/10
            glas(-w/2+.024,w/2-.024,y-.0035,y+.0035,.0212,'zellnaht')
        for y in (-.28*h,.28*h):
            n.box('eisen',(0,y,-.05),(w+.06,.042,.045),achse=0)
            for u in (-.36*w,.36*w):
                n.box('eisen',(u,y,-.1),(.04,.09,.075))


def kamin(n, b, first, steigung):
    k = b['dachform']['kamin']
    (x,y),w = k['ort'],k['breite']
    flaeche = first-abs(y)*steigung
    unten,oben = flaeche-w*steigung-.25,first+k['ueberFirst']
    n.lage = Lage((x,y,0),(X,Y,Z))
    n.box('putz',(0,0,(unten+oben)/2),(w,w,oben-unten),True)
    n.box('nagelfluh',(0,0,oben+.03),(w+.07,w+.07,.06),True)
    for i in (-1,1):
        for j in (-1,1):
            n.box('nagelfluh',(i*(w/2-.07),j*(w/2-.07),oben+.13),(.11,.11,.15))
    n.box('dunkel',(0,0,oben+.063),(w-.2,w-.2,.004))
    n.box('nagelfluh',(0,0,oben+.24),(w+.2,w+.2,.075),True)
    # Zinkkragen: hinten höher als vorn, er folgt der Dachfläche.
    for s in (-1,1):
        h = flaeche+s*w/2*steigung*(1 if y<0 else -1)
        n.box('zink',(0,s*(w/2+.008),h+.09),(w+.04,.012,.24))
        ring = [(s*(w/2+.012),q*(w/2+.01),flaeche+q*w/2*steigung*(1 if y<0 else -1)+g) for q,g in ((-1,-.02),(1,-.02),(1,.21),(-1,.21))]
        n.flaeche('zink',ring if s>0 else ring[::-1])


def dach(b: dict) -> Netz:
    n = Netz(b,0,'heil','Reihendach')
    rng = random.Random(b['saat']+1018)
    f,d = b['dachform'],b['dach']
    w,l,t = b['breite']/2,b['laenge'],d['schalung']
    winkel = math.radians(f['neigungGrad'])
    c,sn,steigung = math.cos(winkel),math.sin(winkel),math.tan(winkel)
    lauf,links,rechts = w+f['traufeM'],-f['brandwandM'],l+f['giebelM']
    breite = rechts-links
    fuss,first = b['traufe']-f['traufeM']*steigung,b['traufe']+w*steigung
    for x in (0,l):
        ring = [(x,-w,b['traufe']-t),(x,w,b['traufe']-t),(x,0,first-t/c)]
        n.flaeche('putz',ring if x else ring[::-1])
    # Pfettenköpfe tragen den Überstand am freien Giebel.
    tief = (t+d['sparren'])/c
    for y in (-w+.16,-w/2,0,w/2,w-.16):
        n.box('holz',((l-.25+rechts-.07)/2,y,first-abs(y)*steigung-tief-.1),(rechts-.07-l+.25,.17,.2),True,achse=0,hirn=True)
    for s in (-1,1):
        u = -s
        ort = Lage((links if s<0 else rechts,s*lauf,fuss),((u,0,0),(0,-s*c,sn),(0,s*sn,c)))
        seite(n,b,s<0,breite,lauf,c,ort,rng)
        radius = b['rinne']['radius']
        alt = n.b
        fallrohr = b['dachbruch']['fallrohrM']+f['brandwandM']
        n.b = dict(b,laenge=breite,dachbruch=dict(reihen=f['reihen'],fallrohrM=fallrohr))
        n.lage = Lage((links if s<0 else rechts,s*(lauf+radius),fuss),((u,0,0),(0,-s,0),Z))
        siedlung.entwaesserung(n,breite,f['traufeM']+radius,fuss)
        n.b = alt
    zahl = round(breite/d['ziegel'][1])
    for i in range(zahl):
        x = links+breite*i/zahl
        n.lage = Lage((x,0,first-.035+rng.uniform(-.006,.006)),(X,Y,Z))
        if i in f['firstLuecken']:
            continue
        teile.firstziegel(n,breite/zahl,not i or i-1 in f['firstLuecken'],i==zahl-1 or i+1 in f['firstLuecken'])
    kamin(n,b,first,steigung)
    n.lage = Lage()
    return n


GRUPPEN = {'ziegel':'Satteldach','moos':'SatteldachMoos','dachlaub':'SatteldachMoos'}


def bauteile(n: Netz) -> list[tuple[str,Netz]]:
    """Ziegel, Bewuchs und Rest als eigene Bauteile. In einem gemeinsamen Atlas fressen die Ränder der
    Moosinseln die Auflösung der Ziegel auf."""
    aus = {}
    for i,flaeche in enumerate(n.flaechen):
        name = GRUPPEN.get(flaeche[0],'SatteldachHolz')
        if name not in aus:
            aus[name] = Netz(n.b,n.stufe,'heil',name)
        m = aus[name]
        # Brettnummern hängen am Flächenindex, sonst wechselt die Maserung das Brett.
        if i in n.brettteile:
            m.brettteile[len(m.flaechen)] = n.brettteile[i]
        m.werkstueck[len(m.flaechen)] = n.werkstueck.get(i,i)
        m.flaechen.append(flaeche)
    return [(k,aus[k]) for k in ('Satteldach','SatteldachMoos','SatteldachHolz')]


def lese(b: dict | None = None) -> dict:
    """Hausblatt mit der Dachform. Bei `vorlage.py` kommt das Blatt aus der Quellkopie."""
    b = dict(b or siedlung.lese())
    b['dachform'] = json.loads((HIER.parents[1]/'content/hausblaetter/zuschnitte/siedlung-1018.json').read_text(encoding='utf8'))['steildach']
    b['reihenbau'] = True
    return b


def stoffe_neu(bpy, b, gebraucht) -> dict:
    """Vorhandene Stoffe der Szene, dazu Modulglas und dunklerer, nasser Dachton."""
    import stoffe
    vorhanden = {m.name.split('.')[0]:m for m in bpy.data.materials}
    satteldach = bpy.data.objects['Satteldach'].data.materials
    aus = {'ziegel':vorhanden['Dachton']}
    for m in list(satteldach)+list(bpy.data.materials):
        aus.setdefault(m.name.split('.')[0],m)
    for name,farbe,rau,metall in (('modulrahmen',(.33,.34,.34),.42,.8),('zellnaht',(.17,.19,.21),.5,.2)):
        g = stoffe.Graph(name,{})
        g.fertig(farbe,rau)
        g.material.node_tree.nodes[next(k.name for k in g.material.node_tree.nodes if k.type=='BSDF_PRINCIPLED')].inputs['Metallic'].default_value = metall
        aus[name] = g.material
    g = stoffe.Graph('solarglas',{})
    laub = g.bild('waldboden-farbe',g.skala(g.ort,(.61,.61,.61)))
    staub = g.rampe(g.wolke(g.ort,4.3,5),.5,.72,.06,.62)
    g.fertig(g.mische(staub,(.012,.017,.032),g.mische(1,laub,(.4,.4,.32),'MULTIPLY')),.24)
    aus['solarglas'] = g.material
    # Moos aus dem Waldbodenscan. Trockene Kuppen gelblich, der Rand dunkel.
    g = stoffe.Graph('dachmoos',{})
    r = g.rechne
    grund = g.neu('RGBToBW',g.bild('waldboden-farbe',g.skala(g.ort,(1.9,1.9,1.9)))).outputs[0]
    fleck = g.rampe(g.wolke(g.ort,3.1,4),.38,.66)
    farbe = g.mische(g.rampe(grund,.08,.62),(.028,.033,.009),g.mische(fleck,(.165,.17,.036),(.27,.225,.062)))
    n = g.neu('Bump',Height=g.wolke(g.ort,71,4),Strength=.8,Distance=.012)
    g.fertig(farbe,.95,n.outputs[0])
    aus['moos'] = g.material
    g = stoffe.Graph('dachlaub',{})
    blatt = g.bild('hof-efeu-farbe',g.uv)
    ton = g.mische(g.rampe(g.wolke(g.ort,2.3,3),.4,.63),(1.55,1.85,1.2),(2.5,2.25,1.05))
    g.fertig(g.mische(1,blatt,ton,'MULTIPLY'),.6)
    aus['dachlaub'] = g.material
    # Freiliegende Sparren und Latten sind nach Jahrzehnten Regen grau, nicht mehr rotbraun.
    for name in ('holz','hirn'):
        m = aus[name].copy()
        m.name = 'dach'+name
        baum = m.node_tree
        ein = next(k for k in baum.nodes if k.type=='BSDF_PRINCIPLED').inputs['Base Color']
        sat = baum.nodes.new('ShaderNodeHueSaturation')
        sat.inputs['Saturation'].default_value,sat.inputs['Value'].default_value = .42,.62
        if ein.links:
            baum.links.new(ein.links[0].from_socket,sat.inputs['Color'])
        else:
            sat.inputs['Color'].default_value = ein.default_value
        baum.links.new(sat.outputs[0],ein)
        aus[name] = m
    karten = {}
    for name in sorted(gebraucht-set(aus)):
        g = stoffe.Graph(name,karten)
        stoffe.stoff(g,name,b)
        aus[name] = g.material
        print('STOFF neu',name)
    return aus


def tausche() -> None:
    import bpy
    import haus
    from mathutils import Vector
    ziel,*bilder = sys.argv[sys.argv.index('--')+1:]
    b = lese()
    n = dach(b)
    print('DACH',n.dreiecke,'Dreiecke')
    alt = bpy.data.objects['Satteldach']
    if any(abs(k)>1e-6 for k in alt.matrix_world.translation):
        raise RuntimeError('Satteldach steht nicht im Ursprung')
    stoff = stoffe_neu(bpy,b,{s for s,_,_ in n.flaechen})
    for name,m in bauteile(n):
        o = alt if name==alt.name else alt.copy()
        o.name,o.data = name,haus.netzdaten(bpy,name,m,stoff)
        if o is not alt:
            alt.users_collection[0].objects.link(o)
    szene = bpy.context.scene
    bpy.ops.wm.save_as_mainfile(filepath=str(Path(ziel).resolve()),copy=True)
    kamera = szene.camera
    blicke = {'vorlage':((2.35,-25.5,1.58),(3.1,-6.1,3.8),39),'dach':((8.4,-17.5,11.4),(3.1,-3.6,7.9),46),'nah':((2.35,-19.,1.58),(3.1,-6.1,7.4),60)}
    szene.cycles.samples = 48
    for pfad in bilder:
        ort,blick,mm = blicke[Path(pfad).stem.split('-')[-1]]
        kamera.data.lens = mm
        kamera.location = ort
        kamera.rotation_euler = (Vector(blick)-Vector(ort)).to_track_quat('-Z','Y').to_euler()
        szene.render.resolution_x,szene.render.resolution_y,szene.render.resolution_percentage = 960,640,100
        szene.render.filepath = str(Path(pfad).resolve())
        bpy.ops.render.render(write_still=True)


if __name__ == '__main__':
    tausche()
