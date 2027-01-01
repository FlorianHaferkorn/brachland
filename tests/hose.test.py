"""D1686–D1688. Hosenbahnen, Kontaktkörper und Stoffkräfte ohne Blender prüfen."""
from collections import Counter, defaultdict
from importlib.util import find_spec
import json
from math import dist, sqrt
from pathlib import Path
import struct
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools/schneiderei'))
import fall
import hemd
import hose
import hosenbesatz
from schnitt import laenge, zwischen

DATEI = hemd.QUELLE/'koerper.glb'


def stand():
    """Unkomprimierter Export von koerper.mjs mit vollem Stand und Bogen null."""
    glb = DATEI.read_bytes()
    n, = struct.unpack_from('<I',glb,12)
    daten = json.loads(glb[20:20+n])
    netz, = daten['meshes']
    teil, = netz['primitives']
    def feld(i,format):
        zugriff = daten['accessors'][i]
        block = daten['bufferViews'][zugriff['bufferView']]
        start = 28+n+block['byteOffset']+zugriff.get('byteOffset',0)
        return struct.iter_unpack(format,glb[start:start+block['byteLength']])
    grund = feld(teil['attributes']['POSITION'],'<fff')
    ziel = teil['targets'][netz['extras']['targetNames'].index('Stand')]
    punkte = [(x+u,-z-w,y+v) for (x,y,z),(u,v,w) in zip(grund,feld(ziel['POSITION'],'<fff'))]
    return punkte,list(feld(teil['indices'],'<HHH'))


def konturen(p,f,z):
    """Waagerechter Schnitt je geschlossener Kontur, Hände bleiben getrennt."""
    ort,wege = {},defaultdict(list)
    for dreieck in f:
        paar = []
        for i,j in zip(dreieck,dreieck[1:]+dreieck[:1]):
            if (p[i][2]>z)!=(p[j][2]>z):
                k = tuple(sorted((i,j)))
                ort[k] = zwischen(p[i][:2],p[j][:2],(z-p[i][2])/(p[j][2]-p[i][2]))
                paar.append(k)
        if paar:
            a,b = paar
            wege[a].append(b)
            wege[b].append(a)

    def halb(punkte):
        h = []
        for x,y in punkte:
            while len(h)>1:
                (a,b),(c,d) = h[-2:]
                if (c-a)*(y-b)>(d-b)*(x-a):
                    break
                h.pop()
            h.append((x,y))
        return h[:-1]

    while wege:
        ring = []
        k = next(iter(wege))
        while k is not None:
            ring.append(ort[k])
            k = next((i for i in wege.pop(k) if i in wege),None)
        yield halb(sorted(ring))+halb(sorted(ring,reverse=True))


def umfang(p,f,z):
    for band in konturen(p,f,z):
        yield laenge(band+band[:1])


def innenpruefung(p,f):
    """Strahl nach +Y durch eine geschlossene Dreieckshülle."""
    gitter = defaultdict(list)
    for dreieck in f:
        q = [p[i] for i in dreieck]
        def spanne(achse):
            werte = [int(a[achse]*100) for a in q]
            return range(min(werte),max(werte)+1)
        for i in spanne(0):
            for j in spanne(2):
                gitter[i,j].append(q)

    def innen(punkt):
        x,y,z = punkt
        treffer = set()
        for (a,b,c),(d,e,h),(l,m,n) in gitter[int(x*100),int(z*100)]:
            det = (d-a)*(n-c)-(l-a)*(h-c)
            if not det:
                continue
            u = ((x-a)*(n-c)-(l-a)*(z-c))/det
            v = ((d-a)*(z-c)-(x-a)*(h-c))/det
            ort = b+u*(e-b)+v*(m-b)
            if u>=0 and v>=0 and u+v<=1 and ort>y:
                # An gemeinsamen Kanten denselben Treffer nur einmal zählen.
                treffer.add(round(ort,10))
        return len(treffer)%2
    return innen

# Körperumfänge des Försters in m, seine Maßtafel enthält sie schon mit Zugabe (D1767).
HUEFTE, SCHENKEL = .88709, .50086


