"""Statische Nebenbedingungen am Ende des Blender-Falls (D1663).

Längen in m. Die Einlagen verteilen die Last über mehrere Stiche. Ihre
Biegesteife wird durch gerade Querschnitte und geglättete Nahtlinien
angenähert. Alle Iterationszahlen und Relaxationsfaktoren sind Setzungen.
"""
from __future__ import annotations

from time import monotonic

import numpy as np

import figur
from schnitt import BUND, DICKE, KRAGENREIHEN, MANSCHETTE, STEGREIHEN, Schnitt, kragenmasse

SPIEL = .0075  # m zwischen Haut und Innenseite der gedoppelten Einlage
HALSOEFFNUNG = figur.tafel('hemd')['halsoeffnung']  # m, Weite der Anlegelage zwischen den Stoffmitten
ZUGGRENZE = .33  # numerische Obergrenze mit Reserve zum Prüfwert 40 %


def einheit(d):
    return d / np.maximum(1e-10, np.linalg.norm(d, axis=-1, keepdims=True))


def biegen(p, anzahl, ring=False):
    """Biegewiderstand einer Naht. Offene Enden nicht einziehen."""
    q = p.copy()
    for _ in range(anzahl):
        links, rechts = np.roll(q, 1, axis=0), np.roll(q, -1, axis=0)
        if not ring:
            links[0] = 2*q[0]-q[1]
            rechts[-1] = 2*q[-1]-q[-2]
        q = .25*(links+rechts)+.5*q
    return q


def stegformen(basis, haut):
    """Den Steg an der Halsnaht aufrichten, beidseits der senkrechten Mittelebene."""
    # Seitliche Verschiebung und Drehung des Körpers beim Absenken zulassen.
    paar = basis-basis[::-1]
    quer = np.linalg.eigh(paar[:,:2].T @ paar[:,:2])[1][:,-1]
    quer = np.r_[quer,0.]
    mitte = basis.mean(axis=0)
    def ausrichten(kurve):
        spiegel = kurve[::-1]-2*((kurve[::-1]-mitte)@quer)[:,None]*quer
        return (kurve+spiegel)/2

    unten = biegen(ausrichten(basis), 8)
    lage = np.linspace(-1.,1.,len(unten))
    hoehe = np.array(kragenmasse(len(unten)))[:,:1]
    # Am Nacken trägt die Einlage zwischen den Schulteransätzen. Nur
    # die Höhe des Durchhangs ausgleichen, den Halsumfang erhalten.
    viertel = (len(unten)-1)//4
    nacken = unten[viertel:-viertel,2]
    nacken += .5*np.maximum(0., biegen(nacken, 120)-nacken)
    # 8 mm Vorgriff nach oben über der Schlüsselbeinmulde.
    unten[:,2] += .008*abs(lage)**3
    oben = unten + hoehe*[0.,0.,1.]
    for _ in range(55):
        for kurve in (unten, oben):
            abstand, normale = haut(kurve)
            kurve += .55*(SPIEL+DICKE-abstand[:,None])*normale
            # Der offene Steg federt in seine ursprüngliche Weite zurück.
            # Den Zug entlang der Haut verteilen, ohne den Hals zu drücken.
            ende = kurve[-1]-kurve[0]
            richtung = einheit(ende)
            tangente = richtung - (normale@richtung)[:,None]*normale
            kurve += (.15*(HALSOEFFNUNG-np.linalg.norm(ende))*lage**5)[:,None]*tangente
            kurve[:] = biegen(.85*kurve + .15*ausrichten(kurve), 1)
        achse = oben-unten
        # An der schrägen Schulter den Ansatz mit anheben, wenn allein
        # das Anlegen der Oberkante die zulässige Neigung überschreitet.
        hub = .020*np.maximum(0, np.linalg.norm(achse[:,:2],axis=1)-.14*hoehe[:,0])
        oben[:,2] += hub
        unten[:,2] += hub
        achse[:,2] = hoehe[:,0]
        achse[:,:2] /= np.maximum(1.,np.linalg.norm(achse[:,:2],axis=1,keepdims=True)/(.135*hoehe))
        fehler = oben-unten-achse
        oben -= .5*fehler
        unten += .5*fehler
    steg = np.linspace(unten, oben, STEGREIHEN+1)
    # Über dem Schlüsselbein kann die Mitte weiter abstehen als die Ränder.
    for _ in range(10):
        abstand, normale = haut(steg.reshape(-1,3))
        druck = (SPIEL+DICKE-abstand[:,None])*normale
        steg[1:-1] += .55*druck.reshape(steg.shape)[1:-1]
        steg[1:-1] = biegen(steg, 1)[1:-1]
        for reihe in steg[1:-1]:
            reihe[:] = biegen(reihe, 1)
    for _ in range(12):
        # Entlang der Krümmung gleichmäßige Stichweite erhalten.
        weg = np.linalg.norm(np.diff(steg,axis=0),axis=2)
        bogen = np.vstack((np.zeros(len(unten)), np.cumsum(weg,axis=0)))
        ziel = np.linspace(0, bogen[-1],len(steg))[1:-1]
        i = np.sum(bogen[1:,None,:] < ziel, axis=0)
        k = np.arange(len(unten))
        anteil = ((ziel-bogen[i,k])/np.maximum(weg[i,k],1e-10))[:,:,None]
        steg[1:-1] = steg[i,k]+anteil*(steg[i+1,k]-steg[i,k])
        luft, lot = haut(steg.reshape(-1,3))
        fehler = luft-SPIEL-DICKE
        steg -= ((fehler-np.clip(fehler,-.0017,.0017))[:,None]*lot).reshape(steg.shape)
        # Die Sehne bleibt unter 10° mit Reserve für den Zugausgleich.
        delta = steg[-1,:,:2]-steg[0,:,:2]
        zug = .5*einheit(delta)*np.maximum(0,np.linalg.norm(delta,axis=1,keepdims=True)-.15*hoehe)
        steg[-1,:,:2] -= zug
        steg[0,:,:2] += zug
    return steg


