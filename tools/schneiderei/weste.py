"""D1682. Offene Lodenweste über dem fertig gesetzten Försterhemd.

Alle Schnitt- und Aufstellmaße in m sind Setzungen für die dritte Anprobe.
X positiv ist die linke Körperseite, die Front zeigt nach -Y.
"""
from __future__ import annotations

from collections import Counter
import json
from math import cos, pi, sin, sqrt
from pathlib import Path
import sys
from time import monotonic
import traceback

HIER = Path(__file__).resolve().parent
if __name__ == '__main__':
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(HIER))

import figur
import hemd
import fall as stofffall
from fall import ZUG, BIEGUNG, REIBUNG, beschleunigung, gleiten, fall, flaechenkontakt
import westenbesatz
from schnitt import Schnitt, teile, zwischen

LODEN, FUTTER = .490, .085  # kg/m², Wollstoff laut Auftrag, Futter zusätzlich
DICKE, FÜTTERUNG = .0027, .0003  # m
STEG = .033
MASS = figur.tafel('weste')  # Schnitt- und Aufstellmaße der Figur (D1767)
AUFLAGEN = westenbesatz.zuschnitte(LODEN,DICKE,MASS['auflagen'])


def letztes_hemd(quelle: Path) -> Path:
    kandidaten = [(int(p.parent.name[6:]), p) for p in quelle.glob('hemd-r*/hemd-hoch.glb')
                  if p.parent.name[6:].isdigit() and p.is_file()]
    if not kandidaten:
        raise FileNotFoundError('Kein hemd-r*/hemd-hoch.glb')
    return max(kandidaten)[1]


def masse(s: Schnitt) -> float:
    # s.flaeche zählt die gedoppelten Kanten zweimal. Das Futter läuft nur einmal durch.
    grund = 0.
    for a,b,c in s.flaechen:
        x,y = s.flach[a]
        u,v = s.flach[b]
        r,t = s.flach[c]
        grund += abs((u-x)*(t-y)-(v-y)*(r-x))/2
    zusatz = 0.
    if 'Knöpfe-' in s.wege:
        zusatz = sum(t.breite*t.hoehe*t.gewicht for t in AUFLAGEN)+MASS['knoepfe'][0]*westenbesatz.KNOPFMASSE
    return LODEN*s.flaeche() + FUTTER*grund + zusatz


def bogen(a, b, c, n):
    return teile([zwischen(zwischen(a,b,t), zwischen(b,c,t), t)
                  for t in (i/100 for i in range(101))], n)


def querschnitt(vorn: bool, stufe: int, n: int):
    """Aufstellschablonen in der Standhaltung aus den Querschnitten des Hemds R8.

    Zwischen Brust und Achsel schließt sich der Bogen erst unter dem Ärmel.
    Die seitliche Mitte des Hemds liegt im Stand etwa 11 mm links der Körperachse.
    """
    if stufe < 3:
        a,b,c = MASS['brust' if vorn else 'schulterblatt'][stufe]
        return bogen(a,b,c,n)
    # Erst unter dem engsten Durchlass des rechten Ärmels schließen.
    hinten = not vorn
    z,rx,ryh,ryv,start = MASS['flanke'][stufe-3]
    ry = ryh if hinten else ryv
    start = 0. if hinten else start
    return teile([(rx*sin(w)**.83, .012+(1 if hinten else -1)*ry*cos(w)**.83, z)
                  for w in (start+(pi/2-start)*i/100 for i in range(101))],n)


def saumspitze(mass, u: float) -> float:
    """Überlänge des vorderen Saums gegen den Seitensaum (m), `u` von der Vorderkante zur Seitennaht.

    Eine Zahl: Die Spitze sitzt an der Vorderkante. Mit [Tiefe, Ort, Ecke] ist die Kante unten
    schräg abgeschnitten und die Spitze liegt bei `Ort`, `Ecke` ist die Überlänge an der Kante.
    """
    if not isinstance(mass,list):
        return mass*max(0.,1-u)**1.5
    tief, ort, ecke = mass
    if u < ort:
        return ecke+(tief-ecke)*u/ort
    return tief*((1-u)/(1-ort))**1.2


