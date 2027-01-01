"""D1681/D1686. Stoffbahnen am ruhenden Körper, SI-Einheiten wie im Flachschnitt."""
from time import monotonic

import hemd


# Setzungen für einen gedämpften Fall im Stand. Federkonstanten in N/m,
# Reibzahl dimensionslos, Dämpfungsrate in 1/s. Keine gemessenen Lodenwerte.
ZUG, BIEGUNG, REIBUNG, DÄMPFUNG = 360., 80., .55, 18.
RESERVE = .00055  # m für Garn und die Sehnen zwischen den Kontaktpunkten
FLAECHENRESERVE = .00032  # m nach dem Unterteilen der Kontaktflächen


def skalar(a, b):
    import numpy as np
    return np.einsum('ij,ij->i',a,b)


def federn(s, v, f, stoff, futter, zusatzlast, gelenk=(), *, biegung=BIEGUNG, knick=0.):
    """Ruhelängen unmittelbar am Flachschnitt, auch an verschmolzenen Nähten.

    Für die Biegung je zwei Nachbardreiecke über der gemeinsamen Kante
    abwickeln. Die Verbindung der gegenüberliegenden Spitzen schneidet
    die Kantenlinie. Beim Knicken trennen sich die beiden Darstellungen
    dieses Schnittpunkts. Bei ebener affiner Verformung bleibt die Feder frei.
    """
    import numpy as np
    flach = np.asarray(s.flach)
    a,b,c = flach[f].transpose(1,0,2)
    flaeche = .5*abs((b[:,0]-a[:,0])*(c[:,1]-a[:,1])-(c[:,0]-a[:,0])*(b[:,1]-a[:,1]))
    doppelt = np.isin(f,list(s.doppelt)).mean(axis=1)
    kg = flaeche*(futter+stoff*(1+doppelt))
    massen = np.bincount(v[f].ravel(),np.repeat(kg/3,3))
    for i,kg in zusatzlast.items():
        massen[v[i]] += kg

    i,j = np.concatenate([f[:,[0,1]], f[:,[1,2]], f[:,[2,0]]]).T
    k = np.concatenate((f[:,2],f[:,0],f[:,1]))
    # Fußpunkte und Höhen aus jeder Nahtseite in eigenen Schnittkoordinaten.
    e,d = flach[j]-flach[i],flach[k]-flach[i]
    laenge = np.sqrt(skalar(e,e))
    t = skalar(d,e)/laenge**2
    hoehe = 2*np.tile(flaeche,3)/laenge
    i,j,k = v[i],v[j],v[k]
    fest = np.tile(doppelt,3)
    schluessel = i*len(massen)+j
    sortiert = np.argsort(schluessel)
    gegen = sortiert[np.searchsorted(schluessel[sortiert],j*len(massen)+i).clip(max=len(i)-1)]
    innen = (i==j[gegen]) & (j==i[gegen])
    einmal = (~innen) | (i<j)
    zug = ZUG*(1+fest[einmal])
    kanten = i[einmal], j[einmal], laenge[einmal], zug

    # Separat angesetzte Teile wie der Westensteg dürfen an der Naht drehen.
    frei = np.isin(i,v[list(gelenk)]) & np.isin(j,v[list(gelenk)])
    l = np.flatnonzero(innen & einmal & ~frei)
    r = gegen[l]
    anteil = hoehe[r]/(hoehe[l]+hoehe[r])
    fuss = anteil*t[l]+(1-anteil)*(1-t[r])
    stellen = np.stack((i[l],j[l],k[l],k[r]),axis=1)
    gewichte = np.stack((fuss-1,-fuss,anteil,1-anteil),axis=1)
    steife = biegung*(1+fest[l]+fest[r])
    # Getrennte Bahnen können um die Schulternaht drehen. Futter und
    # Nahtzugaben bleiben wirksam. Viertel der Bahnsteife als Setzung.
    for naht in s.naehte:
        if naht.name.startswith('Schulter'):
            marke = v[naht.links]
            steife[np.isin(i[l],marke) & np.isin(j[l],marke)] *= .25
    # Konstante Biegematrix einmal dünn besetzt zusammenfassen.
    zeile = np.repeat(stellen,4,axis=1).ravel()
    spalte = np.tile(stellen,(1,4)).ravel()
    werte = (steife[:,None,None]*gewichte[:,:,None]*gewichte[:,None,:]).ravel()
    paare, um = np.unique(zeile*len(massen)+spalte,return_inverse=True)
    matrix = np.bincount(um.ravel(),werte)
    zeile,spalte = np.divmod(paare,len(massen))
    # Obere Schranke der Eigenfrequenz aus den absoluten Zeilensummen.
    last = np.bincount(zeile,abs(matrix),minlength=len(massen))
    for ende in kanten[:2]:
        last += np.bincount(ende,2*zug,minlength=len(last))
    biegen = (zeile,spalte,matrix)
    if knick:
        # Bei 90° zwischen den Dreiecken stehen die beiden Höhen senkrecht
        # zueinander. Erst bei kleinerem Spitzenabstand drückt die Zusatzfeder.
        # Der Versatz der Höhenfußpunkte entlang der Kante zählt auch an Nähten.
        versatz = laenge[l]*(t[l]+t[r]-1)
        grenze = np.sqrt(versatz**2+hoehe[l]**2+hoehe[r]**2)
        biegen += ((k[l],k[r],grenze,knick),)
        for ende in (k[l],k[r]):
            last += 2*knick*np.bincount(ende,minlength=len(last))
    dt = min(.00018,1.55*np.sqrt((massen/last).min()))
    return massen,kanten,biegen,dt