def umlegen(unten, oben, auflage):
    """Gedoppelter Umschlag als steife Streifen am gemeinsamen Bruch.

    Von außen bis zur Auflage an Steg und Schulter einschlagen.
    Die Bruchsteife koppelt benachbarte Winkel. Keine Faltenvorgabe.
    """
    breite = np.array(kragenmasse(len(oben)))[:,1:2]
    achse = einheit(biegen(oben-unten, 9))
    tangente = np.gradient(biegen(oben, 9), axis=0)
    aussen = einheit(np.cross(tangente, achse))

    def bahn(winkel):
        w = winkel[:,None]
        richtung = np.sin(w)*aussen - np.cos(w)*achse
        # Am Bruch selbst legt sich die erste Masche um beide Stofflagen.
        weg = np.broadcast_to(richtung, (KRAGENREIHEN, *richtung.shape)).copy()
        weg[0] = np.sin(np.maximum(w,.34))*aussen - np.cos(np.maximum(w,.34))*achse
        return oben + np.concatenate((np.zeros_like(weg[:1]), np.cumsum(weg,axis=0)*(breite/KRAGENREIHEN)))

    # Am ersten freien Stich sollen die beiden Doppellagen getrennt sein.
    # Auf der Schulter zusätzlich Platz für die äußere Hemdlage lassen.
    def beruehrt(winkel):
        p = bahn(winkel)[2:]
        luft, _ = auflage(p.reshape(-1,3))
        # Die offene Halskante hat keine eindeutig definierte Innenseite.
        return np.min(abs(luft).reshape(len(p), -1), axis=0) < .0016

    minimum = np.full(len(oben), .04)
    for w in np.linspace(1.48, .04, 145):
        trifft = beruehrt(np.full(len(oben), w))
        minimum[trifft] = np.maximum(minimum[trifft], w+.010)
    # 0,01 rad bedeuten an der Spitze bis zu 0,64 mm Spiel. Den ersten
    # Anschlag zwischen freiem und belegtem Winkel genauer eingrenzen.
    innen = np.maximum(.04, minimum-.010)
    for _ in range(5):
        mitte = .5*(minimum+innen)
        trifft = beruehrt(mitte)
        innen[trifft] = mitte[trifft]
        minimum[~trifft] = mitte[~trifft]
    # Bei einseitiger Auflage trägt der steife Bruch die andere Seite mit.
    # Für kleine Höhenunterschiede genügt die elastische Kopplung unten.
    rand = bahn(minimum)[-1]
    mittragen = rand[::-1,2]-rand[:,2] > .002
    minimum[mittragen] = np.maximum(minimum,minimum[::-1])[mittragen]
    # Die Außenkante widersteht Knicken im Raum. Winkel allein messen
    # das schlecht, weil die Drehachsen am Hals ihre Richtung wechseln.
    # Biegeenergie aus den zweiten Differenzen, projiziert auf den Hebel
    # des letzten Stichs. Die Auflage bleibt ein einseitiger Anschlag.
    winkel = minimum.copy()
    for _ in range(240):
        rand = bahn(winkel)[-1]
        last = np.diff(rand, n=2, axis=0)
        druck = np.zeros_like(rand)
        druck[:-2] += last
        druck[1:-1] -= 2*last
        druck[2:] += last
        w = winkel[:,None]
        hebel = (np.cos(w)*aussen + np.sin(w)*achse)*np.where(w < .34, (KRAGENREIHEN-1)/KRAGENREIHEN, 1.)
        moment = np.sum(druck*hebel, axis=1)/breite[:,0]
        # Der Druck an den Spitzen führt sie bis an den Stoff. Die beiden
        # Seiten über die Höhe koppeln, damit sie auch auf unterschiedlich
        # hoher Unterlage verschiedene Öffnungswinkel annehmen können.
        moment[[0,-1]] += 1.1*(winkel-minimum)[[0,-1]]
        moment += .8*(rand[:,2]-rand[::-1,2])*hebel[:,2]/breite[:,0]
        winkel = np.maximum(minimum, winkel-.052*moment)
    # Die freie Kante darf zwischen benachbarten Streifen leicht biegen.
    # Zum Bruch hin nimmt der Hebel ab. Beide Spitzen mit leichtem Druck
    # an die erreichbare Auflage führen.
    kragen = bahn(winkel+.001)
    rand = kragen[-1]
    hebel = einheit(rand-oben)
    hub = np.zeros_like(rand)
    spitzen = [0,-1]
    luft, lot = auflage(rand[spitzen])
    kontakt = np.clip(abs(luft)-.0016, 0., .002)
    hub[spitzen] -= (np.sign(luft)*kontakt)[:,None]*lot
    hub -= (hub*hebel).sum(axis=1,keepdims=True)*hebel
    hub = biegen(hub, 2) + biegen(rand, 2)-rand
    anteil = np.linspace(0.,1.,len(kragen))[:,None,None]**2
    ziel = kragen + anteil*hub
    # Beim Anpressen dürfen die Spitzen auf dem Hemd gleiten. Den
    # Höhenversatz nur tangential ausgleichen und über die angrenzenden
    # Stiche verteilen. 0,7 mm je Spitze als Grenze für das Nachgeben
    # der Einlage, damit die Auflage Vorrang vor der Symmetrie behält.
    enden = ziel[-1,spitzen]
    _, lot = auflage(enden)
    gleiten = np.array([0.,0.,1.]) - lot[:,2:]*lot
    hub = np.clip((enden[1,2]-enden[0,2])/max(gleiten[:,2].sum(), 1e-8), -.0007, .0007)
    weg = np.arange(len(rand))
    gewicht = np.maximum(0., 1-weg/6)**2
    ziel += anteil*hub*(gewicht[:,None]*gleiten[0] - gewicht[::-1,None]*gleiten[1])
    luft, lot = auflage(ziel[1:].reshape(-1,3))
    druck = np.maximum(0.,.0016-abs(luft))*np.sign(luft)
    ziel[1:] += (druck[:,None]*lot).reshape(ziel[1:].shape)
    return ziel


