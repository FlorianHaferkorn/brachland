"""D1690 · Schnittbahnen in der Standhaltung für den Spielbau.

Blender --background --factory-startup --python tools/schneiderei/tragbar.py -- <ordner>
Alternativ drei Aufrufe mit je einem weiteren Argument: netz, karten, bilder.
Alle Abstände in m. Nur vorhandene lokale GLB und das mitgelieferte NumPy.
"""
from __future__ import annotations

from collections import Counter
import heapq
import json
from math import cos, radians, sin, sqrt
from pathlib import Path
import re
import sys
import struct
from time import monotonic
import traceback

HIER = Path(__file__).resolve().parent
QUELLE = HIER.parents[1] / '.cache/schneiderei'
GROESSE = 2048
RAND = 6  # Pixel Dilatation pro Kante, zuzüglich 2 px Reserve
# Zielzahlen des Auftrags. Die Kleinteile haben ein eigenes gemeinsames Konto.
GRENZE = dict(hemd=17000, weste=9000, hose=13000, klein=3000)
BAHNEN = {
    'hemd': dict(vorderteil=2000, ruecken=3400, passe=900, aermel=2450,
                 manschette=350, steg=460, kragen=810),
    'weste': dict(vorderteil=1590, ruecken=1840, stehkragen=550),
    'hose': dict(vorderteil=2270, hinterteil=2270, bund=610),
}
# Für Knöpfe und Schnalle, Leisten, Taschen, Flicken und Randprofile.
BESATZ = {
    'knopf-manschette': 132, 'knoepfe': 1056, 'sieben-hornknoepfe': 1022,
    'messingschnalle': 540, 'saumumschlag': 300, 'uebertritt-und-manschettenkanten': 1350,
    'brustflicken': 180, 'huefttasche': 420, 'leiste': 220, 'leiste-brust': 220,
    'eingriff': 142, 'gesaesstasche': 396, 'guertelschlaufen': 276,
    'knieflicken': 196, 'lederguertel': 656, 'saumbruch': 362,
    'schlitzleiste': 180, 'umschlagkante': 238,
}
KLEIN = ('knopf-manschette', 'knoepfe', 'sieben-hornknoepfe', 'messingschnalle')
# Maskenwerte in linearen Bytes. Nur Leinen, Loden, Köper und Leder erhalten Scans.
MASKE = {'leinen': 0, 'tannengruener-loden': 40, 'futter': 40, 'brauner-wollkoeper': 80,
         'stopftuch': 120, 'stopftuch-am-knie': 120, 'gegerbtes-leder': 160,
         'messing': 240}


def kennung(name: str) -> str:
    name = re.sub(r'\.\d+$', '', name.lower())
    return (name.replace('ä', 'ae').replace('ö', 'oe').replace('ü', 'ue').replace('ß', 'ss')
            .removesuffix('-') + ('-m' if name.endswith('-') else '')).replace('+', '-p').replace(' ', '-')


def art(name: str) -> str:
    return re.sub(r'-(p|m|links|rechts)$', '', name)


def log(zeile: str) -> None:
    text = f'{monotonic()-START:7.2f} s  {zeile}'
    print(text, flush=True)
    with (ZIEL / 'log.txt').open('a', encoding='utf-8') as datei:
        print(text, file=datei)


def normal(a, b, c):
    x, y, z = a
    u, v, w = b[0]-x, b[1]-y, b[2]-z
    r, s, t = c[0]-x, c[1]-y, c[2]-z
    return v*t-w*s, w*r-u*t, u*s-v*r


def kleinern(p: list, uv: list, flaechen: list, ziel: int, anker=()) -> list:
    """Kanten zur günstigeren vorhandenen Ecke einziehen.

    Die Randpunkte samt Nahtpartnern bleiben fest. Fehlermaß nach den Ebenen
    aller bisher vereinigten Dreiecke (quadratische Form). Das schwache
    Längenmaß gegen Schlitze und die Kippgrenze sind numerische Setzungen.
    """
    nachbarn = {i: {} for f in flaechen for i in f}
    quadrik = {i: [0.]*10 for i in nachbarn}
    for a, b, c in flaechen:
        x, y, z = normal(p[a], p[b], p[c])
        norm = sqrt(x*x+y*y+z*z) or 1.
        x, y, z = x/norm, y/norm, z/norm
        d = -(x*p[a][0]+y*p[a][1]+z*p[a][2])
        ebene = (x*x, y*y, z*z, 2*x*y, 2*x*z, 2*y*z, 2*d*x, 2*d*y, 2*d*z, d*d)
        for i, j, k in ((a,b,c), (b,c,a), (c,a,b)):
            nachbarn[i][j] = k
            quadrik[i] = [t+u for t, u in zip(quadrik[i], ebene)]

    rand = {i for i, ring in nachbarn.items() if set(ring) != set(ring.values())}
    rand.update(anker)
    stapel = []
    version = Counter()

    def einreihen(i, kanten=None):
        if i in rand:
            return
        a,b,c,d,e,f,g,h,l,s = quadrik[i]
        u,v,w = p[i]
        for j in nachbarn[i] if kanten is None else kanten:
            x,y,z = p[j]
            kosten = x*(a*x+d*y+e*z+g)+y*(b*y+f*z+h)+z*(c*z+l)+s
            kosten += .003*((x-u)**2+(y-v)**2+(z-w)**2)
            heapq.heappush(stapel, (kosten,i,j,version[i]))

    def erlaubt(i, j, ring):
        if len(ring.keys() & (nachbarn[j].keys() | set(nachbarn[j].values()))) > 2:
            return False
        for a,b in ring.items():
            if j in (a,b):
                continue
            # Keine umgeklappte UV, auch wenn der Stoff selbst in Falten liegt.
            u,v = uv[a]
            x,y = uv[b][0]-u, uv[b][1]-v
            if (x*(uv[i][1]-v)-y*(uv[i][0]-u))*(x*(uv[j][1]-v)-y*(uv[j][0]-u)) <= 0:
                return False
            t,r,s = normal(p[i], p[a], p[b])
            x,y,z = normal(p[j], p[a], p[b])
            if t*x+r*y+s*z < .10*(t*t+r*r+s*s):
                return False
        return True

    for i in nachbarn:
        einreihen(i)
    zahl = len(flaechen)
    while zahl > ziel and stapel:
        _,i,j,stand = heapq.heappop(stapel)
        if i not in nachbarn or version[i] != stand or j not in nachbarn[i]:
            continue
        ring = nachbarn[i]
        if not erlaubt(i, j, ring):
            continue
        for a,b in ring.items():
            del nachbarn[a][b]
            del nachbarn[b][i]
        del nachbarn[i]
        for a,b in ring.items():
            if j not in (a,b):
                nachbarn[j][a], nachbarn[a][b], nachbarn[b][j] = b, j, a
                if a not in rand:
                    # Bisher keine Kante a→j oder sie war am Rand des Fächers.
                    einreihen(a, (j,))
        quadrik[j] = [a+b for a,b in zip(quadrik[i], quadrik[j])]
        version[j] += 1
        einreihen(j)
        zahl -= 2
    ergebnis = [(i,j,k) for i, ring in nachbarn.items() for j,k in ring.items() if min(i,j,k) == i]
    if len(ergebnis) != zahl or zahl > ziel:
        raise ValueError(f'Nahtschutz: {len(ergebnis)} statt {zahl} Dreiecke, Ziel {ziel}')
    return ergebnis


def waehle(objekte) -> None:
    bpy.ops.object.select_all(action='DESELECT')
    for o in objekte:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objekte[0]


def uv_lesen(lage):
    feld = np.empty(2*len(lage.data), dtype=np.float32)
    lage.data.foreach_get('uv', feld)
    return feld.reshape((-1, 2))


def uv_setzen(lage, werte) -> None:
    lage.data.foreach_set('uv', np.asarray(werte, dtype=np.float32).ravel())


def objekt(name, netz, gruppe, stoff):
    netz.name = name
    netz.materials.clear()
    netz.materials.append(stoff)
    o = bpy.data.objects.new(name, netz)
    bpy.context.scene.collection.objects.link(o)
    o['stand'] = 'leicht'
    o['gruppe'] = gruppe
    return o


def rapport(teil: str) -> float:
    # Hemd-R8 hat seine UV bereits in Metern, bei Weste und Hose entspricht
    # eine Wiederholung der 160-mm-Stoffprobe aus westenbesatz.py.
    return 1. if teil == 'hemd' else .160


