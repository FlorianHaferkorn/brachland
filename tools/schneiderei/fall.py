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


def flaechenkontakt(p, f, radius, auflage, frist, *, bewegt=False):
    """Statischer Kontakt an Kanten und im Inneren, auch am Hemdumschlag.

    Virtuelle Proben im Abstand von höchstens einem Sechstel der längsten
    Kante. Die drei Ecken teilen sich die Reaktion nach ihren Anteilen.
    Nur die Umgebung der Auflage muss dafür weiter unterteilt werden.
    """
    import numpy as np
    if bewegt:
        # Bewegte Auflage mit Vorzeichen. Neben den Eckkontakten je
        # Schritt die drei Kantenmitten und das Innere abtasten.
        # Die Rückstellwege gehen anteilig an die Stiche zurück.
        m = np.array([[.5,.5,0],[.5,0,.5],[0,.5,.5],[1/3]*3])
        probe = np.einsum('ij,kjl->kil',m,p[f]).reshape(-1,3)
        ort,norm = auflage(probe)
        fehlt = np.maximum(0.,radius-skalar(probe-ort,norm))
        hub = (fehlt[:,None]*norm).reshape(-1,4,3)
        je = np.einsum('ij,kil->kjl',m,hub).reshape(-1,3)
        anzahl = np.bincount(f.ravel(),minlength=len(p))*4/3
        return np.stack([np.bincount(f.ravel(),w,minlength=len(p)) for w in je.T],axis=1)/anzahl.clip(1)[:,None]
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


def laenge(a):
    import numpy as np
    return np.sqrt(skalar(a, a)).clip(1e-12)


def flaechen(p, f):
    """Gemittelte Auflagenormalen der bewegten Haut oder des Hemds."""
    import numpy as np
    a,b,c = p[f].transpose(1,0,2)
    n = np.cross(b-a,c-a)
    v = np.stack([np.bincount(f.ravel(),np.repeat(s,3),minlength=len(p)) for s in n.T],axis=1)
    return v/laenge(v)[:,None]


