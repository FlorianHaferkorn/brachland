"""D1682. Zuschnitt, Besatz, Federkräfte und Kontakt der offenen Weste ohne Blender prüfen."""
from collections import Counter
from importlib.util import find_spec
from unittest.mock import patch
import json
from math import dist
from pathlib import Path
import struct
import sys
import unittest

REPO = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(REPO/'tools/schneiderei'))
import hemd
import schnitt
import weste
import westenbesatz


class Weste(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = weste.zuschnitt()
        cls.v = cls.s.verbund()
        cls.kanten = Counter((cls.v[i],cls.v[j]) for f in cls.s.flaechen
                             for i,j in zip(f,f[1:]+f[:1]))

    def test_nahtlaengen_und_marken(self):
        s,v = self.s,self.v
        self.assertEqual(len(s.naehte),9)
        for n in s.naehte:
            with self.subTest(naht=n.name):
                self.assertAlmostEqual(s.mass(n.links),s.mass(n.rechts),places=9)
                self.assertEqual(len(n.links),len(n.rechts))
                for i,j in zip(n.links,n.rechts):
                    self.assertEqual(v[i],v[j])
                    self.assertLess(dist(s.lage[i],s.lage[j]),1e-8)
                for a,b,c,d in zip(n.links,n.links[1:],n.rechts,n.rechts[1:]):
                    self.assertAlmostEqual(s.abstand(a,b),s.abstand(c,d),places=9)
                    self.assertEqual(self.kanten[v[a],v[b]],1)
                    self.assertEqual(self.kanten[v[b],v[a]],1)

    def test_saumspitze_an_der_kante_oder_schraeg_abgeschnitten(self):
        # Förster: Spitze an der Vorderkante. Wirt (D1767): Kante schräg abgeschnitten, Spitze weiter außen.
        self.assertAlmostEqual(weste.saumspitze(.035,0.),.035)
        self.assertAlmostEqual(weste.saumspitze(.035,1.),0.)
        lauf = [weste.saumspitze([.046,.2,-.018],i/20) for i in range(21)]
        self.assertEqual(lauf.index(max(lauf)),4)
        self.assertAlmostEqual(lauf[0],-.018)
        self.assertAlmostEqual(lauf[4],.046)
        self.assertAlmostEqual(lauf[-1],0.)

    def test_nur_zwei_armloecher_und_offene_front(self):
        self.assertEqual(max(self.kanten.values()),1)
        self.assertFalse(any(i==j for i,j in self.kanten))
        rand = [(a,b) for a,b in self.kanten if (b,a) not in self.kanten]
        weg = dict(rand)
        self.assertEqual(len(weg),len(rand))
        self.assertEqual(set(weg),set(weg.values()))
        ringe = []
        while weg:
            i = next(iter(weg))
            ring = set()
            while i in weg:
                ring.add(i)
                i = weg.pop(i)
            ringe.append(ring)
        self.assertEqual(len(ringe),3)
        for z in ('+','-'):
            ringe.remove({self.v[i] for i in self.s.wege['Armloch'+z]})
        for name in ('Front+','Front-','Saum','Kragen'):
            self.assertTrue({self.v[i] for i in self.s.wege[name]} <= ringe[0])

    def test_armloch_umschliesst_aermel(self):
        # 420 mm Ärmelweite des Hemds am Oberarm. Prüfzylinder mit
        # 80 mm Radius als Setzung einschließlich Spiel für den Stoff.
        from math import pi
        s = self.s
        for z in ('+','-'):
            spur = s.wege['Armloch'+z]
            self.assertGreater(s.mass(spur),2*pi*.080)
            self.assertGreater(2*pi*.080,.420)
            ring = [s.lage[i][1:] for i in spur]
            self.assertEqual(ring[0],ring[-1])
            # Abstand vom Prüfzentrum zu jeder Strecke, nicht nur zu den Ecken.
            # Ein ungerader Schnittzähler stellt sicher, dass der Arm innen liegt.
            innen = 0
            for (y,h),(b,c) in zip(ring,ring[1:]):
                dy,dh = b-y,c-h
                t = max(0.,min(1.,((.024-y)*dy+(1.35-h)*dh)/(dy*dy+dh*dh)))
                self.assertGreater(dist((y+t*dy,h+t*dh),(.024,1.35)),.080)
                if (h>1.35)!=(c>1.35) and y+dy*(1.35-h)/dh > .024:
                    innen += 1
            self.assertEqual(innen%2,1)
            # Im Hemd R8 bleiben auf der rechten Seite bei 1,112 m nur
            # rund 2 mm. Der doppelte Rand muss unter der Engstelle liegen.
            eng = [h for y,h in ring if abs(y)<.010 and h<1.35]
            self.assertTrue(eng)
            self.assertLess(max(eng),1.105)

    def test_oeffnung_und_stehkragen(self):
        s = self.s
        for a,b in zip(s.wege['Front+'],s.wege['Front-']):
            spalt = s.lage[a][0]-s.lage[b][0]
            self.assertTrue(.100 <= spalt <= .160)
        hals,rand = s.wege['Hals'],s.wege['Kragen']
        self.assertEqual(len(hals),len(rand))
        for i,j in zip(hals[3:-3],rand[3:-3]):
            self.assertTrue(.030 <= dist(s.lage[i],s.lage[j]) <= .035)
        for i in (0,-1):
            self.assertLess(dist(s.lage[hals[i]],s.lage[rand[i]]),.030)

    def test_kragenrundung_und_steppweg(self):
        s,v = self.s,self.v
        weg = s.wege['Kragenrand']
        for a,b in zip(weg,weg[1:]):
            self.assertEqual(self.kanten[v[a],v[b]]+self.kanten[v[b],v[a]],1)
        for rand in (weg,weg[::-1]):
            mitte = s.flach[rand[0]][0]
            for i in rand[3:7]:
                x,y = s.flach[i]
                self.assertAlmostEqual(dist((abs(x-mitte),y),(.014,.019)),.014)
        self.assertEqual([v[weg[0]],v[weg[-1]]],[v[s.wege['Front'+z][0]] for z in ('+','-')])

    def test_aufgesetzte_teile_im_fadenlauf(self):
        s = self.s
        for teil in weste.AUFLAGEN:
            with self.subTest(teil=teil.name):
                punkte,flaechen,rand = westenbesatz.bahn(s,teil)
                kanten = Counter(tuple(sorted((a,b))) for f in flaechen for a,b in zip(f,f[1:]+f[:1]))
                self.assertEqual(len(punkte)-len(kanten)+len(flaechen),1)
                self.assertEqual(max(kanten.values()),2)
                self.assertEqual({k for k,n in kanten.items() if n==1},{tuple(sorted(k)) for k in rand})
                self.assertEqual(len(dict(rand)),len(rand))
                self.assertEqual({a for a,_ in rand},{b for _,b in rand})
                umfang = sum(dist(punkte[i][0],punkte[j][0]) for i,j in rand)
                self.assertAlmostEqual(umfang,2*(teil.breite+teil.hoehe))
                for ort,f,w in punkte:
                    self.assertAlmostEqual(sum(w),1)
                    self.assertGreaterEqual(min(w),-1e-10)
                    punkt = tuple(sum(s.flach[i][k]*t for i,t in zip(f,w)) for k in range(2))
                    self.assertLess(dist(ort,teil.lokal(punkt)),1e-9)
                    self.assertGreater(teil.seite*punkt[0],0.)
                stiche = list(westenbesatz.stichmarken(teil,punkte,rand))
                if teil.name == 'Brustflicken':
                    self.assertEqual(teil.seite,1)
                    self.assertEqual((teil.breite,teil.hoehe),(.039,.046))
                    self.assertEqual(len(stiche),26)
                elif teil.name.startswith('Hüfttasche'):
                    self.assertFalse(any(punkte[a][0][1]==punkte[b][0][1]==0 for a,b,_ in stiche))
                else:
                    self.assertEqual(teil.unterbau,weste.DICKE)
                    tasche = next(t for t in weste.AUFLAGEN if t.name=='Hüfttasche'+teil.name[-1])
                    for ort,f,w in punkte:
                        punkt = tuple(sum(s.flach[i][k]*t for i,t in zip(f,w)) for k in range(2))
                        self.assertLess(dist(ort,tasche.lokal(punkt)),1e-9)

    def test_besatzlast_und_sieben_knopfpaare(self):
        s = self.s
        links,rechts = [list(westenbesatz.knopfmarken(s,z)) for z in ('+','-')]
        self.assertEqual((len(links),len(rechts)),(7,7))
        for (i,j,t),(a,b,u) in zip(links,rechts):
            self.assertTrue({i,j,a,b} <= s.doppelt)
            self.assertAlmostEqual(t,u)
            self.assertEqual(s.flach[i][1],s.flach[a][1])
        last = westenbesatz.zusatzlast(s,weste.AUFLAGEN)
        for teil in weste.AUFLAGEN:
            flaeche = sum(a for _,_,a in westenbesatz.ausschnitt(s,teil))
            self.assertAlmostEqual(flaeche,teil.breite*teil.hoehe)
        tasche = (.132+.021)*.105*.490
        flicken = .039*.046*.245
        self.assertAlmostEqual(sum(last.values()),2*tasche+flicken+7*.00028)
        self.assertAlmostEqual(sum(m for i,m in last.items() if s.flach[i][0]>0),tasche+flicken)

    @unittest.skipUnless(find_spec('numpy'), 'NumPy für die Stoffkarte fehlt')
    def test_stoffkarten(self):
        import numpy as np
        for flicken in (False,True):
            rgba = westenbesatz.stoffprobe(flicken)
            self.assertEqual(rgba.shape,(1024,1024,4))
            self.assertTrue(np.all((0<=rgba)&(rgba<=1)))
            self.assertTrue(np.all(rgba[:,:,3]==1))
            self.assertGreater(rgba[:,:,1].std(),.01)
            self.assertEqual(rgba[:,:,0].mean()>rgba[:,:,1].mean(),flicken)
            np.testing.assert_array_equal(rgba,westenbesatz.stoffprobe(flicken))

    def test_futter_und_gewichtskraft(self):
        self.assertLessEqual(len(self.s.lage),120_000)
        self.assertTrue(.450 <= weste.LODEN <= .520)
        self.assertTrue(.0025 <= weste.DICKE <= .003)
        # 1 m² ohne Umschlag und 1 m² gedoppelt, je eine Lage Futter.
        probe = schnitt.Schnitt()
        for x in (0,1):
            r = probe.reihe('Probe',[(x,0),(x,1)],[(x,0,0),(x,1,0)])
            if x:
                probe.streifen(anfang,r)
            anfang = r
        self.assertAlmostEqual(weste.masse(probe)*hemd.SCHWERKRAFT,.575*9.81)
        probe.doppelt.update(range(4))
        self.assertAlmostEqual(weste.masse(probe)*hemd.SCHWERKRAFT,1.065*9.81)

    @unittest.skipUnless(find_spec('numpy'), 'NumPy für den Fall fehlt')
    def test_kraefte_und_drehmoment(self):
        import numpy as np
        s,v = self.s,np.array(self.v)
        with patch.object(hemd,'np',np,create=True), patch.object(weste,'np',np,create=True):
            p = hemd.vereinige(np.array(s.lage),v)
            m,k,b,dt = weste.federn(s,v,np.array(s.flaechen))
            self.assertTrue(np.all(m>0))
            self.assertAlmostEqual(m.sum(),weste.masse(s),places=10)
            self.assertGreater(dt,0)
            i,j,soll,_ = k
            self.assertEqual(len(i),len({tuple(sorted(paar)) for paar in self.kanten}))
            self.assertEqual(len(i),len({tuple(sorted(paar)) for paar in zip(i,j)}))
            # Die einzelnen Kanten behalten auch nach dem Nähen das Flachmaß.
            ruhe = {tuple(sorted((v[a],v[b]))):s.abstand(a,b)
                    for f in s.flaechen for a,b in zip(f,f[1:]+f[:1])}
            np.testing.assert_allclose(soll,[ruhe[tuple(sorted(paar))] for paar in zip(i,j)])
            kraft = m[:,None]*weste.beschleunigung(p,m,k,b)
            np.testing.assert_allclose(kraft.sum(axis=0),[0,0,-9.81*m.sum()],atol=1e-9)
            mitte = np.average(p,axis=0,weights=m)
            np.testing.assert_allclose(np.cross(p-mitte,kraft).sum(axis=0),0,atol=1e-9)

    @unittest.skipUnless(find_spec('numpy'), 'NumPy für das Loslassen fehlt')
    def test_loslassen_ohne_explodierende_kanten(self):
        import numpy as np
        s,v = self.s,np.array(self.v)
        with patch.object(hemd,'np',np,create=True), patch.object(weste,'np',np,create=True):
            p = hemd.vereinige(np.array(s.lage),v)
            system = weste.federn(s,v,np.array(s.flaechen))
            i,j,soll,_ = system[1]
            # Freier Spannungsabbau ohne Figur. Die Ebene bei Z=0 liegt
            # weit unter dem Saum. Die Aufstellung muss unverändert bleiben.
            def boden(q):
                return q*[1.,1.,0.]
            start,ende = weste.fall(p,np.full(len(p),.0015),system,boden,float('inf'),400)
            np.testing.assert_array_equal(start[1],p)
            q = ende[1]
            self.assertLess((np.linalg.norm(q[i]-q[j],axis=1)/soll).max(),1.30)
            self.assertLess(np.average(q[:,2]-p[:,2],weights=system[0]),0.)
            with self.assertRaises(TimeoutError):
                next(weste.fall(p,np.full(len(p),.0015),system,boden,0,400))

    @unittest.skipUnless(find_spec('numpy'), 'NumPy für den Kontakt fehlt')
    def test_reibung_und_flaechenkontakt(self):
        import numpy as np
        with patch.object(weste,'np',np,create=True):
            n = np.array([[0.,0.,1.]]*3)
            weg = np.array([[.002,0,-.001],[.0001,0,-.001],[.001,0,.001]])
            ist = weste.gleiten(weg,n,np.zeros(3))
            np.testing.assert_allclose(ist,[[.002-.001*weste.REIBUNG,0,0],[0,0,0],weg[2]])
            # Alle drei Ecken liegen frei. Nur in der Mitte der unteren
            # Kante steht die Kugel in den Loden.
            p = np.array([[-.006,0,.011],[.006,0,.011],[0,.008,.011]])
            def kugel(q):
                return .010*q/np.linalg.norm(q,axis=1,keepdims=True)
            radius = np.full(3,.0015)
            q = weste.flaechenkontakt(p,np.array([[0,1,2]]),radius,kugel,float('inf'))
            self.assertGreaterEqual(q[:2,2].mean(),.0115)
            self.assertLess(np.linalg.norm(q-p,axis=1).max(),.002)
            # Keine Anziehung aus der Entfernung und keine Bewegung ohne Last.
            np.testing.assert_array_equal(weste.flaechenkontakt(
                p*3,np.array([[0,1,2]]),radius,kugel,float('inf')),p*3)

    @unittest.skipUnless(find_spec('numpy'), 'NumPy für die Ruheform fehlt')
    def test_ruhelaengen_nach_verbinden(self):
        import numpy as np
        s = self.s
        v,f,flach = np.array(self.v),np.array(s.flaechen),np.array(s.flach)
        with patch.object(hemd,'np',np,create=True), patch.object(hemd,'log'):
            p = hemd.vereinige(np.array(s.lage),v)
            q = hemd.ruheform(p,v,f,flach,glaettung=weste.glaettung)
            a,b = hemd.kanten(f).T
        zug = np.linalg.norm(q[v[a]]-q[v[b]],axis=1)/np.linalg.norm(flach[a]-flach[b],axis=1)-1
        # Numerische Setzungen für die unbelastete Näherung am verbundenen Netz.
        self.assertLess(np.percentile(abs(zug),95),.05)
        self.assertLess(abs(zug).max(),.18)
        # Alle Dreiecke zeigen vom Rumpf nach außen.
        a,b,c = q[v[f]].transpose(1,0,2)
        normal = np.cross(b-a,c-a)
        radial = (a+b+c)/3-[.011,.012,1.3]
        radial[:,2] *= .5
        self.assertTrue(np.all(np.sum(radial*normal,axis=1)>0))

    @unittest.skipUnless((hemd.QUELLE/'hemd-r8/hemd-hoch.glb').is_file(),'lokales Hemd fehlt')
    def test_auflage_ist_die_aussenbahn(self):
        # SOLIDIFY-Reihenfolge und physische Dicke im echten GLB.
        datei = weste.letztes_hemd(hemd.QUELLE)
        daten = datei.read_bytes()
        n, = struct.unpack_from('<I',daten,12)
        glb = json.loads(daten[20:20+n])
        teil, = next(m for m in glb['meshes'] if m['name']=='Hemd')['primitives']

        def feld(i,format):
            zugriff = glb['accessors'][i]
            block = glb['bufferViews'][zugriff['bufferView']]
            start = 28+n+block.get('byteOffset',0)+zugriff.get('byteOffset',0)
            return list(struct.iter_unpack(format,daten[start:start+block['byteLength']]))

        punkte = feld(teil['attributes']['POSITION'],'<fff')
        nr = teil['indices']
        index = feld(nr,'<III' if glb['accessors'][nr]['componentType']==5125 else '<HHH')
        m = json.loads((hemd.QUELLE/'masse.json').read_text(encoding='utf-8'))
        zahl = len(schnitt.zuschnitt(m).flaechen)
        self.assertGreater(len(index),2*zahl)
        for (a,b,c),(i,j,k) in zip(index[:zahl],index[zahl:]):
            for x,y in ((a,i),(b,k),(c,j)):
                self.assertTrue(.0006 < dist(punkte[x],punkte[y]) < .0015)


if __name__ == '__main__':
    unittest.main()
