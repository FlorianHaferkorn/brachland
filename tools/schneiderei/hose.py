"""D1688. Geschlossene Arbeitshose am Stand des Försters. Maße in m, kg, s.

Der Zuschnitt bestimmt die Ruhelängen. Die Querschnitte der Aufstellung
dienen nur zum Anziehen. +X ist Träger-links, -Y zeigt nach vorn.
"""
from __future__ import annotations

from collections import Counter
from itertools import groupby
from math import asin, cos, dist, exp, pi, sin
from pathlib import Path
import sys
from time import monotonic
import traceback

HIER = Path(__file__).resolve().parent
if __name__ == '__main__':
    sys.dont_write_bytecode = True
    sys.path.insert(0, str(HIER))

import fall
import figur
import hemd
import hosenbesatz
from hosenbesatz import WOLLE, DICKE
from schnitt import Schnitt, laenge, teile, zwischen

MASS, GRUND = figur.tafel('hose'), figur.grund('hose')  # D1767
HEMD, SCHAFT, MEHR = .003, MASS['schaft'], MASS['mehr']
TAILLE, SCHRITT = MASS['taille'], MASS['schritt']
BUND, UMSCHLAG = .040, .026
LAENGE = TAILLE-SCHAFT+MEHR
EINSCHLAG = UMSCHLAG/3  # oben eine Maschenreihe nach innen eingeschlagen
# Maßband um die konvexe Hülle des Standexports, Z=944 und 760 mm.
# Bei den Schenkeln gilt der größere Wert. Restliche Maße sind Setzungen.
BUNDWEITE = MASS['bundweite']
KANTE = .0085
# Setzung für den 1,2-mm-Köper anstelle des 2,7-mm-Westenlodens.
# Diskrete Biegefeder bei gleicher Maschenweite, keine Materialmessung.
BIEGUNG = MASS.get('biegung',12.)  # N/m
KNICK = MASS.get('knick',120.)  # N/m, Setzung gegen das Durchklappen einzelner Maschen
# Vom Bund zum Schritt und Saum. Je Reihe Innenkante und Breite einer
# halben Beinbahn. Die letzten Marken legen den doppelten Umschlag fest.
SCHNITT = (
    # Den Bogen nach innen verlängern. Die Seitennaht läuft von der
    # Hüfte bis zum Schenkel nahezu gerade, ohne Ausladung am Schritt.
    *map(tuple, MASS['bein']),
    *((y, MASS['saum'][0], MASS['saum'][1])
      for y in (LAENGE-UMSCHLAG, LAENGE-UMSCHLAG+EINSCHLAG, LAENGE)),
)
HUEFTMARKE, SCHENKELMARKE, KNIEMARKE, WADENMARKE = (MASS['bein'][k][0] for k in (2,7,9,10))
# Halbachsen und Mittelpunkte aus dem Stand, je Seite separat.
KNOECHEL = {-1: tuple(GRUND['knoechel'][0]), 1: tuple(GRUND['knoechel'][1])}
# Aufstellung von der Schrittspitze zum Stiefel. Werte je (x,y,rx,ry).
BEIN = (
    (.804, (-.090,-.009,.096,.102), (.101,.016,.095,.102)),
    (.760, (-.099,-.015,.088,.097), (.106,.016,.085,.097)),
    (.680, (-.105,-.018,.081,.090), (.106,.026,.080,.090)),
    (.550, (-.111,-.016,.070,.080), (.104,.044,.069,.081)),
    (.460, (-.118,.013,.067,.074), (.110,.075,.066,.074)),
    (.380, (-.118,.028,.066,.071), (.108,.085,.065,.071)),
    (.285, (-.119,.034,.060,.064), (.106,.086,.061,.064)),
    (GRUND['schaft']+UMSCHLAG, (*KNOECHEL[-1],.046,.052), (*KNOECHEL[1],.046,.052)),
    (GRUND['schaft'], (*KNOECHEL[-1],.046,.052), (*KNOECHEL[1],.046,.052)),
)


def bein(z: float, seite: int):
    for oben, unten in zip(BEIN, BEIN[1:]):
        if z >= unten[0]-1e-8:
            i = 1 if seite < 0 else 2
            return zwischen(oben[i], unten[i], (z-oben[0])/(unten[0]-oben[0]))
    raise ValueError(f'Unter dem Schaft bei {z} m')


def viertel(z: float, seite: int, vorn: bool, n: int):
    """Von der vorderen bzw. hinteren Mitte bis zur gemeinsamen Seitennaht."""
    # Aufstellmaße in m am umhüllenden Maßband. Die Naht steigt zwischen
    # den Beinen vom gemeinsamen Schrittpunkt in den Sattel ein.
    rumpf = (
        (1.084, .010, -.010, .147, -.123, .105),
        (1.044, .011, -.006, .152, -.126, .125),
        (.994, .012, -.012, .165, -.126, .144),
        (.944, .011, -.012, .177, -.120, .146),
        (.884, .008, -.008, .185, -.114, .121),
        (.854, .006, -.004, .190, -.110, .115),
    )
    richtung = -1 if vorn else 1
    def unten():
        x,y,a,b = bein(min(z,.804),seite)
        # Beide Innennähte beginnen bei X=6 mm, Y=3,5 mm.
        # Den Übergang zum versetzten Stand über den oberen Schenkel
        # verteilen, damit die längere Schrittspitze beim Heften nicht zerrt.
        t = max(0.,min(1.,(z-.680)/.124))
        return teile([(x-seite*a*cos(w), y+richtung*b*sin(w)+
                       t*(.0035-y)*(1+cos(w))**2/4)
                      for w in (i*pi/96 for i in range(97))],n)

    if z <= .804:
        return unten()
    for oben, tief in zip(rumpf,rumpf[1:]):
        if z >= tief[0] or tief == rumpf[-1]:
            x,y,a,front,ruecken = zwischen(oben[1:],tief[1:],min(1.,(z-oben[0])/(tief[0]-oben[0])))
            break
    b = (front if vorn else ruecken)-y
    # Breitere Rundung an Hüfte und Gesäß als am Bund.
    potenz = max(.65,min(.92,.92+(z-1.044)*1.4))
    bahn = teile([(x+seite*a*sin(w)**potenz, y+b*cos(w)**potenz)
                  for w in (i*pi/192 for i in range(97))],n)
    if z >= .914:
        return bahn
    t = ((.914-z)/.110)**1.6
    return [zwischen(a,b,t) for a,b in zip(bahn,unten())]