def bundfalten(p, s, v, z, ringe):
    """Die eingeschlagene Mehrweite vor dem Absteppen auf den Ring legen."""
    rand = ringe[0]
    oben = einheit(p[rand]-p[ringe[-1]])
    quer = np.roll(p[rand], -1, axis=0)-np.roll(p[rand], 1, axis=0)
    aussen = einheit(np.cross(quer, oben)) * (1 if z == '+' else -1)
    for marke, k in s.bundmarken[z]:
        # Fünf Schnittpunkte, nach dem Verschmelzen A B C B A. Nur A
        # gehört zum Ring. B und C liegen auf den zwei vorherigen Stichen.
        spur = np.array([k-2,k-1,k,k-1,k-2,k-1,k,k+1,k+2])
        ansatz = s.flach[s.bundlagen[z][0][marke]][1]
        for j, reihe in enumerate(s.bundlagen[z]):
            r = v[reihe[marke-2:marke+7]]
            # Die Rücklage liegt über der einfachen Bahn. In der Naht
            # teilen sich beide Einschläge dieselbe Mittelfläche.
            lagen = [0,0,0,1,1.5,2,2,0,0] if j else [0,0,0,1.5,1.5,1.5,0,0,0]
            weg = ansatz-s.flach[reihe[0]][1]
            ziel = p[rand[spur]] + weg*oben[spur] + (DICKE*np.array(lagen))[:,None]*aussen[spur]
            if j == 0:
                p[r[3:5]] = ziel[3:5]
            else:
                # Zum freien Stoff über vier Reihen nachgeben.
                gewicht = (1-((j-1)/4)**2)*np.array([.25,.7,1,1,1,1,1,.7,.25])
                p[r] += gewicht[:,None]*(ziel-p[r])