def haltungswechsel(ordner):
    """D1844: 64 Schritte von Idle zur gelösten Stützhaltung.
    Wie in hemd.py Federlängen in Schnittmetern, hier Spielachsen (+Y oben).
    """
    import json
    from types import SimpleNamespace
    import numpy as np
    from scipy.spatial import cKDTree
    from scipy import sparse
    from scipy.sparse.linalg import factorized
    from schnitt import GEWICHT, DICKE
    daten = json.loads((ordner/'schnitt.json').read_text())
    n, schritte = daten['wirt'], daten['schritte']
    folge = np.fromfile(ordner/'wechsel.bin','<f4').reshape(schritte+1,-1,3).astype(float)
    haut = folge[:,n:]
    hautf = np.array(daten['koerper']).reshape(-1,3)
    stoff = folge[:,:n]
    ergebnis = stoff[-1].copy()
    flach = np.array(daten['flach'])
    I = np.array(daten['stoff'])
    bahnen = {name:I[ab:ab+l].reshape(-1,3) for name,(ab,l) in daten['bahnen'].items()}
    def teile(anfang):
        return np.concatenate([f for name,f in bahnen.items() if name.startswith(anfang)])

    def lage(weste, hemdlage=None):
        # Besätze sind aufgelegt. Sie folgen danach dem Stoff an der Naht
        # und zählen wie beim bisherigen Hemd nicht als eigene Masse.
        art = 'weste-' if weste else 'hemd-'
        grund = ('weste-vorderteil','weste-ruecken','weste-seite') if weste else (
            'hemd-vorderteil','hemd-ruecken','hemd-aermel','hemd-manschette','hemd-passe')
        f = teile(grund)
        ids = np.unique(f)
        # Beim Export sind die gleichen Nahtstiche für beide UV-Inseln
        # getrennt. Die getrennte Bindung der Bahnen lässt die Nahtorte
        # bis 1,2 mm auseinanderlaufen. Innerhalb einer Bahn nur Rundung.
        bahn = np.zeros(n,int)
        for nr,(name,g) in enumerate(bahnen.items()):
            if name.startswith(grund): bahn[g] = nr
        paar = cKDTree(stoff[0,ids]).query_pairs(.0012,output_type='ndarray')
        u,z = ids[paar].T
        paar = paar[(bahn[u]!=bahn[z])|(laenge(stoff[0,u]-stoff[0,z])<.00015)]
        wurzel = np.arange(len(ids))
        # Knopf am Steg und oberster Leistenknopf offen. Die Mitte
        # erst ab dem dritten Knopf verschmelzen (Höhen aus dem Besatz).
        links = set(teile(art+'vorderteil-m').ravel())
        rechts = set(teile(art+'vorderteil-p').ravel())
        if not weste:
            knopf = np.sort(stoff[0,np.unique(teile('hemd-besatz-knoepfe')),1])[::-1]
            knopf = np.split(knopf,np.flatnonzero(abs(np.diff(knopf))>.02)+1)
            schluss = min(knopf[2].mean(),1.242)
        for a,b in paar:
            if (weste or stoff[0,ids[a],1]>schluss) and (
                    ids[a] in links and ids[b] in rechts or ids[b] in links and ids[a] in rechts):
                continue
            while wurzel[a]!=a: a=wurzel[a]
            while wurzel[b]!=b: b=wurzel[b]
            wurzel[a]=b
        while np.any(wurzel[wurzel]!=wurzel): wurzel=wurzel[wurzel]
        index,um = np.unique(wurzel,return_inverse=True)
        v = np.full(n,-1,dtype=int)
        v[ids] = um
        ref = stoff[:,ids[index]]
        p = ref[0].copy()
        e = flach[f]
        fl = abs(np.linalg.det(e[:,1:]-e[:,:1]))
        f = f[(fl>1e-10)&(np.diff(np.sort(v[f]),axis=1)>0).all(axis=1)]
        leiste = np.array(sorted(links|rechts))
        leiste = leiste[abs(flach[leiste,0])<.025]
        doppelt = () if weste else np.union1d(teile('hemd-manschette'),leiste)
        schnitt = SimpleNamespace(flach=flach,doppelt=doppelt,naehte=[])
        # Loden/Futter aus weste.py, Leinen aus schnitt.py.
        with np.errstate(invalid='ignore'):
            mass,kanten,biegung,_ = federn(schnitt,v,f,.490 if weste else GEWICHT,.085 if weste else 0.,{})
        a,b,ruh,k = kanten
        print(art,len(p),'Punkte',round(mass.sum(),4),'kg',len(f),'Flächen',flush=True)
        for name,g in bahnen.items():
            if not name.startswith(grund): continue
            u,w = np.concatenate([g[:,[0,1]],g[:,[1,2]],g[:,[2,0]]]).T
            d = laenge(flach[u]-flach[w])
            print(name,'Schnitt mm',np.round(np.percentile(d*1000,[0,50,100]),2),
                  'Stand/Schnitt',np.round(np.percentile(laenge(stoff[0,u]-stoff[0,w])/d,[1,50,99]),3),flush=True)
        # Implizite Euler-Schritte mit lokalen Federprojektionen. Die dünn
        # besetzte Biegematrix aus federn bleibt über den Wechsel konstant.
        dt = 1/30
        ix = np.arange(len(a))
        D = sparse.csr_matrix((np.r_[np.ones(len(a)),-np.ones(len(a))],
                              (np.r_[ix,ix],np.r_[a,b])),shape=(len(a),len(p)))
        ze,sp,werte = biegung
        B = sparse.csc_matrix((werte,(ze,sp)),shape=(len(p),len(p)))
        # Genähte Auflager. Der Bund klemmt das Leinen, die Manschetten
        # bleiben am Handgelenk. Steg und Blatt tragen die feste Einlage
        # aus halskragen.mjs. Federsteifen als Anteile der Zugsteife.
        einlage = np.zeros(len(p))
        if not weste:
            einlage[p[:,1]<.90] = ZUG/4
            einlage[v[teile('hemd-manschette')]] = ZUG/4
            # Die offenen Vorderkanten vom zweiten zum dritten Knopf.
            # Die Zielform gibt die halbe Öffnung in haltung-wirt.jpg
            # (y 395 bis 540, etwa 55 mm am Hals) vor.
            for seite,vor in [(1,links),(-1,rechts)]:
                ri = np.array(sorted(vor))
                h = ((flach[ri,1]-.738)/.159).clip(0,1)
                breite = abs(flach[ri,0])
                t = h*(1-breite/.09).clip(0,1)
                vorzug = np.array([.84*seite,0,-.54*seite])
                ref[:,v[ri]] += np.linspace(0,1,schritte+1)[:,None,None]*(
                    t[:,None]*.060*vorzug + (h*np.exp(-breite/.012))[:,None]*[.005,0,-.008])
                einlage[v[ri]] = np.maximum(einlage[v[ri]],2*ZUG*t*t)
            # Die untere Auflage zieht die Manschette mit dem Arm auf
            # das Brett. Die Länge des Ärmels bleibt im Schnitt erhalten.
            bund = np.unique(v[teile('hemd-manschette-m')])
            ziel = ref[-1,bund]
            senken = max(0.,ziel[:,1].min()-.941)
            ref[:,bund,1] -= np.linspace(0,senken,schritte+1)[:,None]
            # Der Bund schließt um das Handgelenk. Quer zur Achse
            # dem vorhandenen Handquerschnitt folgen.
            achse = np.array([-.184,.006,-.160])
            achse /= np.linalg.norm(achse)
            radial = ziel-ziel.mean(0)
            radial -= (radial@achse)[:,None]*achse
            ref[:,bund] -= np.linspace(0,.15,schritte+1)[:,None,None]*radial
        else:
            einlage[p[:,1]>1.35] = ZUG/18
        # Numerische Kopplung an die Kontaktprojektion. Im freien Raum
        # fallen die gleichen Terme auf beiden Seiten der Gleichung weg.
        kopplung = ZUG
        traegheit = mass/dt**2
        zug = D.T @ sparse.diags(k)
        # Längenbeschränkung per ADMM. Beidseits der Naht muss der
        # kürzere Zuschnitt halten. 2,5 Prozentpunkte Reserve für
        # Iterationsfehler und Quantisierung der Versätze.
        u,z = np.concatenate([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]]).T
        def paarcode(i,j):
            return np.minimum(i,j)*len(p)+np.maximum(i,j)
        code,um = np.unique(paarcode(v[u],v[z]),return_inverse=True)
        kurz = np.full(len(code),np.inf)
        np.minimum.at(kurz,um,laenge(flach[u]-flach[z]))
        grenze = 1.075*kurz[np.searchsorted(code,paarcode(a,b))]
        zwang = D.T*ZUG
        dual = np.zeros((len(a),3))
        loese = factorized(((zug+zwang)@D+B+sparse.diags(traegheit+einlage+kopplung)).tocsc())
        def auflage(q,netz):
            norm = flaechen(q,netz)
            baum = cKDTree(q)
            def kontakt(x):
                # Lokale Tangentialebene aus dem nächsten Flächenfächer.
                d,j = baum.query(x,k=4)
                w = 1/(d*d+RESERVE**2)
                w /= w.sum(axis=1)[:,None]
                mitte = np.einsum('ij,ijk->ik',w,q[j])
                n = np.einsum('ij,ijk->ik',w,norm[j])
                n /= laenge(n)[:,None]
                return mitte,n,d[:,0]
            return kontakt
        weg = np.zeros_like(p)
        stoffweg = []
        # Quer zur Platte steht die Stirn. Wo der Unterarm über die
        # hintere Kante kommt, ist die Oberseite die nächste Auflage.
        def platte(x):
            oben = .94+RESERVE-x[:,1]
            hinten = -.31+RESERVE-x[:,2]
            innen = (oben>0)&(hinten>0)&(x[:,1]>.94-.032)
            x[innen&(oben<hinten),1]=.94+RESERVE
            x[innen&(oben>=hinten),2]=-.31+RESERVE
        # Bis zum Stillstand, mit Abbruch nach maximal 30 s bei
        # fortdauerndem Gleiten. Nur die Bewegung für die Weste aufheben.
        radius = .0025 if weste else .0015
        def kontakt(x):
            ort,norm,_ = koerper(x)
            if weste:
                h,nh,nah = leinen(x)
                innen = (nah<.045)&(skalar(nh,norm)>-.25)
                hoch = skalar(h-ort,norm)
                ort[innen] += hoch[innen,None].clip(0,.04)*norm[innen]
            return ort,norm

        for schritt in range(schritte+901):
            j = min(schritt,schritte)
            if schritt<=schritte:
                koerper = auflage(haut[j],hautf)
                if weste:
                    unter,flaeche = hemdlage
                    leinen = auflage(unter[j],flaeche)
            mit = ref[j]-ref[j-1] if schritt and schritt<=schritte else np.zeros_like(p)
            # Impuls im Raum, Reibung relativ zum bewegten Träger.
            frei = p+(1-DÄMPFUNG*dt)*weg
            frei[:,1] -= hemd.SCHWERKRAFT*dt**2
            start = p+mit
            x = start.copy()
            rhs = traegheit[:,None]*frei+einlage[:,None]*ref[j]
            if schritt<=schritte+12:
                ort,norm = kontakt(start)
                hub = flaechenkontakt(start,v[f],radius,kontakt,None,bewegt=True)
                # Auch nach dem Anhalten bleiben diese Kontaktflächen
                # wirksam, nur die Eindringtiefe ändert sich weiter.
                druck = start+hub
                richtung = hub/laenge(hub)[:,None]
            for r in range(12):
                luft = skalar(start-ort,norm)-radius
                auf = start+gleiten(x-start,norm,luft)
                auf += np.maximum(0.,skalar(druck-auf,richtung))[:,None]*richtung
                platte(auf)
                kante = D@x
                freiheit = kante+dual
                kurz = freiheit*np.minimum(1.,grenze/laenge(freiheit))[:,None]
                x = loese(rhs+kopplung*auf+zug@(kante*(ruh/laenge(kante))[:,None])+zwang@(kurz-dual))
                dual += D@x-kurz
            weg = x-p
            p = x
            schnell = laenge(weg).max()
            if schritt<=schritte: stoffweg.append(p.copy())
            if not np.isfinite(schnell) or schnell>.2:
                raise ValueError(f'{art}Schritt {schritt}: Sprung {schnell} m')
            if schritt%32==0 or schritt>schritte and schnell/dt<.002:
                dehnung = laenge(D@p)/ruh-1
                print(art,schritt,'v mm/s',round(1000*schnell/dt,3),'Zug Median/P95/Max %',
                      np.round(100*np.percentile(dehnung,[50,95,100]),2),'Kante',a[dehnung.argmax()],b[dehnung.argmax()],flush=True)
            if schritt>schritte and schnell/dt<.002: break
        else:
            print(art,'nicht zur Ruhe gekommen',schnell/dt,'m/s',flush=True)
        streckung = laenge(p[v[u]]-p[v[z]])/laenge(flach[u]-flach[z])-1
        schlimm = int(streckung.argmax())
        print(art,'alle Schnittseiten Median/P95/Max %',
              np.round(100*np.percentile(streckung,[50,95,100]),3),
              'Ecken',u[schlimm],z[schlimm], 'Ort m',np.round(p[v[u[schlimm]]],4),
              'v mm/s',round(1000*schnell/dt,3),flush=True)
        ort,norm,_ = koerper(p)
        abstand = skalar(p-ort,norm)
        print(art,'Hautabstand min mm',round(abstand.min()*1000,2),'innen',sum(abstand<0),flush=True)
        ergebnis[ids] = p[v[ids]]
        # Besatz mit den nächstliegenden Stichen bewegen. Der vorhandene
        # Abstand der Leisten, Knöpfe und Kanten zur Trägerbahn bleibt.
        extra = np.setdiff1d(teile(art),ids)
        d,i = cKDTree(ref[0]).query(stoff[0,extra],k=5)
        w = 1/(d*d+RESERVE**2)
        w /= w.sum(axis=1)[:,None]
        ergebnis[extra] += np.einsum('ij,ijk->ik',w,(p-ref[-1])[i])
        if not weste:
            # Die feste Einlage aus halskragen.mjs bleibt als Ganzes
            # am Hals. Ausrichtung aus den Stichen am Nacken und den
            # beiden Schlüsselbeinen, kein Scheren durch die Kopfbindung.
            steg = np.unique(teile('hemd-steg'))
            kragen = np.union1d(teile('hemd-kragen'),steg)
            hinten = steg[stoff[0,steg,1]>1.38]
            alt,neu = stoff[0,hinten],stoff[-1,hinten]
            U,_,V = np.linalg.svd((alt-alt.mean(0)).T@(neu-neu.mean(0)))
            U[:,-1] *= np.linalg.det(U@V)
            lokal = stoff[0,kragen]-alt.mean(0)
            offen = ((-.015-stoff[0,kragen,2])/.065).clip(0,1)
            lokal[:,0] += .040*offen*np.sign(flach[kragen,0]-.32)
            # Das Blatt rollt nach vorn über die Kante des Lodens,
            # 70 mm vom Bruch zur Spitze laut D1844. Die hintere
            # Rundung behält den Sitz am Nacken.
            saummass = (abs(lokal[:,0])/.12).clip(0,1)
            lokal[:,2] -= .030*offen
            lokal[:,1] -= .022*offen*saummass
            ergebnis[kragen] = lokal@(U@V)+neu.mean(0)
            # Übergang vom gefallenen Hemd zum Steg über die Ansatznaht.
            naht = np.setdiff1d(steg,teile('hemd-kragen'))
            d,i = cKDTree(ref[0]).query(stoff[0,naht])
            ergebnis[naht] = p[i]
        stoffweg[schritte]=p
        return stoffweg,v[f]
    lage(True,lage(False))
    ergebnis.astype('<f4').tofile(ordner/'fall.bin')