def zuschnitt() -> Schnitt:
    s = Schnitt()
    hals, schulter, seite, arm, mitte, saum = {}, {}, {}, {}, {}, {}
    # Marken für Schulter, Brust, Armlochrundung, Achsel, Taille und Saum.
    reihen = MASS['reihen']
    ende, blatt = MASS['schulter'], MASS['schulterlage']
    for vorn in (True, False):
        n, ns = (22 if vorn else 26), 10
        # Hals und Schulter müssen sich dieselbe Eckmarke teilen.
        nh = n-ns
        oben = bogen((.055,.135),(.106,.073),(.128,0.),nh) if vorn else (
            bogen((0.,.058),(.091,.058),(.128,0.),nh))
        oben3 = bogen((.054,-.115,1.453),(.114,-.080,1.508),(.102,.012,1.545),nh) if vorn else (
            bogen((0.,.106,1.509),(.083,.109,1.526),(.102,.012,1.545),nh))
        oben += teile([oben[-1],ende],ns)[1:]
        oben3 += teile([oben3[-1],blatt],ns)[1:]
        lagen = [oben3] + [querschnitt(vorn,k,n) for k in range(6)]
        # Die Seitennaht läuft hinten um einen festen Betrag weiter innen, beide Kanten bleiben gleich lang.
        rand = [ende]+[(x-(0. if vorn or j<3 else MASS['seite']),y) for j,(x,y) in enumerate((vorn and MASS.get('randvorn')) or MASS['rand'])]
        innen = [oben[0]] + [((x if vorn else 0.),y) for x,y in
                             [(MASS['front'][0][0],MASS['front'][0][1] if vorn else MASS['nacken'])]
                             +MASS['front'][1:]]
        for vz in (1,-1):
            z = '+' if vz == 1 else '-'
            k = vorn,vz
            name = ('Vorderteil' if vorn else 'Rücken')+z
            spalte, aussen = [], []
            anfang = len(s.flaechen)
            for j in range(reihen[-1]+1):
                m = next(i for i in range(1,len(reihen)) if j <= reihen[i])
                t = (j-reihen[m-1])/(reihen[m]-reihen[m-1])
                xy, xyz = [], []
                for i in range(n+1):
                    u = i/n
                    a = oben[i] if m == 1 else zwischen(innen[m-1],rand[m-1],u)
                    x,y = zwischen(a, zwischen(innen[m],rand[m],u),t)
                    r,d,h = zwischen(lagen[m-1][i],lagen[m][i],t)
                    if m == 1:
                        # Platz für die Wölbung über Schulterblatt und Brust.
                        d += (-.014 if vorn else .027)*sin(pi*t)
                        h += .009*sin(pi*t)
                    if m == 4:
                        # Erst unterhalb des Engpasses zwischen Rumpf und Ärmel
                        # um die Flanke führen, auf beiden Seiten der Achsel.
                        d += (-.015 if vorn else .010)*u**2*sin(pi*t)
                        # Gebogene Achsel statt einer V-Spitze. Die Naht beginnt
                        # erst unterhalb der eng anliegenden Ärmelfalte.
                        x -= .021*t**4*(1-t**6)*u**3
                    if m >= 3 and vorn:
                        # Das Hemd steht rechts im Bild an der Flanke weiter vor.
                        r += vz*.006*sin(pi*u)*min(1.,(j-reihen[2])/9)
                        if vz < 0:
                            r += .006*sin(pi*u**5)*max(0.,1-abs(j-reihen[4])/6)
                    # Vorderer Saum läuft zu zwei Spitzen aus. Der Rücken bleibt gerade.
                    spitze = saumspitze(MASS['spitze'],u)*max(0.,(y-MASS['rand'][-1][1]+.100)/.100) if vorn else 0.
                    xy.append((vz*x,y+spitze))
                    xyz.append((.011+vz*r,d,h-spitze))
                reihe = s.reihe(name,xy,xyz)
                if j == 0:
                    hals[k], schulter[k] = reihe[:nh+1],reihe[nh:]
                else:
                    s.streifen(letzte,reihe)
                if vorn:
                    s.doppelt.update(reihe[:3])
                    s.wege.setdefault('Knöpfe'+z,[]).append(reihe[2])
                if j <= reihen[4]:
                    s.doppelt.update(reihe[-2:])
                if j >= reihen[-1]-2:
                    s.doppelt.update(reihe)
                spalte.append(reihe[0])
                aussen.append(reihe[-1])
                letzte = reihe
            if (vz < 0) == vorn:
                s.flaechen[anfang:] = [(a,c,b) for a,b,c in s.flaechen[anfang:]]
            mitte[k], saum[k] = spalte, letzte
            arm[k], seite[k] = aussen[:reihen[4]+1], aussen[reihen[4]:]

    s.naht('Rückenmitte',mitte[False,1],mitte[False,-1])
    for vz,z in ((1,'+'),(-1,'-')):
        for name,rand in [('Schulter',schulter),('Seite',seite)]:
            s.naht(name+z,rand[True,vz],rand[False,vz])
        s.wege['Front'+z] = mitte[True,vz]
        s.wege['Armloch'+z] = arm[True,vz]+arm[False,vz][-2::-1]
    s.wege['Saum'] = (saum[True,1]+saum[False,1][-2::-1]+
                      saum[False,-1][1:]+saum[True,-1][-2::-1])
    boegen = [hals[True,1],hals[False,1][::-1],hals[False,-1],hals[True,-1][::-1]]
    if MASS['stehkragen']:
        stehkragen(s,boegen)
    else:
        # Offener Halsausschnitt, der Hemdkragen liegt darüber.
        spur = boegen[0]+[i for b in boegen[1:] for i in b[1:]]
        s.wege['Hals'] = s.wege['Kragen'] = s.wege['Kragenrand'] = spur
        s.doppelt.update(spur)
    s.lage = figur.lage(s.lage,'stand',rumpf=True)
    return s