def standpunkte(glb: bytes, teil: str, s) -> list:
    """Erste Lage aus Solidify direkt in der Exportreihenfolge lesen.

    Der glTF-Import darf Punkte nach Material und Normalen neu gruppieren.
    Die drei Quell-GLB haben ihre Standkoordinaten direkt im Positionsfeld.
    """
    laenge, = struct.unpack_from('<I',glb,12)
    daten = json.loads(glb[20:20+laenge])
    knoten, = [n for n in daten['nodes'] if kennung(n['name'])==teil]
    if any(key in knoten for key in ('matrix','scale','rotation','translation')):
        raise ValueError(f'{teil}: unerwartete Transformation der Standhaltung')
    bahn = daten['meshes'][knoten['mesh']]['primitives'][0]

    def werte(i):
        a = daten['accessors'][i]
        block = daten['bufferViews'][a['bufferView']]
        n = {'VEC3':3,'VEC2':2,'SCALAR':1}[a['type']]
        typ = struct.Struct('<'+n*{5123:'H',5125:'I',5126:'f'}[a['componentType']])
        offset = 28+laenge+block.get('byteOffset',0)+a.get('byteOffset',0)
        schritt = block.get('byteStride',typ.size)
        return [typ.unpack_from(glb,offset+j*schritt) for j in range(a['count'])]

    p = werte(bahn['attributes']['POSITION'])
    uv = werte(bahn['attributes']['TEXCOORD_0'])
    index = werte(bahn['indices'])
    stoff = s.verbund()
    lage = {}
    mass = rapport(teil)
    for j,f in enumerate(s.flaechen):
        for k,i in enumerate(f):
            v, = index[3*j+k]
            u,w = uv[v]
            a,b = s.flach[i]
            if abs(a-u*mass)>1e-6 or abs(b-(1-w)*mass)>1e-6:
                raise ValueError(f'{teil}: Reihenfolge stimmt nicht mit dem Schnitt überein')
            x,y,z = p[v]
            if lage.setdefault(stoff[i],(x,-z,y)) != (x,-z,y):
                raise ValueError(f'{teil}: getrennte Naht im Ausgangsnetz')
    return [lage[i] for i in stoff]


def bundanker(teil, name, ecken, punkte):
    if teil == 'hemd' and art(name) in ('vorderteil','ruecken'):
        return {i for i in ecken if 1.058 < punkte[i][2] < 1.099 and i%2 == 0}
    return set()


def bahnen(teil, quelle, s, stoff):
    punkte = standpunkte(quelle.read_bytes(),teil,s)
    pos = np.asarray(punkte,dtype=np.float32)
    for nr,(name, ecken) in enumerate(s.teile.items(),1):
        k = kennung(name)
        innen = set(ecken)
        flaechen = [t for t in s.flaechen if t[0] in innen]
        # Stützpunkte am Überwurf bereits vor dem Einstecken behalten (m).
        anker = bundanker(teil,k,ecken,punkte)
        klein = kleinern(punkte,s.flach,flaechen,BAHNEN[teil][art(k)],anker)
        ids, lokal = np.unique(klein,return_inverse=True)
        neu = bpy.data.meshes.new(k)
        neu.from_pydata(pos[ids].tolist(), [], lokal.reshape((-1,3)).tolist())
        neu.polygons.foreach_set('use_smooth', np.ones(len(klein),dtype=bool))
        neu.update()
        for lage in ('Atlas','Fadenlauf'):
            uv_setzen(neu.uv_layers.new(name=lage),np.asarray(s.flach)[np.asarray(klein)])
        o = objekt(f'{teil}-{k}', neu, teil, stoff)
        o['bahn'] = nr
        yield o


AUFLAGEN = ('brustflicken','huefttasche','leiste','leiste-brust','eingriff','gesaesstasche',
            'knieflicken','schlitzleiste')


def auflagenwahl(uv):
    """Aufbau aus weste.aufnaehen und hosenbesatz.aufnaehen prüfen."""
    def flaeche(d):
        (x,y),(u,v),(s,t) = d
        return (u-x)*(t-y)-(v-y)*(s-x)
    decke = [abs(flaeche(d))>1.e-12 for d in uv]
    zahl = sum(decke)//2
    if not zahl or not all(decke[:2*zahl]) or any(decke[2*zahl:]):
        raise ValueError('Besatz ohne eindeutige Trennung von Oberseite, Unterseite und Wand')
    return list(range(zahl))+list(range(2*zahl,len(uv))),zahl


def besatz(teil, hoch, k, stoff):
    """Volle Knopf- und Schnallenkörper behalten. Die Garnzüge backen mit."""
    ziel = BESATZ[art(k)]
    # glTF trennt die harten Kanten der Taschen und Flicken in viele
    # einzelne Vierecke. Vor der Reduktion die deckungsgleichen Ecken der
    # Randstreifen mit der Bahn verbinden, sonst reißt deren Wand ab.
    vorlage = hoch.data
    if art(k) in AUFLAGEN:
        punkte = {}
        uv = uv_lesen(vorlage.uv_layers[0]).reshape((-1,3,2))
        wahl,zahl = auflagenwahl(uv)
        # Beide Lagen liegen im selben UV-Bereich. Die zweite Seite liegt
        # vollständig auf dem Träger. Nur Deckfläche und Randwand behalten.
        f = [tuple(punkte.setdefault(tuple(vorlage.vertices[i].co),len(punkte))
                   for i in vorlage.polygons[j].vertices) for j in wahl]
        schale = bpy.data.meshes.new('Besatzschale')
        schale.from_pydata(list(punkte),[],f)
        uv_setzen(schale.uv_layers.new(name='Schnitt'),uv[wahl])
        schale.polygons.foreach_set('use_smooth',np.arange(len(f))<zahl)
        schale.update()
        hoch.data = schale
    mod = hoch.modifiers.new('Besatz','DECIMATE')
    try:
        mod.use_collapse_triangulate = True
        mod.ratio = min(1., (ziel-1)/len(hoch.data.polygons))
        graph = bpy.context.evaluated_depsgraph_get()
        netz = bpy.data.meshes.new_from_object(hoch.evaluated_get(graph),depsgraph=graph)
    finally:
        hoch.modifiers.remove(mod)
        hoch.data = vorlage
    if not netz.polygons:
        raise ValueError(f'{k} ohne Flächen')
    name = f'{teil}-besatz-{k}'
    o = objekt(name,netz,teil,stoff)
    lagen = netz.uv_layers
    atlas = lagen[0] if lagen else lagen.new()
    atlas.name = 'Atlas'
    faden = uv_lesen(atlas)*rapport(teil)
    # Der letzte Stich des geschlossenen Rings verbindet sich in der
    # Geometrie mit dem ersten. Im Stofflauf folgt stattdessen der Umfang.
    if k in ('lederguertel','saumbruch','umschlagkante'):
        import hose
        umfang = hose.BUNDWEITE if k=='lederguertel' else 36*hose.KANTE
        u = faden[:,0].reshape((-1,3))
        u[(u.max(axis=1,keepdims=True)-u)>.5*umfang] += umfang
    uv_setzen(lagen.new(name='Fadenlauf'),faden)
    lagen.active_index = 0
    waehle([o])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.1,island_margin=.001)
    bpy.ops.object.mode_set(mode='OBJECT')
    # Fläche des abgewickelten Profils wieder auf Quadratmeter bringen.
    uv = uv_lesen(lagen[0])
    flaeche = sum(f.area for f in netz.polygons)
    a,b,c = uv.reshape((-1,3,2)).transpose((1,0,2))
    links, rechts = b-a,c-a
    plan = .5*np.abs(links[:,0]*rechts[:,1]-links[:,1]*rechts[:,0]).sum()
    if plan <= 0:
        raise ValueError(f'{name} ohne UV')
    uv_setzen(lagen[0],uv*sqrt(flaeche/plan))
    return o


def uvflaeche(uv) -> float:
    a,b,c = uv.reshape((-1,3,2)).astype(np.float64).transpose((1,0,2))
    links, rechts = b-a, c-a
    return float(.5*np.abs(links[:,0]*rechts[:,1]-links[:,1]*rechts[:,0]).sum())