def feinmaschen(p, f, n):
    """Auf der getragenen Bahn teilen. Auch an UV-Trennungen nur ein Höhenwert."""
    import numpy as np
    # Überlange Kanten beidseitig halbieren, gleiche Mittelpunkte verschweißen.
    for _ in range(7):
        a,b,c = f.T
        e = np.stack((a,b,c,a),axis=1)
        lang = np.linalg.norm(p[e[:,:3]]-p[e[:,1:]],axis=2)
        teil = lang.max(1) > .0064
        if not teil.any():
            break
        r = lang[teil].argmax(1)
        i,j,k = f[teil][np.arange(len(r))[:,None],(r[:,None]+np.arange(3))%3].T
        m = np.arange(len(i))+len(p)
        p = np.vstack((p,(p[i]+p[j])*.5))
        n = np.vstack((n,(n[i]+n[j])*.5))
        f = np.vstack((f[~teil],np.stack((i,m,k),1),np.stack((m,j,k),1)))
    _, w, um = np.unique(np.round(p,5),axis=0,return_index=True,return_inverse=True)
    f = um.ravel()[f]
    return p[w],f,n[w]/np.maximum(1e-8,np.linalg.norm(n[w],axis=1)[:,None])


# D1845. Reihenfolge und Drehsinn aus heldbild.mjs, LICHT=dreh.
BLICK = [('stand','vorn-deckend'),('ruecken','hinten-deckend'),
         ('seite','rechts-1'),('seiteb','links-1')]
STUECKE = ['Rumpf','Ärmel','Hose','Tuch','Kapuze','Hemd']


def kamera(p, blick):
    import numpy as np
    # Reihen der Drehung in die Lampenkoordinaten, Y bleibt oben.
    c,s = [(1,0),(-1,0),(0,1),(0,-1)][blick]
    R = np.array([[c,0,s],[0,1,0],[-s,0,c]],float)
    x,y,z = (p@R.T).T
    y = y-.9
    d = np.hypot(5,.1)
    t = d+(5*z-.1*y)/d
    m = 2200*d/(1.95*t)
    return np.column_stack((640-x*m,1100-(5*y+.1*z)*m/d,t)),R


def flaechenbild(p, f, teil, blick):
    """Etiketten für den Vergleich und die verdeckenden Aufsätze.
    Von hinten nach vorn, an der Kante bleibt ein Sicherheitsrand."""
    import numpy as np
    import cv2
    q,_ = kamera(p,blick)
    ort = np.rint(q[:,:2]).astype('int32')[f]
    art = teil[f[:,0]]
    bild = np.zeros((2200,1280),np.uint8)
    for k in np.argsort(q[f,2].mean(1))[::-1]:
        cv2.fillConvexPoly(bild,ort[k],int(art[k]))
    return bild