def stehkragen(s, boegen):
    # Die Unterkante übernimmt jeden Stich des Halsausschnitts. Der Radius
    # von 14 mm rundet nur die beiden oberen Ecken des offenen Stegs.
    spur = boegen[0]+[i for b in boegen[1:] for i in b[1:]]
    weg = [0.]
    for a,b in zip(spur,spur[1:]):
        weg.append(weg[-1]+s.abstand(a,b))
    beginn = len(s.flaechen)
    links,rechts = [],[]
    for j in range(6):
        xy,xyz = [],[]
        for k,(i,l) in enumerate(zip(spur,weg)):
            hub = STEG*j/5
            x,y,z = s.lage[i]
            # Viertelkreis mit vier Sehnen statt einer einzelnen Schräge.
            # Die beiden versetzten Randmarken bleiben auf der ersten Halssehne.
            abstand = min(k,len(spur)-1-k)
            if abstand == 0 or (abstand == 1 and j == 5):
                winkel = (66 if abstand else 18*max(0,j-3))*pi/180
                hub = (STEG-.014)*min(1.,j/3)+.014*sin(winkel)
                a,b = (0,1) if k<2 else (-1,-2)
                t = .014*(1-cos(winkel))/abs(weg[b]-weg[a])
                l = weg[a]+t*(weg[b]-weg[a])
                x,y,z = zwischen(s.lage[spur[a]],s.lage[spur[b]],t)
            xy.append((l,hub))
            xyz.append((x,y-.16*hub,z+sqrt(1-.16**2)*hub))
        r = s.reihe('Stehkragen',xy,xyz,True)
        links.append(r[0])
        rechts.append(r[-1])
        if j:
            s.streifen(letzte,r)
        else:
            offset = 0
            for nr,b in enumerate(boegen):
                s.naht('Hals '+str(nr),b,r[offset:offset+len(b)])
                offset += len(b)-1
        letzte = r
    s.flaechen[beginn:] = [(a,c,b) for a,b,c in s.flaechen[beginn:]]
    s.wege['Hals'] = spur
    s.wege['Kragen'] = r
    s.wege['Kragenrand'] = links[:-1]+r+rechts[-2::-1]


def laden(pfad):
    vorher = set(szene.objects)
    bpy.ops.import_scene.gltf(filepath=str(pfad))
    return [o for o in szene.objects if o not in vorher and o.type == 'MESH']


def anziehen(stand):
    """Fester Stand. Das vorab berechnete Hemd erhält keine Rückwirkung."""
    import schnitt
    pfad = letztes_hemd(hemd.QUELLE)
    log(f'Hemd aus {pfad.parent.name}, Stand mit gesenkten Armen')
    haut, = laden(hemd.QUELLE/'koerper.glb')
    stand['haut'] = haut
    formen = haut.data.shape_keys.key_blocks
    formen['Stand'].value, formen['Bogen'].value = 1., 0.
    haut.hide_render = True
    teile = laden(pfad)
    stand['hemd'] = teile
    stoff = next(o for o in teile if o.name == 'Hemd')
    bpy.context.view_layer.update()
    stand['bäume']['Haut'] = hemd.hautbaum(haut)

    # SOLIDIFY des Hemds liefert erst die Außenbahn, dann dieselben
    # Dreiecke innen gegenläufig, zuletzt die schmalen Abschlussstreifen.
    # Vor dem Vereinfachen an der exportierten Dicke prüfen.
    m = json.loads((hemd.QUELLE/'masse.json').read_text(encoding='utf-8'))
    anzahl = len(schnitt.zuschnitt(m).flaechen)
    p = np.array([tuple(stoff.matrix_world @ v.co) for v in stoff.data.vertices])
    index = np.empty(len(stoff.data.loops),dtype=np.int32)
    stoff.data.loops.foreach_get('vertex_index',index)
    aussen, innen = index[:6*anzahl].reshape(2,anzahl,3)
    dicke = np.linalg.norm(p[aussen]-p[innen[:,[0,2,1]]],axis=2)
    if not np.all((dicke > .0006) & (dicke < .0015)):
        raise ValueError('Hemdexport passt nicht zum Schnitt oder zur erwarteten Lagenfolge')
    # Nur die Außenbahn als Kollisionshülle, ohne Futter, Saum, Garn und
    # Besatz. Die schmale Gasse am Ärmel verträgt kein weiteres Dezimieren.
    stand['bäume']['Hemd außen'] = BVHTree.FromPolygons(p.tolist(),aussen.tolist(),all_triangles=True)
    stand['hemdpunkte'] = p[np.unique(aussen)]
    log(f'Hemdauflage {len(index)//3} auf {anzahl} Dreiecke, dazu die Haut im Stand')


