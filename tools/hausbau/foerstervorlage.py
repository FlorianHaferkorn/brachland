"""D1760. Blender-Vorlage des Försterhauses nach foersterhaus-1-1.png und foersterhaus-nah-1.png.

Das Haus kommt unverändert aus haus.py/bau.py, Putz-, Dach- und Lichtaufbau vom
Reihenende 1018 (siedlung.py), Pflanzen und Bäume aus den Spielscans (siedlungsrand.py).
Keine neuen Vorlagen. Setzungen nach den Zielbildern stehen in VORLAGE. Maße in Metern.

blender --background --factory-startup --python tools/hausbau/foerstervorlage.py -- <ordner> [ganz,nah] [--szene datei.blend]
"""
from __future__ import annotations

import json
import math
import random
import sys
from pathlib import Path

HIER = Path(__file__).resolve().parent
sys.path.insert(0,str(HIER))
sys.dont_write_bytecode = True

import haus as h
from netz import Netz

VORLAGE = {
    # Verwittertes Holz im Zielbild fast schwarzbraun, Brüstung grau.
    'braun': [.80,.635,.49], 'grau': [1.08,.92,.75], 'gruen': [.285,.33,.135], 'saettigung': .46,
    'kalk': (.80,.685,.52), 'unterputz': (.56,.47,.345), 'kante': (.30,.235,.16), 'mauer': (1.2,.98,.74),
    'kies': 1.25, 'weg': 1.25,
    'sonne': 4.4, 'himmel': 3.5,
    # D1784: Vordach nach ort-foersterhaus.jpg. Breite, Länge in der Schräge, Wandanschluss unter dem Balkenkopf, Neigung geschätzt.
    'bretterdach': {'breite':1.90,'laenge':.96,'oben':2.62,'neigung':25.,'brett':.024,'zahl':8,'strebe':.60},
    'geweih': .28,
    # Blick aus Augenhöhe über den Trampelpfad zur Tür, Bildwinkel wie im Spielbild.
    'pfadblick': ((8.6,-13.5,1.9),(8.2,-5.,.5),25.7),
    # D1816: Regentonne aus der Nähe.
    'fassblick': ((2.6,-8.6,1.35),(.25,-4.95,.55),50),
    # Halbe Breite des Trampelpfads, wie spiel.umfeld.pfadM im Hausblatt.
    'pfad': .525,
    'erde': (.052,.040,.025),
    'horste': 17000, 'halme': 46000, 'nesseln': 260, 'farne': 70,
}
# Laubbäume hinter dem Haus und am rechten Rand, Lücke vor dem Himmel rechts der Mitte.
BAEUME = {
    'buche-1': [(-12,24),(9,31),(26,30),(-24,34),(44,24)],
    'buche-2': [(-2,33),(18,38),(36,36),(-34,22),(52,12)],
    'buche-3': [(3,24),(31,22),(-18,16),(40,14),(15,27)],
    'jungbuche-0': [(23,4),(25,-1),(22,9),(27,5),(-10,9),(29,0),(24,13),(20,11),(-7,12),(31,6),(34,1),(-15,8)],
    'jungmoorbirke-0': [(21,6),(26,2),(-13,7),(28,9),(33,4)],
}

# Baugruppen für Backlauf und Spiel. Die Vorsilben Satteldach, Fenster und Haustuer
# bestimmen in Hausmodell.tsx Nässe und Schatten. Mauern sind nach Seiten getrennt.
GRUPPEN = {
    'Blockwand': ('Blockbalken','Giebelbrett','Firststaender','Giebelriegel','Giebelstütze','Querholm','Endpfosten'),
    'Laube': ('Laubenfeld','Balkenkopf','Laubenständer','Ständerfuß'),
    'Satteldach': ('Falzziegel','Firstziegel','Moospolster','Wellblechflicken','Rinne'),
    'SatteldachHolz': ('Schalung','Sparren','Pfette','Ortgang'),
    'Sockel': ('Sockelstein','Hausecke','Kamin'),
    'Anbauten': ('Scheit','Regentonne','Bank und Hackstock','Geweih'),
}