def marken():
    yield SCHNITT[0]
    for a,b in zip(SCHNITT,SCHNITT[1:]):
        zahl = round((b[0]-a[0])/KANTE)
        for k in range(1,zahl+1):
            yield zwischen(a,b,k/zahl)


def schrittluft(y: float, quer: float) -> float:
    """Beim Anziehen die Bahnen neben der Schrittnaht auseinanderhalten.

    Setzungen in m. An der gemeinsamen Naht bleibt der Abstand null, unter
    dem Kreuz laufen die Innennähte getrennt weiter. Nur für die Startlage.
    """
    weg = quer+max(0.,y-SCHRITT)
    anteil = max(0.,1-(abs(y-SCHRITT)+quer)/.070)
    return .014*(1-exp(-weg/.009))*anteil**2


def grundhoehe(z: float) -> float:
    """Höhe am Grundkörper, Bund auf Bund, Schritt auf Schritt, Saum auf Saum."""
    schritt, grundschritt = TAILLE-SCHRITT, GRUND['taille']-GRUND['schritt']
    if z >= schritt:
        return grundschritt+(z-schritt)*GRUND['schritt']/SCHRITT
    return max(GRUND['schaft'], GRUND['schaft']+(z-SCHAFT)*(grundschritt-GRUND['schaft'])/(schritt-SCHAFT))


