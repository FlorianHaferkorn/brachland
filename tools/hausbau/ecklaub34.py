"""Werkstatt 1018. Blattzüge aus der linken Ecke von vorlage.png."""
import math

from netz import Netz


def freistellen(v):
    """Den oberen Satz vollständig ablösen, auch die versetzten Fächer."""
    v['ecklaub34'] = True
    g,a = v['gruppen'],v['aussenlaub']
    triebe,besatz = [],[]
    for i,(trieb,folge) in enumerate(zip(v['triebeM'],g['triebeM'],strict=True)):
        if i and trieb[0][1] >= 2.42:
            continue
        if i:
            trieb = [p for p in trieb if p[1] <= 2.42]
        triebe.append(trieb)
        besatz.append(''.join(k if z<=2.42 else '-' for k,(_,z) in zip(folge,trieb[1:])))
    v['triebeM'],g['triebeM'] = triebe,besatz
    for feld in ('faecherM','kreuzungenM'):
        g[feld] = [p for p in g[feld] if p[0]>4 or p[1]<=2.42]
    a.update(polsterM=[],wechselM=[],zweigeM=[p for p in a['zweigeM'] if p[3]<=2.41])


# Abgelesene Blattzüge (y links, x links, x rechts, y rechts) und
# Putzfenster in Bildpixeln. Letzte Spalte vor den Lücken: Ausladung
# am Ende in cm aus den Außenästen des bisherigen Zuschnitts.
QUERTRIEB = (423,430,631,414,21,582,590)
ZUEGE = (
    (245,429,668,246,14), (252,428,661,251,19), (258,430,657,257,17),
    (265,428,647,262,21,602,610), (270,429,636,268,16,570,578),
    (276,431,600,273,20), (282,429,586,280,14,546,554),
    (289,428,565,284,19), (294,430,550,290,17,521,530),
    (299,428,544,298,22), (306,429,536,302,16),
    (312,428,526,310,21), (318,431,520,315,14),
    (324,429,518,322,19), (330,430,513,329,17),
    (337,428,516,333,20), (342,430,509,341,14),
    (348,429,513,346,21), (354,428,507,354,16),
    (361,431,514,358,19,475,483), (366,429,510,364,14),
    (373,432,496,368,20), (379,429,490,375,17,460,470),
    (386,431,493,383,21), (391,428,487,390,16),
    (396,429,499,397,19), (403,430,505,402,14,488,497),
    (410,429,517,406,20), (416,428,540,412,16),
    QUERTRIEB, (429,428,594,417,17),
    (435,429,560,425,19), (441,430,537,434,14),
    (447,429,523,441,21), (453,428,504,450,16),
    (460,430,496,456,19), (466,429,490,463,14),
    (472,428,478,471,20), (478,430,474,477,17),
    (484,429,480,483,21,456,464), (491,428,489,488,16),
    (497,431,502,495,19), (504,429,527,501,14,487,495),
    (510,428,522,509,20), (516,431,508,515,17),
    (522,429,485,520,21),
)


def schnitt(blaetter,x):
    """Senkrechter Schnitt durch die projizierten gefalteten Dreiecke."""
    kanten = []
    for blatt in blaetter:
        for _,ring,_ in blatt:
            punkte = []
            for p,q in zip(ring,ring[1:]+ring[:1]):
                if min(p[0],q[0]) <= x <= max(p[0],q[0]) and p[0]!=q[0]:
                    t = (x-p[0])/(q[0]-p[0])
                    punkte.append(tuple(a+t*(b-a) for a,b in zip(p,q)))
            if punkte:
                kanten.append((min(punkte,key=lambda p:p[2]),max(punkte,key=lambda p:p[2])))
    teile = []
    for unten,oben in sorted(kanten,key=lambda k:k[0][2]):
        if not teile or unten[2]>teile[-1][1][2]+1e-8:
            teile.append([unten,oben])
        elif oben[2]>teile[-1][1][2]:
            teile[-1][1] = oben
    return max(teile,key=lambda paar:paar[1][2]-paar[0][2])