def putzstoffe(material, b):
    """Dieselben Scans wie am Reihenende, Nässe nur dort, wo das Haus sie hat."""
    from stoffe import Graph
    karten = {}
    for name in ('putz','kalk','unterputz','grobschnitt','bruchkante'):
        g = Graph(name,karten)
        r = g.rechne
        def scan(bild,m):
            uv = g.skala(g.uv,(1/m,)*3)
            if bild=='worn_plaster_wall':
                u,v,_ = g.neu('SeparateXYZ',uv).outputs
                uv = g.neu('CombineXYZ',r('PINGPONG',u,.61),v,0).outputs[0]
            return [g.bild(f'dorf11/{bild}-{e}',uv,e!='diff') for e in ('diff','nor')]
        kalk,n1 = scan('worn_plaster_wall',1.80)
        narben,n2 = scan('damaged_plaster',1.85)
        tiefe = g.neu('SeparateXYZ',g.bild('dorf11/damaged_plaster-hvr',g.skala(g.uv,(1/1.85,)*3),True)).outputs[0]
        saum = g.neu('SeparateXYZ',g.bild('dorf11/damaged_plaster-hvr',g.skala(g.uv,(1.13,.32,1)),True)).outputs[0]
        # Spritzwasser am Sockel, Tropfwasser an der Ecke mit dem Fallrohr.
        # Unter der Laube bleibt die Wand trocken.
        sockel = g.rampe(g.z,.05,1.05,1,0)
        ecke = r('MAXIMUM',g.x,r('SUBTRACT',r('ABSOLUTE',g.y),b['breite']/2-.8))
        rohr = r('MULTIPLY',g.rampe(ecke,.1,1.,1,0),.7)
        nass = r('MAXIMUM',sockel,rohr)
        anteil = g.rampe(r('SUBTRACT',tiefe,r('MULTIPLY',nass,.24)),.24,.66,.72,.05)
        if name in ('unterputz','grobschnitt'):
            anteil = .92
        # Abgeplatzte Lage. Ränder folgen dem Höhenprofil des Scans.
        lose = r('ADD',g.wolke(g.ort,.85,2),r('MULTIPLY',r('SUBTRACT',tiefe,.5),.16))
        lose = r('ADD',lose,r('ADD',r('MULTIPLY',g.rampe(g.z,.1,1.5,1,0),.22),r('MULTIPLY',rohr,.10)))
        ab = g.rampe(lose,.598,.608) if name in ('putz','kalk') else 0.
        saumlage = g.rampe(lose,.565,.598,0,1) if name in ('putz','kalk') else 0.
        farbe = g.mische(anteil,kalk,narben)
        ton = VORLAGE['unterputz' if name in ('unterputz','grobschnitt') else 'kante' if name=='bruchkante' else 'kalk']
        farbe = g.mische(1,farbe,ton,'MULTIPLY')
        if name in ('putz','kalk'):
            farbe = g.mische(r('MULTIPLY',saumlage,.35),farbe,(.72,.60,.42),'MULTIPLY')
            unter = g.mische(1,narben,VORLAGE['unterputz'],'MULTIPLY')
            farbe = g.mische(ab,farbe,g.mische(1,unter,(.88,.80,.68),'MULTIPLY'))
        belag = g.rampe(r('ADD',saum,r('MULTIPLY',nass,.58)),.62,1.12,0,.88)
        farbe = g.mische(belag,farbe,(.42,.43,.25),'MULTIPLY')
        n = g.neu('NormalMap',Strength=1.,Color=g.mische(anteil,n1,n2))
        relief = g.neu('Bump',Height=tiefe,Strength=.6,Distance=.007,Normal=n.outputs[0])
        if name in ('putz','kalk'):
            relief = g.neu('Bump',Height=r('SUBTRACT',1,ab),Strength=1.,Distance=.011,Normal=relief.outputs[0])
        g.fertig(farbe,g.rampe(sockel,0,1,.91,.74),relief.outputs[0])
        material[name] = g.material


def dachstoff(material, b):
    from stoffe import Graph
    for name in ('bruchstein','fuge'):
        g = Graph(name,{})
        relief = g.bild('haus8/mauer-relief',g.uv,True)
        farbe = g.mische(1,g.bild('haus8/mauer-farbe',g.uv),VORLAGE['mauer'],'MULTIPLY')
        g.fertig(farbe,.94,g.neu('NormalMap',Color=relief).outputs[0])
        material[name] = g.material
    g = Graph('rinde',{})
    uv = g.skala(g.uv,(.5,.5,1))
    borke = g.bild('rinde-fichte-farbe',uv)
    borke = g.mische(.62,borke,g.neu('RGBToBW',borke).outputs[0])
    g.fertig(g.mische(1,borke,(.70,.58,.46),'MULTIPLY'),.92,
             g.neu('NormalMap',Strength=1.22,Color=g.bild('rinde-fichte-normal',uv,True)).outputs[0],fase=.004)
    material['rinde'] = g.material
    for name in ('ziegel','ersatzton'):
        g = Graph(name,{})
        r = g.rechne
        ort = g.neu('CombineXYZ',g.x,g.y,0).outputs[0]
        scan = g.bild('dorf-1684-roof_tiles_14-Diffuse',g.skala(ort,(.245,.23,1)))
        ton = g.mische(1,scan,g.mische(g.los,(.13,.10,.082),(.34,.255,.20)),'MULTIPLY')
        gruen = g.bild('waldboden-farbe',g.skala(ort,(.52,.47,1)))
        _,gr,blau = g.neu('SeparateXYZ',gruen).outputs
        # Moos hält sich an der feuchten Traufe und in Streifen unter dem First.
        traufe = g.rampe(r('ABSOLUTE',g.y),b['breite']/2-1.2,b['breite']/2+b['ueberstand'],0,.021)
        fleck = r('MULTIPLY',g.wolke(g.skala(ort,(.55,.9,1)),1,5),.17)
        moos = g.rampe(r('ADD',r('ADD',r('MULTIPLY',r('SUBTRACT',gr,blau),.6),traufe),fleck),.140,.153,0,.95)
        farbe = g.mische(moos,ton,g.mische(1,gruen,(.50,.50,.15),'MULTIPLY'))
        n = g.neu('Bump',Height=r('ADD',moos,g.wolke(g.ort,41,3)),Strength=.8,Distance=.013)
        g.fertig(farbe,.9,n.outputs[0],fase=.0016)
        material[name] = g.material