def auflagepunkte(huelle, lage, q):
    """Fußpunkte für den Fall: die nächste Stelle auf Hemd oder Haut, wie beim Grundschnitt.

    Wer nach `lage` hinter das Hemd geraten ist, wird nach außen geführt. Der nächste Punkt allein kennt keine Seite und
    hielte ihn dort fest.
    """
    ort = naechste(huelle,q) if isinstance(huelle,tuple) else huelle(q)
    d,n = lage(q)
    innen = d < 0
    ort[innen] = q[innen]-1e-5*n[innen]
    return ort


def ohne_aermel(o, ecken, zaehlt, suche):
    """Suchbaum über das Hemd ohne die Dreiecke an den Armen."""
    netz = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    punkte = np.array([tuple(o.matrix_world @ e.co) for e in netz.vertices])
    rumpf = zaehlt[suche(ecken,punkte,0)]
    return BVHTree.FromPolygons(punkte.tolist(),[tuple(q.vertices) for q in netz.polygons if rumpf[list(q.vertices)].all()])


def vorderkanten(s, v, p):
    """Beide offenen Kanten bleiben beim Anlegen, wo die Aufstellung sie hinlegt, um `versatz` zur Seite gerückt."""
    ids = v[np.array(s.wege['Front+']+s.wege['Front-'])]
    return ids,p[ids]+(MASS.get('versatz',0.),0.,0.)


def kdsuche():
    from mathutils.kdtree import KDTree
    fertig,halten = {},[]

    def suche(orte, punkte, radius):
        baum = fertig.get(id(orte))
        if baum is None:
            baum = fertig[id(orte)] = KDTree(len(orte))
            halten.append(orte)  # sonst vergibt Python die Nummer neu
            for i,p in enumerate(orte.tolist()):
                baum.insert(p,i)
            baum.balance()
        if radius:
            return [[i for _,i,_ in baum.find_range(p,radius)] for p in punkte.tolist()]
        return np.array([baum.find(p)[1] for p in punkte.tolist()])
    return suche


def naechste(baeume, punkte):
    def punkt(p):
        a,_,_,d = baeume[0].find_nearest(p)
        for baum in baeume[1:]:
            treffer = baum.find_nearest(p,d)
            if treffer and treffer[0] is not None and treffer[3] < d:
                a,d = treffer[0],treffer[3]
        return tuple(a)
    return np.array([punkt(p) for p in punkte.tolist()])


def kontakt(stand, p, radius):
    for name,baum in stand['bäume'].items():
        luft,_ = hemd.abstaende(baum,p)
        # Das Hemd ist offen. Eine abgewandte Falte ist kein Innenraum.
        platz = (abs(luft) if name=='Hemd außen' else luft)-radius
        i = int(platz.argmin())
        log(f'{name}, {int((luft<0).sum())} Punkte hinter nächster Flächennormale. '
            f'Mit Dicke {int((platz<0).sum())} von {len(p)} Punkten zu nah, '
            f'Durchdringung nach Abstand maximal {1000*max(0.,-platz[i]):.2f} mm an Punkt {i}')


def unterlage(haut, punkte, umkreis, falten=.012):
    """Haut samt Hemd als geschlossene Unterlage: Abstand zur Haut abzüglich der Höhe des Hemds an dieser Stelle.

    `haut(q)` liefert Abstand und Normale, `umkreis(orte, radius)` je Ort die Nachbarn, bei radius=0 den nächsten.
    """
    d,n = haut(punkte)
    fuss = punkte-d[:,None]*n
    hoehe = np.clip(d,0,.09)  # am Bauch steht das Hemd bis 6 cm ab
    # Falten nebenan zählen mit, sonst sticht ihr Rücken durch die gröberen Maschen der Weste.
    gross = hoehe
    if falten:
        nah = [list(k) for k in umkreis(fuss,fuss,falten)]
        gross = np.array([hoehe[k].max() for k in nah])
        gross = np.array([gross[k].mean() for k in nah])

    def abstand(q):
        d,n = haut(q)
        k = umkreis(fuss,q-d[:,None]*n,0)
        return d-gross[k],n
    return abstand


def federn(s, v, f):
    return stofffall.federn(s,v,f,LODEN,FUTTER,westenbesatz.zusatzlast(s,AUFLAGEN),s.wege['Hals'],
                            biegung=MASS.get('biegung',BIEGUNG))


def stufe(nr, name, stand, s, v, f, radius):
    p = stand['p']
    log(f'Stufe {nr} {name}. '+hemd.dehnung(p[v],f,np.array(s.flach),s,True))
    atelier.zwischenbild(ordner,nr,p,v[f],log)
    kontakt(stand,p,radius)
    a,b = (p[v[s.wege['Front'+z]]] for z in ('+','-'))
    spalt = (a-b)[:,0]*1000
    kragen = p[v[s.wege['Kragen']]]
    hinten = len(kragen)//2
    steg = kragen[hinten,2]-p[v[s.wege['Hals'][hinten]],2]
    log(f'Öffnung quer {spalt.min():.1f} bis {spalt.max():.1f} mm, '
        f'{np.count_nonzero((spalt<100)|(spalt>160))} Marken außerhalb 100–160 mm. '
        f'Steghöhe hinten {1000*steg:.1f} mm')