def deckung(spiel, vorlage, teile):
    """Nur Kontur und angenähte Details dürfen die Registrierung lenken.
    Vorwärts/Rückwärts-Prüfung gegen Verwechslungen, anschließend
    örtliche Interpolation. Alle Strecken in der 2200er Kamera."""
    import cv2
    import numpy as np
    from scipy.spatial import cKDTree
    def grau(a):
        return cv2.GaussianBlur(cv2.cvtColor(a,cv2.COLOR_BGR2GRAY),(7,7),1.6)
    a,b = grau(spiel),grau(vorlage)
    kontur = lambda g: cv2.morphologyEx((g<113).astype('uint8'),cv2.MORPH_GRADIENT,np.ones((3,3),np.uint8))
    def weit(m,r):
        return cv2.dilate(m.astype('uint8'),np.ones((r,r),np.uint8))
    halt = weit((teile==7)|(teile==8),11)|weit(kontur(a),5)
    halt[:295] = 0
    halt[1980:] = 0
    e = cv2.goodFeaturesToTrack(a,2000,.001,8,mask=halt)
    def folge(a,b,e):
        return cv2.calcOpticalFlowPyrLK(a,b,e,None,winSize=(31,31),maxLevel=2)
    ziel,g,_ = folge(a,b,e)
    rueck,k,_ = folge(b,a,ziel)
    dx = (ziel-e)[:,0]
    ok = (g*k).ravel().astype(bool)&(np.linalg.norm((rueck-e)[:,0],axis=1)<1.5)&(np.linalg.norm(dx,axis=1)<18)
    ort,dx = e[ok,0],dx[ok]
    nachbar = cKDTree(ort)
    # Ausreißer im Vergleich mit benachbarten Haltepunkten abfangen.
    v = np.median(dx[nachbar.query(ort,k=7)[1]],1)
    dx = np.where((np.linalg.norm(v-dx,axis=1)>5)[:,None],v,dx)
    y,x = np.mgrid[0:2200:5,0:1280:5]
    d,i = nachbar.query(np.column_stack((x.ravel()+2,y.ravel()+2)),k=8)
    w = np.exp(-(d/70)**2)/(d+4)
    weg = (w[:,:,None]*dx[i]).sum(1)/w.sum(1).clip(.003)[:,None]
    weg = cv2.resize(weg.astype('f').reshape(*x.shape,2),(1280,2200),interpolation=cv2.INTER_CUBIC)
    y,x = np.indices(a.shape,dtype='f')
    neu = cv2.remap(vorlage,x+weg[:,:,0],y+weg[:,:,1],cv2.INTER_LINEAR)
    # Äußerste Schnittpunkte statt heller Inneninseln und Bildrand.
    def umriss(g):
        m = g[:,200:1080]<113
        return [200+m.argmax(1),1079-m[:,::-1].argmax(1)]
    from scipy.ndimage import median_filter, gaussian_filter1d
    for u,v in zip(umriss(a),umriss(grau(neu))):
        versatz = gaussian_filter1d(median_filter((v-u).clip(-12,12),9).astype(float),3)
        weg[:,:,0] += versatz[:,None]*np.exp(-((x-u[:,None])/32)**2)
    neu = cv2.remap(vorlage,x+weg[:,:,0],y+weg[:,:,1],cv2.INTER_LINEAR)
    fehler = np.abs(np.array(umriss(a))-umriss(grau(neu)))[:,350:1960]
    rest = np.linalg.norm((ziel-e)[ok,0]-weg[ort[:,1].astype(int),ort[:,0].astype(int)],axis=1)
    print('Halt',len(ort),'Rest p50/p90 px',np.round(np.percentile(rest,[50,90]),2),
          'Kontur Mittel/p90 px',round(fehler.mean(),2),round(np.percentile(fehler,90),2),flush=True)
    return neu


def relativ(bild, maske):
    """Lineares Y. Normierte Faltung füllt die Löcher ohne Fremdfarbe.
    6 und 60 mm volle Filterbreite bei halbem Maximum."""
    import numpy as np
    import cv2
    grau = ((bild.astype('f')/255+.055)/1.055)**2.4
    y = grau@np.array([.0722,.7152,.2126],'f')
    def mittel(mm):
        sigma = mm*2.2/1.95/2.355
        # Der breite Kern wird auf einem vierfach kleineren Raster gefaltet.
        a = np.stack((y*maske,maske),2)
        if mm>10:
            a = cv2.resize(a,None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA)
            sigma /= 4
        a = cv2.GaussianBlur(a,(0,0),sigma)
        if mm>10:
            a = cv2.resize(a,(y.shape[1],y.shape[0]))
        return a[:,:,0]/a[:,:,1].clip(1.e-6)
    return mittel(6)/mittel(60).clip(.0001)-1


def bilder(ordner, p, f, teil):
    import numpy as np
    import cv2
    import os
    from pathlib import Path
    basis = Path('.cache/bilder/D1845')
    quelle = Path(os.environ['UEBERMALUNG'])
    for j,(sicht,datei) in enumerate(BLICK):
        spiel = cv2.imread(str(basis/('licht9-r8' if j<2 else 'seiten8')/('mass-w-neu-'+sicht+'.png')))
        ziel = cv2.resize(cv2.imread(str(quelle/('gaengerin-'+datei+'.png'))),(1280,2200),interpolation=cv2.INTER_CUBIC)
        art = flaechenbild(p,f,teil,j)
        print(sicht,end=' ')
        ziel = deckung(spiel,ziel,art)
        cv2.imwrite(str(ordner/(sicht+'-bezug.png')),ziel)
        # Warme, punktförmige Krusten und Nahtlicht aus der Messung nehmen.
        l = cv2.cvtColor(ziel,cv2.COLOR_BGR2GRAY)
        lehm = ((l.astype('f')-cv2.GaussianBlur(l,(0,0),5)>14)&(art==3)&(np.arange(2200)[:,None]>1400))
        lehm = cv2.dilate(lehm.astype('uint8'),np.ones((5,5),np.uint8))
        maske = np.zeros_like(art)
        wert = np.zeros_like(l,dtype='f')
        for k in range(1,7):
            gut = (cv2.erode((art==k).astype('uint8'),np.ones((11,11),np.uint8))>0)&(lehm==0)&(l<112)
            if not gut.any(): continue
            y,x = np.where(gut)
            a = np.s_[y.min():y.max()+1,x.min():x.max()+1]
            maske[gut] = k
            wert[a] += relativ(ziel[a],gut[a])*gut[a]
        np.savez(ordner/(sicht+'.npz'),art=maske,wert=wert)
        yield maske,wert