def beschleunigung(p, massen, kanten, biegung):
    import numpy as np
    i,j,soll,k = kanten
    d = p[j]-p[i]
    kraft = k*(1-soll/np.maximum(np.sqrt(skalar(d,d)),1e-10))
    zeile,spalte,matrix = biegung[:3]
    if len(biegung)>3:
        # Zentrale Kräfte paarweise entgegengesetzt, ohne äußeres Drehmoment.
        links,rechts,grenze,steife = biegung[3]
        quer = p[rechts]-p[links]
        laenge = np.sqrt(skalar(quer,quer))
        aktiv = laenge<grenze
        links,rechts = links[aktiv],rechts[aktiv]
        druck = steife*(1-grenze[aktiv]/np.maximum(laenge[aktiv],1e-10))
        zusatz = quer[aktiv]*druck[:,None]
    a = np.empty_like(p)
    for achse in range(3):
        zug = kraft*d[:,achse]
        biegen = np.bincount(zeile,matrix*p[spalte,achse],minlength=len(p))
        gesamt = np.bincount(i,zug,minlength=len(p))-np.bincount(j,zug,minlength=len(p))-biegen
        if len(biegung)>3 and len(links):
            gesamt += np.bincount(links,zusatz[:,achse],minlength=len(p))
            gesamt -= np.bincount(rechts,zusatz[:,achse],minlength=len(p))
        a[:,achse] = gesamt/massen
    a[:,2] -= hemd.SCHWERKRAFT
    return a


def gleiten(weg, normal, luft):
    """Unelastischer Stoß an der festen Auflage und Coulomb-Reibung."""
    import numpy as np
    normalweg = skalar(weg,normal)
    stoss = np.maximum(0.,-luft-normalweg)
    quer = weg-normalweg[:,None]*normal
    reibung = np.minimum(1.,REIBUNG*stoss/np.maximum(np.sqrt(skalar(quer,quer)),1e-12))
    return weg+stoss[:,None]*normal-reibung[:,None]*quer