def gruppe(n,nah,ansatz,blatt):
    """Spitzen und Einzüge an überlappenden Blättern, Randblätter separat."""
    a = n.b['efeu']['aussenlaub']
    l,b = a['laengeM'],a['breiteM']
    if not n.stufe or len(ansatz)<4:
        for p,w in ansatz:
            blatt(n,p,l,w,b)
        return
    for p,w in (ansatz[0],ansatz[-1]):
        blatt(n,p,l,w,b)
    innen = []
    for p,w in ansatz[1:-1]:
        nah.flaechen.clear()
        blatt(nah,p,l,w,b)
        innen.append(nah.flaechen.copy())
    # Nur die Innenblätter vereinigen. Jede zweite Probe liegt in
    # der Kerbe zwischen zwei Blattspitzen. Keine Brücke über Putz.
    vorher = None
    schritte = math.ceil((len(innen)-1)/4)
    for j in range(schritte+1):
        i = round(j*(len(innen)-1)/schritte)
        p,w = ansatz[i+1]
        x = p[0]+l*.92*math.sin(w)
        if j==0 or j==schritte:
            # Bis in die seitlichen Lappen neben den echten Außenblättern.
            x = p[0]+(-1 if j==0 else 1)*b*.27/.86
        elif j%2:
            x = (p[0]+ansatz[i+2][0][0])/2
        unten,oben = schnitt(innen[max(0,i-1):i+2],x)
        if vorher:
            u,o = vorher
            n.flaeche('efeu',[u,unten,oben,o])
        vorher = unten,oben


def baue(n,blatt):
    v = n.b['efeu']
    a = v['aussenlaub']
    r = v['trieb']
    nah = Netz(n.b,0,'','')
    stamm = v['triebeM'][0]
    holz,laub = set(),set()

    def stab(p,q):
        k = tuple(sorted((p,q)))
        if k in holz or p==q:
            raise ValueError('Doppeltes Eckholz')
        holz.add(k)
        n.stab('rinde',p,q,r*.17,3)

    def ort(x,y,d):
        # Die oberste Achse sitzt wie das bisherige Gerüst unter der
        # Schalung. Unterhalb der OG-Bank neu am EG-Sturz einpassen.
        f = n.b['fenster']
        bank = n.b['geschoss']+f['bruestung']
        sturz = f['bruestung']+f['hoehe']
        z = (bank+(400-y)*(6.48-bank)/155 if y<=400 else
             bank-(y-400)*(bank-sturz)/140)
        return (x-425)*n.b['laenge']/422,-d/100,z

    def mische(p,q,t):
        return tuple(a+t*(b-a) for a,b in zip(p,q))

    putz = n.b['putz']
    haft = putz['welle']+putz['oberputz']+putz['unterputz']
    reichweite = 2*max(math.dist(p,q) for p,q in zip(stamm,stamm[1:]))

    def einmal(p):
        if p in laub:
            raise ValueError('Doppelter Blattansatz')
        laub.add(p)
        return p

    for zug in ZUEGE:
        y,x,u,h,d,*luecken = zug
        p,q = ort(x,y,12),ort(u,h,d)
        # Vom Stamm zum tragenden Ast, auch hinter offenen Putzstellen.
        z = p[2]
        for (x0,z0),(x1,z1) in zip(stamm,stamm[1:]):
            if z0<=z<=z1:
                fuss = (x0+(x1-x0)*(z-z0)/(z1-z0),-r,z)
                break
        else:
            raise ValueError('Ecklaub ohne Stamm')
        t = min(1,max(0,(fuss[0]-p[0])/(q[0]-p[0])))
        stab(fuss,mische(p,q,t))
        stab(p,q)
        # Lange Ausläufer zusätzlich durch den Putz heften. Abstand
        # nach doppelter maximaler Abschnittslänge des Stamms.
        schritt = reichweite/math.dist(p,q)
        for j in range(1,1+int((1-t)/schritt)):
            punkt = mische(p,q,t+j*schritt)
            stab(punkt,(punkt[0],haft,punkt[2]))
        for links,rechts in zip([x]+luecken[1::2],luecken[::2]+[u]):
            anfang,ende = (links-x)/(u-x),(rechts-x)/(u-x)
            zahl = math.ceil((ende-anfang)*math.dist(p,q)/(2*.27/.86*a['breiteM']))
            ansatz = []
            for j in range(zahl+1):
                punkt = mische(p,q,anfang+(ende-anfang)*j/zahl)
                winkel = .08 if (j//3)%2 else -.08
                if j==zahl and rechts==u:
                    winkel = 1.04
                ansatz.append((einmal(punkt),winkel))
            gruppe(n,nah,ansatz,blatt)
        if zug is QUERTRIEB:
            gabel = mische(p,q,(548-x)/(u-x))

    # Aufsteigende Gabel links neben dem Oberfenster.
    for q in (ort(563,398,17),ort(579,369,14)):
        stab(gabel,q)
        for j in range(1,13):
            blatt(n,einmal(mische(gabel,q,j/12)),a['laengeM'],(-.87,.08,1.04)[j%3],a['breiteM'])
        gabel = q