def packen(teile) -> None:
    for o in teile:
        o.data.uv_layers.active_index = 0
        o.data.uv_layers[0].active_render = True
    waehle(teile)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    status = bpy.ops.uv.pack_islands(shape_method='AABB',rotate=True,rotate_method='CARDINAL',
                                     margin_method='FRACTION',margin=(RAND+2)/GROESSE)
    bpy.ops.object.mode_set(mode='OBJECT')
    if 'FINISHED' not in status:
        raise RuntimeError(f'UV-Packen {status}')
    dichten = []
    for o in teile:
        uv = uv_lesen(o.data.uv_layers[0])
        if not np.isfinite(uv).all() or uv.min() < -1e-5 or uv.max() > 1.00001:
            raise ValueError(f'{o.name}: UV außerhalb des Atlas')
        if '-besatz-' not in o.name:
            faden = uv_lesen(o.data.uv_layers[1])
            # Über die Fläche: Beim Packen wandern die Inseln eines Teils einzeln.
            dichten.append(GROESSE*.01*sqrt(uvflaeche(uv)/uvflaeche(faden)))
    if max(dichten) > 1.001*min(dichten):
        raise ValueError(f'Ungleichmäßige Texeldichte im Flachschnitt: {[round(d,2) for d in dichten]}')
    log(f'{min(dichten):.3f} bis {max(dichten):.3f} px/cm im Flachschnitt, '
        f'Packrand {RAND+2} px, Dilatation {RAND} px')


def pruefen(leicht, hoch) -> None:
    zaehler = Counter()
    for o in leicht:
        k = art(o.name.split('-besatz-')[-1])
        zahl = len(o.data.polygons)
        zaehler['klein' if k in KLEIN else o['gruppe']] += zahl
        log(f'{o.name} {zahl} Dreiecke')
    log(f'{dict(zaehler)}, zusammen {sum(zaehler.values())} Dreiecke')
    for k,z in GRENZE.items():
        if not 0 < zaehler[k] <= z:
            raise ValueError(f'{k}: {zaehler[k]} außerhalb 1…{z}')
    gesamt = []
    for teil in BAHNEN:
        p, f, proben = [], [], []
        for o in leicht:
            if o['gruppe'] == teil:
                start = len(p)
                p.extend(v.co.copy() for v in o.data.vertices)
                f.extend(tuple(i+start for i in t.vertices) for t in o.data.polygons)
        baum = BVHTree.FromPolygons(p,f,all_triangles=True)
        for o in hoch:
            if o['gruppe'] == teil:
                proben.extend(1000*baum.find_nearest(v.co)[3] for v in o.data.vertices)
        log(f'{teil}, Vorlage → Netz, alle Punkte inkl. Innenlage/Garn: '
            f'max {max(proben):.3f} mm, Mittel {sum(proben)/len(proben):.3f} mm')
        gesamt.extend(proben)
    log(f'Gesamt, max {max(gesamt):.3f} mm, Mittel {sum(gesamt)/len(gesamt):.3f} mm')


def markiere(o, s, teil):
    # Die Dreiecksreihenfolge des Imports einmal mit der echten UV vergleichen,
    # bevor der Bund Dreiecke abschneidet. Nur die erste Solidify-Lage markieren.
    n = len(s.flaechen)
    uv = uv_lesen(o.data.uv_layers[0])[:3*n].reshape((-1,3,2))
    if not np.allclose(uv*rapport(teil),np.asarray(s.flach)[np.asarray(s.flaechen)],
                       atol=1e-6,rtol=0.):
        raise ValueError(f'{teil}: Reihenfolge der importierten Außenbahn stimmt nicht')
    nummer = {i:j for j,e in enumerate(s.teile.values(),1) for i in e}
    lage = o.data.attributes.new('bahn','INT','FACE')
    werte = np.zeros(len(o.data.polygons),dtype=np.int32)
    werte[:n] = [nummer[f[0]] for f in s.flaechen]
    lage.data.foreach_set('value',werte)


# Kanalmittel der tatsächlich eingebetteten 8-Bit-PNG, auf Bytes gerundet.
# Kontrollwerte aus den freigegebenen GLB R8/R3/R3 (27.12.2026).
BILDMITTEL = {0:(188,175,157),40:(34,37,29),80:(64,54,45),120:(89,74,60)}


def bildlinear(bild,klasse):
    feld = np.empty(len(bild.pixels),dtype=np.float32)
    bild.pixels.foreach_get(feld)
    rgb = feld.reshape((-1,4))[:,:3]
    roh = rgb.mean(axis=0,dtype=np.float64)
    # Der Pixelzugriff kann die 8-Bit-Werte des ImBuf oder bereits
    # linearisierte Werte liefern. Mit dem ursprünglichen PNG abgleichen.
    soll = np.asarray(BILDMITTEL[klasse])
    if np.max(np.abs(roh*255-soll))<1.:
        rgb = np.where(rgb<=.04045,rgb/12.92,((rgb+.055)/1.055)**2.4)
    else:
        pruef = np.where(rgb<=.0031308,12.92*rgb,1.055*rgb**(1/2.4)-.055)
        if not np.max(np.abs(pruef.mean(axis=0,dtype=np.float64)*255-soll))<1.:
            raise ValueError(f'{bild.name}: Bilddaten weichen vom eingebetteten PNG ab, RGB {roh}')
    return rgb.reshape((bild.size[1],bild.size[0],3))


def bildmittel(bild,klasse):
    return bildlinear(bild,klasse).mean(axis=(0,1),dtype=np.float64)


def bandgewicht(frequenz):
    """Periodische Farbanteile je Meter. Weicher Übergang von 5 bis 50 mm.

    Butterworth-Form 4. Ordnung, an den beiden Grenzfrequenzen halbe
    Leistung. Der Gleichanteil der Färbung wird getrennt übernommen.
    """
    a = (.050*frequenz)**8
    return (a/((1+a)*(1+(.005*frequenz)**8)))**.5


def melierung(m):
    """Mittlere Farbvariation im Schnitt erhalten, ohne doppelte Fasern."""
    baum = m.node_tree
    bsdf = next(n for n in baum.nodes if n.type=='BSDF_PRINCIPLED')
    farbe = bsdf.inputs['Base Color']
    if not farbe.is_linked:
        return None
    quelle = farbe.links[0].from_node
    klasse = MASKE[kennung(m.name)]
    rgb = bildlinear(quelle.image,klasse)
    h,b = rgb.shape[:2]
    mass = .064 if klasse==0 else .160  # m aus atelier.py und westenbesatz.py
    # Periodische Faltung vermeidet Ränder beim Wiederholen der Stoffprobe.
    frequenz = np.hypot(np.fft.fftfreq(h,mass/h)[:,None],np.fft.rfftfreq(b,mass/b))
    gewicht = bandgewicht(frequenz)
    gewicht[0,0] = 1.
    feld = np.ones((h,b,4),dtype=np.float32)
    for k in range(3):
        feld[:,:,k] = np.fft.irfft2(np.fft.rfft2(rgb[:,:,k])*gewicht)
    feld[:,:,:3] = np.clip(feld[:,:,:3],0.,1.)
    bild = bpy.data.images.new('Melierung '+m.name,b,h,float_buffer=True,is_data=True)
    bild.pixels.foreach_set(feld.ravel())
    bild.update()
    quelle.image = bild
    log(f'{m.name}: 5–50 mm, RGB linear σ {feld[:,:,:3].std(axis=(0,1),dtype=np.float64).round(5)}')
    return quelle.outputs['Color']