def schnitt(ordner):
    import json
    import numpy as np
    s = json.loads((ordner/'stand.json').read_bytes())
    p = np.array(s['pos']).reshape(-1,3)
    p[:,0] += s.get('achse',.01163436)
    n = np.array(s['nor']).reshape(-1,3)
    uv = np.array(s['uv']).reshape(-1,2)*.15
    namen = np.array(s['teile'])[s['id']]
    f = np.array(s['idx']).reshape(-1,3)
    art = np.full(len(p),8,np.uint8)
    for k,name in enumerate(['Feldjacke','Feldjacke','Hose','Schultertuch','Kapuzensack','Hemdschoss'],1):
        art[namen==name] = k
    art[(namen=='Feldjacke')&(uv[:,0]<.7)] = 1
    art[(namen=='Feldjacke')&(abs(uv[:,0]-2)<.1)] = 7
    art[np.isin(namen,['Hosennaht','Stiche','Naehte','Belege','Knoepfe','Knopfloecher','Kapuzennaht','Riemen','Schnallen'])] = 7
    bahn = art.copy()
    # Eingenähte Passe, Rückenmitte und Überwendlinge aus dem Schnitt.
    u,v = uv.T
    art[(art==1)&((abs(v-1.368)<.005)|(abs(abs(u)-.534)<.005))] = 7
    art[(art==2)&(abs(u-np.round(u)-.168)<.004)] = 7
    return p,n,f,art,bahn


def gradient(p,n,f):
    """Tangentiale Ableitungen am gemeinsamen Knoten per lokalem Ebenenfit.
    Höhen und Abstände in mm, Neigung als dimensionsloser Gradient."""
    import numpy as np
    from scipy.sparse import csr_matrix
    m = len(p)
    a,b,c = f.T
    i,j = np.stack((a,b,c,b,c,a)).reshape(2,-1)
    A = csr_matrix((np.ones(len(i)),(i,j)),shape=(m,m))
    i,j = A.nonzero()
    d = 1000*(p[j]-p[i])
    d -= skalar(d,n[i])[:,None]*n[i]
    w = 1/(1+skalar(d,d))
    def summe(x):
        return np.bincount(i,x,minlength=m)
    M = np.stack([summe(d[:,a]*d[:,b]*w) for a in range(3) for b in range(3)],1).reshape(-1,3,3)
    # Kleine Diagonale für entartete Dreiecke am Umschlag.
    q = np.einsum('ijk,ik->ij',np.linalg.inv(M+.025*np.eye(3))[i],d)*w[:,None]
    def operator(g):
        from scipy.sparse import diags
        return csr_matrix((g,(i,j)),shape=(m,m))-diags(summe(g))
    return [operator(g) for g in q.T],operator(1/summe(np.ones(len(i)))[i])


def hoehen(p,n,f,art,ansichten):
    """Gauss-Newton über alle sichtbaren Richtungen zugleich.
    Die Lampen drehen mit der Kamera. Der konstante Raumwinkel der
    diffusen Reflexion kürzt sich beim Quotienten heraus."""
    import numpy as np
    from scipy.sparse import diags
    from scipy.sparse.linalg import cg
    G,L = gradient(p,n,f)
    # heldbild, Halbkugel 1,55, Boden #8c8a88, Lampenziel (0,.92,0).
    boden = (((np.array([140,138,136])/255+.055)/1.055)**2.4)@[.2126,.7152,.0722]
    lampe = np.array([[.9,3.3,-3.4],[1.9,2.9,-2.9],[-.2,3.6,-3.2],[-2.6,2,-2.6]])-[0,.92,0]
    lampe /= np.linalg.norm(lampe,axis=1)[:,None]
    kraft = np.array([.62,.62,.50,.40])
    def licht(q,strahl):
        cos = q@strahl.T
        B = ((cos>0)*kraft)@strahl
        B[:,1] += .775*(1-boden)
        return .775*(1+boden)+skalar(q,B),B
    # Schon im Zuschnitt angelegte Wülste und Täler gehören zum
    # Signal. Bezug ist die glatte Fläche im selben 60-mm-Fenster.
    glatt = tiefpass(L,n,60/(2.355*4))
    glatt /= np.linalg.norm(glatt,axis=1).clip(1.e-6)[:,None]
    daten = []
    gesamt = np.zeros(len(p))
    for j,(maske,wert) in enumerate(ansichten):
        bild,R = kamera(p,j)
        x,y = np.rint(bild[:,:2]).astype(int).T
        x,y = x.clip(0,1279),y.clip(0,2199)
        v = (R.T@[0,1,-5])-p
        cos = skalar(n,v)/np.linalg.norm(v,axis=1)
        # Etikett allein unterscheidet nicht die verdeckte Rückseite des
        # anderen Beins. Dazu den vordersten Punkt im lokalen Pixelumfeld.
        import cv2
        tiefe = np.full(maske.shape,10.,'f')
        np.minimum.at(tiefe,(y,x),bild[:,2])
        tiefe = cv2.erode(tiefe,np.ones((9,9),np.uint8))
        w = (maske[y,x]==art)*np.clip((cos-.12)/.88,0,1)**2*(bild[:,2]<tiefe[y,x]+.018)
        strahl = lampe@R
        grund,_ = licht(glatt,strahl)
        daten.append((strahl,grund,w,wert[y,x].clip(-.65,.8)))
        gesamt += w
    # Regularisierung für die 6-mm-Untergrenze. Ungesehene Knoten
    # werden in die ruhige Fläche überführt. Die Biegung koppelt beide
    # Seiten einer Naht auch dann, wenn ihr Farb-UV dort springt.
    h = np.zeros(len(p))
    ruhe = np.exp(-gesamt*30)
    glatte = .009*(L.T@L)+diags(.00012+.046*ruhe)
    def loese(A,b):
        x,status = cg(A,b,rtol=2.e-5,maxiter=180,M=diags(1/A.diagonal().clip(1.e-10)))
        if status<0: raise ArithmeticError('Höhensystem singulär')
        return x
    for r in range(4):
        g = np.column_stack([a@h for a in G])
        q = n-g
        norm = np.linalg.norm(q,axis=1)
        q /= norm[:,None]
        A = glatte.copy()
        b = -glatte@h
        # Bei der Inversion auch den ausschließlich höhenabhängigen
        # Faserabrieb und die Eigenverschattung des Grates mitführen.
        grat = (h-tiefpass(L,h,4))/2.6
        kamm = np.where(grat>0,.12,.15)
        faktor = 1+kamm*np.tanh(grat)
        aenderung = kamm*(1-np.tanh(grat)**2)/2.6
        for strahl,grund,w,ziel in daten:
            hell,B = licht(q,strahl)
            B -= skalar(B,q)[:,None]*q
            B /= -(norm*grund)[:,None]
            J = sum(diags(B[:,k])@G[k] for k in range(3))
            J = diags(faktor)@J+diags(aenderung*hell/grund)
            A += J.T@diags(w)@J
            b += J.T@(w*(ziel-(faktor*hell/grund-1)))
        h += .8*loese(A,b)
        h = h.clip(-7,7)
    # Gedämpfter Tiefpass auf der Bahn, 100 mm volle Breite.
    mass = 100/(2.355*4)
    h -= tiefpass(L,h,mass)
    h *= 1-ruhe
    h = h.clip(-7,7)
    grenze = np.tan(np.deg2rad(40))
    for _ in range(55):
        g = np.column_stack([a@h for a in G])
        l = np.linalg.norm(g,axis=1)
        if l.max()<=grenze: break
        # Projektion auf die zulässige Tangentialneigung.
        fehler = g*(1-grenze/l.clip(grenze))[:,None]
        h -= .52*sum(a.T@fehler[:,i] for i,a in enumerate(G))/sum(np.asarray(a.power(2).sum(axis=0)).ravel() for a in G).clip(.01)
        h = h.clip(-7,7)
    g = np.column_stack([a@h for a in G])
    h *= min(1.,grenze/max(1.e-6,np.max(np.linalg.norm(g,axis=1))))
    print(STUECKE[art-1],len(p),'sichtbar',round((gesamt>0).mean()*100),'%, Hub mm',
          np.round([h.min(),h.max()],2),'über 5 mm',int((abs(h)>5).sum()),flush=True)
    assert abs(h).max()<=7 and np.linalg.norm(np.column_stack([a@h for a in G]),axis=1).max()<=grenze+1.e-6
    return h,G,L