def kellerfalte(p, s, v):
    """Die Naht der Passe trägt beide Einschläge mit derselben Stichweite."""
    passe = v[s.wege['Passe-'][:7][::-1]+s.wege['Passe+'][1:7]]
    q = biegen(p[passe], 8)
    p[passe] = q
    quer = einheit(q[-1]-q[0])
    mitte = next(p[v[r[0]]].copy() for r,j in s.faltenlagen if j == 3)
    innen = einheit(np.cross(quer, q[6]-mitte))
    for reihe, j in s.faltenlagen+s.faltenauslauf:
        r = v[reihe]
        seite = int(np.sign(s.flach[reihe[1]][0]))
        # Die beiden ersten Maschen der Passe geben Breite und Richtung
        # vor. Am Ansatz sind 2 und 6 bzw. 3 und 5 jeweils EIN Stich.
        ziel = q[6+seite*np.array([0,1,2,1,0,1,2])].copy()
        if j:
            ziel += (mitte-q[6])*j/3 if j <= 3 else p[r[0]]-q[6]
            ziel[3:5] += innen*DICKE
            ziel[5:] += innen*(2*DICKE)
        else:
            ziel[[3,4,5]] += innen*(1.5*DICKE)
        ziel[4] += seite*quer*DICKE
        # Hinter den drei abgesteppten Reihen die Einlage allmählich
        # freigeben. So verlagert sich der Knick nicht an die letzte Naht.
        gewicht = 1. if j <= 3 else (8-j)/5
        p[r] += gewicht*(ziel-p[r])


