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


if __name__ == '__main__':
    from pathlib import Path
    import sys
    haltungswechsel(Path(sys.argv[1]))