def zuschnitt() -> Schnitt:
    s = Schnitt()
    mitte = {}
    bund = {}
    alle = {}
    for seite,zeichen in ((1,'+'),(-1,'-')):
        for vorn,art in ((True,'Vorderteil'),(False,'Hinterteil')):
            name = art+zeichen
            reihen = []
            for y,innen,breite in marken():
                # Die Mehrlänge liegt beim Anziehen gleichmäßig im unteren
                # Bein. Der doppelte Rand behält seine ungestauchte Höhe.
                anteil = min(1.,max(0.,(y-MASS['stauch'])/(LAENGE-UMSCHLAG-MASS['stauch'])))
                z = TAILLE-y+(MEHR+.002)*anteil  # 2 mm Anlegeluft am Schaft
                n = round(breite/KANTE)
                flach = [(seite*(innen+breite*i/n),y) for i in range(n+1)]
                lage = [(x+seite*schrittluft(y,i*breite/n),b,z)
                        for i,(x,b) in enumerate(viertel(grundhoehe(z) if MASS is not GRUND else z,seite,vorn,n))]
                reihe = s.reihe(name,flach,lage,y >= LAENGE-UMSCHLAG-1e-8)
                if reihen:
                    s.streifen(reihen[-1],reihe)
                else:
                    bund[name] = reihe
                if abs(y-SCHRITT)<1e-8:
                    schritt = len(reihen)
                for marke,wort in ((HUEFTMARKE,'Hüfte'),(SCHENKELMARKE,'Schenkel'),(KNIEMARKE,'Knie')):
                    if abs(y-marke)<1e-8:
                        s.wege[wort+name] = reihe
                if abs(y-LAENGE+UMSCHLAG)<1e-8:
                    s.wege['Umschlag'+name] = reihe
                if abs(y-LAENGE+UMSCHLAG-EINSCHLAG)<1e-8:
                    s.wege['Einschlag'+name] = reihe
                reihen.append(reihe)
            alle[name] = [(s.flach[r[0]][1],r) for r in reihen]
            mitte[name] = [r[0] for r in reihen[:schritt+1]]
            innen = [r[0] for r in reihen[schritt:]]
            aussen = [r[-1] for r in reihen]
            if vorn:
                vorn_innen, vorn_aussen, saum = innen,aussen,reihen[-1]
            else:
                s.naht('Innennaht'+zeichen,vorn_innen,innen)
                s.naht('Außennaht'+zeichen,vorn_aussen,aussen)
                s.wege['Saum'+zeichen] = saum+reihen[-1][-2::-1]
            # streifen() läuft erst abwärts, dann quer. Auf der Rückseite
            # und beim Spiegeln die äußere Stoffseite beibehalten.
            if vorn != (seite>0):
                anzahl = sum(len(a)+len(b)-2 for a,b in zip(reihen,reihen[1:]))
                s.flaechen[-anzahl:] = [(a,c,b) for a,b,c in s.flaechen[-anzahl:]]

    for teil,ort in (('Vorderteil','vorn'),('Hinterteil','hinten')):
        s.naht('Schritt '+ort,mitte[teil+'+'],mitte[teil+'-'])

    # Durchgehender Formbund, rechts und links der vorderen Mitte geschlossen.
    # Der schwach konische Bogen ist unten so lang wie die vier Ansatzkanten.
    umlauf = [('Vorderteil+',1),('Hinterteil+',-1),('Hinterteil-',1),('Vorderteil-',-1)]
    grund = []
    for name,lauf in umlauf:
        grund.extend(bund[name][::lauf][:-1])
    grund.append(grund[0])
    zahl = len(grund)-1
    radius = BUNDWEITE*BUND/.030
    winkel = 2*asin(BUNDWEITE/(2*zahl*radius))
    enden = []
    for k,h in enumerate((BUND,.036,.025,.015,.004,0.)):
        flach = [((radius-h)*sin(i*winkel), (radius-h)*cos(i*winkel)) for i in range(zahl+1)]
        lage = []
        for name,lauf in umlauf:
            kurve = viertel(GRUND['taille']+h,1 if name.endswith('+') else -1,
                            name.startswith('Vorder'),zahl//4)
            lage.extend((x,y,TAILLE+h) for x,y in kurve[::lauf][:-1])
        reihe = s.reihe('Bund',flach,lage+[lage[0]],True)
        s.wege['Bund'+str(k)] = reihe
        enden.append((reihe[0],reihe[-1]))
        if k:
            s.streifen(vorher,reihe)
        vorher = reihe
    s.naht('Bund',grund,reihe)
    s.naht('Bundverschluss',*[list(spur) for spur in zip(*enden)])
    if figur.name() != 'foerster':
        # Grundriss vom Körper, Höhen aus dem Schnitt der Figur.
        s.lage = [(*neu[:2],alt[2]) for alt,neu in zip(s.lage,figur.lage(
            [(x,y,grundhoehe(z)) for x,y,z in s.lage],'stand',rumpf=True))]
    if MASS.get('rohre'):
        rohre(s,alle)
        # Seite und Einlauf unter dem Schritt je Ecke, für `beinseite`.
        s.bein = {i:((1 if name[-1]=='+' else -1),min(1.,(y-SCHRITT)/.030)) for name,reihen in alle.items()
                  for y,reihe in reihen if y>SCHRITT+1e-8 for i in reihe}
    return s


def schuh(seite: int):
    """Geschlossene Kollisionsform bis 160 mm. Der gepolsterte Rand trägt den Saum.

    Im unteren Teil umschließt eine vereinfachte Kappe den Fuß. Die Neigung
    der Fußachse folgt dem Standexport. Kein Bestandteil des Hosenexports.
    """
    x,y = MASS['knoechel'][0 if seite < 0 else 1]
    punkte, flaechen = [], []
    n = 64
    # Höhe, Halbachse quer, vordere und hintere Ausladung ab Knöchel.
    for z,a,vorn,hinten in (
        (0.,.062,.250,.078), (.040,.063,.243,.081),
        (.065,.057,.185,.077), (.087,.052,.109,.068),
        (.108,.047,.061,.060), (.126,.043,.052,.052),
        (.149,.043,.052,.052), (.154,.049,.055,.055),
        (GRUND['schaft'],.049,.055,.055),
    ):
        z *= SCHAFT/GRUND['schaft']
        start = len(punkte)
        for k in range(n):
            w = 2*pi*k/n
            b = (hinten-vorn+(vorn+hinten)*sin(w))/2
            drall = (.135 if seite>0 else .265)*max(0.,-b-.029)
            breite = a*(1+max(0.,1-z/.090)*.47*sin(w)**2)
            punkte.append((x+breite*cos(w)+seite*drall,y+b,z))
            if start:
                i,j = start+k,start+(k+1)%n
                flaechen.extend(((i-n,j-n,j),(i-n,j,i)))
    for k in range(1,n-1):
        flaechen.extend(((0,k+1,k),(start,start+k,start+k+1)))
    return punkte,flaechen


def stiefel(seite: int):
    """Der getragene Stiefel der Figur im Stand (stiefel.mjs), eine Seite."""
    import json
    d = json.loads((figur.QUELLE/'stiefel.json').read_text())
    f = [t for t in d['f'] if all(d['p'][i][0]*seite > 0 for i in t)]
    if MASS.get('schafthuelle'):
        return schafthuelle(d['p'],f)
    neu = {i:k for k,i in enumerate(sorted({i for t in f for i in t}))}
    return [tuple(d['p'][i]) for i in neu], [tuple(neu[i] for i in t) for t in f]


def schafthuelle(p, f):
    """D1818. Geschlossene Hülle des Stiefels, je Höhe das Maßband um den Schnitt.

    Der Stiefel der Brachgängerin hat Schnürung und Innenschale. An deren
    Flächen zeigte die Normale nach innen und zog den Saum in den Schaft.
    """
    import numpy as np
    p,f = np.asarray(p),np.asarray(f)
    return massband(p,f,.004,p[np.unique(f),2].max()-.001)


def stuetzweiten(p, f, unten, oben, stufe=.006, n=64):
    """Höhen, Richtungen und Stützweite des waagrechten Schnitts je Höhe und Richtung."""
    import numpy as np
    w = 2*pi*np.arange(n)/n
    r = np.stack((np.cos(w),np.sin(w)),axis=1)
    hoehen,weiten = np.arange(unten,oben,stufe),[]
    for z in hoehen:
        punkte = []
        for i,j in ((0,1),(1,2),(2,0)):
            a,b = p[f[:,i]],p[f[:,j]]
            schneidet = (a[:,2]-z)*(b[:,2]-z)<0
            a,b = a[schneidet],b[schneidet]
            punkte.append((a+((z-a[:,2])/(b[:,2]-a[:,2]))[:,None]*(b-a))[:,:2])
        weiten.append((np.concatenate(punkte)@r.T).max(axis=0))
    return hoehen,r,np.array(weiten)


def grundlage(p, f):
    """D1818. Abstand und Richtung nach außen zu Becken und zwei Beinen, nur zum Anlegen.

    An den Dreiecken der Haut ist in Falten, im Schritt und am Schaftrand nicht eindeutig, was innen ist. Je nach
    der zufällig gewählten Fläche verdrehte sich beim Anlegen ein ganzes Hosenbein. Hier zählt je Höhe der konvexe
    Schnitt: die Richtung, in der ein Punkt am weitesten über die Stützweite ragt. Der Fall rechnet an der Haut.
    """
    import numpy as np
    p,f = np.asarray(p),np.asarray(f)
    mitte = p[f].mean(axis=1)
    koerper = p[np.unique(f)]
    # Der Schritt ist der tiefste Hautpunkt auf der Körpermitte.
    schritt = koerper[(abs(koerper[:,0])<.004)&(koerper[:,2]>.5),2].min()
    # Zwischen den Ringhöhen der Stiefelhülle schneiden (.004 + k·.006), auf ihnen fiele der Stiefel heraus.
    teile = [(stuetzweiten(p,f[mitte[:,0]*seite>0],.007,schritt+.012),1.) for seite in (-1,1)]
    teile.append((stuetzweiten(p,f[mitte[:,2]>.5],schritt,1.08),-1.))
    def lage(q):
        luft,normale = np.full(len(q),np.inf),np.zeros_like(q)
        for (hoehen,r,weiten),deckel in teile:
            k = np.clip((q[:,2]-hoehen[0])/(hoehen[1]-hoehen[0]),0,len(hoehen)-1.001)
            i = k.astype(int)
            t = (k-i)[:,None]
            ueber = q[:,:2]@r.T-((1-t)*weiten[i]+t*weiten[i+1])
            richtung = ueber.argmax(axis=1)
            d = ueber[np.arange(len(q)),richtung]
            n = np.column_stack((r[richtung],np.zeros(len(q))))
            # Beine enden oben, das Becken unten.
            hoch = q[:,2]-hoehen[-1] if deckel>0 else hoehen[0]-q[:,2]
            senkrecht = hoch>d
            d = np.where(senkrecht,hoch,d)
            n[senkrecht] = (0.,0.,deckel)
            naeher = d<luft
            luft[naeher],normale[naeher] = d[naeher],n[naeher]
        return luft,normale
    return lage


def massband(p, f, unten, oben, stufe=.006, n=64):
    """Hüllen waagrechter Schnitte von `unten` bis `oben` zu einem gedeckelten Rohr verbinden."""
    import numpy as np
    ringe = []
    for z in np.arange(unten,oben,stufe):
        punkte = []
        for i,j in ((0,1),(1,2),(2,0)):
            a,b = p[f[:,i]],p[f[:,j]]
            schneidet = (a[:,2]-z)*(b[:,2]-z)<0
            a,b = a[schneidet],b[schneidet]
            punkte.append((a+((z-a[:,2])/(b[:,2]-a[:,2]))[:,None]*(b-a))[:,:2])
        q = np.concatenate(punkte)
        # In jeder Richtung der äußerste Punkt.
        w = 2*pi*np.arange(n)/n
        r = np.stack((np.cos(w),np.sin(w)),axis=1)
        ring = np.column_stack((q[(q@r.T).argmax(axis=0)],np.full(n,z)))
        # Doppelte Hüllpunkte über den Umfang verteilen, sonst entstehen Nadeln.
        weg = np.concatenate(([0.],np.cumsum(np.linalg.norm(np.diff(ring[:,:2],axis=0,append=ring[:1,:2]),axis=1))))
        ring[:,:2] = np.column_stack([np.interp(np.arange(n)*weg[-1]/n,weg,np.append(ring[:,k],ring[0,k])) for k in (0,1)])
        ringe.append(ring)
    ringe.append(ringe[-1]+(0.,0.,.002))
    flaechen = [d for k in range(1,len(ringe)) for i in range(n)
                for a,b in (((k-1)*n,k*n),) for d in ((a+i,a+(i+1)%n,b+(i+1)%n),(a+i,b+(i+1)%n,b+i))]
    # Deckel vom Mittelpunkt aus. Ein Fächer von einer Randecke hätte auf geraden Stücken Dreiecke ohne Fläche und Richtung.
    oben,mitte = (len(ringe)-1)*n,len(ringe)*n
    for i in range(n):
        j = (i+1)%n
        flaechen += [(mitte,j,i),(mitte+1,oben+i,oben+j)]
    ringe += [ringe[0].mean(axis=0)[None],ringe[-1].mean(axis=0)[None]]
    return [tuple(q) for q in np.concatenate(ringe).tolist()],flaechen


def rohre(s: Schnitt, reihen):
    """D1818. Jede Reihe unter dem Schritt gleich mit ihrem Schnittumfang aufstellen.

    Die Aufstellung des Försters ist ein Rohr von 50 cm. Weiter geschnittene
    Beine lagen darin gestaucht und falteten sich beim Anlegen durcheinander.
    """
    import numpy as np
    schaft = {seite:np.array(stiefel(seite)[0]) for seite in (-1,1)}
    for seite,z in ((1,'+'),(-1,'-')):
        for (y,vorn),(_,hinten) in zip(reihen['Vorderteil'+z],reihen['Hinterteil'+z]):
            if y <= SCHRITT+1e-8:
                continue
            ring = list(vorn)+list(hinten[-2:0:-1])
            q = np.array([s.lage[i] for i in ring])
            soll = s.mass(vorn)+s.mass(hinten)
            mitte = q[:,:2].mean(axis=0)
            hoch = q[:,2].mean()
            # Nach unten in 120 mm auf die Mitte des Schafts einschwenken.
            oben = schaft[seite][:,2].max()
            nah = schaft[seite][abs(schaft[seite][:,2]-min(hoch,oben-.004))<.006]
            t = min(1.,max(0.,(oben+.120-hoch)/.120))
            mitte = mitte+t*t*(3-2*t)*((nah[:,:2].min(axis=0)+nah[:,:2].max(axis=0))/2-mitte)
            strahl = q[:,:2]-q[:,:2].mean(axis=0)
            faktor = 1.
            for _ in range(60):
                neu = mitte+faktor*strahl
                # Zwischen den Beinen bleibt Platz, der Überschuss geht nach außen und in die Tiefe.
                neu[:,0] = seite*np.maximum(seite*neu[:,0],.004)
                umfang = np.linalg.norm(np.diff(neu,axis=0,append=neu[:1]),axis=1).sum()
                faktor *= (soll/umfang)**.8
            anteil = min(1.,(y-SCHRITT)/.050)
            for k,i in enumerate(ring):
                s.lage[i] = (*(q[k,:2]+anteil*(neu[k]-q[k,:2])).tolist(),float(q[k,2]))
            # Die Enden der Rückbahn liegen auf denen der Vorderbahn.
            s.lage[hinten[-1]],s.lage[hinten[0]] = s.lage[vorn[-1]],s.lage[vorn[0]]


# Setzungen für einen 32 mm breiten, 3 mm dicken Riemen und die Schnalle.
# Die Schlaufen greifen über die volle Bundhöhe. Masse der Nähfäden vernachlässigt.
LEDER = .003
RIEMEN = .032
SCHNALLE = .024
SCHLAUFEN = (.10,.24,.41,.50,.59,.76,.90)
SCHLAUFE = 2*BUNDWEITE/(round(BUNDWEITE/4/KANTE)*4)*.046*WOLLE
GUERTEL = BUNDWEITE*RIEMEN*LEDER*880.  # kg, Dichte 880 kg/m³ als Setzung


def saumring(s: Schnitt, z: str, kante: str) -> list[int]:
    """Einmal um das Bein, von vorn gesehen immer nach rechts."""
    vorn,hinten = (s.wege[kante+teil+z] for teil in ('Vorderteil','Hinterteil'))
    ring = vorn+hinten[-2::-1]
    return ring if z=='+' else ring[::-1]


def system(s, v, f):
    """Zusatzmassen über den Bund verteilen. Kein Festhalten an Weltpunkten."""
    last = hosenbesatz.zusatzlast(s)
    # Der eingeschlagene Streifen über dem doppelten Umschlag ist eine
    # dritte Lage. Jede rechteckige Masche trägt an allen vier Ecken.
    for z in ('+','-'):
        for kante in ('Umschlag','Einschlag'):
            ring = saumring(s,z,kante)
            for a,b in zip(ring,ring[1:]):
                kg = WOLLE*EINSCHLAG*s.abstand(a,b)/4
                for i in (a,b):
                    last[i] = last.get(i,0.)+kg
    for k in range(1,5):
        weg = s.wege['Bund'+str(k)][:-1]
        for i in weg:
            last[i] = GUERTEL/(4*len(weg))
        for t in SCHLAUFEN:
            last[weg[round(t*len(weg))]] += SCHLAUFE/4
        for j in range(-2,3):
            last[weg[j]] += SCHNALLE/20
    return fall.federn(s,v,f,WOLLE,0.,last,biegung=BIEGUNG,knick=KNICK)


def masse(s: Schnitt) -> float:
    einschlag = EINSCHLAG*sum(s.mass(s.wege['Saum'+z]) for z in ('+','-'))
    return WOLLE*(s.flaeche()+einschlag)+hosenbesatz.gewicht()+GUERTEL+SCHNALLE+len(SCHLAUFEN)*SCHLAUFE


def offene_naehte(s, v) -> list[str]:
    kanten = Counter((v[i],v[j]) for f in s.flaechen for i,j in zip(f,f[1:]+f[:1]))
    return [n.name for n in s.naehte if
            len(n.links)!=len(n.rechts) or any(v[i]!=v[j] for i,j in zip(n.links,n.rechts))
            or any(kanten[v[a],v[b]]!=1 or kanten[v[b],v[a]]!=1
                   for a,b in zip(n.links,n.links[1:]))]


def anziehen(stand):
    vorher = set(szene.objects)
    bpy.ops.import_scene.gltf(filepath=str(hemd.QUELLE/'koerper.glb'))
    haut, = [o for o in szene.objects if o not in vorher and o.type=='MESH']
    haut.hide_render = True
    formen = haut.data.shape_keys.key_blocks
    formen['Stand'].value, formen['Bogen'].value = 1., 0.
    stand['haut'] = haut
    for seite,name in ((-1,'rechts'),(1,'links')):
        p,f = stiefel(seite) if MASS.get('stiefel') else schuh(seite)
        o = hemd.objekt('Schaft '+name,np.array(p),np.array(f),[])
        o.hide_render = True
        o.data.materials.append(atelier._material('Schuhleder',(.050,.035,.025),.72))
        stand['schuhe'].append(o)
    bpy.context.view_layer.update()
    # Gemeinsamer Suchbaum. In der Enge am Schuh auch die Haut berücksichtigen.
    p, f = [], []
    for o in [haut,*stand['schuhe']]:
        netz = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
        start = len(p)
        # Hängende Hände und Unterarme tragen keine Hose. Bei der Brachgängerin liegen sie am Schenkel an und hielten den Stoff dort fest (D1818).
        arm = {i for i,e in enumerate(o.data.vertices) if abs(e.co.x)>.24} if o is haut and MASS.get('arme_frei') else set()
        f.extend(tuple(start+i for i in poly.vertices) for poly in netz.polygons if not arm.issuperset(poly.vertices))
        p.extend(o.matrix_world @ e.co for e in netz.vertices)
    stand['baum'] = BVHTree.FromPolygons(p,f,all_triangles=True)
    stand['netz'] = np.array([tuple(q) for q in p]),np.array(f)


def wadenbogen(s: Schnitt, name: str, punkte) -> tuple[float, float]:
    """Länge der Bahnmitte und Sehne zwischen Knie und Umschlag in m."""
    knie = s.wege['Knie'+name][0]
    rand = s.wege['Umschlag'+name][-1]
    mitte = []
    for _,reihe in groupby(range(knie,rand+1),key=lambda i:s.flach[i][1]):
        # Auch bei ungerader Maschenzahl die Mitte der Querreihe nehmen.
        r = list(reihe)
        i,j = r[(len(r)-1)//2],r[len(r)//2]
        mitte.append(zwischen(punkte[i],punkte[j],.5))
    return laenge(mitte),dist(mitte[0],mitte[-1])


def saumkontakt(p, kanten, kg, auflage, frist):
    """Statischer Kontakt der ganzen runden Bruchkante mit dem Schaft.

    Die Außenhaut zwischen zwei Saummarken liegt in einer Kapsel um
    die Verbindungsstrecke. Die Fläche des Schaftrands kann diese Kapsel
    auch treffen, wenn beide Endkugeln frei sind. Bei höchstens 0,1 mm
    Probenabstand fehlen zwischen den Kugeln am Radius 1,2 mm höchstens
    1,05 µm. Setzungen für Abtastung und Rundung sind 5 µm Reserve und
    1 µm Restfehler. Reaktion auf beide Enden nach inverser Masse.
    """
    import numpy as np
    q = p.copy()
    a,b = np.asarray(kanten).T
    for _ in range(24):
        if monotonic()>frist:
            raise TimeoutError('Bildreserve während der Saumprüfung erreicht')
        n = max(1,int(np.ceil(np.linalg.norm(q[b]-q[a],axis=1).max()/.0001)))
        t = np.linspace(0.,1.,n+1)
        proben = (q[a,None,:]+t[None,:,None]*(q[b]-q[a])[:,None,:]).reshape(-1,3)
        d = proben-auflage(proben)
        luft = np.linalg.norm(d,axis=1).reshape(len(a),-1)
        ort = luft.argmin(axis=1)
        abstand = luft.min(axis=1)
        fehlt = DICKE+.000005-abstand
        if fehlt.max()<=.000001:
            return q
        if abstand.min()<1e-10:
            raise ValueError('Kontaktseite am Saum unbestimmt')
        normal = d.reshape(len(a),-1,3)[np.arange(len(a)),ort]/abstand[:,None]
        u = t[ort]
        gewicht = (1-u)**2/kg[a]+u**2/kg[b]
        hub = normal*(np.maximum(fehlt,0.)/gewicht)[:,None]
        # Jede Marke gehört zwei Kanten. Beide Reaktionen mitteln.
        np.add.at(q,a,hub*((1-u)/kg[a])[:,None]*.5)
        np.add.at(q,b,hub*(u/kg[b])[:,None]*.5)
    raise ValueError(f'Saumkontakt nicht gelöst, Rest {fehlt.max()*1000:.4f} mm')


def selbstschnitte(baum, ecken, punkte, name):
    """Getrennte Paare genau einmal zählen, den ersten Ort in mm ausgeben."""
    paare = {tuple(sorted((i,j))) for i,j in baum.overlap(baum) if ecken[i].isdisjoint(ecken[j])}
    ort = ''
    if paare:
        i,j = min(paare)
        x,y,z = 1000*np.mean([punkte[k] for k in ecken[i]],axis=0)
        ort = f', erstes Paar {i}/{j}, Mitte von {i} bei XYZ {x:.1f}/{y:.1f}/{z:.1f} mm'
    log(f'Selbstschnitte der {name} ohne gemeinsame Eckpunkte {len(paare)}{ort}')


def stufe(nr,name,stand,s,v,f,abstand):
    p = stand['p']
    log(f'Stufe {nr} {name}. '+hemd.dehnung(p[v],f,np.array(s.flach),s,True))
    atelier.zwischenbild(ordner,nr,p,v[f],log,hose=True)
    dreiecke = v[f].tolist()
    baum = BVHTree.FromPolygons(p.tolist(),dreiecke,all_triangles=True)
    selbstschnitte(baum,[set(d) for d in dreiecke],p,'Stoffmitte')
    luft,_ = hemd.abstaende(stand['baum'],p)
    frei = luft-abstand
    i = int(frei.argmin())
    log(f'Haut und Schaft, {int((luft<0).sum())} von {len(p)} Punkten innen. '
        f'Mit Stoff und Hemd {int((frei<0).sum())} zu nah, Durchdringung nach nächster '
        f'Flächennormale maximal {max(0.,-frei[i])*1000:.3f} mm an Punkt {i}')
    for z in ('-','+'):
        rand = v[s.wege['Saum'+z][:-1]]
        d = frei[rand]*1000
        log(f'Saum{z} Z {p[rand,2].min()*1000:.2f} bis {p[rand,2].max()*1000:.2f} mm, '
            f'Luft {d.min():.2f} bis {d.max():.2f} mm, {int((d<1.).sum())}/{len(d)} bis 1 mm')
    bund = v[s.wege['Bund3'][:-1]]
    log(f'Bund Z im Mittel {1000*p[bund,2].mean():.1f} mm, '
        f'{int((frei[bund]<.001).sum())}/{len(bund)} Stellen bis 1 mm vom Hemd')
    if nr == 6:
        lage = p[v]
        for teil in s.teile:
            if 'Knie'+teil in s.wege:
                schnitt,_ = wadenbogen(s,teil,s.flach)
                bogen,sehne = wadenbogen(s,teil,lage)
                log(f'{teil} Knie bis Umschlag in mm, Schnitt {1000*schnitt:.1f}, '
                    f'Bahn {1000*bogen:.1f}, Sehne {1000*sehne:.1f}, '
                    f'Bahn über Sehne {1000*(bogen-sehne):.1f}')


def beinseite(s, v, abstand=.0015):
    """D1818. Hält den Stoff jedes Beins auf seiner Seite der Körpermitte.

    Stoff gegen Stoff rechnet der Fall nicht. Bei der Brachgängerin geriet so die linke Hinterbahn an den
    rechten Schenkel und spannte beim Gehen wie ein Segel zwischen den Beinen.
    """
    if not getattr(s,'bein',None):
        return None
    import numpy as np
    i = np.array(list(s.bein))
    seite,einlauf = np.array(list(s.bein.values())).T
    ort = v[i]
    def zwang(p):
        x = p[ort,0]
        fehlt = abstand*einlauf-seite*x
        p[ort,0] = np.where(fehlt>0,x+seite*fehlt,x)
    return zwang


def haltepunkte(s, v):
    """Was seine Höhe behält: der gegürtete Bund, bei gerafftem Saum auch der Rand am Schaft (D1818)."""
    ringe = ['Bund'+str(k) for k in range(6)] if MASS.get('guertelhalt') else []
    if MASS.get('saumhalt'):
        ringe += ['Saum+','Saum-']
    return np.unique(v[[i for ring in ringe for i in s.wege[ring]]]) if ringe else None


def anprobe(stand,s,v,f,radius):
    if len(s.lage)>120_000:
        raise ValueError('Stoffpunktgrenze überschritten')
    log(f'{len(s.lage)} Stoffpunkte vor den Nähten, {len(stand["p"])} danach, '
        f'{s.flaeche():.5f} m² Wolle einschließlich Doppelungen vor Besatz und Einschlag, {WOLLE} kg/m², '
        f'{1000*DICKE:.1f} mm. Mehrlänge {1000*MEHR:.0f} mm, Schaft {1000*SCHAFT:.0f} mm.')
    for n in s.naehte:
        log(f'{n.name} {1000*s.mass(n.links):.2f}/{1000*s.mass(n.rechts):.2f} mm')
        if abs(s.mass(n.links)-s.mass(n.rechts))>1e-8:
            raise ValueError(n.name+' passt nicht')
    anziehen(stand)
    federn = system(s,v,f)
    kg,_,_,dt = federn
    if abs(kg.sum()-masse(s))>1e-8:
        raise ValueError('Zusatzmassen weichen vom Schnitt ab')
    log(f'{kg.sum():.6f} kg einschließlich Besatz, Gürtel und Schnalle, '
        f'{hemd.SCHWERKRAFT} m/s², Zug {fall.ZUG} N/m, Biegung {BIEGUNG} N/m, '
        f'Druckfeder ab 90° bei ungestrecktem Tuch {KNICK} N/m, '
        f'Reibzahl {fall.REIBUNG}, Dämpfung {fall.DÄMPFUNG}/s, dt {dt:.8f} s')
    # Hemd steckt im Bund. Unterhalb des Bauchbands läuft die zusätzliche
    # Kontaktstärke über 60 mm aus. Bezugsmarken bleiben am Stoff.
    abstand = radius+HEMD*np.clip((stand['p'][:,2]-MASS['hemdgrenze'])/.060,0.,1.)
    if figur.name() != 'foerster':
        # Auf einem fülligeren Körper liegt die Aufstellung stellenweise in der Haut, der Fall hielte sie dort fest.
        import anlegen
        lage = grundlage(*stand['netz']) if MASS.get('grundhuelle') else lambda q: hemd.abstaende(stand['baum'],q)
        stand['p'],zug = anlegen.anlegen(stand['p'],v,f,np.array(s.flach),lage,
                                         abstand+.0012,monotonic()+60,zwang=beinseite(s,v))
        log(f'Auf Schnittlänge angelegt, Dehnung P95 {np.percentile(zug,95):.2%}, Maximum {zug.max():.2%}')
    stufe(1,'geschlossen im Stand',stand,s,v,f,abstand)
    suche = stand['baum'].find_nearest
    def auflage(q):
        return np.array([tuple(suche(p)[0]) for p in q.tolist()])
    schritte = 1240+round(.45/dt)
    # Der Bruch am unteren Rand ist im Export ein halber Zylinder. Auf dem
    # ebenen Schaftrand trägt er mit seinem vollen Radius. Hier braucht es
    # keine zusätzliche Sehnenreserve wie an gekrümmten Körperpartien.
    saum = v[s.wege['Saum+']+s.wege['Saum-']]
    kontakt = abstand.copy()
    kontakt[saum] -= fall.RESERVE
    # Der geschlossene Gürtel klemmt den Bund am Bauch fest. Ohne ihn rutschte er vorn 4 cm unter den Bauch, im Zielbild liegt er waagrecht.
    halt = haltepunkte(s,v)
    for nr,p,tempo in fall.fall(stand['p'],kontakt,federn,auflage,frist-135,schritte,halt,beinseite(s,v)):
        stand['p'] = p
        log(f'Schritt {nr}/{schritte}, maximale Geschwindigkeit {tempo:.4f} m/s')
        if nr == 0:
            stufe(2,'aufgelegt',stand,s,v,f,abstand)
        elif nr == 1200:
            stufe(3,'losgelassen',stand,s,v,f,abstand)
        elif nr == 2800:
            stufe(4,'Fall',stand,s,v,f,abstand)
        elif nr == schritte:
            stufe(5,'gedämpfter Fall',stand,s,v,f,abstand)
    kontakt[saum] = abstand[saum]-fall.FLAECHENRESERVE
    p = fall.flaechenkontakt(p,v[f],kontakt,auflage,frist-105)
    stand['p'] = p
    kanten = []
    for z in ('+','-'):
        ring = v[s.wege['Saum'+z]]
        kanten.extend(zip(ring,ring[1:]))
    stand['p'] = saumkontakt(p,kanten,kg,auflage,frist-105)
    hub = np.linalg.norm(stand['p']-p,axis=1).max()
    log(f'Saumbruch am Schaft, größte Kontaktkorrektur {1000*hub:.4f} mm')
    stufe(6,'Flächenkontakt',stand,s,v,f,abstand)


def guertel(o,s,v):
    """Der gegürtete Bund und der Riemen teilen ihre Krümmung und die Nahtmarken."""
    import besatz
    reihen = [v[s.wege['Bund'+str(k)][:-1]] for k in range(6)]
    n = len(reihen[0])
    def ort(k,j,hub):
        e = o.data.vertices[int(reihen[k][j%n])]
        return e.co+e.normal*(DICKE+hub)

    def streifen(netz,spalten,zeilen,dicke,hoehe,geschlossen=False):
        # Vierkantprofil längs des Gürtelbogens. Die inneren Kanten der
        # Schlaufen laufen vom Bund über die beiden Riemenkanten zurück.
        bahnen = []
        for j in spalten:
            ring = []
            for d,weg in ((dicke,zeilen),(0.,zeilen[::-1])):
                for k in weg:
                    ring.append(netz.punkt(ort(k,j,d+hoehe(k))))
                    netz.uv.append((j*BUNDWEITE/n/.160,k*.008/.160))
            if bahnen:
                netz.verbinde(bahnen[-1],ring)
            bahnen.append(ring)
        if geschlossen:
            netz.verbinde(bahnen[-1],bahnen[0])
        else:
            netz.flaechen.extend((tuple(reversed(bahnen[0])),tuple(bahnen[-1])))

    riemen,schlaufen,rahmen = (besatz.Netz() for _ in range(3))
    streifen(riemen,range(n),range(1,5),LEDER,lambda k:0.,True)
    for t in SCHLAUFEN:
        j = round(t*n)
        streifen(schlaufen,range(j-1,j+2),range(6),DICKE,lambda k:LEDER if k in range(1,5) else 0.)

    # Messingrahmen mit Dorn. Alle Ansatzpunkte liegen auf dem Leder.
    def stab(p,q,r):
        achse = (q-p).normalized()
        quer = achse.cross(Vector((0,-1,0))).normalized()
        tief = achse.cross(quer)
        def ring(m):
            return [rahmen.punkt(m+r*(cos(i*pi/6)*quer+sin(i*pi/6)*tief)) for i in range(12)]
        a,b = ring(p),ring(q)
        rahmen.verbinde(a,b)
        rahmen.flaechen.extend((tuple(reversed(a)),tuple(b)))
    r = .00215
    for k in (1,4):
        for j in range(-3,3):
            stab(ort(k,j,LEDER+r),ort(k,j+1,LEDER+r),r)
    for j in (-3,3):
        stab(ort(1,j,LEDER+r),ort(4,j,LEDER+r),r)
    stab(ort(2,-3,LEDER+r).lerp(ort(3,-3,LEDER+r),.5),
         ort(2,1,LEDER).lerp(ort(3,1,LEDER),.5),.0014)
    leder = riemen.objekt('Ledergürtel',0)
    leder.data.materials.append(atelier._material('Gegerbtes Leder',(.073,.033,.016),.58))
    stoff = schlaufen.objekt('Gürtelschlaufen',0)
    stoff.data.materials.append(o.data.materials[0])
    schnalle = rahmen.objekt('Messingschnalle',0)
    messing = atelier._material('Messing',(.44,.248,.085),.39)
    messing.node_tree.nodes.get('Principled BSDF').inputs['Metallic'].default_value = .88
    schnalle.data.materials.append(messing)
    return [leder,stoff,schnalle]


def saumabschluss(o,s,v,radius):
    import besatz
    garn,bruch,kante = besatz.Netz(),besatz.Netz(),besatz.Netz()
    for z in ('+','-'):
        # Von der Außen- zur Innenbahn rund um die Abschlusskante. Beide
        # Ränder treffen die versetzten Punkte des Dickenmodifikators.
        ring = v[s.wege['Saum'+z][:-1]]
        if z == '-':
            ring = ring[::-1]
        boegen = []
        for j,i in enumerate(ring):
            e = o.data.vertices[int(i)]
            vorher = o.data.vertices[int(ring[j-1])].co
            danach = o.data.vertices[int(ring[(j+1)%len(ring)])].co
            unten = (danach-vorher).cross(e.normal).normalized()
            bogen = []
            for k in range(9):
                w = pi*k/8
                bogen.append(bruch.punkt(e.co+DICKE*(cos(w)*e.normal+sin(w)*unten)))
                bruch.uv.append((j*KANTE/.160,w*DICKE/.160))
            boegen.append(bogen)
        for a,b in zip(boegen,boegen[1:]+boegen[:1]):
            bruch.flaechen.extend((a[k],a[k+1],b[k+1],b[k]) for k in range(8))
        # Der verdeckte Einschlag hebt die Außenseite um eine Wolldicke.
        # Seine Unterseite ist die bestehende Schale. Durch die Mitte steppen.
        oben,unten = (v[saumring(s,z,k)[:-1]] for k in ('Umschlag','Einschlag'))
        profile,naht,saum = [],[],[]
        for j,(i,k,l) in enumerate(zip(unten,oben,ring)):
            a,b,c = (o.data.vertices[int(r)] for r in (i,k,l))
            profil = []
            for e,h,t in ((a,0,-DICKE),(a,1,0.),(b,1,EINSCHLAG),(b,0,EINSCHLAG+DICKE)):
                profil.append(kante.punkt(e.co+e.normal*(1+h)*DICKE))
                kante.uv.append((j*KANTE/hosenbesatz.RAPPORT,t/hosenbesatz.RAPPORT))
            profile.append(profil)
            naht.append(((a.co+b.co)*.5+(a.normal+b.normal)*DICKE,(a.normal+b.normal).normalized()))
            saum.append((c.co+c.normal*float(radius[l]),c.normal))
        for a,b in zip(profile,profile[1:]+profile[:1]):
            kante.flaechen.extend((a[k],b[k],b[k+1],a[k+1]) for k in range(3))
        for spur in (saum,naht):
            for (p,u),(q,w) in zip(spur,spur[1:]+spur[:1]):
                n = (u+w).normalized()
                zahl = max(1,round((p-q).length/.004))
                for k in range(zahl):
                    garn.faden(p.lerp(q,(k+.08)/zahl)-.0001*n,
                               p.lerp(q,(k+.92)/zahl)-.0001*n,n,.00032,.00042)
    objekt = garn.objekt('Saumstiche',0)
    objekt.data.materials.append(atelier._material('Braunzwirn',(.110,.075,.051),.84))
    rand = bruch.objekt('Saumbruch',0)
    rand.data.materials.append(o.data.materials[0])
    einschlag = kante.objekt('Umschlagkante',0)
    einschlag.data.materials.append(o.data.materials[0])
    return [rand,einschlag,objekt]


def schalenpruefung(stand,objekte):
    """Auch gegenüberliegende Beinbahnen und die innere Stoffschale prüfen."""
    bpy.context.view_layer.update()
    graph = bpy.context.evaluated_depsgraph_get()
    schale, *besatz = [BVHTree.FromObject(o,graph) for o in objekte]
    for o in [stand['haut'],*stand['schuhe']]:
        if o is not None:
            baum = hemd.hautbaum(o)
            treffer = {teil.name:len(b.overlap(baum)) for teil,b in zip(objekte[1:],besatz)}
            log(f'Schneidende Dreieckspaare mit {o.name}, '
                f'Hose {len(schale.overlap(baum))}, Besatz {sum(treffer.values())}')
            for name,anzahl in treffer.items():
                if anzahl:
                    log(f'{name} mit {o.name}, {anzahl} Schnittpaare')
    netz = objekte[0].evaluated_get(graph).data
    ecken = [set(poly.vertices) for poly in netz.polygons]
    selbstschnitte(schale,ecken,[tuple(e.co) for e in netz.vertices],'Stoffschale')


def abschliessen(stand,s,v,f,radius):
    p = stand['p']
    offen = offene_naehte(s,v)
    log(f'Offene Nähte {len(offen)} {offen}. '+hemd.dehnung(p[v],f,np.array(s.flach),s))
    o = hemd.objekt('Hose',p,v[f],v[list(s.doppelt)])
    objekte = [o]
    try:
        netz = o.data
        uv = np.array(s.flach,dtype=np.float32)[f].ravel()/hosenbesatz.RAPPORT
        netz.uv_layers.new(name='Schnitt').data.foreach_set('uv',uv)
        netz.polygons.foreach_set('use_smooth',np.ones(len(f),dtype=bool))
        netz.update()
        dicke = o.modifiers.new('Wolle und Umschlag','SOLIDIFY')
        dicke.thickness = 2*DICKE
        dicke.offset = 0.
        dicke.vertex_group = 'Doppelt'
        dicke.thickness_vertex_group = .5
        netz.materials.append(hosenbesatz.gewebe())
    except Exception:
        log('Stoff unvollständig. '+traceback.format_exc())
        if not o.data.materials:
            o.data.materials.append(atelier._material('Wolle',(.049,.035,.025),.91))
    for name,bau in (
        ('Gürtel',lambda:guertel(o,s,v)),
        ('Saum',lambda:saumabschluss(o,s,v,radius)),
        ('Besatz',lambda:hosenbesatz.ausstatten(o,s,v,radius,log)),
    ):
        try:
            objekte.extend(bau())
        except Exception:
            log(name+' unvollständig. '+traceback.format_exc())
    try:
        schalenpruefung(stand,objekte)
    except Exception:
        log('Schalenprüfung unvollständig. '+traceback.format_exc())
    knie = s.wege['KnieVorderteil-']
    mitte = Vector(p[v[knie[len(knie)//2]]])
    atelier.ausgabe(ordner,objekte,stand['haut'],log,frist,mitte,hose=True,schaefte=stand['schuhe'])


def hauptlauf():
    log(f'Blender {bpy.app.version_string}, D1688, Hose. Stand, keine vorgeformten Falten.')
    for o in szene.objects:
        o.hide_render = True
    szene.frame_set(1)
    szene.use_gravity = True
    szene.gravity = (0,0,-hemd.SCHWERKRAFT)
    s = zuschnitt()
    v,f = np.array(s.verbund()),np.array(s.flaechen)
    p = hemd.vereinige(np.array(s.lage),v)
    radius = np.full(len(p),DICKE/2)
    radius[v[list(s.doppelt)]] = DICKE
    stand = dict(p=p,haut=None,schuhe=[])
    try:
        anprobe(stand,s,v,f,radius)
    except Exception:
        log('Abbruch, gebe letzten gültigen Stand aus. '+traceback.format_exc())
        atelier.zwischenbild(ordner,0,stand['p'],v[f],log,hose=True)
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