def vordachstoff(material, b):
    """Laubenholz, vom Regen dunkler ausgewaschen, mit Moos an der Wandseite und in den Fugen."""
    import stoffe
    g = stoffe.Graph('vordach',{})
    o = b['oberflaechen']
    stoffe.holz(g,'brett',dict(b,oberflaechen=dict(o,grau=[k*w for k,w in zip((1.95,1.78,1.58),o['grau'])])))
    haut = next(k for k in g.baum.nodes if k.type=='BSDF_PRINCIPLED')
    farbe = haut.inputs['Base Color'].links[0].from_socket
    r = g.rechne
    wand = -b['breite']/2
    # Nur Flächen, die nach oben schauen, sind bewachsen. Unten bleibt trockenes Holz.
    _,_,auf = g.neu('SeparateXYZ',g.neu('NewGeometry').outputs['Normal']).outputs
    feucht = g.rampe(r('SUBTRACT',g.y,wand),-.95,-.05,0,.17)
    fleck = r('ADD',g.wolke(g.skala(g.ort,(3.1,1.7,1)),1.4,5),r('MULTIPLY',g.wolke(g.ort,38,3),.22))
    moos = r('MULTIPLY',g.rampe(r('ADD',fleck,feucht),.70,.80,0,.82),g.rampe(auf,.4,.8))
    gruen = g.mische(1,g.bild('waldboden-farbe',g.skala(g.ort,(.52,.47,1))),(.50,.50,.15),'MULTIPLY')
    streifen = g.rampe(g.wolke(g.skala(g.ort,(14,.9,1)),1,4),.38,.66,.62,1.12)
    farbe = g.mische(1,farbe,g.neu('CombineXYZ',streifen,streifen,streifen).outputs[0],'MULTIPLY')
    g.baum.links.new(g.mische(moos,farbe,gruen),haut.inputs['Base Color'])
    material['vordach'] = g.material


def fassstoff(material, b):
    """D1816. Regentonne: Der blaue Anstrich ist ausgeblichen und blättert bis aufs graue Holz ab. Unter den verrosteten
    Reifen laufen Rostfahnen herunter, unten sitzen Erde und Algen. Farbton nach dem Fass in ort-foersterhaus.jpg."""
    import stoffe
    from teile import fassplatte
    g = stoffe.Graph('fass',{})
    o = b['oberflaechen']
    stoffe.holz(g,'brett',dict(b,oberflaechen=dict(o,grau=[1.30,1.16,.98])))
    haut = next(k for k in g.baum.nodes if k.type=='BSDF_PRINCIPLED')
    holz = haut.inputs['Base Color'].links[0].from_socket
    r = g.rechne
    fein,grob = g.wolke(g.ort,46,6),g.wolke(g.skala(g.ort,(1,1,.45)),5.5,5)
    korn = g.neu('RGBToBW',holz).outputs[0]
    # Sonne und Regen nehmen dem Anstrich zuerst oben und an den Fasern die Farbe.
    blau = g.mische(g.rampe(grob,.34,.66),(.060,.092,.110),(.118,.158,.162))
    blau = g.mische(g.rampe(fein,.42,.68,0,.45),blau,(.188,.222,.202))
    r_h,(_,h) = fassplatte(b),b['vorplatz']['fass']
    hoch = r('SUBTRACT',g.z,r_h)
    ab = r('ADD',r('ADD',r('MULTIPLY',fein,.55),r('MULTIPLY',grob,.55)),r('MULTIPLY',korn,.5))
    farbe = g.mische(g.rampe(ab,.54,.66,0,.92),blau,holz)
    streifen = g.wolke(g.skala(g.ort,(1,1,.05)),19,3)
    for reif in (.14,.53,.9):
        tief = r('SUBTRACT',reif*h,hoch)
        fahne = r('MULTIPLY',g.rampe(tief,-.03,-.005),g.rampe(tief,.04,.34,1,0))
        rost = r('MULTIPLY',fahne,g.rampe(streifen,.40,.56,.12,.95))
        farbe = g.mische(rost,farbe,g.mische(fein,(.120,.050,.022),(.205,.098,.044)))
    nass = r('MULTIPLY',g.rampe(r('ADD',hoch,r('MULTIPLY',grob,.22)),.14,.42,1,0),.78)
    farbe = g.mische(nass,farbe,g.mische(g.rampe(fein,.4,.65),(.040,.043,.020),(.090,.078,.048)))
    g.baum.links.new(farbe,haut.inputs['Base Color'])
    for v in list(haut.inputs['Roughness'].links):
        g.baum.links.remove(v)
    haut.inputs['Roughness'].default_value = .88
    material['fass'] = g.material


def efeustoff(material):
    from stoffe import Graph
    g = Graph('Efeublatt',{})
    blatt = g.bild('hof-efeu-farbe',g.uv)
    alt = g.rampe(g.wolke(g.ort,7,2),.52,.68,0,.75)
    farbe = g.mische(1,blatt,g.mische(alt,(1.12,1.42,1.02),(1.75,1.18,.72)),'MULTIPLY')
    haut = g.neu('BsdfPrincipled',**{'Base Color':farbe,'Roughness':.59})
    durch = g.neu('BsdfTranslucent',Color=farbe)
    g.neu('OutputMaterial',Surface=g.neu('MixShader',.23,haut.outputs[0],durch.outputs[0]).outputs[0])
    material['efeu'] = g.material