def verstaerkungen(p, s, v):
    """Gepresster Saum, Ringe am Handgelenk und abgesteppte Rückenfalte."""
    # Die Doppellage läuft in der Tangentialebene der letzten einfachen
    # Reihe weiter. Nur den Knick quer zum Saum herausnehmen. Die versetzten
    # Dreiecksreihen liegen erst nach zwei Schritten wieder im Fadenlauf.
    druck = np.zeros_like(p)
    anteile = np.zeros(len(p))
    for reihen in s.saumlagen:
        a,b,c,d = v[reihen]
        quer = np.gradient(p[b],axis=0)
        lot = einheit(np.cross(quer, p[c]-p[a]))
        versatz = np.sum((p[d]-p[c])*lot,axis=1)
        druck[d] += versatz[:,None]*lot
        anteile[d] += 1
    p -= druck/np.maximum(anteile[:,None],1)
    # Durchgehender Bruch über die Seitennähte hinweg. Nur die beiden
    # letzten Reihen bügeln, ihre Höhenrundung aus dem Schnitt erhalten.
    saum = v[s.wege['Saum'][:-1]]
    glatt = biegen(p[saum], 3, True)
    hub = np.zeros_like(p)
    hub[saum] = glatt-p[saum]
    for reihen in s.saumlagen:
        c,d = v[reihen[-2:]]
        np.add.at(p, c, .5*hub[d]/anteile[d,None])
    p[saum] = glatt

    for z in ('+', '-'):
        ringe = v[s.teile['Manschette'+z]].reshape(-1,len(s.wege['Ansatz'+z]))[:,:-1]
        # Längssteife der doppelten Manschette. Die Ringe bleiben oval,
        # Achse und Lage kommen aus der Stoffrechnung am jeweiligen Arm.
        a, b = biegen(p[ringe[0]], 4, True), biegen(p[ringe[-1]], 4, True)
        mitte = (a+b)*.5
        # Glätten allein zieht den Ring ein. Die Weite der geschlossenen
        # Doppellage auf ihrem mittleren Umfang erhalten.
        umfang = np.linalg.norm(np.roll(mitte,-1,axis=0)-mitte,axis=1).sum()
        mitte += (MANSCHETTE/umfang-1)*(mitte-mitte.mean(axis=0))
        achse = einheit(biegen(b-a, 6, True))
        p[ringe] = mitte + np.linspace(-BUND/2,BUND/2,len(ringe))[:,None,None]*achse

        bundfalten(p, s, v, z, ringe)

        rand = v[s.wege['Schlitz'+z]]
        # Untertritt und Übertritt werden im geschlossenen Zustand vom
        # Schlitzbesatz gehalten. Die Ränder bleiben topologisch getrennt.
        mitte = len(rand)//2
        a, b = rand[1:mitte], rand[:mitte:-1][1:]
        d = p[b]-p[a]
        zug = .5*np.maximum(0., np.linalg.norm(d,axis=1)-.0012)[:,None]*einheit(d)
        p[a] += zug
        p[b] -= zug

    kellerfalte(p, s, v)


def steghalt(p, steg):
    """Gegenkraft der Einlage, wenn der Stoffzug die Stegsehne kippt."""
    unten, oben = steg[0], steg[-1]
    achse = p[oben]-p[unten]
    quer = achse[:,:2]
    grenze = np.tan(np.radians(9.7))*achse[:,2]  # 0,3° Reserve, Setzung
    zuweit = np.maximum(0., np.linalg.norm(quer,axis=1)-grenze)
    # Gleich große Gegenbewegungen an Ansatz und Bruch. Beide Nahtlinien
    # sind mit ihren Nachbarteilen verschmolzen.
    zug = .5*zuweit[:,None]*einheit(quer)
    p[oben,:2] -= zug
    p[unten,:2] += zug