def glaettung(anteil: float) -> float:
    # Vergleichstest zur räumlichen Ruheform aus D1680. Der neue Löser
    # verwendet direkt die flachen Kantenlängen.
    return .1*(1-anteil)**2+.001


def anprobe(s, stand, v, f, radius):
    if len(s.lage) > 120_000:
        raise ValueError('Punktgrenze überschritten')
    log(f'{len(s.lage)} Stoffpunkte vor den Nähten, {len(stand["p"])} danach, '
        f'{s.flaeche():.4f} m² Loden mit Doppelrändern, {LODEN} kg/m² und {DICKE*1000:.1f} mm, '
        f'Futter {FUTTER} kg/m² und {FÜTTERUNG*1000:.1f} mm, zusammen {masse(s):.5f} kg')
    for n in s.naehte:
        log(f'{n.name} {1000*s.mass(n.links):.2f}/{1000*s.mass(n.rechts):.2f} mm')
        if abs(s.mass(n.links)/s.mass(n.rechts)-1) > .001:
            raise ValueError(n.name+' passt nicht')
    anziehen(stand)
    if figur.name() != 'foerster':
        import anlegen
        # Nur der Rumpf: Zwischen Bauch und Unterarm hätte die Weste sonst zwei Unterlagen.
        ecken,drei,zaehlt = figur.rumpf()
        haut = BVHTree.FromPolygons(ecken.tolist(),drei.tolist(),all_triangles=True)
        suche = kdsuche()
        punkte = stand['hemdpunkte']
        punkte = punkte[zaehlt[suche(ecken,punkte,0)]]
        lage = unterlage(lambda q: hemd.abstaende(haut,q),punkte,suche)
        kanten,vorn = vorderkanten(s,v,stand['p'])
        stand['p'],_ = anlegen.anlegen(stand['p'],v,f,np.array(s.flach),lage,radius+.0006,monotonic()+60,
                                       halt=(kanten,vorn))
        log('Auf Schnittlänge über das Hemd gelegt')

    stufe(1,'auf Nahtmarken geschlossen',stand,s,v,f,radius)
    system = federn(s,v,f)
    massen,_,_,dt = system
    schritte = 1240+round(.36/dt)
    if abs(massen.sum()-masse(s))>1e-8:
        raise ValueError('Besatz liegt nicht vollständig im Zuschnitt')
    log(f'Masse mit Besatz {massen.sum():.6f} kg, '
        f'davon {sum(westenbesatz.zusatzlast(s,AUFLAGEN).values())*1000:.2f} g Besatz, '
        f'Zug {ZUG} N/m, Biegung {BIEGUNG} N/m, Reibzahl {REIBUNG}, '
        f'Schulternaht mit ¼ Biegesteife, Schwerkraft {hemd.SCHWERKRAFT} m/s², Zeitschritt {dt:.8f} s')
    huelle = (stand['bäume']['Hemd außen'],stand['bäume']['Haut'])
    if figur.name() == 'foerster':
        def auflage(p):
            return naechste(huelle,p)
    else:
        innen = unterlage(lambda q: hemd.abstaende(haut,q),punkte,suche,0)
        def auflage(p):
            return auflagepunkte(huelle,innen,p)
    for nr,p,tempo in fall(stand['p'],radius,system,auflage,frist-140,schritte):
        stand['p'] = p
        log(f'Schritt {nr}/{schritte}, maximale Geschwindigkeit {tempo:.4f} m/s')
        if nr == 0:
            stufe(2,'auf Hemd und Haut gelegt',stand,s,v,f,radius)
        elif nr == 1200:
            stufe(3,'Loslassen',stand,s,v,f,radius)
        elif nr == 2800:
            stufe(4,'Fall',stand,s,v,f,radius)
        elif nr == schritte:
            stufe(5,'gedämpfter Fall',stand,s,v,f,radius)

    # Beide Seiten des Umschlags und die Steppnähte mit einbeziehen.
    voll = [hemd.hautbaum(o) for o in stand['hemd'] if o.name in ('Hemd','Steppgarn')]
    voll.append(stand['bäume']['Haut'])
    if figur.name() != 'foerster':
        # Seitlich klemmt die Weste zwischen Rumpf und hängendem Ärmel. Der Arm bewegt sich im Spiel, die Weste richtet
        # sich nach dem Rumpf: noch einmal auf Schnittlänge über die Hemdfalten legen, dann nur dagegen prüfen. Die offenen
        # Kanten rutschen im Fall nach außen, hier kehren sie den halben Weg zum Schnitt zurück.
        if '--zustand' in sys.argv:
            np.savez(str(ordner/'fall.npz'),p=p,kanten=kanten,vorn=vorn)
        p,_ = anlegen.anlegen(p,v,f,np.array(s.flach),lage,radius+.0025,monotonic()+60,300,
                              halt=(kanten,.5*(vorn+p[kanten])))
        voll = [ohne_aermel(o,ecken,zaehlt,suche) for o in stand['hemd'] if o.name == 'Hemd']
        voll.append(haut)
    stand['p'] = flaechenkontakt(p,v[f],radius,lambda q: naechste(voll,q),frist-110)
    if figur.name() != 'foerster':
        # Wer in einer Hemdfalte liegt, würde mehrere mm weit herausspringen und den Stoff einreißen.
        weg = stand['p']-p
        lang = np.linalg.norm(weg,axis=1)
        stand['p'] = p+weg*np.minimum(1.,.002/np.maximum(lang,1e-9))[:,None]
        log(f'Flächenkontakt, {int((lang>.002).sum())} Punkte auf 2 mm begrenzt')
    stufe(6,'Flächenkontakt mit voller Auflage',stand,s,v,f,radius)
    for naht in s.naehte:
        if naht.name.startswith('Schulter'):
            i = v[naht.links]
            orte = stand['p'][i]
            luft = np.linalg.norm(orte-naechste(voll,orte),axis=1)-radius[i]
            log(f'{naht.name} Luft unter dem Futter {1000*luft.min():.2f} bis '
                f'{1000*luft.max():.2f} mm an der Naht')
            # Je zwei Reihen des Vorder- und Rückenteils, ohne Kragen.
            gruppe = set(naht.links+naht.rechts)
            for _ in range(2):
                gruppe = {k for dreieck in s.flaechen if gruppe.intersection(dreieck) for k in dreieck}
            j = np.unique(v[sorted(gruppe)])
            q = stand['p'][j]
            luft = np.linalg.norm(q-naechste(voll[:-1],q),axis=1)-radius[j]
            log(f'{naht.name} mit Nachbarreihen, Luft zum Hemd im Median '
                f'{1000*np.median(luft):.2f} mm, {int((luft<=.001).sum())}/{len(j)} Punkte bis 1 mm')