def dichteres_laub(n, zufall):
    """Blattscan auf die sechs Dreiecke je Blatt legen, dazu versetzte Nachbarblätter."""
    lage = [(0,0),(.38,.1),(.27,.33)],[(0,0),(.27,.33),(0,.92)],[(.27,.33),(.43,.56),(0,.92)]
    uv = [[(.5+k*x,1-z) for x,z in ring] for k in (-1,1) for ring in lage]
    laub = [i for i,(s,_,_) in enumerate(n.flaechen) if s=='efeu']
    if len(laub)%6:
        raise ValueError('Efeublatt hat nicht mehr sechs Dreiecke')
    neu = [f for f in n.flaechen if f[0]!='efeu']
    for i in range(0,len(laub),6):
        ringe = [n.flaechen[j][1] for j in laub[i:i+6]]
        grund,spitze = ringe[0][0],ringe[1][2]
        l = math.dist(grund,spitze)/math.hypot(.92,.44)
        vorne = abs(grund[1]-spitze[1]-.44*l) < 1e-6
        for kopie in range(10):
            d = (0,0,0) if not kopie else (zufall.uniform(-.13,.13),zufall.uniform(.004,.05),zufall.uniform(-.12,.12))
            if kopie>4:
                # Jüngere Triebe füllen die Lücken zwischen den Ranken.
                d = (zufall.gauss(0,.15),zufall.uniform(.004,.09),zufall.gauss(0,.15))
            skala = 1.25 if not kopie else zufall.uniform(.8,1.5)
            v = (d[0],-d[1],d[2]) if vorne else (-d[1],d[0],d[2])
            for ring,k in zip(ringe,uv):
                neu.append(('efeu',[tuple(g+(p-g)*skala+a for p,g,a in zip(q,grund,v)) for q in ring],k))
    n.flaechen[:] = neu


def trampelrand(b, x, y):
    """Meter bis zum Rand des Trampelpfads, innen negativ. Dieselbe Linie wie `trampelrand` in haussaumplan.ts."""
    lauf = -y-b['breite']/2
    if lauf<0:
        return math.inf
    quer = x-b['tuer']['x']+.12*lauf*(1-math.exp(-lauf*.5))
    seite = -1 if quer<0 else 1
    return abs(quer)-VORLAGE['pfad']*(.78+.27*math.sin(lauf*.93+2.1*seite+1.3*math.sin(lauf*.41))
        +.17*math.sin(lauf*2.7+1.7*seite+1.9*math.sin(lauf*1.13)))


def bodenstoff(b):
    """Kies unter der Traufe, Trampelpfad zur Tür, Fahrspur vor dem Haus, dazwischen Gras und Laub."""
    from stoffe import Graph
    g = Graph('Hofboden',{})
    r = g.rechne
    uv = g.skala(g.ort,(.5,.5,1))
    laub = g.mische(1,g.bild('waldboden-farbe',g.skala(g.ort,(1/3,1/3,1))),(.72,.69,.42),'MULTIPLY')
    wiese = g.mische(1,g.bild('dorf11/leafy_grass-diff',uv),(.95,.93,.56),'MULTIPLY')
    kies = g.mische(1,g.bild('hof-kies-farbe',uv),(.62,.56,.47),'MULTIPLY')
    rausch = r('MULTIPLY',g.wolke(g.ort,1.3,5),1.1)
    abstand = r('MAXIMUM',r('SUBTRACT',r('ABSOLUTE',g.y),b['breite']/2),
                r('MAXIMUM',r('MULTIPLY',g.x,-1),r('SUBTRACT',g.x,b['laenge'])))
    hof = g.rampe(r('ADD',abstand,rausch),1.35,2.05,1,0)
    quer = r('ABSOLUTE',r('ADD',r('ADD',g.y,14.),r('MULTIPLY',g.x,.42)))
    spur = g.rampe(r('ADD',quer,rausch),1.35,2.,1,0)
    mitte = g.rampe(r('ADD',quer,r('MULTIPLY',rausch,.5)),.34,.62,.75,0)
    offen = r('MAXIMUM',hof,r('SUBTRACT',spur,r('MULTIPLY',spur,mitte)))
    grund = g.mische(g.rampe(g.wolke(g.ort,.6,4),.4,.6),wiese,laub)
    pfuetze = r('MULTIPLY',offen,g.rampe(g.wolke(g.ort,.9,2),.60,.66))
    farbe = g.mische(offen,grund,kies)
    farbe = g.mische(pfuetze,farbe,(.52,.49,.44),'MULTIPLY')
    # D1784: Trampelpfad, Formeln wie in src/world/hausboden.ts.
    lauf = r('MAXIMUM',r('SUBTRACT',r('MULTIPLY',g.y,-1),b['breite']/2),0)
    schwung = r('MULTIPLY',r('MULTIPLY',lauf,.12),r('SUBTRACT',1,r('EXPONENT',r('MULTIPLY',lauf,-.5))))
    links = r('ADD',r('SUBTRACT',g.x,b['tuer']['x']),schwung)
    seite = r('SUBTRACT',r('MULTIPLY',r('GREATER_THAN',links,0),2),1)
    def welle(takt,versatz,hub,innen):
        phase = r('ADD',r('MULTIPLY',lauf,takt),r('MULTIPLY',seite,versatz))
        return r('SINE',r('ADD',phase,r('MULTIPLY',r('SINE',r('MULTIPLY',lauf,innen)),hub)))
    ufer = r('MULTIPLY',r('ADD',.78,r('ADD',r('MULTIPLY',welle(.93,2.1,1.3,.41),.27),
                                       r('MULTIPLY',welle(2.7,1.7,1.9,1.13),.17))),VORLAGE['pfad'])
    krume = r('MULTIPLY',r('SUBTRACT',g.wolke(g.ort,11,8),.5),1.15)
    quer = r('ABSOLUTE',links)
    # Die Rampe klemmt auf 0..1, deshalb der Abstand vom Rand um einen halben Meter verschoben.
    pfad = r('MULTIPLY',g.rampe(r('ADD',r('ADD',r('SUBTRACT',quer,ufer),krume),.5),.45,.55,1,0),
             r('LESS_THAN',g.y,-b['breite']/2))
    tritt = r('MULTIPLY',pfad,g.rampe(r('ADD',quer,krume),.10,.42,1,0))
    korn = g.neu('RGBToBW',g.bild('hof-kies-farbe',g.ort)).outputs[0]
    hell = r('ADD',.62,r('MULTIPLY',korn,1.25))
    erde = g.mische(1,VORLAGE['erde'],g.neu('CombineXYZ',hell,hell,hell).outputs[0],'MULTIPLY')
    erde = g.mische(g.rampe(korn,.58,.72,0,.7),erde,g.mische(1,kies,(.62,.62,.62),'MULTIPLY'))
    erde = g.mische(tritt,erde,g.mische(1,erde,(.74,.72,.70),'MULTIPLY'))
    farbe = g.mische(pfad,farbe,erde)
    normal = g.mische(offen,g.bild('dorf11/leafy_grass-nor',uv,True),g.bild('hof-kies-normal',uv,True))
    n = g.neu('NormalMap',Strength=1.2,Color=normal)
    g.fertig(farbe,r('SUBTRACT',g.rampe(pfuetze,0,1,.93,.22),r('MULTIPLY',tritt,.24)),n.outputs[0])
    return g.material


