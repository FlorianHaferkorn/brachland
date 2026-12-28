"""D1656–D1663. Ohne Blender oder installierte MPFB-Daten mit den A-Maßen prüfbar."""
from hashlib import sha256
from importlib.util import find_spec
import json
import struct
import sys
import unittest
from collections import Counter, defaultdict
from math import atan2, degrees, dist
from pathlib import Path
from statistics import median

REPO = Path(__file__).resolve().parents[1]
CACHE = REPO/'.cache/schneiderei'
sys.path.insert(0, str(REPO/'tools/schneiderei'))
from hemd import SCHWERKRAFT, Startfehler, pruefe_bild
from schnitt import DICKE, GEWICHT, SPITZENSTICHE, STEGREIHEN, laenge, zuschnitt

# Rücklesung des Körperexports vom 27.12.2026, m. Die lokale Anprobe prüft
# zusätzlich den konkreten GLB, die Schnittprüfungen laufen ebenso in CI.
MASSE = {
    'brustumfang': .9726863021292359,
    'schulter': (.184, .050061, 1.427673),
    'ellenbogen': (.399632, .050061, 1.212041),
    'handgelenk': (.600132, .050061, 1.011540),
}


class Schneiderei(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s = zuschnitt(MASSE)

    def test_nahtpaare(self):
        s = self.s
        self.assertEqual(sum(n.kugel for n in s.naehte), 6)
        for n in s.naehte:
            with self.subTest(naht=n.name):
                self.assertEqual(len(n.links), len(n.rechts))
                differenz = s.mass(n.rechts)/s.mass(n.links)-1
                if n.kugel:
                    self.assertLessEqual(.01, differenz)
                    self.assertLessEqual(differenz, .04)
                else:
                    self.assertLessEqual(abs(differenz), .02)

    def test_startbild_ist_kein_zeitschritt(self):
        # Der höhere Steg verändert das Maximum. Beide früheren Abstände mitprüfen.
        lage, _ = self.s.heften()
        aktuell = max(dist(p, (*q, 0.)) for p,q in zip(lage, self.s.flach))
        self.assertAlmostEqual(aktuell, 1.5770, places=4)
        for sprung in (1.5805, 1.5667, aktuell):
            self.assertFalse(pruefe_bild(1, sprung, 0.))
            self.assertFalse(pruefe_bild(1, 6e-8, sprung))
            with self.assertRaises(Startfehler):
                pruefe_bild(1, sprung/2, sprung/2)
            with self.assertRaises(Startfehler):
                pruefe_bild(2, sprung, 0.)
        self.assertTrue(pruefe_bild(2, .004, aktuell))
        for fehler in (.1251, float('nan'), float('inf')):
            with self.assertRaises(ValueError) as abbruch:
                pruefe_bild(3, fehler, 0.)
            self.assertNotIsInstance(abbruch.exception, Startfehler)

    def test_heftlage(self):
        # Grenzen für die Aufstellung, keine Freigabe der Stoffdehnung im Stand.
        s = self.s
        lage, stiche = s.heften()
        self.assertLess(max(dist(lage[a],lage[b]) for a,b in stiche), .004)
        zug = sorted(dist(lage[a],lage[b])/s.abstand(a,b)-1
                     for f in s.flaechen for a,b in zip(f, f[1:]+f[:1]))
        self.assertLess(zug[-1], .45)
        self.assertLess(zug[round(.95*(len(zug)-1))], .15)

    def test_armloch_und_achsel(self):
        s = self.s
        # Vor dem Zurücksetzen um den Heftabstand. Auch einzelne Abschnitte
        # prüfen, da eine passende Gesamtlänge lokale Zerrung verdecken kann.
        for n in s.naehte:
            if n.kugel:
                for a,b in zip(n.rechts, n.rechts[1:]):
                    self.assertLess(abs(dist(s.lage[a],s.lage[b])/s.abstand(a,b)-1), .05)
            if n.name.startswith('Unterarm'):
                # Die ersten Reihen am Achselpunkt waren in R3 nur 3,33 mm breit.
                for a,b in zip(n.links[:8], n.links[1:]):
                    self.assertGreater(s.abstand(a,b), .0038)
            if n.name.startswith('Schulter'):
                self.assertLess(abs(laenge([s.lage[i] for i in n.links])/s.mass(n.links)-1), .03)

    def test_weite_und_laenge(self):
        s = self.s
        def spanne(name, achse):
            werte = [s.flach[i][achse] for i in s.teile[name]]
            return max(werte)-min(werte)
        # Breite auf Höhe der beiden Achselpunkte, Kellerfalte ausgelegt.
        brust = spanne('Rücken',0)+spanne('Vorderteil+',0)+spanne('Vorderteil-',0)
        self.assertAlmostEqual(brust-MASSE['brustumfang'], .14, places=5)
        achse = dist(MASSE['schulter'], MASSE['ellenbogen']) + dist(MASSE['ellenbogen'], MASSE['handgelenk'])
        for z in ('+','-'):
            mehr = spanne('Ärmel'+z,1)+spanne('Manschette'+z,1)-(achse+.030)
            self.assertTrue(.020 <= mehr <= .030)
        self.assertEqual(GEWICHT, .180)
        self.assertEqual(DICKE, .0007)
        self.assertEqual(SCHWERKRAFT, 9.81)
        self.assertGreater(s.flaeche(), brust*.55+2*achse*.25)
        self.assertTrue(all(set(s.teile[t]) <= s.doppelt
                            for t in ('Steg','Kragen','Manschette+','Manschette-')))

    def test_aermelweite_am_ansatz(self):
        s = self.s
        for z in ('+', '-'):
            bund = s.mass(s.wege['Ansatz'+z])
            self.assertAlmostEqual(bund, .216)
            self.assertAlmostEqual(s.mass(s.wege['Manschette'+z]), bund)
            # Mehrweite des ebenen Ärmels vollständig an zwei Marken einlegen.
            teil = s.teile['Ärmel'+z]
            ende = max(s.flach[i][1] for i in teil)
            rand = [i for i in teil if s.flach[i][1] == ende]
            self.assertAlmostEqual(s.mass(rand)-bund, .048)
            einlagen = [n for n in s.naehte if n.name.startswith('Einlage') and n.name.endswith(z)]
            self.assertEqual(len(einlagen), 2)
            for n in einlagen:
                self.assertAlmostEqual(s.mass(n.links), .012)
                self.assertEqual(n.links[-1], n.rechts[-1])
                self.assertTrue(set(n.links+n.rechts).issubset(rand))

    def test_offener_hals(self):
        s = self.s
        v = s.verbund()
        links, rechts = s.wege['Hals'][0], s.wege['Hals'][-1]
        self.assertNotEqual(v[links], v[rechts])
        self.assertAlmostEqual(dist(s.lage[links],s.lage[rechts]), .036, delta=.001)
        leiste = next(n for n in s.naehte if n.name == 'Knopfleiste')
        self.assertEqual(leiste.links, s.wege['Mitte'])
        self.assertGreater(dist(s.flach[links],s.flach[leiste.links[0]]), .04)
        self.assertTrue(set(leiste.links+leiste.rechts) <= s.doppelt)
        self.assertGreater(s.mass(s.wege['Kragen']), s.mass(s.wege['Steg']))
        for name in ('Steg', 'Kragen'):
            kante = s.wege[name]
            self.assertLess(abs(laenge([s.lage[i] for i in kante])/s.mass(kante)-1), .10)
        steg, kragen = s.wege['Steg'], s.wege['Kragen']
        self.assertNotEqual(v[s.wege['Stegmitte'][0]], v[s.wege['Stegmitte'][-1]])
        for k, (i,j,l) in enumerate(zip(s.wege['Hals'], steg, kragen)):
            oben = s.teile['Kragen'][k]
            unten = s.teile['Steg'][k]
            self.assertAlmostEqual(dist(s.lage[i],s.lage[j]), s.abstand(unten,j))
            self.assertAlmostEqual(dist(s.lage[j],s.lage[l]), s.abstand(oben,l))
            ausladung = dist(s.lage[i][:2],s.lage[j][:2])
            self.assertLess(ausladung, .010)
            self.assertLessEqual(degrees(atan2(ausladung,s.lage[j][2]-s.lage[i][2])), 10.)
        for k, h, b in ((0,.029,.064), (len(steg)//2,.036,.048), (-1,.029,.064)):
            self.assertAlmostEqual(s.abstand(s.teile['Steg'][:len(steg)][k],steg[k]), h)
            self.assertAlmostEqual(s.abstand(s.teile['Kragen'][:len(steg)][k],kragen[k]), b)

    def test_zuschnitt_wie_runde_sechs(self):
        # Vergleich mit D1661 am festen Maßsatz vor dem Kragenwechsel.
        # Auf 0,1 µm runden, damit Rundungsreste der Winkelfunktionen entfallen.
        s = self.s
        daten = sha256()
        for name, teil in sorted(s.teile.items()):
            if name in ('Steg', 'Kragen'):
                continue
            daten.update(name.encode())
            for i in teil:
                werte = [round(x*1e7) for x in (*s.flach[i], *s.lage[i])]
                daten.update(struct.pack('<5i?', *werte, i in s.doppelt))
        self.assertEqual(daten.hexdigest(), '31690dcd7a81474a9086f904a10dc1ade027c9cf7ba1030c353c6e95edcb23d9')

    def test_umschlag_folgt_dem_steg(self):
        s = self.s
        # Flachmaß vor dem Umlegen. Die Rundung am Hals verbraucht einen
        # Teil der Zugabe. Die senkrechte Deckung steht im Anprobeprotokoll.
        for i in range(SPITZENSTICHE, len(s.wege['Hals'])-SPITZENSTICHE):
            steg = s.abstand(s.teile['Steg'][i], s.wege['Steg'][i])
            breite = s.abstand(s.teile['Kragen'][i], s.wege['Kragen'][i])
            self.assertTrue(.010 <= round(breite-steg, 9) <= .012)

    def test_saum_und_schlitz(self):
        s = self.s
        saum = s.wege['Saum']
        self.assertTrue(set(saum) <= s.doppelt)
        mitte = s.flach[saum[0]][1]
        for z in ('+', '-'):
            seite = s.wege['Seite'+z]
            self.assertAlmostEqual(mitte-s.flach[seite[-1]][1], .014)
            self.assertTrue(set(seite[-2:]) <= s.doppelt)
            self.assertNotIn(seite[-3],s.doppelt)
            schlitz = s.wege['Schlitz'+z]
            h = len(schlitz)//2
            # Am Scheitel wechselt die Spur zur gegenüberliegenden Schnittkante.
            unterarm = next(n for n in s.naehte if n.name == 'Unterarm'+z)
            self.assertEqual(schlitz[h], unterarm.links[-1])
            self.assertAlmostEqual(s.mass(schlitz[:h+1]),
                                   s.mass([unterarm.rechts[-1]]+schlitz[h+1:]))
            self.assertTrue(set(schlitz[:h]+schlitz[h+1:]) <= s.doppelt)
            self.assertLess(max(dist(s.lage[i],s.lage[j])
                                for i,j in zip(schlitz,reversed(schlitz))), .002)

    def test_absteppen_der_kellerfalte(self):
        s = self.s
        v = s.verbund()
        self.assertEqual(len(s.faltenlagen), 8)
        for r,j in s.faltenlagen:
            self.assertAlmostEqual(s.mass(r[2:5]), .012)
            self.assertAlmostEqual(s.mass(r[4:]), .012)
            self.assertEqual(v[r[2]] == v[r[6]], j == 0)
            self.assertEqual(v[r[3]] == v[r[5]], j == 0)
            self.assertLessEqual(j, 3)

    def test_bruchkanten(self):
        s = self.s
        v = s.verbund()
        kanten = {(v[a],v[b]) for f in s.flaechen for a,b in zip(f,f[1:]+f[:1])}
        # Je zwei Rückwendungen auf drei Maschen Länge, zwei halbe
        # Kellerfalten und vier Falten an den beiden Ärmeln.
        bruch = {tuple(sorted((v[a],v[b]))) for a,b in s.bruchkanten()}
        self.assertEqual(len(bruch), 6*2*3)
        for a,b in bruch:
            self.assertIn((a,b), kanten)
            self.assertIn((b,a), kanten)

    @unittest.skipUnless(find_spec('numpy'), 'Setzen benötigt NumPy wie in Blender')
    def test_halsluft_am_kegel(self):
        import numpy as np
        from setzen import stegformen

        # Analytischer Prüfkörper, 65 mm Radius am Ansatz, Verjüngung 1:8.
        def haut(p):
            radius = np.linalg.norm(p[:,:2],axis=1)
            lot = np.column_stack((p[:,:2]/radius[:,None], np.full(len(p), .125)))
            norm = np.hypot(1.,.125)
            return (radius-.065+.125*p[:,2])/norm, lot/norm

        winkel = np.linspace(.25,2*np.pi-.25,len(self.s.wege['Hals']))
        basis = .075*np.column_stack((np.sin(winkel),-np.cos(winkel),np.zeros_like(winkel)))
        steg = stegformen(basis,haut)
        luft = haut(steg.reshape(-1,3))[0]-DICKE
        self.assertGreaterEqual(luft.min(), .005)
        self.assertLessEqual(luft.max(), .010)
        achse = steg[-1]-steg[0]
        self.assertLessEqual(np.degrees(np.arctan2(np.linalg.norm(achse[:,:2],axis=1),achse[:,2])).max(),10.)
        # Die Öffnung aus Runde 7 darf nach dem Anlegen am Hals nicht
        # bestehen bleiben. Ziel 36 mm mit 1 mm Toleranz am Prüfkegel.
        basis[:,0] += .003*np.linspace(1.,-1.,len(basis))**5
        steg = stegformen(basis,haut)
        for rand in (steg[0], steg[-1]):
            self.assertAlmostEqual(dist(rand[0],rand[-1]), .036, delta=.001)
        luft = haut(steg.reshape(-1,3))[0]-DICKE
        self.assertGreaterEqual(luft.min(), .005)
        self.assertLessEqual(luft.max(), .010)

    @unittest.skipUnless(find_spec('numpy'), 'Setzen benötigt NumPy wie in Blender')
    def test_steg_unter_zug(self):
        import numpy as np
        from setzen import entlasten

        # Eine überdehnte Kante zieht den unteren Stich vom Bruch weg.
        # Der freie obere Stich muss die Gegenkraft der Einlage aufnehmen.
        def frei(p):
            return np.ones(len(p)), np.zeros_like(p)

        p = np.array([[0.,0.,0.], [.004,0.,.029], [-.012,0.,0.], [-.006,.006,0.]])
        flach = np.array([[0.,0.], [0.,.029], [-.006,0.], [-.003,.006]])
        mitte = p.mean(axis=0)
        entlasten(p, np.array([[0,2,3]]), flach, np.arange(4), frei,
                  float('inf'), steg=np.array([[0],[1]]))
        self.assertLess(dist(p[0],p[2]), .006*1.40)
        self.assertTrue(np.allclose(p.mean(axis=0), mitte))
        x,y,z = p[1]-p[0]
        self.assertLessEqual(degrees(atan2(np.hypot(x,y),z)), 10.)

    @unittest.skipUnless(find_spec('numpy'), 'Setzen benötigt NumPy wie in Blender')
    def test_spitzen_auf_schraeger_brust(self):
        import numpy as np
        from setzen import stegformen, umlegen, SPIEL

        def hals(q):
            return np.full(len(q), SPIEL+DICKE), np.zeros_like(q)

        # Geneigte Prüffläche am Ausschnitt. Die zwei Seiten stützen
        # die Spitzen um 1 mm verschieden hoch (Setzung).
        def brust(q):
            lot = np.array([0.,-.7,1.])/np.hypot(.7,1.)
            luft = (q-[0.,-.070,1.447])@lot - .0005*np.sign(q[:,0])*lot[2]
            return luft, np.broadcast_to(lot, q.shape)

        steg = stegformen(np.array(self.s.lage)[self.s.wege['Hals']], hals)
        kragen = umlegen(steg[0], steg[-1], brust)
        spitzen = kragen[-1,[0,-1]]
        luft, _ = brust(spitzen)
        self.assertGreaterEqual(luft.min(), 2*DICKE)
        self.assertLess(luft.max(), .002)
        self.assertLess(abs(spitzen[0,2]-spitzen[1,2]), .0005)

    @unittest.skipUnless(find_spec('numpy'), 'Setzen benötigt NumPy wie in Blender')
    def test_ungleiche_kragenspitzen(self):
        import numpy as np
        from setzen import SPIEL, stegformen, umlegen

        # 12 mm Höhenversatz wie am Steg der fünften Probe, Halsmitte
        # seitlich versetzt. Die Auflage stützt nur eine der beiden Spitzen.
        s = self.s
        rand = np.array(s.teile['Steg']).reshape(STEGREIHEN+1,-1)[0]
        basis = np.array(s.lage)[rand]+[.015,0.,0.]
        basis[:6,2] -= np.linspace(.012,0.,6)

        def hals(q):
            return np.full(len(q), SPIEL+DICKE), np.zeros_like(q)

        def auflage(q):
            return np.where(q[:,0] > .015, q[:,2]-1.445, 1.), np.zeros_like(q)

        steg = stegformen(basis,hals)
        kragen = umlegen(steg[0],steg[-1],auflage)
        self.assertGreaterEqual(kragen[:,:,2].min(), 1.445+2*DICKE)
        for rand in (steg[-1],kragen[-1]):
            self.assertLess(abs(rand[0,2]-rand[-1,2]), .001)
            self.assertAlmostEqual((rand[0,0]+rand[-1,0])/2, .015, delta=.001)
            # Maximal 1 mm von der Sehnenmitte der beiden Nachbarn (Setzung).
            self.assertLess(np.linalg.norm(np.diff(rand,n=2,axis=0),axis=1).max(), .002)

    @unittest.skipUnless(find_spec('numpy'), 'Setzen benötigt NumPy wie in Blender')
    def test_setzen(self):
        import numpy as np
        from setzen import entlasten, setzen

        def frei(p):
            return np.ones(len(p)), np.zeros_like(p)

        # Überzogene Kante ohne äußere Kraft. Der Schwerpunkt darf sich
        # beim paarweisen Entlasten nicht verschieben.
        p = np.array([[0.,0.,0.],[.012,0.,0.],[0.,.006,0.]])
        schwerpunkt = p.mean(axis=0)
        entlasten(p, np.array([[0,1,2]]), np.array([[0.,0.],[.006,0.],[0.,.006]]),
                  np.arange(3), frei, float('inf'))
        self.assertLess(dist(p[0],p[1]),.006*1.40)
        self.assertTrue(np.allclose(p.mean(axis=0),schwerpunkt))

        # Die Anlegelage ist hier ein Testnetz für die Nebenbedingungen.
        # Ein ideal passender Hals isoliert die Biegung von der Hautabfrage.
        s = self.s
        v, f = np.array(s.verbund()), np.array(s.flaechen)
        p = np.zeros((max(v)+1,3))
        p[v] = s.lage
        vorher = p.copy()
        def hals(q):
            return np.full(len(q), .0075+DICKE), np.zeros_like(q)
        q = setzen(p,s,v,f,hals,lambda *_: frei,float('inf'))
        self.assertTrue(np.array_equal(p,vorher))
        for i,(a,b) in enumerate(zip(s.wege['Steg'], s.wege['Kragen'])):
            breite = s.abstand(s.teile['Kragen'][i], b)
            self.assertAlmostEqual(dist(q[v[a]],q[v[b]]), breite, delta=.001)
        steg = q[v[s.wege['Steg']]]-q[v[s.wege['Hals']]]
        self.assertLessEqual(np.degrees(np.arctan2(np.linalg.norm(steg[:,:2],axis=1),steg[:,2])).max(), 10.)
        self.assertLessEqual(np.linalg.norm(steg[:,:2],axis=1).max(), .010)
        self.assertTrue(.034 <= steg[len(steg)//2,2] <= .038)
        for ende in (0,-1):
            self.assertTrue(.028 <= steg[ende,2] <= .030)
        for r,j in s.faltenlagen:
            self.assertGreater(dist(q[v[r[1]]], q[v[r[3]]]), .0003)
            if j:
                self.assertGreater(dist(q[v[r[3]]], q[v[r[5]]]), .0003)
                self.assertGreater(np.dot(q[v[r[3]]]-q[v[r[1]]], q[v[r[5]]]-q[v[r[3]]]), 0.)
        for z in ('+','-'):
            ring = q[v[s.wege['Ansatz'+z]]]
            self.assertAlmostEqual(laenge(ring), .216, delta=.002)
            self.assertEqual(len(s.bundmarken[z]), 2)
            for marke,k in s.bundmarken[z]:
                r = v[s.bundlagen[z][0][marke:marke+5]]
                self.assertEqual(r.tolist(),r[::-1].tolist())
                self.assertEqual(r[0],v[s.wege['Ansatz'+z][k]])
                for i in (1,2):
                    self.assertAlmostEqual(dist(q[r[i]],ring[k-i]),1.5*DICKE,delta=.0003)
            schlitz = q[v[s.wege['Schlitz'+z]]]
            self.assertLess(np.linalg.norm(schlitz-schlitz[::-1],axis=1).max(), .0015)
        a,b = np.concatenate((f[:,[0,1]], f[:,[1,2]], f[:,[2,0]])).T
        flach = np.array(s.flach)
        ist = np.linalg.norm(q[v[a]]-q[v[b]],axis=1)
        self.assertLess(np.max(ist/np.linalg.norm(flach[a]-flach[b],axis=1)), 1.40)

    def test_kragen_frei_beim_heften(self):
        # Steg und Kragen sind verbunden. Gegen alle übrigen Stoffflächen
        # muss der Umschlag schon vor Beginn der Selbstkollision frei liegen.
        s = self.s
        p, _ = s.heften()
        kragen = set(s.teile['Kragen'])
        rest = set(range(len(p))) - kragen - set(s.teile['Steg'])

        def teile(f):
            a,b,c = f
            ab,bc,ca = [tuple((x+y)/2 for x,y in zip(i,j)) for i,j in ((a,b),(b,c),(c,a))]
            return ((a,ab,ca), (ab,b,bc), (ca,bc,c), (ab,bc,ca))

        def getrennt(f, g):
            return any(max(a)+2*DICKE < min(b) or max(b)+2*DICKE < min(a)
                       for a,b in zip(zip(*f),zip(*g)))

        def frei(f, g, tiefe=0):
            # Getrennte Hüllquader beweisen den Abstand auch zwischen den
            # Eckpunkten. Im Zweifelsfall beide Dreiecke abwechselnd teilen.
            if getrennt(f, g):
                return True
            return tiefe < 10 and all(frei(g, t, tiefe+1) for t in teile(f))

        umschlag = [tuple(p[i] for i in f) for f in s.flaechen if f[0] in kragen]
        def huelle(punkte):
            achsen = list(zip(*punkte))
            return (tuple(map(min, achsen)), tuple(map(max, achsen)))

        gesamt = huelle(p[i] for i in kragen)
        # Benachbarte Dreiecke zu kurzen Streifen zusammenfassen.
        streifen = []
        for i in range(0, len(umschlag), 24):
            teil = umschlag[i:i+24]
            streifen.append((huelle(q for t in teil for q in t), teil))
        for f in s.flaechen:
            if f[0] not in rest:
                continue
            g = tuple(p[i] for i in f)
            # Grobauswahl über den Hüllquader des gesamten Kragens.
            if getrennt(g, gesamt):
                continue
            for rahmen, teil in streifen:
                if not getrennt(g, rahmen):
                    self.assertTrue(all(frei(g, t) for t in teil), f)

    def test_dreiecke(self):
        s = self.s
        self.assertLessEqual(len(s.lage), 120000)
        kanten = set()
        for f in s.flaechen:
            a,b,c = [s.flach[i] for i in f]
            grund = max(dist(a,b),dist(b,c),dist(c,a))
            hoehe = abs((b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]))/grund
            self.assertGreater(hoehe,.0025)
            kanten.update(tuple(sorted(e)) for e in zip(f, f[1:]+f[:1]))
        laengen = [s.abstand(*e) for e in kanten]
        self.assertAlmostEqual(median(laengen), .006, delta=.0003)
        self.assertGreater(sum(.004 <= x <= .0082 for x in laengen)/len(laengen), .95)
        self.assertTrue(all(tuple(sorted((a,b))) in kanten
                            for n in s.naehte for r in (n.links,n.rechts) for a,b in zip(r,r[1:])))

    def test_verbund(self):
        # Unabhängig von der Liste der Sollnähte alle wirklichen Ränder ablaufen.
        s = self.s
        v = s.verbund()
        kanten = Counter((v[a],v[b]) for f in s.flaechen for a,b in zip(f, f[1:]+f[:1]))
        self.assertEqual(max(kanten.values()), 1, 'Mehrfachkante oder falsche Normalen')
        self.assertFalse(any(a == b for a,b in kanten))
        rand = [(a,b) for a,b in kanten if (b,a) not in kanten]
        weg = dict(rand)
        self.assertEqual(len(weg), len(rand))
        self.assertEqual(set(weg), set(weg.values()))
        ringe = []
        while weg:
            i = next(iter(weg))
            ring = set()
            while i in weg:
                ring.add(i)
                i = weg.pop(i)
            ringe.append(ring)
        self.assertEqual(len(ringe), 6)  # Hals, Saum, zwei Manschetten, zwei Schlitze
        for name in ('Saum','Manschette+','Manschette-','Schlitz+','Schlitz-'):
            self.assertIn({v[i] for i in s.wege[name]}, ringe)
        hals = next(r for r in ringe if v[s.wege['Kragen'][0]] in r)
        for name in ('Kragen', 'Ausschnitt+', 'Ausschnitt-'):
            self.assertTrue({v[i] for i in s.wege[name]} <= hals)
        for n in s.naehte:
            pfad = [v[i] for i in n.links]
            self.assertEqual(pfad, [v[i] for i in n.rechts])
            for i,j in zip(pfad, pfad[1:]):
                self.assertEqual((kanten[i,j], kanten[j,i]), (1, 1), n.name)

    @unittest.skipUnless((CACHE/'koerper.glb').is_file(), 'lokaler Körperexport fehlt')
    def test_anlegen(self):
        # Strahl in Y-Richtung durch die geschlossene A-Form. Ein ungerader
        # Schnittzähler bedeutet Innenlage. Keine Aussage über den späteren Fall.
        s = zuschnitt(json.loads((CACHE/'masse.json').read_text(encoding='utf-8')))
        glb = (CACHE/'koerper.glb').read_bytes()
        n, = struct.unpack_from('<I',glb,12)
        j = json.loads(glb[20:20+n])
        teil, = j['meshes'][0]['primitives']
        def feld(i, typ):
            zugriff = j['accessors'][i]
            block = j['bufferViews'][zugriff['bufferView']]
            start = 28+n+block.get('byteOffset',0)+zugriff.get('byteOffset',0)
            return struct.iter_unpack(typ,glb[start:start+block['byteLength']])
        haut = [(x,y,-z) for x,y,z in feld(teil['attributes']['POSITION'],'<fff')]
        gitter = defaultdict(list)
        def spanne(p):
            k = [int(x*100) for x in p]
            return range(min(k),max(k)+1)
        for dreieck in feld(teil['indices'],'<HHH'):
            q = [haut[i] for i in dreieck]
            for a in spanne(p[0] for p in q):
                for b in spanne(p[1] for p in q):
                    gitter[a,b].append(q)
        def innen(x,y,h):
            zahl = 0
            for (a,b,c),(d,e,f),(g,k,l) in gitter[int(x*100),int(h*100)]:
                nenner = (d-a)*(k-b)-(g-a)*(e-b)
                if nenner == 0:
                    continue
                u = ((x-a)*(k-b)-(g-a)*(h-b))/nenner
                v = ((d-a)*(h-b)-(x-a)*(e-b))/nenner
                if u>=0 and v>=0 and u+v<=1 and c+u*(f-c)+v*(l-c)>y:
                    zahl += 1
            return zahl%2
        self.assertTrue(innen(.017,.01,1.3))
        lage, stiche = s.heften()
        self.assertEqual(sum(innen(*p) for p in lage),0)
        self.assertLess(max(dist(lage[a],lage[b]) for a,b in stiche),.009)


if __name__ == '__main__':
    unittest.main()