def gewebe(flicken=False):
    """Gepackte Farbkarte auch für den Export. In Cycles zusätzlich Faserrelief."""
    name = 'Stopftuch' if flicken else 'Tannengrüner Loden'
    grund = (.097,.069,.044) if flicken else (.015,.018,.012)
    material = atelier._material(name,grund,.93)
    baum = material.node_tree
    bsdf = baum.nodes.get('Principled BSDF')
    try:
        pixel = westenbesatz.stoffprobe(flicken)
        bild = bpy.data.images.new(name,pixel.shape[1],pixel.shape[0],alpha=False)
        bild.pixels.foreach_set(pixel.ravel())
        bild.update()
        bild.pack()
        stoff = baum.nodes.new('ShaderNodeTexImage')
        stoff.image = bild
        baum.links.new(stoff.outputs['Color'],bsdf.inputs['Base Color'])
        bsdf.inputs['Sheen Weight'].default_value = .035
        bsdf.inputs['Specular IOR Level'].default_value = .24
        relief = baum.nodes.new('ShaderNodeBump')
        relief.inputs['Distance'].default_value = .00026
        # Der Helligkeitsbereich des dunklen Lodens ist klein.
        hoehe = baum.nodes.new('ShaderNodeMath')
        hoehe.operation = 'MULTIPLY'
        hoehe.inputs[1].default_value = 5. if flicken else 18.
        baum.links.new(stoff.outputs['Color'],hoehe.inputs[0])
        baum.links.new(hoehe.outputs[0],relief.inputs['Height'])
        baum.links.new(relief.outputs['Normal'],bsdf.inputs['Normal'])
    except Exception:
        log(f'{name} unvollständig. '+traceback.format_exc())
    return material