def merke_orte(rand):
    """Standorte der Pflanzen für das Spiel mitschreiben, Achsen wie in vorlagerand.py."""
    orte,namen = {},{}
    def ort(name,x,y,z,winkel,skala):
        orte.setdefault(name,[]).append([round(float(w),4) for w in (x,-y,z,winkel,skala)])
    lade,pflanze,staffel = rand.lade,rand.pflanze,rand.staffel
    def geladen(datei):
        teile = lade(datei)
        if datei.startswith('props/'):
            namen[teile[0].name] = Path(datei).stem
        return teile
    def gepflanzt(o,x,y,z,winkel,skala=1.):
        # Netze aus einer GLB stehen auf Quaternion, dort übergeht Blender den Eulerwinkel.
        ort(namen.get(o.name,o.name.replace('Unterholz ','strauch')),x,y,z,winkel if o.rotation_mode=='XYZ' else 0,skala)
        pflanze(o,x,y,z,winkel,skala)
    def gestaffelt(o,stellen,stoff):
        for stelle in stellen:
            ort(o.name,*stelle)
        staffel(o,stellen,stoff)
    rand.lade,rand.pflanze,rand.staffel = geladen,gepflanzt,gestaffelt
    return orte


def umgebung(b, haus, log):
    import bpy
    import siedlungsrand as rand
    import stoffe
    from spiel import hindernisse
    standorte = merke_orte(rand)
    rng = random.Random(b['saat'])
    w,l = b['breite']/2,b['laenge']
    gesperrt = hindernisse(haus)
    def abstand(x,y):
        return max(-x,x-l,abs(y)-w)
    def spur(x,y):
        return abs(y+14+.42*x)
    def frei(x,y,r):
        if abstand(x,y)<r or (abs(x-b['tuer']['x'])<.75 and -w-2.4<y<0):
            return False
        return not any(t['x0']-r<x<t['x1']+r and t['z0']-r<-y<t['z1']+r for t in gesperrt)
    bpy.ops.mesh.primitive_plane_add(size=160,location=(8,0,-.004))
    bpy.context.object.data.materials.append(bodenstoff(b))

    # Bäume mit derselben Rinde und demselben Laub wie an der Siedlung.
    rinde = [rand.stamm(False),rand.stamm(True)]
    krone = [rand.laub('Buchenlaub','laub-bueschel',(1.5,1.25,.68)),rand.laub('Birkenlaub','laub-bueschel',(1.75,1.45,.85))]
    for art,orte in BAEUME.items():
        baum, = rand.lade('props/baum-'+art+'-nah.glb')
        m = baum.data
        m.materials.append(rinde['birke' in art])
        m.materials.append(krone['birke' in art])
        farbe = m.color_attributes['Color']
        if farbe.domain!='CORNER':
            raise ValueError('Blattmaske nicht an den Flächenecken')
        for p in m.polygons:
            p.material_index = int(farbe.data[p.loop_start].color[3]>.5)
        for x,y in orte:
            rand.pflanze(baum,x,y,0,rng.uniform(0,math.tau))

    # Wiese aus den Scans, im Kies und in der Fahrspur nur einzelne Büschel.
    saetze = {o.name:o for o in rand.lade('material/dorf11/wiese.glb') if not o.name.endswith('Fern')}
    gewicht = {'mittel1':5,'mittel2':9,'bermuda':1.5,'loewenzahn':.12,'scharbock':.4,'sauerampfer':.45,'kraut':.35}
    # Die Netze sind auf 1 m Höhe normiert, flache Rosetten also mehrere Meter breit.
    breite = {'loewenzahn':.27,'scharbock':.22,'kraut':.34,'bermuda':.24}
    gruppen = {k:[] for k in saetze}
    gras = rand.laub('Wiesensaum','dorf11/wiese-diff',(1.5,1.4,.86))
    for _ in range(VORLAGE['horste']):
        y = rng.triangular(-24.5,6,-24.5) if rng.random()<.6 else rng.uniform(-24.5,8)
        x = rng.uniform(-15,26)
        d = abstand(x,y)
        kahl = d<VORLAGE['kies'] or .3<spur(x,y)<VORLAGE['weg']
        if not frei(x,y,.09) or kahl and rng.random()<.86:
            continue
        art = rng.choices(list(saetze),weights=[gewicht[k] for k in saetze])[0]
        hoehe = rng.uniform(.07,.17) if kahl else rng.uniform(.20,.46)
        if art in breite:
            hoehe = min(hoehe,breite[art]*rng.uniform(.6,1)/max(saetze[art].dimensions[:2]))
        # Erst nach allen Würfen aussortieren, sonst verschieben sich die übrigen Pflanzen.
        if trampelrand(b,x,y)<.12:
            continue
        gruppen[art].append((x,y,-.008,rng.uniform(0,math.tau),hoehe))
    for art,v in saetze.items():
        rand.staffel(v,gruppen[art],gras)

    # Feine lange Halme, zwei gekreuzte Karten in den Atlasmaßen wie haus.wiesensaum.
    atlas = json.loads((stoffe.ORDNER/'gras-horste.json').read_text(encoding='utf8'))['kacheln']
    punkte,uv = [],[]
    for _ in range(VORLAGE['halme']):
        y = rng.triangular(-24.8,6,-24.8) if rng.random()<.7 else rng.uniform(-24.8,8)
        x = rng.uniform(-15,26)
        kahl = abstand(x,y)<VORLAGE['kies'] or .3<spur(x,y)<VORLAGE['weg']
        if not frei(x,y,.12) or kahl and rng.random()<.93:
            continue
        k = rng.choices(atlas,weights=[5 if k['art']=='gruen' else 1 for k in atlas])[0]
        u,v,bu,hv = k['rect']
        l = k['groesse']*(rng.uniform(.35,.6) if kahl else rng.uniform(.8,1.35))
        winkel = rng.uniform(0,math.tau)
        rand_m = trampelrand(b,x,y)
        if rand_m<-.06:
            continue
        l *= min(1,.4+max(0,rand_m))
        for a in (winkel,winkel+math.pi/2):
            dx,dy = math.cos(a)*l/2,math.sin(a)*l/2
            punkte.extend([(x-dx,y-dy,-.01),(x+dx,y+dy,-.01),(x+dx,y+dy,l-.01),(x-dx,y-dy,l-.01)])
            uv.extend([(u,v),(u+bu,v),(u+bu,v+hv),(u,v+hv)])
    netz = bpy.data.meshes.new('Halme')
    netz.from_pydata(punkte,[],[tuple(range(i,i+4)) for i in range(0,len(punkte),4)])
    netz.materials.append(rand.laub('Halme','gras-horste',(1.7,1.62,1.05)))
    netz.uv_layers.new().data.foreach_set('uv',[c for paar in uv for c in paar])
    netz.update()
    bpy.context.scene.collection.objects.link(bpy.data.objects.new('Halme',netz))

    # Brennnesseln und Stauden am Sockel, dichter an der nassen Westecke.
    bpy.ops.import_scene.gltf(filepath=str(stoffe.ORDNER.parent/'props/kraut_scan_hof.glb'))
    kraut = {}
    for o in bpy.context.selected_objects:
        o.hide_render = True
        if o.type=='MESH' and o.name.endswith('_nah'):
            o.data.transform(o.matrix_world)
            o.matrix_world.identity()
            kraut[o.name] = o
    gesetzt = 0
    for i in range(VORLAGE['nesseln']*6):
        if gesetzt==VORLAGE['nesseln']:
            break
        x = rng.choice((rng.triangular(-1.2,l,0),rng.uniform(-.8,l+1)))
        y = -w-rng.triangular(.12,.95,.2)
        # Unter dem Tritt, der Bank und den Fenstern bleibt Platz zum Gehen.
        if not frei(x,y,.16) or 4.1<x<9.6 and rng.random()<.72:
            continue
        nessel = i%5<2
        o = kraut[('nessel_' if nessel else 'kraut_')+rng.choice('ab')+'_nah']
        hoch = max(p[2] for p in o.bound_box)
        breit = max(abs(p[0]) for p in o.bound_box)*2
        rand.pflanze(o,x,y,0,rng.uniform(0,math.tau),rng.uniform(.42,.82)/hoch if nessel else rng.uniform(.34,.56)/breit)
        gesetzt += 1
    farn = stoffe.blattkarte('Waldfarn','hof-farn-farbe')
    arten = [rand.lade('props/farn_scan_'+a+'.glb')[0] for a in 'abcd']
    for v in arten:
        v.data.materials.append(farn)
    farne = 0
    for x,y,zahl,streuung in ((.9,-5.15,13,.75),(-1.1,-5.3,12,.8),(3.6,-5.1,7,.6),(12.9,-5.2,6,.8),(16.6,-5.2,7,.8),(-6,-2,12,2.4)):
        for _ in range(zahl*3):
            u,v = x+rng.uniform(-1,1)*streuung,y+rng.uniform(-1,1)*min(.5,streuung)
            if farne<VORLAGE['farne'] and frei(u,v,.34):
                rand.pflanze(rng.choice(arten),u,v,0,rng.uniform(0,math.tau),rng.uniform(.62,1.05))
                farne += 1
    daten = json.loads((HIER.parents[1]/'.cache/hausbau/saum.json').read_text(encoding='utf8'))
    # gebuesch() setzt an die Reihe. Hier nur ihre Netze, Orte neben und hinter dem Haus.
    import numpy as np
    holz,gruen = rand.stamm(False),rand.laub('Hartriegel und Hasel','strauchzweige',(1.5,1.3,.75))
    straeucher = []
    for i,d in enumerate(daten['netze']):
        netz = bpy.data.meshes.new(f'Unterholz {i}')
        p = np.array(d['position']).reshape(-1,3)[:,[0,2,1]]*d['hoehe']
        p[:,1] *= -1
        dreiecke = np.array(d['index']).reshape(-1,3)
        netz.from_pydata(p.tolist(),[],dreiecke.tolist())
        netz.materials.append(holz)
        netz.materials.append(gruen)
        netz.polygons.foreach_set('material_index',np.array(d['blatt'],dtype=np.int32)[dreiecke[:,0]])
        netz.uv_layers.new().data.foreach_set('uv',np.array(d['uv'],dtype=np.float32).reshape(-1,2)[dreiecke].ravel())
        netz.update()
        straeucher.append(bpy.data.objects.new(netz.name,netz))
    for _ in range(300):
        x,y = rng.uniform(-24,42),rng.uniform(-6,26)
        if y>7.5 or x<-7 or x>20 and y>-3:
            rand.pflanze(rng.choice(straeucher),x,y,0,rng.uniform(0,math.tau))
    bpy.context.scene.cycles.transparent_max_bounces = 24
    log(f'Umgebung: {sum(map(len,gruppen.values()))} Grashorste, {gesetzt} Stauden, {farne} Farne')
    return standorte