class Hose(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = hose.zuschnitt()
        cls.v = cls.s.verbund()

    def test_innen_aussen_schritt_und_bund(self):
        s,v = self.s,self.v
        self.assertCountEqual([n.name for n in s.naehte],[
            'Innennaht+','Innennaht-','Außennaht+','Außennaht-',
            'Schritt vorn','Schritt hinten','Bund','Bundverschluss'])
        self.assertEqual(hose.offene_naehte(s,v),[])
        for n in s.naehte:
            with self.subTest(naht=n.name):
                self.assertAlmostEqual(s.mass(n.links),s.mass(n.rechts),places=9)
                self.assertEqual(len(n.links),len(n.rechts))
                for i,j in zip(n.links,n.rechts):
                    self.assertLess(dist(s.lage[i],s.lage[j]),1e-8)
                    self.assertEqual(v[i],v[j])
                for a,b,c,d in zip(n.links,n.links[1:],n.rechts,n.rechts[1:]):
                    self.assertAlmostEqual(s.abstand(a,b),s.abstand(c,d),places=9)

    def test_nur_drei_oeffnungen(self):
        s,v = self.s,self.v
        self.assertLessEqual(len(v),120000)
        kanten = Counter((v[i],v[j]) for f in s.flaechen for i,j in zip(f,f[1:]+f[:1]))
        self.assertEqual(max(kanten.values()),1)
        self.assertFalse(any(i==j for i,j in kanten))
        rand = {tuple(sorted((i,j))) for i,j in kanten if (j,i) not in kanten}
        soll = set()
        for name in ('Bund0','Saum+','Saum-'):
            ring = [v[i] for i in s.wege[name]]
            self.assertEqual(ring[0],ring[-1])
            self.assertEqual(len(set(ring)),len(ring)-1)
            soll.update(tuple(sorted(paar)) for paar in zip(ring,ring[1:]))
        self.assertEqual(rand,soll)
        # Euler-Charakteristik des zusammenhängenden Hosennetzes mit drei Rändern.
        self.assertEqual(len(set(v))-(len(kanten)+len(rand))//2+len(s.flaechen),-1)

    def test_zugaben_und_umschlag(self):
        s = self.s
        huefte = sum(s.mass(spur) for name,spur in s.wege.items() if name.startswith('Hüfte'))
        self.assertAlmostEqual(huefte-HUEFTE,.090)
        for z in ('+','-'):
            bein = sum(s.mass(s.wege['Schenkel'+t+z]) for t in ('Vorderteil','Hinterteil'))
            self.assertAlmostEqual(bein-SCHENKEL,.080)
            saum = s.wege['Saum'+z]
            self.assertTrue(s.doppelt.issuperset(saum))
            self.assertAlmostEqual(s.flach[saum[0]][1]-(hose.TAILLE-hose.SCHAFT),.035)
            self.assertAlmostEqual(s.flach[saum[0]][1]-s.flach[s.wege['UmschlagVorderteil'+z][0]][1],.026)

    def test_schrittbogen_und_beinverlauf(self):
        s = self.s
        # Setzungen für die zweite Anprobe. Die längeren Bögen dürfen
        # die äußere Naht nicht unterhalb der Hüfte nach außen drücken.
        for n in s.naehte:
            if n.name.startswith('Schritt'):
                self.assertGreater(s.mass(n.links),.263)
            if n.name.startswith('Außennaht'):
                x = [abs(s.flach[i][0]) for i in n.links if s.flach[i][1]>=.099]
                self.assertTrue(all(b<=a+1e-8 for a,b in zip(x,x[1:])))
        # Grenze nur für die geometrische Aufstellung vor dem Loslassen.
        zug = max(dist(s.lage[i],s.lage[j])/s.abstand(i,j)
                  for f in s.flaechen for i,j in zip(f,f[1:]+f[:1]))
        self.assertLess(zug,1.45)
        for z in ('+','-'):
            knie = sum(s.mass(s.wege['Knie'+t+z]) for t in ('Vorderteil','Hinterteil'))
            self.assertAlmostEqual(knie,.484)
            for t in ('Vorderteil','Hinterteil'):
                bogen,sehne = hose.wadenbogen(s,t+z,s.flach)
                self.assertGreaterEqual(bogen,sehne)
                self.assertAlmostEqual(bogen,.393,delta=.0001)

    def test_einschlag(self):
        s,v = self.s,self.v
        for z in ('+','-'):
            oben,unten = (hose.saumring(s,z,k) for k in ('Umschlag','Einschlag'))
            self.assertEqual(len(oben),len(unten))
            for ring in (oben,unten):
                self.assertEqual(v[ring[0]],v[ring[-1]])
                self.assertEqual(len(set(v[i] for i in ring)),len(ring)-1)
                self.assertTrue(s.doppelt.issuperset(ring))
                self.assertAlmostEqual(s.mass(ring),s.mass(s.wege['Saum'+z]))
            for i,j in zip(oben,unten):
                self.assertAlmostEqual(s.abstand(i,j),hose.EINSCHLAG)

    def test_schritt_beim_anziehen_offen_ausgelegt(self):
        # Die Nachbardreiecke jeder Naht müssen anfangs weniger als 90°
        # gegeneinander geknickt sein. In Runde 2 waren es am Kreuz fast 180°.
        s,v = self.s,self.v
        normalen = {}
        for f in s.flaechen:
            a,b,c = (s.lage[i] for i in f)
            u,w = (tuple(x-y for x,y in zip(p,a)) for p in (b,c))
            n = tuple(u[i-2]*w[i-1]-u[i-1]*w[i-2] for i in range(3))
            for i,j in zip(f,f[1:]+f[:1]):
                normalen[v[i],v[j]] = n
        for naht in s.naehte:
            for a,b in zip(naht.links,naht.links[1:]):
                i,j = v[a],v[b]
                self.assertGreater(sum(x*y for x,y in zip(normalen[i,j],normalen[j,i])),0.,naht.name)

    def test_schuh_und_auflage(self):
        for seite,z in ((-1,'-'),(1,'+')):
            p,f = hose.schuh(seite)
            kanten = Counter((i,j) for tri in f for i,j in zip(tri,tri[1:]+tri[:1]))
            self.assertTrue(all(kanten[i,j]==kanten[j,i]==1 for i,j in kanten))
            self.assertEqual(max(q[2] for q in p),.160)
            self.assertAlmostEqual(max(umfang(p,f,.135)),.30,delta=.003)
            # Der obere Rand muss alle Saummarken tragen können.
            innen = innenpruefung(p,f)
            for i in self.s.wege['Saum'+z][:-1]:
                x,y,h = self.s.lage[i]
                self.assertAlmostEqual(h,.162)
                self.assertTrue(innen((x,y,.1599)))

    @unittest.skipUnless(DATEI.is_file(),'lokaler Standexport fehlt')
    def test_koerper_und_fuesse(self):
        p,f = stand()
        self.assertAlmostEqual(max(umfang(p,f,.944)),HUEFTE,places=5)
        self.assertAlmostEqual(max(umfang(p,f,.760)),SCHENKEL,places=5)
        innen = innenpruefung(p,f)
        self.assertTrue(innen((.011,.010,1.04)))
        self.assertFalse(any(map(innen,self.s.lage)))
        for seite in (-1,1):
            fuss = [q for q in p if q[0]*seite>0 and q[2]<hose.SCHAFT]
            self.assertLess(min(z for _,_,z in fuss),.01)
            self.assertTrue(all(map(innenpruefung(*hose.schuh(seite)),fuss)))
            x,y = hose.KNOECHEL[seite]
            self.assertTrue(innen((x,y,.14)))
        # Hände nicht mitmessen. Nur die beiden größten Querschnitte
        # in der jeweiligen Höhe vergleichen, auch zwischen Netzreihen.
        def abstand(z):
            beine = sorted(konturen(p,f,z),key=lambda r:laenge(r+r[:1]),reverse=True)[:2]
            mitte = []
            for ring in beine:
                werte = [x for x,_ in ring]
                mitte.append((max(werte)+min(werte))/2)
            self.assertLess(mitte[0]*mitte[1],0.)
            return abs(mitte[1]-mitte[0])
        self.assertGreater(abstand(.16),abstand(.68))

    def test_auflagen(self):
        self.assertAlmostEqual(sum(hosenbesatz.zusatzlast(self.s).values()),hosenbesatz.gewicht())
        stiche = {}
        for teil in hosenbesatz.AUFLAGEN:
            lagen = 2 if teil.name.startswith(('Schlitzleiste','Eingriff')) else 1
            self.assertAlmostEqual(teil.gewicht,lagen*hose.WOLLE)
            self.assertAlmostEqual(teil.dicke,lagen*hose.DICKE)
            p,_,rand = hosenbesatz.bahn(hosenbesatz.traeger(self.s,teil),teil)
            self.assertAlmostEqual(sum(dist(p[i][0],p[j][0]) for i,j in rand),2*(teil.breite+teil.hoehe))
            if teil.name.startswith('Knieflicken'):
                stiche[teil.seite] = len(list(hosenbesatz.stichmarken(teil,p,rand)))
        self.assertEqual(stiche,{-1:60,1:24})

    @unittest.skipUnless(find_spec('numpy'),'NumPy für die Kraftprüfung fehlt')
    def test_biegefeder_am_quadrat(self):
        import numpy as np
        s = hose.Schnitt()
        s.flach = [(0.,0.),(.01,0.),(.01,.01),(0.,.01)]
        f = np.array([[0,1,2],[0,2,3]])
        # Bei 2 mm Hub einer freien Ecke entfernen sich die Diagonalmitten
        # um 1 mm. Die Biegeenergie ist die halbe Federkonstante mal Weg².
        hub = np.array([0.,.002,0.,0.])
        for optionen,soll in (({},80.),({'biegung':hose.BIEGUNG},12.)):
            _,_,(i,j,k),_ = fall.federn(s,np.arange(4),f,hose.WOLLE,0.,{},**optionen)
            energie = .5*(hub[i]*k*hub[j]).sum()
            self.assertAlmostEqual(energie,.5*soll*.001**2,places=12)

    @unittest.skipUnless(find_spec('numpy'),'NumPy für die Kraftprüfung fehlt')
    def test_druckfeder_an_schiefer_masche(self):
        import numpy as np
        s = hose.Schnitt()
        s.flach = [(0.,0.),(.010,0.),(.002,.006),(.005,-.004)]
        f = np.array([[0,1,2],[1,0,3]])
        m,k,b,dt = fall.federn(s,np.arange(4),f,hose.WOLLE,0.,{},knick=hose.KNICK)
        # Höhen 6 und 4 mm, Fußpunktversatz 3 mm. Bei 120° Knick
        # verkürzt sich das Abstandsquadrat um 2·6·4·0,5 mm².
        for y,z,soll in ((-.004,0.,0.),(0.,.004,0.),
                         (.002,sqrt(12)*.001,hose.KNICK*(sqrt(61)-sqrt(37))*.001)):
            p = np.array([[0.,0.,0.],[.010,0.,0.],[.002,.006,0.],[.005,y,z]])
            kraft = m[:,None]*(fall.beschleunigung(p,m,k,b)-fall.beschleunigung(p,m,k,b[:3]))
            self.assertAlmostEqual(np.linalg.norm(kraft[2]),soll)
            np.testing.assert_allclose(kraft.sum(0),0.,atol=1e-12)
            np.testing.assert_allclose(np.cross(p,kraft).sum(0),0.,atol=1e-12)
            if soll:
                self.assertGreater(kraft[2]@(p[2]-p[3]),0.)

    @unittest.skipUnless(find_spec('numpy'),'NumPy für die Kontaktprüfung fehlt')
    def test_bruch_zwischen_freien_saummarken(self):
        import numpy as np
        # Die ebene Auflage endet bei X=0. Beide Endkugeln sind frei,
        # der schräge Bruch dazwischen schneidet die Schaftkante.
        def auflage(p):
            return np.column_stack((np.minimum(0.,p[:,0]),p[:,1],np.full(len(p),hose.SCHAFT)))
        def luft(p):
            return np.linalg.norm(p-auflage(p),axis=1)-hose.DICKE
        p = np.array([[-.004,0.,.16125],[.002,0.,.161],[.002,.005,.162],[-.004,.005,.162]])
        kanten = [(0,1),(1,2),(2,3),(3,0)]
        self.assertGreater(luft(p).min(),0.)
        self.assertLess(luft(np.linspace(p[0],p[1],501)).min(),0.)
        q = hose.saumkontakt(p,kanten,np.full(4,.00005),auflage,float('inf'))
        for i,j in kanten:
            self.assertGreater(luft(np.linspace(q[i],q[j],501)).min(),0.)
        self.assertLess(luft(np.linspace(q[0],q[1],501)).min(),.00001)
        np.testing.assert_array_equal(q[2:],p[2:])

    @unittest.skipUnless(find_spec('numpy'),'NumPy für die Kraftprüfung fehlt')
    def test_saum_auf_ebener_schaftkante(self):
        import numpy as np
        # Einzelne freie Saummarke ohne Zug von oben. Nach dem Aufprall
        # muss der runde Bruch auf der Schaftkante ruhen.
        leer = np.array([],dtype=int)
        federn = (np.array([.00005]),(leer,leer,leer,leer),(leer,leer,leer),.00018)
        p = np.array([self.s.lage[self.s.wege['Saum+'][0]]])
        def ebene(q):
            return q*[1.,1.,0.]+[0.,0.,hose.SCHAFT]
        kontakt = np.array([hose.DICKE-fall.RESERVE])
        *_,(_,q,tempo) = fall.fall(p,kontakt,federn,ebene,float('inf'),1600)
        self.assertAlmostEqual(q[0,2]-hose.DICKE,.160)
        self.assertAlmostEqual(tempo,0.)

    @unittest.skipUnless(find_spec('numpy'),'NumPy für die Kraftprüfung fehlt')
    def test_guertel_haelt_den_bund(self):
        # D1767: Unter dem geschlossenen Gürtel behält der Bund seine Höhe, der Rest fällt. Ohne `halt` fällt auch der Bund.
        import numpy as np
        s,v = self.s,np.array(self.v)
        p = np.empty((max(self.v)+1,3))
        p[v] = s.lage
        federn = hose.system(s,v,np.array(s.flaechen))
        bund = np.unique(v[[i for k in range(6) for i in s.wege['Bund'+str(k)]]])
        lauf = lambda halt: list(fall.fall(p,np.full(len(p),.001),federn,lambda r:r*[1,1,0],float('inf'),400,halt))[-1][1]
        mit,ohne = lauf(bund),lauf(None)
        np.testing.assert_allclose(mit[bund,2],p[bund,2],atol=1e-12)
        self.assertLess(mit[:,2].min(),p[:,2].min())
        self.assertLess((ohne[bund,2]-p[bund,2]).mean(),-1e-5)

    @unittest.skipUnless(find_spec('numpy'),'NumPy für die Kraftprüfung fehlt')
    def test_last_und_freier_fall(self):
        import numpy as np
        s,v = self.s,np.array(self.v)
        p = np.empty((max(self.v)+1,3))
        p[v] = s.lage
        m,k,b,dt = hose.system(s,v,np.array(s.flaechen))
        self.assertGreater(dt,0)
        self.assertTrue((m>0).all())
        self.assertAlmostEqual(m.sum(),hose.masse(s))
        self.assertEqual(hose.WOLLE,.400)
        self.assertEqual(hose.DICKE,.0012)
        kraft = m[:,None]*fall.beschleunigung(p,m,k,b)
        np.testing.assert_allclose(kraft.sum(0),[0,0,-9.81*m.sum()],atol=1e-9)
        np.testing.assert_allclose(np.cross(p-np.average(p,axis=0,weights=m),kraft).sum(0),0,atol=1e-9)
        # Ohne Auflage nach der ersten Entspannung keine explodierenden Kanten.
        _,(_,q,_) = fall.fall(p,np.full(len(p),.001),(m,k,b,dt),lambda r:r*[1,1,0],float('inf'),400)
        i,j,l,_ = k
        self.assertLess((np.linalg.norm(q[i]-q[j],axis=1)/l).max(),1.4)
        self.assertLess(np.average(q[:,2]-p[:,2],weights=m),0.)


if __name__ == '__main__':
    unittest.main()