def tiefpass(L,h,mass):
    for _ in range(round(2*mass**2)):
        h = h+.8*(L@h)
    return h


def messung(ordner):
    import numpy as np
    import cv2
    from scipy.spatial import cKDTree
    cv2.setNumThreads(1)
    p,n,f,teil,bahn = schnitt(ordner)
    ansichten = list(bilder(ordner,p,f,teil))
    hub = np.zeros(len(p))
    profil = np.zeros(len(p))
    for k in range(1,7):
        w,um = np.unique(f[(bahn[f]==k).all(1)],return_inverse=True)
        q,r,u = feinmaschen(p[w],um.reshape(-1,3),n[w])
        h,G,L = hoehen(q,u,r,k,ansichten)
        # Über 5 mm trägt auch das Netz den Grat. Dessen Anteil aus
        # der gebackenen Neigung herausnehmen, sonst wirkt er doppelt.
        index = cKDTree(q).query(p[w])[1]
        gross = tiefpass(L,h*np.clip((abs(h)-5)/1.5,0,1),2)[index]
        hub[w] = gross*.001
        d,i = cKDTree(p[w]).query(q,4)
        anteil = 1/(.01+1.e6*d*d)
        rest = h-skalar(anteil,gross[i])/anteil.sum(1)
        g = np.column_stack([a@rest for a in G])
        grat = (h-tiefpass(L,h,4))/2.6
        ton = np.tanh(grat)
        np.savez(ordner/('bahn%d.npz'%k),p=q,f=r,n=u,h=h,g=g,ton=ton)
        # Auslauf an den Seiten. Die weiter entfernte Bahn desselben
        # Stücks (Innenbein, Arm-Innenseite) darf kein Fremdrelief tragen.
        for j in (2,3):
            xy,R = kamera(p[w],j)
            x,y = np.rint(xy[:,:2]).astype(int).T
            cos = -(u[index]@R[2])
            frei = (ansichten[j][0][y.clip(0,2199),x.clip(0,1279)]==k)
            v = np.clip((cos-.42)/.5,0,1)*frei
            profil[w] += (1 if j==2 else -1)*v*v*(3-2*v)
    hub.astype('<f4').tofile(ordner/'hub.bin')
    profil.astype('<f4').tofile(ordner/'profil.bin')


def backe_hoehe(ordner):
    """Vier Projektionen einer einzigen Lösung. In der Karte stehen
    zwei Komponenten der Normalenabweichung und der signierte Grat.
    Alle Kanäle sind ausschließlich Funktionen der gelösten Höhe."""
    import numpy as np
    from scipy.ndimage import gaussian_filter
    karte = np.zeros((1024**2,3))
    lagen = [dict(np.load(ordner/('bahn%d.npz'%k))) for k in range(1,7)]
    for j,(links,rechts) in enumerate([(0,336),(688,1024),(336,512),(512,688)]):
        tiefe = np.full(1024**2,-np.inf)
        for daten in lagen:
            p,f,g = (daten[k] for k in ('p','f','g'))
            _,R = kamera(p,j)
            vorne = -p@R[2]
            achse = .01163436 if j<2 else .058
            x = (links+rechts)/2-(p@R[0]-(-1)**j*achse)*(500 if j<2 else 470)
            xy = np.column_stack((x,(1.618-p[:,1])*680))-.5
            wert = np.column_stack((g@R[0],g[:,1],daten['ton']))
            for anf in range(0,len(f),4096):
                q = f[anf:anf+4096]
                a,b,c = xy[q].transpose(1,0,2)
                u,v = (b-a).T
                w,z = (c-a).T
                det = u*z-w*v
                e = np.ceil(np.minimum(np.minimum(a,b),c))
                for dy in range(7):
                    y = e[:,1]+dy
                    for dx in range(7):
                        x = e[:,0]+dx
                        r = (x-a[:,0])*z-(y-a[:,1])*w
                        t = (y-a[:,1])*u-(x-a[:,0])*v
                        innen = (r*det>=0)&(t*det>=0)&((r+t)*det<=det**2)&(abs(det)>1.e-6)
                        innen &= (x>=links)&(x<rechts)&(y>=0)&(y<1024)
                        if not innen.any():
                            continue
                        R,T = r[innen]/det[innen],t[innen]/det[innen]
                        gewicht = np.stack((1-R-T,R,T),axis=1)
                        dreieck = q[innen]
                        d = skalar(gewicht,vorne[dreieck])
                        o = (x[innen]+1024*y[innen]).astype(int)
                        np.maximum.at(tiefe,o,d)
                        neu = d==tiefe[o]
                        karte[o[neu]] = np.einsum('ij,ijk->ik',gewicht,wert[dreieck])[neu]

    bild = gaussian_filter(karte.reshape(1024,1024,3),(.95,.72,0))
    np.clip(128+128*bild,0,255).round().astype('uint8').tofile(ordner/'relief.rgb')