def vereine(einbauten, material, b, log):
    """Einbauten zu Baugruppen fügen. Stücknummer und Los wandern von ObjectInfo an die Flächen."""
    import bpy
    from mathutils import Vector
    for m in {id(m):m for m in material.values()}.values():
        baum = m.node_tree
        for k in [k for k in baum.nodes if k.type=='OBJECT_INFO']:
            for ausgang,merkmal in (('Object Index','Stuecknr'),('Random','Los')):
                ziele = [v.to_socket for v in k.outputs[ausgang].links]
                if ziele:
                    wert = baum.nodes.new('ShaderNodeAttribute')
                    wert.attribute_name = merkmal
                    for z in ziele:
                        baum.links.new(wert.outputs['Fac'],z)
            baum.nodes.remove(k)
    art_zu = {art:name for name,arten in GRUPPEN.items() for art in arten}
    zufall = random.Random(f"{b['saat']}/Los")
    gruppen = {}
    for nr,art,o in einbauten:
        o.data = o.data.copy()
        n = len(o.data.polygons)
        for merkmal,wert in (('Stuecknr',float(nr)),('Los',zufall.random())):
            o.data.attributes.new(merkmal,'FLOAT','FACE').data.foreach_set('value',[wert]*n)
        name = art_zu.get(art,art)
        if art=='Mauer':
            bpy.context.view_layer.update()
            mitte = sum((o.matrix_world @ Vector(p) for p in o.bound_box),Vector())/8
            quer = abs(mitte.y)>b['breite']/4
            name = 'Mauer'+(('Vorn' if mitte.y<0 else 'Hinten') if quer else 'West' if mitte.x<b['laenge']/2 else 'Ost')
        gruppen.setdefault(name,[]).append(o)
    for i,(name,teile) in enumerate(sorted(gruppen.items())):
        bpy.ops.object.select_all(action='DESELECT')
        for o in teile:
            o.select_set(True)
        bpy.context.view_layer.objects.active = teile[0]
        if len(teile)>1:
            bpy.ops.object.join()
        o = bpy.context.view_layer.objects.active
        bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
        o.name,o.data.name,o.pass_index = name,name,i
        if o.name!=name:
            raise ValueError(f'Name vergeben: {name}')
        gesehen,doppelt = set(),0
        for p in o.data.polygons:
            ecken = frozenset(p.vertices)
            doppelt += (len(p.vertices)-2)*(ecken in gesehen)
            gesehen.add(ecken)
        dreiecke = sum(len(p.vertices)-2 for p in o.data.polygons)
        log(f'GRUPPE {name} {len(teile)} Einbauten {dreiecke} Dreiecke {doppelt} doppelt')