def hochmaterial(hoch, einrichten=False):
    """Die GLB führen dasselbe PNG als Farbe UND Normale. Der Export
    überträgt das Höhenrelief aus atelier/weste/hosenbesatz nicht als solches.
    Für die Vorlage den ursprünglichen Bump wieder aus der Helligkeit ableiten.
    """
    geprueft = set()
    for o in hoch:
        for slot in o.material_slots:
            m = slot.material
            klasse = MASKE.get(kennung(m.name),200)
            if klasse not in (0,40,80,120) or kennung(m.name)=='futter':
                continue
            if 'Schnitt' not in o.data.uv_layers:
                raise ValueError(f'{o.name}: UV Schnitt fehlt')
            if m in geprueft:
                continue
            geprueft.add(m)
            baum = m.node_tree
            bsdf = next(n for n in baum.nodes if n.type=='BSDF_PRINCIPLED')
            quelle = bsdf.inputs['Base Color'].links[0].from_node
            if quelle.type!='TEX_IMAGE' or not quelle.image:
                raise ValueError(f'{m.name}: Farbbild fehlt')
            bild = quelle.image
            if einrichten:
                if not bild.packed_file:
                    bild.pack()
                bild.colorspace_settings.name = 'sRGB'
                uv = baum.nodes.new('ShaderNodeUVMap')
                uv.uv_map = 'Schnitt'
                if klasse==0:
                    mass = baum.nodes.new('ShaderNodeVectorMath')
                    mass.operation = 'SCALE'
                    mass.inputs['Scale'].default_value = 1/.064
                    baum.links.new(uv.outputs[0],mass.inputs[0])
                    uv = mass
                    bsdf.inputs['Roughness'].default_value = .90
                baum.links.new(uv.outputs[0],quelle.inputs['Vector'])
                bump = baum.nodes.new('ShaderNodeBump')
                # Höhenskalen aus den Schnittmaterialien inkl. Kontrastfaktor.
                bump.inputs['Distance'].default_value = {0:.00012,40:.00026*18,
                                                        80:.00022*8,120:.00024*5}[klasse]
                baum.links.new(quelle.outputs['Color'],bump.inputs['Height'])
                baum.links.new(bump.outputs[0],bsdf.inputs['Normal'])
                bsdf.inputs['Specular IOR Level'].default_value = .24
                bsdf.inputs['Sheen Weight'].default_value = .04 if klasse in (40,80) else 0.
            if not bild.packed_file or bild.colorspace_settings.name!='sRGB' or not all(bild.size):
                raise ValueError(f'{m.name}: gepacktes sRGB-Bild fehlt')
            mittel = bildmittel(bild,klasse)
            log(f'{m.name}: {tuple(bild.size)} gepackt, UV Schnitt, RGB linear {mittel.round(5)}')
            if not np.isfinite(mittel).all() or min(mittel)<=0.:
                raise ValueError(f'{m.name}: leere Bilddaten')


def vorlage(teil: str) -> Path:
    """Der letzte Fall des Stücks. Fremde Körper vorher in der Försterlage (grundlage.py, D1767)."""
    import figur
    if figur.name() == 'foerster':
        return QUELLE / f'{teil}-r{8 if teil=="hemd" else 3}' / f'{teil}-hoch.glb'
    return figur.QUELLE / 'grund' / f'{teil}-hoch.glb'


def netz() -> None:
    import figur
    import hose
    import schnitt
    import bund
    import weste
    for o in bpy.context.scene.objects:
        o.hide_render = True
    stoff = bpy.data.materials.new('Atlas')
    leicht, hoch = [], []
    m = json.loads((figur.QUELLE/'masse.json').read_text(encoding='utf-8'))
    for teil, s in (('hemd',schnitt.zuschnitt(m)), ('weste',weste.zuschnitt()), ('hose',hose.zuschnitt())):
        quelle = vorlage(teil)
        vorher = set(bpy.context.scene.objects)
        bpy.ops.import_scene.gltf(filepath=str(quelle),merge_vertices=False,import_pack_images=True)
        neu = [o for o in bpy.context.scene.objects if o not in vorher and o.type=='MESH']
        for o in neu:
            if o.matrix_world != Matrix.Identity(4):
                raise ValueError(f'{o.name}: Stand muss in Weltkoordinaten vorliegen')
            if o.data.uv_layers:
                o.data.uv_layers.active_index = 0
                o.data.uv_layers[0].active_render = True
                o.data.uv_layers[0].name = 'Schnitt'
            k = kennung(o.name)
            o['gruppe'], o['stand'] = teil,'hoch'
            hoch.append(o)
            if k == teil:
                markiere(o,s,teil)
                leicht.extend(bahnen(teil,quelle,s,stoff))
            elif art(k) in BESATZ:
                leicht.append(besatz(teil,o,k,stoff))
            elif not any(w in k for w in ('zwirn','garn','stiche','knopfloecher')):
                raise ValueError(f'Unbekannter Besatz: {o.name}')
    bund.anpassen(leicht,hoch,log)
    for o in leicht:
        ausrichten(o.data,o.name=='hemd-kragen')
    hochmaterial(hoch,True)
    pruefen(leicht,hoch)
    packen(leicht)
    waehle(leicht)
    datei = ZIEL / 'tragbar.glb'
    status = bpy.ops.export_scene.gltf(filepath=str(datei),export_format='GLB',use_selection=True,
        export_animations=False,export_yup=True,export_texcoords=True,export_normals=True,
        export_materials='NONE')
    if 'FINISHED' not in status:
        raise RuntimeError(f'GLB-Export {status}')
    with datei.open('rb') as f:
        f.seek(12)
        laenge = int.from_bytes(f.read(4),'little')
        f.read(4)
        daten = json.loads(f.read(laenge))
    if len(daten['meshes'])!=len(leicht) or any('TEXCOORD_1' not in p['attributes']
            for o in daten['meshes'] for p in o['primitives']):
        raise RuntimeError('Unvollständige Schnittteile oder zweite UV fehlt im GLB')
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(ZIEL/'stand.blend'),compress=False,check_existing=False)


def teile(stand):
    return [o for o in bpy.context.scene.objects if o.get('stand')==stand]