def entlasten(p, f, flach, v, haut, frist, stiche=(), fest=None, steg=None,
              zuggrenze=ZUGGRENZE, abstand=DICKE):
    """Einseitige Zugbedingung auf allen ursprünglichen Dreieckskanten.

    Gleiche Punktmassen wie in Blender. Beide Enden tragen je die Hälfte
    der Überschreitung. Zwischen den Schritten die Haut als festes Hindernis
    behandeln. Die Sollweite bleibt je Nahtseite diejenige des Flachschnitts.
    """
    a,b = np.concatenate((f[:,[0,1]], f[:,[1,2]], f[:,[2,0]])).T
    soll = np.linalg.norm(flach[b]-flach[a],axis=1)
    a,b = v[a],v[b]
    aktiv = np.arange(len(p)) if fest is None else np.unique(a)
    for _ in range(80 if fest is None else 640):
        if monotonic() > frist:
            raise TimeoutError('Bildreserve während der Zugbegrenzung erreicht')
        luft, normal = haut(p[aktiv])
        innen = luft < abstand
        p[aktiv[innen]] += (abstand-luft[innen,None])*normal[innen]
        d = p[b]-p[a]
        ist = np.linalg.norm(d,axis=1)
        zieht = ist > (1+zuggrenze)*soll
        if np.max(ist/soll) < 1+zuggrenze+.005 and luft.min() >= 0:
            break
        i,k = a[zieht], b[zieht]
        kraft = .5*(ist[zieht]-(1+zuggrenze)*soll[zieht])[:,None]*einheit(d[zieht])
        grad = np.bincount(np.concatenate((i,k)), minlength=len(p))
        aktiv = np.flatnonzero(grad)
        if not len(aktiv):
            break
        # Dasselbe Gewicht an beiden Enden erhält den Schwerpunkt auch
        # dann, wenn an einer Ecke mehrere Kanten gleichzeitig ziehen.
        kraft /= np.maximum(grad[i],grad[k])[:,None]
        delta = np.zeros_like(p)
        np.add.at(delta, i, kraft)
        np.add.at(delta, k, -kraft)
        # An den Steppstichen bewegen sich alle gefassten Lagen gemeinsam.
        # Die gemittelte Verschiebung erhält den Schwerpunkt der Gruppe.
        for gruppe in stiche:
            delta[gruppe] = delta[gruppe].mean(axis=1,keepdims=True)
        if fest is not None:
            # Beim Einbügeln hält die Einlage die Halsnaht fest. In der
            # abschließenden gemeinsamen Rechnung ist sie wieder frei.
            delta[fest] = 0.
        p += delta
        if steg is not None:
            steghalt(p, steg)
        if stiche:
            aktiv = np.flatnonzero(np.any(delta != 0,axis=1))
            if not len(aktiv):
                break


def setzen(p, s: Schnitt, v, f, haut, hindernis, frist):
    """Kopie lösen, bei einem Fehler bleibt das letzte Blender-Bild erhalten."""
    q = p.copy()
    verstaerkungen(q, s, v)
    steg = v[s.teile['Steg']].reshape(STEGREIHEN+1,-1)
    kragen = v[s.teile['Kragen']].reshape(KRAGENREIHEN+1,-1)
    einlage = stegformen(q[steg[0]], haut)
    unten, oben = einlage[0], einlage[-1]
    # Die Änderung an der Ansatznaht elastisch in den angrenzenden Stoff
    # verteilen, ohne die Ärmel oder die übrigen Rückenfalten zu glätten.
    rumpf = v[f[~np.isin(f[:,0], s.teile['Steg']+s.teile['Kragen'])]]
    a,b = np.concatenate((rumpf[:,[0,1]], rumpf[:,[1,2]], rumpf[:,[2,0]])).T
    grad = np.maximum(np.bincount(a,minlength=len(q)),1)
    hub = np.zeros_like(q)
    for _ in range(220):
        hub[steg[0]] = unten-q[steg[0]]
        for k in range(3):
            hub[:,k] = np.bincount(a,hub[b,k],minlength=len(q))/grad
    q += hub
    q[steg] = einlage
    lagen = v[np.array([r for r,j in s.faltenlagen if j])]
    stiche = (lagen[:,[1,3,5]], lagen[:,[2,6]])
    # Den größeren Hub am Nacken in der oberen Passe ausgleichen, bevor
    # die Auflage des Kragens bestimmt wird. Die untere Grenze dieser
    # lokalen Rechnung steht je Figur in schnittmasse.json (Setzung).
    schulter = s.teile['Passe'] + s.teile['Vorderteil+'] + s.teile['Vorderteil-']
    umfeld = f[(q[v[f[:,0]],2] > figur.tafel('hemd')['passenhoehe']) & np.isin(f[:,0], schulter)]
    entlasten(q, umfeld, np.asarray(s.flach), v, haut, frist, stiche, fest=steg[0])
    unterlage = v[f[~np.isin(f[:,0], s.teile['Kragen'])]]
    q[kragen] = umlegen(unten, oben, hindernis(q,unterlage))
    entlasten(q, f, np.asarray(s.flach), v, haut, frist, stiche, steg=steg)
    if not np.all(np.isfinite(q)):
        raise ValueError('Ungültige Koordinaten nach dem Setzen')
    return q