def szene_bauen(log):
    import bpy
    import siedlung
    import stoffe
    import teile
    from mathutils import Matrix
    blatt = json.loads(h.BLATT.read_text(encoding='utf8'))
    blatt['spiel']['runde'] = 2
    blatt['tuer']['bretterdach'] = VORLAGE['bretterdach']
    haus,_ = h.plan(blatt,log)
    b = dict(haus.b)
    b['oberflaechen'] = dict(b['oberflaechen'],braun=VORLAGE['braun'],grau=VORLAGE['grau'],gruen=VORLAGE['gruen'],
                             saettigung=dict(b['oberflaechen']['saettigung'],braun=VORLAGE['saettigung']))
    szene = bpy.context.scene
    for o in list(szene.objects):
        bpy.data.objects.remove(o)
    h.cycles(bpy,szene,b,log)
    siedlung.siedlungslicht(bpy,szene,b['licht'])
    szene.view_settings.look = 'AgX - Base Contrast'
    sonne = bpy.data.objects['Waldsonne'].data
    sonne.energy = VORLAGE['sonne']
    next(k for k in szene.world.node_tree.nodes if k.type=='BACKGROUND').inputs['Strength'].default_value = VORLAGE['himmel']
    material = stoffe.erzeuge(b,log)
    putzstoffe(material,b)
    dachstoff(material,b)
    vordachstoff(material,b)
    fassstoff(material,b)
    efeustoff(material)
    zufall = random.Random(f"{b['saat']}/Laub")
    netze,einbauten = {},[]
    for nr,teil in enumerate(haus.teile):
        if teil.netz not in netze:
            if any(s=='efeu' for s,_,_ in teil.netz.flaechen):
                dichteres_laub(teil.netz,zufall)
            if teil.art=='Regentonne':
                neu = {'daube':'fass','eisen':'rost'}
                teil.netz.flaechen[:] = [(neu.get(f[0],f[0]),*f[1:]) for f in teil.netz.flaechen]
            netze[teil.netz] = h.netzdaten(bpy,teil.art,teil.netz,material)
        o = bpy.data.objects.new(teil.art,netze[teil.netz])
        szene.collection.objects.link(o)
        o.matrix_world = Matrix.Translation(teil.lage.ort) @ Matrix(teil.lage.achsen).transposed().to_4x4()
        einbauten.append((nr,teil.art,o))
        if teil.art=='Haustuer':
            tuerlage = teil.lage
        if teil.art=='Geweih':
            # Neben das breitere Vordach, sonst steckt eine Stange im Brett.
            o.matrix_world = Matrix.Translation((-VORLAGE['geweih'],0,0)) @ o.matrix_world
    netz = Netz(b,0,'heil',f"{b['saat']}/Vordach")
    teile.bretterdach(netz)
    o = bpy.data.objects.new('Vordach',h.netzdaten(bpy,'Vordach',netz,material))
    szene.collection.objects.link(o)
    o.matrix_world = Matrix.Translation(tuerlage.ort) @ Matrix(tuerlage.achsen).transposed().to_4x4()
    einbauten.append((len(einbauten),'Vordach',o))
    vereine(einbauten,material,b,log)
    return b,umgebung(b,haus,log)