def aufnaehen(o,s,v,radius,teil,material,garn):
    """Unterseite direkt auf den versetzten Dreiecken des Außenstoffs.

    Die Leiste sitzt auf der Tasche. Beide teilen sich an jedem Schnittpunkt
    dieselbe interpolierte Verschiebung, auch zwischen den Maschen.
    """
    punkte,flaechen,rand = westenbesatz.bahn(s,teil)
    netz = besatz.Netz()
    aussen,innenlage,normalen = [],[],[]
    for uv,f,anteile in punkte:
        p,n = Vector((0,0,0)),Vector((0,0,0))
        for i,t in zip(f,anteile):
            j = int(v[i])
            ecke = o.data.vertices[j]
            p += t*(ecke.co+ecke.normal*(float(radius[j])+teil.unterbau))
            n += t*ecke.normal
        aussen.append(p+n*teil.dicke)
        innenlage.append(p)
        normalen.append(n.normalized())
        netz.punkt(aussen[-1])
        versatz = .077 if teil.name.startswith('Leiste') else 0.
        netz.uv.append((teil.seite*uv[0]/westenbesatz.RAPPORT,(uv[1]+versatz)/westenbesatz.RAPPORT))
    zahl = len(punkte)
    for p in innenlage:
        netz.punkt(p)
    netz.uv *= 2
    netz.flaechen.extend(flaechen)
    netz.flaechen.extend((c+zahl,b+zahl,a+zahl) for a,b,c in flaechen)
    netz.flaechen.extend((b,a,a+zahl,b+zahl) for a,b in rand)
    objekt = netz.objekt(teil.name,0)
    for poly in objekt.data.polygons:
        if len(poly.vertices)==4:
            poly.use_smooth = False
    objekt.data.materials.append(material)
    for a,b,t in westenbesatz.stichmarken(teil,punkte,rand):
        ort = aussen[a].lerp(aussen[b],t)
        n = normalen[a].lerp(normalen[b],t).normalized()
        entlang = (aussen[b]-aussen[a]).normalized()
        innen = n.cross(entlang).normalized()
        if teil.name == 'Brustflicken':
            # Überwendlich vom Loden über die Kante bis ins Stopftuch.
            garn.faden(ort-.0026*innen-.00125*n,ort+.0028*innen-.00015*n,n,.00041,.00115)
        else:
            ort += .003*innen-.00013*n
            garn.faden(ort-.0017*entlang,ort+.0017*entlang,n,.00031,.00037)
    return objekt


def knopfloch(garn,loecher,p,n,t):
    """15 mm langer optischer Schlitz mit zwei gestickten Raupen und Riegeln."""
    quer = n.cross(t).normalized()
    loecher.faden(p-.0075*t,p+.0075*t,n,.00074,.00013)
    for seite in (-1,1):
        for i in range(22):
            mitte = p+t*((i-10.5)*.00065)
            garn.faden(mitte+seite*.00052*quer-.00008*n,
                       mitte+seite*.00165*quer-.00012*n,n,.00035,.00054)
        ende = p+seite*.00732*t
        garn.faden(ende-.0015*quer,ende+.0015*quer,n,.00042,.00043)


def ausstatten(o,s,v,f,radius):
    netz = o.data
    baum = BVHTree.FromPolygons([p.co.copy() for p in netz.vertices],f.tolist(),all_triangles=True)
    aussen = BVHTree.FromPolygons([p.co+p.normal*float(r) for p,r in zip(netz.vertices,radius)],
                                   f.tolist(),all_triangles=True)
    staerke = (2*radius[f].mean(axis=1)).tolist()
    garn, knoepfe, loecher, zwirn = (besatz.Netz() for _ in range(4))
    teile = []
    flicken = gewebe(True)
    for teil in AUFLAGEN:
        reparatur = teil.name == 'Brustflicken'
        teile.append(aufnaehen(o,s,v,radius,teil,flicken if reparatur else netz.materials[0],
                               zwirn if reparatur else garn))
    for z in ('+','-'):
        for i,j,anteil in westenbesatz.knopfmarken(s,z):
            a,b = (netz.vertices[int(v[k])] for k in (i,j))
            hub = DICKE+FÜTTERUNG/2
            p = (a.co+a.normal*hub).lerp(b.co+b.normal*hub,anteil)
            n = a.normal.lerp(b.normal,anteil).normalized()
            t = (b.co-a.co).normalized()
            t = (t-n*t.dot(n)).normalized()
            if z == '-':
                besatz.knopf(knoepfe,zwirn,None,p,n,t,besatz.auflage(aussen,p,n,t))
            else:
                knopfloch(garn,loecher,p,n,n.cross(t).normalized())
    # Die innere Seite liegt bei gerichteter Randkante links der Laufrichtung.
    kanten = set(map(tuple,hemd.kanten(f)))
    wege = [s.wege[name] for name in ('Front+','Front-','Armloch+','Armloch-','Kragenrand','Saum')]
    wege.extend(n.links for n in s.naehte if n.name.startswith(('Schulter','Rückenmitte')))
    for pfad in wege:
        weg = v[pfad].tolist()
        spur = besatz.Spur(weg,netz,baum,staerke)
        innen = 1 if tuple(weg[:2]) in kanten else -1
        zahl = max(1,round(spur.laenge/.004))
        for i in range(zahl):
            p,n,t,d = spur.ort((i+.5)*spur.laenge/zahl,innen*.0045)
            p,n,_,_ = aussen.find_nearest(p+n*(d/2))
            p -= n*.00012
            garn.faden(p-.0018*t,p+.0018*t,n,.00029,.00038)
    for stoff,name,farbe,rau in [
        (garn,'Steppgarn',(.087,.073,.043),.86),
        (zwirn,'Reparaturzwirn',(.24,.17,.10),.84),
        (knoepfe,'Sieben Hornknöpfe',(.163,.088,.044),.48),
        (loecher,'Sieben Knopflöcher',(.005,.004,.003),.95)]:
        teil = stoff.objekt(name,0)
        teil.data.materials.append(atelier._material(name,farbe,rau))
        teile.append(teil)
    log('Besatz als Zusatzlast ohne eigene Biegung. Garn masselos, Knopflöcher und Eingriffe optisch.')
    return teile