def fall(p, radius, system, auflage, frist, schritte, halt=None, zwang=None):
    """Gedämpftes Verlet-Verfahren. Kontakt lokal als Tangentialebene.

    Die Aufstellung liegt außerhalb beider Hüllen. Gerade an offenen
    Hemdkanten ist der kürzeste Weg zum Stoff verlässlicher als das
    Vorzeichen einer einzelnen, mitunter zurückgefalteten Dreiecksnormalen.

    `halt`: Punkte, die ihre Höhe behalten, etwa der Bund unter dem geschlossenen Gürtel (D1767).
    `zwang(p)`: wie bei `anlegen`, hält jedes Hosenbein auf seiner Seite (D1818).
    """
    import numpy as np
    massen,kanten,biegung,dt = system
    weg = np.zeros_like(p)
    bezug,normal = np.empty_like(p),np.empty_like(p)
    abstand = np.zeros(len(p))
    for schritt in range(schritte+1):
        if schritt%10 == 0 and monotonic() > frist:
            raise TimeoutError('Bildreserve während des Falls erreicht')
        # Frei fliegende Punkte erst wieder abfragen, wenn sie sich der
        # Auflage nähern können. Nahe der Auflage nach 0,45 mm erneuern.
        delta = p-bezug if schritt else np.zeros_like(p)
        neu = (np.sqrt(skalar(delta,delta)) >= np.maximum(.00045,.6*abstand))
        # Kontakte schon im Ausklang nachführen, damit die letzte Abfrage
        # nicht auf einmal den seit dem letzten Wechsel aufgelaufenen Weg korrigiert.
        if schritt > schritte-200:
            neu |= abstand < .001
        if not schritt or schritt == schritte:
            neu[:] = True
        if neu.any():
            q = p[neu]
            ort = auflage(q)
            d = q-ort
            laenge = np.sqrt(skalar(d,d))
            if np.any(laenge<1e-9):
                raise ValueError('Kontaktseite unbestimmt')
            bezug[neu] = q
            normal[neu] = d/laenge[:,None]
            abstand[neu] = laenge-radius[neu]-RESERVE
            delta[neu] = 0.
        luft = abstand+skalar(delta,normal)
        if schritt == 0:
            p = p+np.maximum(0.,-luft)[:,None]*normal
        else:
            if schritt <= 240:
                # Beim Anlegen zunächst ohne Trägheit entspannen.
                frei = .32*dt**2*beschleunigung(p,massen,kanten,biegung)
                # Eine einzelne geknickte Kante der Aufstellung darf nicht springen, höchstens 0,6 mm je Schritt (D1767).
                lang = np.sqrt(skalar(frei,frei))
                if lang.max() > .0006:
                    frei *= np.minimum(1.,.0006/np.maximum(lang,1e-12))[:,None]
            else:
                # Zusätzliche numerische Dämpfung beim Loslassen abbauen.
                bremsen = .22*max(0.,1-(schritt-240)/1000)**2
                frei = (1-DÄMPFUNG*dt-bremsen)*weg + dt**2*beschleunigung(p,massen,kanten,biegung)
            weg = gleiten(frei,normal,luft)
            lang = np.sqrt(skalar(weg,weg))
            weit = lang > .001
            # Einzelne Punkte klemmen in Hemdfalten oder in der Achsel. Sie rücken in kleinen Schritten heraus, beim Anlegen auch mehrere.
            if not np.all(np.isfinite(weg)) or (schritt > 240 and weit.sum() > len(p)//100):
                raise ValueError(f'Instabiler Teilschritt {schritt}, {int(weit.sum())} Punkte')
            if weit.any():
                weg[weit] *= (.001/lang[weit])[:,None]
            if halt is not None:
                weg[halt,2] = 0.
            p = p+weg
            if zwang:
                zwang(p)
        if schritt%400 == 0 or schritt == schritte:
            yield schritt,p,np.sqrt(skalar(weg,weg).max())/dt


def flaechenkontakt(p, f, radius, auflage, frist):
    """Statischer Kontakt an Kanten und im Inneren, auch am Hemdumschlag.

    Virtuelle Proben im Abstand von höchstens einem Sechstel der längsten
    Kante. Die drei Ecken teilen sich die Reaktion nach ihren Anteilen.
    Nur die Umgebung der Auflage muss dafür weiter unterteilt werden.
    """
    import numpy as np
    ort = auflage(p)
    luft = np.linalg.norm(p-ort,axis=1)-radius
    nah = f[luft[f].min(axis=1)<.008]
    if not len(nah):
        return p
    gewichte = np.array([(i,j,6-i-j) for i in range(7) for j in range(7-i)])/6
    ecken = np.repeat(nah,len(gewichte),axis=0)
    w = np.tile(gewichte,(len(nah),1))
    # Bei mehreren Proben derselben Ecke die Gegenwege mitteln.
    q = p.copy()
    for _ in range(20):
        if monotonic()>frist:
            raise TimeoutError('Bildreserve während der Flächenprüfung erreicht')
        probe = np.einsum('ij,ijk->ik',w,q[ecken])
        d = probe-auflage(probe)
        abstand = np.sqrt(skalar(d,d))
        fehlt = skalar(w,radius[ecken])+FLAECHENRESERVE-abstand
        if fehlt.max()<.00003:
            break
        aktiv = fehlt>0
        m = w[aktiv]
        richtung = d[aktiv]/np.maximum(abstand[aktiv,None],1e-10)
        hub = richtung*(fehlt[aktiv]/skalar(m,m))[:,None]
        index = ecken[aktiv].ravel()
        anzahl = np.bincount(index,m.ravel(),minlength=len(q))
        for j in range(3):
            weg = np.bincount(index,(m*m*hub[:,j,None]).ravel(),minlength=len(q))
            q[:,j] += weg/np.maximum(anzahl,1e-10)
        # Alle Proben nahe der Hülle weiter prüfen, auch Randnachbarn.
        behalten = fehlt>-.003
        ecken,w = ecken[behalten],w[behalten]
    return q