def start():
    import bpy
    from mathutils import Vector
    args = sys.argv[sys.argv.index('--')+1:]
    datei = None
    if '--szene' in args:
        i = args.index('--szene')
        datei = Path(args[i+1]).resolve()
        args = args[:i]
    ordner = Path(args[0]).resolve()
    ordner.mkdir(parents=True,exist_ok=True)
    namen = args[1].split(',') if len(args)>1 else ['ganz','nah']
    b,orte = szene_bauen(lambda t:print(t,flush=True))
    if '--orte' in sys.argv:
        from himmelsraster import raster
        ziel = Path(sys.argv[sys.argv.index('--orte')+1])
        ziel.write_text(json.dumps(dict(orte=orte,platten=[],horste=[],himmel=raster(b['saat'])),separators=(',',':'))+'\n')
        print('Standorte',{k:len(v) for k,v in orte.items()},flush=True)
        return
    szene = bpy.context.scene
    kamera = bpy.data.cameras.new('Vergleich')
    kamera.sensor_width = 36
    auge = bpy.data.objects.new('Vergleich',kamera)
    szene.collection.objects.link(auge)
    szene.camera = auge
    for name in namen:
        ort,ziel,kamera.lens = VORLAGE[name+'blick'] if name+'blick' in VORLAGE else b['kameras'][name]
        szene.render.resolution_x,szene.render.resolution_y = (1672,941) if name=='nah' else (1536,1024)
        auge.location = ort
        auge.rotation_euler = (Vector(ziel)-Vector(ort)).to_track_quat('-Z','Y').to_euler()
        if datei:
            datei.parent.mkdir(parents=True,exist_ok=True)
            bpy.ops.wm.save_as_mainfile(filepath=str(datei))
            datei = None
        szene.render.filepath = str(ordner/(name+'.png'))
        if 'FINISHED' not in bpy.ops.render.render(write_still=True):
            raise RuntimeError(f'Kein Bild für {name}')
        print('Fertig',name,flush=True)


if __name__=='__main__':
    start()