def versatz(nr):
    # Eigene Zelle je Schnittteil, dieselbe Translation für Ziel, Käfig und
    # Quelle. Abstand > 1 m bei höchstens 8 mm Strahl, keine fremden Treffer.
    return Vector((2*(nr%7),2*(nr//7),0))


def kaefighub(fehler):
    # Gemessene Abweichung plus 0,65 mm für die Aufwölbung des Garns.
    # Bei 8 mm Strahl bleiben bis zu 4 mm auf jeder Seite des Ziels.
    return min(.004,fehler+.00065)


def richtung(flaechen):
    """Über gemeinsame Kanten den Umlaufsinn je Zusammenhang fortsetzen."""
    kanten = {}
    nachbarn = [[] for _ in flaechen]
    for i,f in enumerate(flaechen):
        for a,b in zip(f,(*f[1:],f[0])):
            if a==b:
                continue
            k = min(a,b),max(a,b)
            if k in kanten:
                j,vor = kanten[k]
                drehen = vor==(a<b)
                nachbarn[i].append((j,drehen))
                nachbarn[j].append((i,drehen))
            else:
                kanten[k] = i,a<b
    drehen = {}
    for i in range(len(flaechen)):
        if i in drehen:
            continue
        drehen[i] = False
        stapel = [i]
        while stapel:
            a = stapel.pop()
            for b,wechsel in nachbarn[a]:
                if b not in drehen:
                    drehen[b] = drehen[a]^wechsel
                    stapel.append(b)
    return [i for i in drehen if drehen[i]]


def kragen_innen(p,fl):
    """Flächengewichtetes Vorzeichen um die Halsachse (Z bei Blender).

    Der Umschlag klappt die zuvor äußere Seite auf den Steg. Der
    Umlaufsinn bleibt lokal konsistent, zeigt aber am ganzen Kragen
    zur Haut. Die Naht am Steg behält ihre Lage und ihre UV.
    """
    skalar = 0.
    for i,j,k in fl:
        a,b,c = p[i],p[j],p[k]
        nx,ny,_ = normal(a,b,c)
        skalar += nx*(a[0]+b[0]+c[0])+ny*(a[1]+b[1]+c[1])
    return skalar < 0


def ausrichten(netz,kragen=False):
    fl = [tuple(f.vertices) for f in netz.polygons]
    falsch = richtung(fl)
    if kragen:
        for i in falsch:
            fl[i] = fl[i][::-1]
        if kragen_innen([v.co for v in netz.vertices],fl):
            falsch = sorted(set(range(len(fl))).difference(falsch))
            log(f'{netz.name}: Kragenumschlag zur Außenseite gedreht')
    for i in falsch:
        netz.polygons[i].flip()
    if falsch:
        netz.update()
        log(f'{netz.name}: {len(falsch)} Umlaufrichtungen korrigiert')


def ersetzt(teil: str, besatz: str) -> bool:
    """Knöpfe, Knopflöcher und Taschenleisten der Weste setzt jede andere Figur nach ihrem Zielbild neu (knopfleiste.mjs, taschen.mjs).

    Ihre Stiche und Schatten am alten Ort dürfen deshalb nicht im Tuch stehen (D1767).
    """
    import figur
    return figur.name() != 'foerster' and teil == 'weste' and any(k in besatz for k in ('hornkn','knopfl','leiste'))


def projektion(leicht,hoch):
    """Nur die zugehörige Außenseite und die dort aufliegenden Stiche.
    Alle Zellen teilen einen Cycles-Aufruf je Karte, auch bei getrennter UV.
    """
    stuecke = {(o['gruppe'],kennung(o.name)):o for o in hoch}
    quellen, hub, materialien = [], [], []
    for nr,ziel in enumerate(leicht):
        teil = ziel['gruppe']
        k = ziel.name.split('-besatz-')[-1] if '-besatz-' in ziel.name else teil
        quelle = stuecke[teil,k].data
        if teil==k:
            marken = quelle.attributes['bahn'].data
            auswahl = [i for i,x in enumerate(marken) if x.value==ziel['bahn']]
        elif art(k) in AUFLAGEN:
            auswahl,_ = auflagenwahl(uv_lesen(quelle.uv_layers[0]).reshape((-1,3,2)))
        else:
            auswahl = range(len(quelle.polygons))
        index, f, glatt = {}, [], []
        for j in auswahl:
            poly = quelle.polygons[j]
            f.append(tuple(index.setdefault(i,len(index)) for i in poly.vertices))
            glatt.append(poly.use_smooth)
        p = [quelle.vertices[i].co.copy() for i in index]
        baum = BVHTree.FromPolygons([v.co for v in ziel.data.vertices],
                                    [tuple(t.vertices) for t in ziel.data.polygons],all_triangles=True)
        abstand = max(baum.find_nearest(v)[3] for v in p)
        hub.append(kaefighub(abstand))
        log(f'{ziel.name}: Abweichung {1000*abstand:.3f} mm, Käfig {1000*hub[-1]:.3f} mm')
        netz = bpy.data.meshes.new('Quelle '+ziel.name)
        netz.from_pydata(p,[],f)
        if 'Schnitt' in quelle.uv_layers:
            uv = uv_lesen(quelle.uv_layers['Schnitt']).reshape((-1,3,2))
            uv_setzen(netz.uv_layers.new(name='Schnitt'),uv[auswahl])
        netz.polygons.foreach_set('use_smooth',np.asarray(glatt,dtype=bool))
        netz.update()
        ausrichten(netz,ziel.name=='hemd-kragen')
        mat = quelle.materials[quelle.polygons[auswahl[0]].material_index]
        materialien.append(mat)
        o = objekt('Quelle '+ziel.name,netz,teil,mat)
        o['stand'] = 'quelle'
        o.location = versatz(nr)
        quellen.append(o)

    # Zuordnung der Stiche vor dem Auseinanderziehen am nächsten Punkt
    # der feinen Außenflächen. Ein Stich kann zwei Bahnen verbinden.
    for teil in BAHNEN:
        p, f, nummer = [], [], []
        for nr,o in enumerate(quellen):
            if o['gruppe']!=teil:
                continue
            start = len(p)
            p.extend(v.co.copy() for v in o.data.vertices)
            f.extend(tuple(start+i for i in t.vertices) for t in o.data.polygons)
            nummer.extend([nr]*len(o.data.polygons))
        baum = BVHTree.FromPolygons(p,f,all_triangles=True)
        for o in hoch:
            k = kennung(o.name)
            if o['gruppe']!=teil or k==teil or art(k) in BESATZ or ersetzt(teil,k):
                continue
            p, f = [], []
            for t in o.data.polygons:
                _,_,j,d = baum.find_nearest(t.center)
                if d>.008:
                    continue
                start = len(p)
                v = versatz(nummer[j])
                p.extend(o.data.vertices[i].co+v for i in t.vertices)
                f.append((start,start+1,start+2))
            if f:
                netz = bpy.data.meshes.new('Stiche')
                netz.from_pydata(p,[],f)
                netz.update()
                garn = objekt('Stiche '+o.name,netz,teil,o.data.materials[0])
                garn['stand'] = 'garn'
                quellen.append(garn)
    return quellen,hub,materialien


def backnetz(leicht, getrennt: bool):
    p, f, uv, glatt = [], [], [], []
    for nr,o in enumerate(leicht):
        ort = versatz(nr) if getrennt else Vector((0,0,0))
        start = len(p)
        p.extend(v.co+ort for v in o.data.vertices)
        f.extend(tuple(i+start for i in t.vertices) for t in o.data.polygons)
        glatt.extend(t.use_smooth for t in o.data.polygons)
        uv.append(uv_lesen(o.data.uv_layers[0]))
    netz = bpy.data.meshes.new('Backnetz')
    netz.from_pydata(p,[],f)
    netz.polygons.foreach_set('use_smooth',np.asarray(glatt,dtype=bool))
    uv_setzen(netz.uv_layers.new(name='Atlas'),np.concatenate(uv))
    netz.update()
    stoff = bpy.data.materials.new('Backziel')
    stoff.use_nodes = True
    o = objekt('Backnetz',netz,'',stoff)
    o['stand'] = 'backen'
    baum = stoff.node_tree
    bild = baum.nodes.new('ShaderNodeTexImage')
    baum.nodes.active = bild
    return o,baum,bild


def schreibe(name, daten):
    """PNG mit expliziter Transferfunktion. Datenkarten sind lineare Bytes."""
    import zlib
    def block(typ,werte):
        return struct.pack('>I',len(werte))+typ+werte+struct.pack('>I',zlib.crc32(typ+werte))
    if name == 'farbe':
        daten = np.maximum(daten,0.)
        daten = np.where(daten <= .0031308,12.92*daten,1.055*daten**(1/2.4)-.055)
    feld = np.rint(np.clip(daten,0.,1.)*255.).astype('uint8')[::-1]
    kopf = struct.pack('>IIBBBBB',GROESSE,GROESSE,8,2 if feld.ndim==3 else 0,0,0,0)
    roh = b''.join(b'\0'+zeile.tobytes() for zeile in feld)
    with (ZIEL/f'{name}.png').open('wb') as aus:
        aus.write(b'\x89PNG\r\n\x1a\n')
        aus.write(block(b'IHDR',kopf))
        if name == 'farbe':
            aus.write(block(b'sRGB',b'\0'))
        aus.write(block(b'IDAT',zlib.compress(roh,3)))
        aus.write(block(b'IEND',b''))
    return feld[::-1]


def emission(baum, quelle=None, farbe=None):
    em = baum.nodes.new('ShaderNodeEmission')
    if quelle is None:
        em.inputs['Color'].default_value = farbe
    else:
        baum.links.new(quelle,em.inputs['Color'])
    aus = next(n for n in baum.nodes if n.type=='OUTPUT_MATERIAL')
    baum.links.new(em.outputs[0],aus.inputs['Surface'])


KLASSEN = {0:'Leinen',40:'Loden',80:'Wollköper',120:'Stopftuch',160:'Leder',
           200:'Horn/Zwirn',240:'Messing'}


def farbgrenze(werte, melden):
    fehler = []
    for k,name in KLASSEN.items():
        mittel = werte.get(k,0.)
        melden(f'farbe.png · {name}: {mittel:.2f} von 255')
        if not 8 <= mittel <= 255:
            fehler.append(name)
    if fehler:
        raise ValueError('Farbprüfung unter 8/255 oder fehlende Klasse: '+', '.join(fehler))


def grundwerte(m):
    # Tatsächliche lineare Mittel der gepackten Farbbilder, ohne zweite
    # Faserstruktur unter dem Scan. Beschläge und Garn haben konstante Farben.
    bsdf = next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    farbe = bsdf.inputs['Base Color']
    if farbe.is_linked:
        bild = farbe.links[0].from_node.image
        rgb = bildmittel(bild,MASKE[kennung(m.name)])
    else:
        rgb = tuple(farbe.default_value)[:3]
    return (*rgb,1.),(bsdf.inputs['Roughness'].default_value,MASKE.get(kennung(m.name),200)/255.,1.,1.)


def karten() -> None:
    szene = bpy.context.scene
    leicht,hoch = teile('leicht'),teile('hoch')
    for o in leicht+hoch:
        o.hide_render = True
    quellen,hub,materialien = projektion(leicht,hoch)
    werte = {m:grundwerte(m) for m in {o.active_material for o in quellen}}
    for m in werte:
        # Der Normalenlauf sieht nur die Form der Vorlage einschließlich Garn.
        bsdf = next(n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
        for link in list(bsdf.inputs['Normal'].links):
            m.node_tree.links.remove(link)
    ziel, _, knoten = backnetz(leicht,True)
    huelle = ziel.copy()
    huelle.data = ziel.data.copy()
    huelle.name = 'Projektionskäfig'
    szene.collection.objects.link(huelle)
    huelle.hide_render = True
    for v,n,d in zip(huelle.data.vertices,ziel.data.vertices,
                     (d for o,d in zip(leicht,hub) for _ in o.data.vertices)):
        v.co = n.co+n.normal*d
    huelle.data.update()
    waehle([ziel,*quellen])
    bild = bpy.data.images.new('Backfläche',GROESSE,GROESSE,float_buffer=True,is_data=True)
    bk = szene.render.bake
    bk.use_selected_to_active = True
    bk.use_clear = True
    bk.margin_type = 'EXTEND'
    bk.margin = RAND
    # Setzungen für die Projektion über Falten und gestickte Kanten.
    bk.cage_extrusion, bk.max_ray_distance = 0.,.008
    bk.normal_space = 'TANGENT'
    bk.normal_r, bk.normal_g, bk.normal_b = 'POS_X','POS_Y','POS_Z'

    def lauf(art):
        knoten.image = bild
        ziel.active_material.node_tree.nodes.active = knoten
        szene.cycles.samples = 1  # keine indirekten Lichtwege bei Emission und Normalen
        szene.cycles.use_denoising = False
        bpy.context.view_layer.update()
        status = bpy.ops.object.bake(type=art,normal_space='TANGENT',
            use_selected_to_active=bk.use_selected_to_active,use_clear=True,
            margin=RAND,margin_type='EXTEND',cage_extrusion=bk.cage_extrusion,
            use_cage=bk.use_selected_to_active,cage_object=huelle.name if bk.use_selected_to_active else '',
            max_ray_distance=bk.max_ray_distance)
        if 'FINISHED' not in status:
            raise RuntimeError(f'{art}: {status}')
        feld = np.empty(GROESSE*GROESSE*4,dtype=np.float32)
        bild.pixels.foreach_get(feld)
        log(f'Cycles CPU {art}')
        return feld.reshape((GROESSE,GROESSE,4))[:,:,:3].copy()

    normalbild = lauf('NORMAL')
    for m,(rgb,_) in werte.items():
        emission(m.node_tree,quelle=melierung(m),farbe=rgb)
    farbe = lauf('EMIT')
    for m,(_,daten) in werte.items():
        emission(m.node_tree,farbe=daten)
    daten = lauf('EMIT')
    for o in quellen:
        o.hide_render = True
    ziel.hide_render = True
    # Kurze Verdeckungsstrahlen am zusammengesetzten Stück. Dadurch wirft
    # die Weste auch im Hemd einen Schatten und die Schnalle auf dem Leder.
    for o in leicht:
        if '-besatz-' in o.name and ersetzt(o['gruppe'],o.name.split('-besatz-')[-1]):
            for v in o.data.vertices:
                v.co.x += 3.
    ziel,baum,knoten = backnetz(leicht,False)
    waehle([ziel])
    bk.use_selected_to_active = False
    ao = baum.nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = .025  # m, Setzung für Kontaktschatten
    ao.samples = 12
    emission(baum,ao.outputs['AO'])
    verdeckung = lauf('EMIT')[:,:,0]
    # Eigenes Material je Insel direkt im Zielnetz, ganz ohne Strahlen.
    # Bei Löchern/Fehlprojektion nie Texel aus einer Nachbarinsel holen.
    grund = list(dict.fromkeys(materialien))
    nummer = ziel.data.color_attributes.new(name='Traeger',type='FLOAT_COLOR',domain='POINT')
    ids = np.repeat([grund.index(m)+1 for m in materialien],[len(o.data.vertices) for o in leicht])
    farben = np.ones((len(ids),4),dtype=np.float32)
    farben[:,0] = ids/255.
    # Ortsfeste Gebrauchsspuren, ohne zweites Gewebe. Setzungen in Metern:
    # Abrieb vorn an den Knien und Schmutz vom Boden bis über die Umschläge.
    position = np.empty(3*len(ids),dtype=np.float32)
    ziel.data.vertices.foreach_get('co',position)
    x,y,z = position.reshape((-1,3)).T
    wolke = .6+.2*np.sin(75*x+43*z)+.2*np.sin(128*y-125*z)
    farben[:,1] = wolke*np.exp(-((z-.53)/.095)**2)*np.clip((-y-.025)/.06,0,1)
    farben[:,2] = wolke*np.clip((.31-z)/.15,0,1)**2
    nummer.data.foreach_set('color',farben.ravel())
    attribut = baum.nodes.new('ShaderNodeVertexColor')
    attribut.layer_name = 'Traeger'
    emission(baum,attribut.outputs['Color'])
    belegung = lauf('EMIT')
    traeger = np.rint(belegung[:,:,0]*255).astype(np.int32)
    belegt = traeger>0
    if not belegt.any() or traeger.max()>len(grund):
        raise ValueError('Ungültige Trägerkarte')
    treffer = daten[:,:,2]>.5
    log(f'Atlasbelegung mit Rand {belegt.mean()*100:.2f} %, '
        f'fehlende Strahltreffer {np.count_nonzero(belegt & ~treffer)}')
    if not (treffer & belegt).any():
        raise ValueError('Keine Projektion')
    loch = belegt & ~treffer
    for nr,m in enumerate(grund,1):
        fehlt = loch & (traeger==nr)
        farbe[fehlt] = werte[m][0][:3]
        daten[fehlt] = werte[m][1][:3]
    # Zurückweisende Normalen sind Gegenlagen in einer Falte. Hier gilt
    # die geometrische Normale, auch bei nicht getroffenen Randpixeln.
    rueck = normalbild[:,:,2]<=.5
    log(f'Rückseiten im Normalenlauf {np.count_nonzero(belegt & treffer & rueck)}')
    normalbild[~belegt | ~treffer | rueck] = (.5,.5,1.)
    maske = np.rint(daten[:,:,1]*255/40)*40
    wolle = (maske==80) | (maske==120)
    farbe *= (1+wolle*(.12*belegung[:,:,1]-.22*belegung[:,:,2]))[:,:,None]
    farbbyte = schreibe('farbe',farbe)
    mittel = {}
    for k in KLASSEN:
        probe = farbbyte[belegt & (maske==k)]
        if len(probe):
            mittel[k] = float(probe.mean())
    farbgrenze(mittel,log)
    schreibe('normale',normalbild)
    schreibe('rauheit',daten[:,:,0])
    schreibe('maske',maske/255)
    schreibe('ao',verdeckung)
    ziel.hide_render = True


# Rapport in m, Grundhelligkeit Y' und Streuung der Scans in sRGB-Bytes.
# Y' nach den Vorlagen, σ laut Auftrag bzw. Originalscan (stoffkarten.mjs).
SCANS = {
    0: ('leinen',.271,.271,176.,14.23),
    40: ('loden',.274,.274,36.,13.),
    80: ('wollkoeper',.270,.276,55.,14.31),
    160: ('leder',.400,.400,55.,10.33),
}

# Setzungen für die Dämpfung durch Texturfilter, Licht und Tonwertkurve.
# R3 ergab im Nahbild 38,1 % bei Leinen und 45,7 % bei Leder. Ziel mit
# Reserve ist etwa 70 %. Nur die Abweichung vom neutralen Helligkeitswert
# verstärken. Originalstreuung und Prüfgrenze bleiben unverändert.
FASERAUSGLEICH = {0:1.85, 160:1.50}


def lichtmass(klasse,sigma):
    # Der additive sRGB-Unterschied der Faser wird zum Faktor für die
    # lineare Albedo. 14,025 = 255 × 0,055 aus der sRGB-Transferfunktion.
    *_,grund,streuung = SCANS[klasse]
    return 255.*streuung/((grund+14.025)*sigma)


def scanmaterial(stoff):
    """Gleiche Datenkanäle, Meter-UV und Phasen wie in schneiderstoff.ts."""
    ordner = QUELLE/'stoffkarten'
    if not any((ordner/f'{name}.webp').exists() for name,*_ in SCANS.values()):
        log('Keine lokalen Scans, nur Bildpaare mit Atlas')
        return None
    scan = stoff.copy()
    scan.name = 'Atlas mit Stoffscans'
    baum = scan.node_tree
    bsdf = next(n for n in baum.nodes if n.type=='BSDF_PRINCIPLED')
    maske = next(n for n in baum.nodes if n.type=='TEX_IMAGE' and
                 Path(n.image.filepath).name=='maske.png').outputs['Color']
    uv = baum.nodes.new('ShaderNodeUVMap')
    uv.uv_map = 'Fadenlauf'
    faden = uv.outputs[0]

    def setze(eingang,wert):
        if isinstance(wert,(int,float,tuple)):
            eingang.default_value = wert
        else:
            baum.links.new(wert,eingang)

    def rechnung(op,*werte,vektor=False):
        n = baum.nodes.new('ShaderNodeVectorMath' if vektor else 'ShaderNodeMath')
        n.operation = op
        for eingang,wert in zip(n.inputs,werte):
            setze(eingang,wert)
        return n.outputs['Value' if op=='DOT_PRODUCT' else 0]

    def misch(t,a,b):
        n = baum.nodes.new('ShaderNodeMixRGB')
        for eingang,wert in zip(n.inputs,(t,a,b)):
            setze(eingang,wert)
        return n.outputs[0]

    def probe(bild,ort):
        n = baum.nodes.new('ShaderNodeTexImage')
        n.image = bild
        n.extension = 'REPEAT'
        setze(n.inputs[0],ort)
        return n.outputs[0],n.outputs[1]

    # Neutrale Probe auch für fehlende Kacheln, Garn, Flicken und Beschläge.
    rau = bsdf.inputs['Roughness'].links[0].from_socket
    daten = (.5,.5,.5,1.)
    kontrast = 0.
    r = rau
    for klasse,(name,x,y,_,_) in SCANS.items():
        pfad = ordner/f'{name}.webp'
        if not pfad.exists():
            log(f'Scan {name} fehlt, nur Atlas')
            continue
        bild = bpy.data.images.load(str(pfad))
        bild.alpha_mode = 'CHANNEL_PACKED'
        bild.colorspace_settings.name = 'Non-Color'
        feld = np.empty(len(bild.pixels),dtype=np.float32)
        bild.pixels.foreach_get(feld)
        hell = feld[::4]*255.
        log(f'{name}: WebP R {hell.mean():.2f} ± {hell.std():.2f} von 255')
        if abs(hell.mean()-128.)>2. or not hell.std()>10.:
            raise ValueError(f'{name}: ungültiger Helligkeitskanal im WebP')
        ort = rechnung('MULTIPLY',faden,(1/x,1/y,1.),vektor=True)
        rgb,a = probe(bild,ort)
        if name=='loden':
            zweite,alpha = probe(bild,rechnung('ADD',ort,(.413,.637,0.),vektor=True))
            w = rechnung('DOT_PRODUCT',faden,(12.,17.,0.),vektor=True)
            t = rechnung('MULTIPLY_ADD',rechnung('SINE',w),.5,.5)
            rgb,a = misch(t,rgb,zweite),misch(t,a,alpha)
            # Zwei unabhängige Phasen haben nach dem Mischen noch
            # t² + (1−t)² ihrer Varianz. Helligkeit und XY ausgleichen.
            gew = rechnung('MULTIPLY_ADD',rechnung('MULTIPLY',t,rechnung('SUBTRACT',t,1.)),2.,1.)
            abw = rechnung('SUBTRACT',rgb,(.5,.5,.5),vektor=True)
            korr = rechnung('MULTIPLY',abw,rechnung('INVERSE_SQRT',gew),vektor=True)
            rgb = rechnung('ADD',korr,(.5,.5,.5),vektor=True)
        wahl = rechnung('COMPARE',maske,klasse/255.,.5/255.)
        daten,r = misch(wahl,daten,rgb),misch(wahl,r,a)
        faktor = FASERAUSGLEICH.get(klasse,1.)
        log(f'{name}: Faserausgleich ×{faktor:.2f}')
        kontrast = rechnung('MULTIPLY_ADD',wahl,faktor*lichtmass(klasse,float(hell.std())),kontrast)
    setze(bsdf.inputs['Roughness'],misch(.5,rau,r))
    kanal = baum.nodes.new('ShaderNodeSeparateColor')
    setze(kanal.inputs[0],daten)
    hell,x,y = kanal.outputs[:3]
    farbe = bsdf.inputs['Base Color']
    relativ = rechnung('MULTIPLY_ADD',rechnung('SUBTRACT',hell,128/255.),kontrast,1.)
    faktor = rechnung('POWER',rechnung('MAXIMUM',.2,relativ),2.4)
    albedo = rechnung('MULTIPLY',farbe.links[0].from_socket,faktor,vektor=True)
    setze(farbe,rechnung('MINIMUM',albedo,(1.,1.,1.),vektor=True))
    x2,y2 = (rechnung('MULTIPLY_ADD',a,2.,-1.) for a in (x,y))
    z2 = rechnung('SUBTRACT',1.,rechnung('ADD',rechnung('MULTIPLY',x2,x2),rechnung('MULTIPLY',y2,y2)))
    z = rechnung('MULTIPLY_ADD',rechnung('SQRT',rechnung('MAXIMUM',.0001,z2)),.5,.5)
    normal = baum.nodes.new('ShaderNodeCombineXYZ')
    for eingang,wert in zip(normal.inputs,(x,y,z)):
        setze(eingang,wert)
    detail = baum.nodes.new('ShaderNodeNormalMap')
    detail.uv_map = 'Fadenlauf'
    setze(detail.inputs['Color'],normal.outputs[0])
    # Beide Normalen in denselben Raum bringen, nur den Anteil über
    # der glatten Flächennormale zur gebackenen Falte addieren.
    basis = baum.nodes.new('ShaderNodeNewGeometry').outputs['Normal']
    delta = rechnung('SUBTRACT',detail.outputs[0],basis,vektor=True)
    n = bsdf.inputs['Normal']
    summe = rechnung('ADD',n.links[0].from_socket,delta,vektor=True)
    setze(n,rechnung('NORMALIZE',summe,vektor=True))
    return scan


NAH = {'kragen': (0,40), 'knie': (80,), 'guertel': (160,)}


def kontrastgrenze(werte,melden):
    fehler = []
    for k,(gesamt,differenz,zahl) in werte.items():
        soll = SCANS[k][-1]
        melden(f'{KLASSEN[k]} · {zahl} innere Pixel, σ Y′ Nahbild {gesamt:.2f}, '
               f'σ Änderung durch Scan {differenz:.2f}, Original {soll:.2f} von 255 '
               f'({100*differenz/soll:.1f} %, Ziel ≥ 60 %)')
        if zahl<1024 or not min(gesamt,differenz)>=.60*soll:
            fehler.append(KLASSEN[k])
    if fehler:
        raise ValueError('Scanwirkung zu schwach oder zu kleine Stichprobe: '+', '.join(fehler))


def nahprobe(name,klassen):
    """Die eigentlichen PNGs vergleichen. Reine Beleuchtung, Falten und
    Melierung würden auch ohne Scan Streuung liefern. Daher die Änderung
    durch den Scan zusätzlich auf denselben Pixeln des Atlasbildes prüfen.
    """
    def lesen(vorsatz):
        bild = bpy.data.images.load(str(ZIEL/f'{vorsatz}{name}.png'),check_existing=False)
        bild.colorspace_settings.name = 'Non-Color'
        feld = np.empty(len(bild.pixels),dtype=np.float32)
        bild.pixels.foreach_get(feld)
        return feld.reshape((bild.size[1],bild.size[0],4))

    def hell(vorsatz):
        rgb = lesen(vorsatz)[:,:,:3]
        return rgb @ np.asarray([.2126*255.,.7152*255.,.0722*255.],dtype=np.float32)

    scan = hell('scan-')
    differenz = scan-hell('')
    maske = lesen('klasse-')
    klasse = np.where(maske[:,:,3]>.99,np.rint(255*maske[:,:,0]),-1)
    werte = {}
    for k in klassen:
        # Zwei Pixel Abstand von Hintergrund, Garn, Knöpfen und Nahtwechseln.
        innen = klasse==k
        for achse in (0,1):
            innen = np.logical_and.reduce([np.roll(innen,i,axis=achse) for i in range(-2,3)])
        innen[:2,:] = innen[-2:,:] = innen[:,:2] = innen[:,-2:] = False
        zahl = int(innen.sum())
        werte[k] = (float(scan[innen].std()),float(differenz[innen].std()),zahl) if zahl else (0.,0.,0)
    return werte


def bilder() -> None:
    szene = bpy.context.scene
    leicht,hoch = teile('leicht'),teile('hoch')
    stoff = leicht[0].data.materials[0]
    stoff.use_nodes = True
    baum = stoff.node_tree
    bsdf = next(n for n in baum.nodes if n.type=='BSDF_PRINCIPLED')

    def karte(name):
        tex = baum.nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(str(ZIEL/f'{name}.png'))
        tex.image.colorspace_settings.name = 'sRGB' if name=='farbe' else 'Non-Color'
        if name=='maske':
            tex.interpolation = 'Closest'
        return tex.outputs['Color']

    baum.links.new(karte('farbe'),bsdf.inputs['Base Color'])
    baum.links.new(karte('rauheit'),bsdf.inputs['Roughness'])
    n = baum.nodes.new('ShaderNodeNormalMap')
    baum.links.new(karte('normale'),n.inputs['Color'])
    baum.links.new(n.outputs['Normal'],bsdf.inputs['Normal'])
    metall = baum.nodes.new('ShaderNodeMath')
    metall.operation = 'GREATER_THAN'
    metall.inputs[1].default_value = 220/255
    maske = karte('maske')
    baum.links.new(maske,metall.inputs[0])
    baum.links.new(metall.outputs[0],bsdf.inputs['Metallic'])
    wolle = baum.nodes.new('ShaderNodeMath')
    wolle.operation = 'COMPARE'
    baum.links.new(maske,wolle.inputs[0])
    wolle.inputs[1].default_value,wolle.inputs[2].default_value = 60/255,21/255
    flaum = baum.nodes.new('ShaderNodeMath')
    flaum.operation = 'MULTIPLY'
    baum.links.new(wolle.outputs[0],flaum.inputs[0])
    flaum.inputs[1].default_value = .04
    baum.links.new(flaum.outputs[0],bsdf.inputs['Sheen Weight'])
    bsdf.inputs['Specular IOR Level'].default_value = .24
    scan = scanmaterial(stoff)
    if scan:
        for o in leicht:
            if 'Fadenlauf' not in o.data.uv_layers:
                raise ValueError(f'{o.name}: UV Fadenlauf für den Scan fehlt')
            if '-besatz-' not in o.name or o.name.endswith('lederguertel'):
                flaeche = uvflaeche(uv_lesen(o.data.uv_layers['Fadenlauf']))
                if not flaeche>0:
                    raise ValueError(f'{o.name}: UV Fadenlauf ohne Fläche')
    # Klassen im selben Kameraraster für die nachträgliche Nahbildprüfung.
    klassenbild = stoff.copy()
    bildbaum = klassenbild.node_tree
    klasse = next(n for n in bildbaum.nodes if n.type=='TEX_IMAGE' and
                  Path(n.image.filepath).name=='maske.png')
    emission(bildbaum,klasse.outputs['Color'])
    werte = {}
    # Cycles rechnet die Verdeckung im Prüfbild selbst. Die AO-Karte würde
    # dort den Kontaktschatten doppelt abdunkeln.
    dithern = szene.render.dither_intensity
    szene.render.resolution_percentage = 100
    szene.render.image_settings.file_format = 'PNG'
    szene.world = bpy.data.worlds.new('Atelier')
    szene.world.use_nodes = True
    szene.world.node_tree.nodes['Background'].inputs[0].default_value = (.20,.20,.20,1)
    szene.cycles.max_bounces = 2
    szene.cycles.denoiser = 'OPENIMAGEDENOISE'
    szene.cycles.denoising_use_gpu = False
    kamera = bpy.data.objects.new('Blick',bpy.data.cameras.new('Blick'))
    szene.collection.objects.link(kamera)
    szene.camera = kamera
    kamera.data.type = 'ORTHO'
    kamera.data.sensor_fit = 'VERTICAL'
    lampen = []
    # Anordnung, Flächenlicht in W und Abstände in m wie in atelier.py.
    for name,watt,seite,ort in [('Fenster',56,1.65,(-1.35,-1.55,1.25)),
                               ('Aufhellung',18,1.85,(1.45,-1.25,.48)),
                               ('Streiflicht',33,1.15,(.94,1.28,1.13))]:
        l = bpy.data.objects.new(name,bpy.data.lights.new(name,'AREA'))
        l.data.energy,l.data.size = watt,seite
        szene.collection.objects.link(l)
        lampen.append((l,Vector(ort)))
    for name,grad in [('vorn',0),('schraeg',38),('hinten',180),('kragen',28),('knie',-15),('guertel',0)]:
        mitte,hoehe = (0,0,.865),1.59
        # Gleicher Ausschnitt, in der Nähe etwa 0,18 mm/Pixel. Die alte
        # Bildhöhe 800 px fasste am Knie mehr als zwei Scantexel je Pixel.
        faktor = 3 if name in ('kragen','knie') else 1
        szene.render.resolution_x,szene.render.resolution_y = 640*faktor,800*faktor
        if name=='kragen':
            mitte,hoehe = (0,-.045,1.438),.43
        if name=='knie':
            mitte,hoehe = (0,-.045,.545),.48
        if name=='guertel':
            mitte,hoehe = (.012,-.11,1.05),.145
        if name in NAH:
            szene.cycles.pixel_filter_type = 'BOX'
            szene.cycles.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
        ziel = Vector(mitte)
        richtung = Vector((sin(radians(grad)),-cos(radians(grad)),.06)).normalized()
        kamera.location = ziel+richtung*3
        kamera.rotation_euler = (-richtung).to_track_quat('-Z','Y').to_euler()
        kamera.data.ortho_scale = hoehe
        for l,ort in lampen:
            v = Matrix.Rotation(radians(grad),3,'Z')@ort
            l.location = ziel+v
            l.rotation_euler = (-v).to_track_quat('-Z','Y').to_euler()
        varianten = ['hoch-','']
        if scan:
            varianten.append('scan-')
        klassen = [k for k in NAH.get(name,()) if (QUELLE/'stoffkarten'/f'{SCANS[k][0]}.webp').exists()]
        if klassen:
            varianten.append('klasse-')
        for vorsatz in varianten:
            pruefung = vorsatz=='klasse-'
            szene.cycles.samples = 1 if pruefung else 8
            szene.cycles.use_denoising = not pruefung
            szene.render.film_transparent = pruefung
            szene.render.dither_intensity = 0. if pruefung else dithern
            szene.render.image_settings.color_mode = 'RGBA'
            szene.view_settings.view_transform = 'Raw' if pruefung else 'AgX'
            for o in leicht:
                o.data.materials[0] = klassenbild if pruefung else scan if vorsatz=='scan-' else stoff
                o.hide_render = vorsatz=='hoch-'
            for o in hoch:
                o.hide_render = vorsatz!='hoch-'
            szene.render.filepath = str(ZIEL/f'{vorsatz}{name}.png')
            if 'FINISHED' not in bpy.ops.render.render(write_still=True):
                raise RuntimeError(f'Abbruch bei {vorsatz}{name}')
            log(f'{vorsatz}{name}.png')
        if klassen:
            werte.update(nahprobe(name,klassen))
    kontrastgrenze(werte,log)


def main() -> None:
    global START,ZIEL,bpy,np,Vector,Matrix,BVHTree
    START = monotonic()
    sys.dont_write_bytecode = True
    sys.path.insert(0,str(HIER))
    import bpy
    import numpy as np
    from mathutils import Matrix, Vector
    from mathutils.bvhtree import BVHTree
    args = sys.argv[sys.argv.index('--')+1:]
    ZIEL = Path(args[0]).resolve()
    ZIEL.mkdir(parents=True,exist_ok=True)
    stufe = args[1] if len(args)>1 else 'alle'
    if stufe not in ('netz','karten','bilder','alle'):
        raise ValueError('Stufe: netz, karten, bilder oder alle')
    try:
        log(f'D1690 {stufe}, Blender {bpy.app.version_string}')
        if stufe in ('netz','alle'):
            if (ZIEL/'stand.blend').exists() or (ZIEL/'tragbar.glb').exists():
                raise FileExistsError('Für eine neue Runde einen neuen Ausgabeordner angeben')
            netz()
        for name,funktion in (('karten',karten),('bilder',bilder)):
            if stufe in (name,'alle'):
                # Auch für die Bildprobe die ursprünglichen Hochmaterialien
                # laden. Die Emissionsknoten gehören nur in den Backlauf.
                bpy.ops.wm.open_mainfile(filepath=str(ZIEL/'stand.blend'),load_ui=False,use_scripts=False)
                hochmaterial(teile('hoch'))
                szene = bpy.context.scene
                szene.render.engine = 'CYCLES'
                szene.cycles.device = 'CPU'
                szene.render.threads_mode = 'FIXED'
                szene.render.threads = 4
                funktion()
        log(f'{stufe} fertig, Laufzeit {monotonic()-START:.2f} s')
    except Exception:
        log(traceback.format_exc())
        raise


if __name__ == '__main__':
    main()