def knitterbrueche(ordner):
    """16-nah. Nur Mittellinien und Breiten auf den Schnitt zurückführen.
    Kein Tonwert und kein Bildausschnitt verlässt die Messung."""
    import cv2
    import numpy as np
    import json
    cv2.setNumThreads(1)
    stand=json.loads((ordner/'stand.json').read_bytes())
    uv=np.asarray(stand['uv']).reshape(-1,2)*150
    namen=np.array(stand['teile'])[stand['id']]
    p,n,f,art,bahn=schnitt(ordner)
    auflage=np.char.startswith(namen,'Klappe') | np.char.startswith(namen,'Tasche')
    gilt=((bahn==1)|(bahn==2)|(bahn==4)|auflage) & (abs(uv[:,0]-2000)>100)
    linien=[]
    for j,(sicht,_) in enumerate(BLICK):
        q,R=kamera(p,j)
        # Die aufgenähten Stücke verdecken die Bahn dahinter.
        # Streifende Winkel liefern keine verlässliche Breite.
        nummer=np.full((2200,1280),-1,np.int32)
        ort=np.rint(q[:,:2]).astype('int32')[f]
        for k in np.argsort(q[f,2].mean(1))[::-1]:
            cv2.fillConvexPoly(nummer,ort[k],int(k))
        frei=gilt[f[:,0]] & ((-n[f[:,0]]@R[2])>.53)
        maske=cv2.erode(((nummer>=0)&frei[nummer]).astype('uint8'),np.ones((7,7),np.uint8))
        bild=cv2.imread(str(ordner/(sicht+'-bezug.png')),0).astype('f')
        grat=cv2.GaussianBlur(bild,(0,0),.55)-cv2.GaussianBlur(bild,(0,0),2.3)
        # Ein Bogen besteht aus kurzen, gerichteten Graten.
        # Auf beiden Seiten bis zum ersten fehlenden Kamm verfolgen.
        richtung=np.arange(16)*np.pi/16
        schritt=np.column_stack([np.cos(richtung),np.sin(richtung)])
        ausschnitt=grat[400:1100,240:1040]
        spur=[]
        for r in schritt:
            kern=np.zeros((13,13),'f')
            for x,y in np.rint(6+np.arange(-5,6)[:,None]*r).astype(int):
                kern[y,x]+=1/11
            spur.append(cv2.filter2D(ausschnitt,-1,kern))
        spur=np.array(spur)
        staerke=spur.max(0)*maske[400:1100,240:1040]
        # In den stark beanspruchten Feldern auch die schwächeren
        # gemessenen Brüche mitnehmen. Kein Auffüllen freier Flächen.
        punkt=f[nummer[400:1100,240:1040],0]
        u,v=uv[punkt].transpose(2,0,1)
        griff=auflage[punkt] | ((bahn[punkt]==1)&(v<970)) | ((bahn[punkt]==2)&(abs(v-385)<90))
        # 20-nah, Brust und Rücken. Die Mitte zeigt ebenso
        # gerichtete Brüche. Für die freien Bahnen dieselbe untere
        # Kontrastgrenze wie bisher für die Griffe verwenden.
        start=np.argwhere((staerke>np.where(griff,2.,2.6))&
                          (staerke==cv2.dilate(staerke,np.ones((5,5),np.uint8))))
        belegt=np.zeros_like(staerke,'uint8')
        for y0,x0 in sorted(start,key=lambda a:-staerke[tuple(a)]):
            if belegt[y0,x0]: continue
            def folge(vor):
                x,y=x0,y0
                weg=[]
                k=int(spur[:,y,x].argmax())
                for _ in range(4):
                    r=schritt[k%16]*vor*(-1 if k//16%2 else 1)
                    xy=np.rint([x,y]+4*r+np.arange(-2,3)[:,None]*r[::-1]*[1,-1]).astype(int)
                    if xy.min()<0 or xy[:,0].max()>=800 or xy[:,1].max()>=700: break
                    u,v=xy.T
                    signal=spur[np.arange(k-2,k+3)[:,None]%16,v,u]
                    i,h=np.unravel_index(signal.argmax(),signal.shape)
                    x,y=xy[h]
                    if signal[i,h]<(1.70 if griff[y,x] else 2.) or not staerke[y,x] or belegt[y,x]: break
                    weg.append((x,y))
                    k+=int(i)-2
                return weg
            pfad=np.array(folge(-1)[::-1]+[(x0,y0)]+folge(1))
            if len(pfad)<4: continue
            z=pfad+[240,400]
            x,y=z.T
            dreieck=f[nummer[y,x]]
            xy=q[dreieck,:2]
            basis=xy[:,1:]-xy[:,:1]
            if np.min(abs(np.linalg.det(basis)))<.03: continue
            g=np.einsum('ij,ijk->ik',z-xy[:,0],np.linalg.inv(basis))
            punkte=np.einsum('ij,ijk->ik',np.c_[1-g.sum(1),g],uv[dreieck])
            d=np.linalg.norm(np.diff(punkte,axis=0),axis=1)
            if not 10<=d.sum()<=40 or d.max()>2.5*d.mean(): continue
            achse=np.gradient(z,axis=0)
            quer=achse[:,::-1]*[1,-1]/np.maximum(.1,np.linalg.norm(achse,axis=1)[:,None])
            xx,yy=np.rint(z+np.arange(-2,3)[:,None,None]*quer).astype(int).transpose(2,0,1)
            profil=grat[yy,xx].mean(1)
            # Den Kern des Grats über die halbe Höhe integrieren.
            breite=min(.95,np.maximum(0,2*profil/profil.max()-1).sum()*1.95/2.2) if profil.max()>0 else 0
            if breite<=0: continue
            cv2.polylines(belegt,[pfad.astype('int32')],False,1,4)
            linien.append([float(breite),punkte.round(2).tolist()])
    print('Gemessene Knitterbrüche 10–40 mm',len(linien))
    (ordner/'brueche.json').write_text(json.dumps(linien))


def vergleich(ordner,tafel):
    """Pearson auf den gleichen sichtbaren Stoffstellen aller vier
    Ansichten. Beide Modelle im selben diffusen Rechenlicht."""
    import cv2
    import numpy as np
    cv2.setNumThreads(1)
    reihen = [[] for _ in STUECKE]
    for sicht,_ in BLICK:
        maske = np.load(ordner/(sicht+'.npz'))
        bilder = [cv2.imread(str(tafel/(name+'-'+sicht+'.png'))) for name in ('alt','neu')]
        for k,r in enumerate(reihen,1):
            gut = maske['art']==k
            if not gut.any(): continue
            y,x = np.where(gut)
            a = np.s_[y.min():y.max()+1,x.min():x.max()+1]
            r.append(np.array([maske['wert'][gut]]+[relativ(b[a],gut[a])[gut[a]] for b in bilder]))
    zeilen = ['Stück;Pixel;Runde 8;Neu']
    for name,r in zip(STUECKE,reihen):
        daten = np.concatenate(r,axis=1)
        alt,neu = np.corrcoef(daten)[0,1:]
        zeilen.append(f'{name};{daten.shape[1]};{alt:.3f};{neu:.3f}')
    bericht = '\n'.join(zeilen)
    print(bericht)
    (tafel/'korrelation.csv').write_text(bericht+'\n')


def stoffprobe(ordner, tafel):
    """13-nah. Gleiche erodierte Bahnmasken wie bei der Höhenlösung,
    keine fremden Säume in der Hochpassmessung. Glanz ist hier der
    Anteil heller Bildpunkte, kein gemessener Spiegelkoeffizient."""
    import numpy as np
    import cv2
    cv2.setNumThreads(1)
    zeilen = ['Stück;Pixel;hell Ziel %;hell neu %;Fein Ziel;Fein neu;Fein neu/Ziel']
    for name,sicht,k in [('Brust','stand',1),('Ärmel','seite',2),('Rücken','ruecken',1),
                         ('Tuch','stand',4),('Hemd','stand',6)]:
        gut = np.load(ordner/(sicht+'.npz'))['art']==k
        # Bis zur Höhe der Taschen und unterhalb des Tuchansatzes.
        if name=='Brust': gut[845:]=False
        if name=='Ärmel': gut[:570]=False
        y,x = np.where(gut)
        a = np.s_[y.min()-9:y.max()+10,x.min()-9:x.max()+10]
        m = gut[a]
        def miss(pfad):
            bild = cv2.imread(str(pfad))[a].astype('f')
            hell = bild @ np.array([.0722,.7152,.2126],'f')
            feld = hell[m]
            # Halbwertsbreite 4 mm bei 1950 mm auf 2200 Bildpunkte.
            fein = hell-cv2.GaussianBlur(hell,(0,0),4*2200/(1950*2.355))
            return 100*(feld>1.5*feld.mean()).mean(),fein[m].std()
        h,f = miss(ordner/(sicht+'-bezug.png'))
        g,z = miss(tafel/('neu-'+sicht+'.png'))
        zeilen.append(f'{name};{m.sum()};{h:.3f};{g:.3f};{f:.3f};{z:.3f};{z/f:.3f}')
    bericht = '\n'.join(zeilen)
    print(bericht)
    (tafel/'stoffprobe.csv').write_text(bericht+'\n')


def kantenprobe(ordner, tafel):
    """14-nah. Gleiche Linien vor und nach dem Bau. Beiderseits
    je 3 Pixel am Garn, Vergleichsstreifen 13 Pixel im Stoff, am schmalen vorderen Saum 9 Pixel."""
    import numpy as np
    import cv2
    cv2.setNumThreads(1)
    kanten = [
        ('Passe',0,703,535,759,529,0,13),
        ('Leiste',0,606,639,605,688,-13,0),
        ('Klappe',0,443,847,493,847,0,13),
        ('Beutel',0,486,913,483,975,-13,0),
        ('Saum vorn',0,411,1050,493,1050,0,-9),
        ('Aufschlag',0,325,994,376,1002,0,-13),
        ('Mitte oben',1,645,684,648,753,13,0),
        ('Mitte unten',1,648,851,648,954,13,0),
        ('Saum hinten',1,518,1046,601,1048,0,-13),
        ('Kapuze',1,640,412,640,475,-13,0),
        ('Tuchrand',1,482,511,544,514,0,-13),
        ('Ärmel',2,532,582,529,659,13,0)]
    stellen = [('Stiefel',0,448,2015,496,2069),('Tuch',1,493,476,544,505),
               ('Hemd',0,470,1070,554,1115),('Knopf',0,661,561,673,573),('Knopf',0,677,781,687,791),
               ('Knopf',0,687,895,697,905),('Stiefel',0,490,1960,545,2022),
               ('Tuch',0,402,467,450,504),('Hemd',0,719,1071,790,1123)]
    messung = {}
    for i,sicht in enumerate(('stand','ruecken','seite')):
        for aufnahme,pfad in enumerate([ordner/(sicht+'-bezug.png'),tafel/'licht14'/('mass-w-neu-'+sicht+'.png'),
                     tafel/('vor-abrieb-'+sicht+'.png'),tafel/('neu-'+sicht+'.png')]):
            bild = cv2.imread(str(pfad))[:,:,::-1]
            for name,j,x,y,u,v,a,b in kanten:
                if i!=j: continue
                def hell(dx,dy):
                    z = np.arange(-3,4)[:,None]
                    t = np.linspace(0,1,int(np.hypot(u-x,v-y)))
                    xx = np.rint(x+(u-x)*t+dx+z*bool(a)).astype(int)
                    yy = np.rint(y+(v-y)*t+dy+z*bool(b)).astype(int)
                    return bild[yy,xx].mean((0,1)) @ [.2126,.7152,.0722]
                messung.setdefault(name,[]).append(hell(0,0)/hell(a,b))
            for name,j,x,y,u,v in stellen:
                if i==j:
                    messung.setdefault(name,[[] for _ in range(4)])[aufnahme].append(bild[y:v,x:u].mean((0,1)))
    # Übertrage nur die relative Änderung der zwei Rechnungen
    # auf den Messwert der letzten Spielaufnahme. Keine Bildkopie.
    aus=['Feld;Ziel;Spiel vorher;Rechner vorher;Rechner neu;Spiel geschätzt;'
         'Abweichung Rechner (Differenz bzw. RGB-Faktor);Abweichung Schätzung (Differenz bzw. RGB-Faktor)']
    for name,(ziel,alt,vor,neu) in messung.items():
        if isinstance(ziel,list):
            ziel,alt,vor,neu=[np.mean(m,axis=0) for m in (ziel,alt,vor,neu)]
        spiel=alt*neu/vor
        fmt=lambda wert: '/'.join(f'{v:.3f}' for v in np.atleast_1d(wert))
        def abweichung(wert):
            return wert-ziel if np.isscalar(ziel) else wert/ziel
        werte=[ziel,alt,vor,neu,spiel,abweichung(neu),abweichung(spiel)]
        aus.append(name+';'+';'.join(map(fmt,werte)))
    print('\n'.join(aus))
    (tafel/'kantenprobe.csv').write_text('\n'.join(aus)+'\n')

if __name__=='__main__':
    from pathlib import Path
    import sys
    ordner = Path(sys.argv[1])
    if len(sys.argv)==3 and sys.argv[2]=='--haltung':
        haltungswechsel(ordner)
        sys.exit(0)
    if len(sys.argv)==3 and sys.argv[2]=='--brueche':
        knitterbrueche(ordner)
        sys.exit(0)
    if len(sys.argv)==4 and sys.argv[2]=='--kantenprobe':
        kantenprobe(ordner,Path(sys.argv[3]))
        sys.exit(0)
    if len(sys.argv)==4 and sys.argv[2]=='--stoffprobe':
        stoffprobe(ordner,Path(sys.argv[3]))
    elif len(sys.argv)==4 and sys.argv[2]=='--vergleich':
        vergleich(ordner,Path(sys.argv[3]))
    else:
        messung(ordner)
        backe_hoehe(ordner)