def abschliessen(stand,s,v,f,radius):
    p = stand['p']
    dreiecke = v[f]
    o = hemd.objekt('Weste',p,dreiecke,v[list(s.doppelt)])
    teile = [o]
    try:
        netz = o.data
        uv = np.array(s.flach,dtype=np.float32)[f].ravel()/westenbesatz.RAPPORT
        netz.uv_layers.new(name='Schnitt').data.foreach_set('uv',uv)
        netz.polygons.foreach_set('use_smooth',np.ones(len(f),dtype=bool))
        netz.materials.append(gewebe())
        netz.materials.append(atelier._material('Futter',(.046,.044,.031),.74))
        netz.update()
        dicke = o.modifiers.new('Loden und Futter','SOLIDIFY')
        dicke.thickness = 2*DICKE+FÜTTERUNG
        dicke.offset = 0.
        dicke.vertex_group = 'Doppelt'
        dicke.thickness_vertex_group = (DICKE+FÜTTERUNG)/dicke.thickness
        dicke.material_offset = 1
        kanten = Counter(map(tuple,hemd.kanten(dreiecke)))
        offen = []
        for n in s.naehte:
            weg = v[n.links]
            if np.any(weg != v[n.rechts]) or any(
                    kanten[a,b]!=1 or kanten[b,a]!=1 for a,b in zip(weg,weg[1:])):
                offen.append(n.name)
        log(f'Offene Nähte {len(offen)} {offen}. '+hemd.dehnung(p[v],f,np.array(s.flach),s))
        kontakt(stand,p,radius)
        bpy.context.view_layer.update()
        # Volle Innen- und Außenseite einschließlich Abschlussflächen prüfen.
        weste = BVHTree.FromObject(o,bpy.context.evaluated_depsgraph_get())
        for teil in [stand['haut'],*stand['hemd']]:
            if teil is not None:
                anzahl = len(weste.overlap(hemd.hautbaum(teil)))
                log(f'Schneidende Dreieckspaare der fertigen Weste mit {teil.name}: {anzahl}')
        schale = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        ecken = [set(poly.vertices) for poly in schale.polygons]
        selbst = {tuple(sorted((i,j))) for i,j in weste.overlap(weste)
                  if ecken[i].isdisjoint(ecken[j])}
        log(f'Selbstschnitte der Stoffschale ohne gemeinsame Eckpunkte: {len(selbst)}')
    except Exception:
        log(traceback.format_exc())
    try:
        teile.extend(ausstatten(o,s,v,dreiecke,radius))
        bpy.context.view_layer.update()
        zubehoer = [BVHTree.FromObject(t,bpy.context.evaluated_depsgraph_get()) for t in teile[1:]]
        for teil in [stand['haut'],*stand['hemd']]:
            if teil is not None:
                baum = hemd.hautbaum(teil)
                anzahl = sum(len(b.overlap(baum)) for b in zubehoer)
                log(f'Schneidende Dreieckspaare des Besatzes mit {teil.name}: {anzahl}')
    except Exception:
        log('Besatz unvollständig.\n'+traceback.format_exc())
    mitte = Vector(p[v[s.wege['Kragen']]].mean(axis=0))
    atelier.ausgabe(ordner,teile,stand['haut'],log,frist,mitte,stand['hemd'])


def hauptlauf():
    log(f'Blender {bpy.app.version_string}, D1682, Weste')
    for o in szene.objects:
        o.hide_render = True
    szene.render.fps, szene.render.fps_base = 30, 1.
    szene.frame_set(1)
    szene.use_gravity = True
    szene.gravity = (0,0,-hemd.SCHWERKRAFT)
    s = zuschnitt()
    v,f = np.array(s.verbund()),np.array(s.flaechen)
    p = hemd.vereinige(np.array(s.lage),v)
    radius = np.full(len(p),(DICKE+FÜTTERUNG)/2)
    radius[v[list(s.doppelt)]] += DICKE/2
    stand = dict(p=p,haut=None,hemd=[],bäume={})
    try:
        anprobe(s,stand,v,f,radius)
    except Exception:
        log('Abbruch, gebe letzten gültigen Stand aus.\n'+traceback.format_exc())
        atelier.zwischenbild(ordner,0,stand['p'],v[f],log)
    abschliessen(stand,s,v,f,radius)


if __name__ == '__main__':
    start = monotonic()
    frist = start+465
    ordner = Path(sys.argv[sys.argv.index('--')+1]).resolve()
    ordner.mkdir(parents=True,exist_ok=True)
    import bpy
    import numpy as np
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    import atelier
    import besatz

    szene = bpy.context.scene
    with (ordner/'log.txt').open('x',encoding='utf-8') as protokoll:
        hemd.werkstatt(start,protokoll)
        log = hemd.log
        try:
            hauptlauf()
        except Exception:
            log(traceback.format_exc())
            raise
        finally:
            log('Lauf beendet')
