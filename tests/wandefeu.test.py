"""Reihenende 1018 · Blattkörper, Träger, Wuchsgrenzen und Entfernungsstufen."""
from __future__ import annotations

import ast
import math
from pathlib import Path
import sys
import unittest

WERKZEUGE = Path(__file__).resolve().parents[1]/'tools'
sys.path.insert(0, str(WERKZEUGE/'hausbau'))
import reihenspiel
import wandefeu
from netz import Netz


class Wandefeu(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.b = reihenspiel.zuschnitt(trauflaub=True)
        cls.netze = []
        for rohr in (False, True):
            n = Netz(cls.b, 0, 'heil', 'Wandefeu')
            wandefeu.efeu(n, rohr)
            cls.netze.append(n)

    def test_blatt_nach_cc0_karte(self) -> None:
        # Nur die Konturdaten lesen. Das Backskript benötigt Blender.
        baum = ast.parse((WERKZEUGE/'efeukarten.py').read_text(encoding='utf8'))
        form = next(ast.literal_eval(knoten.value) for knoten in baum.body
                    if isinstance(knoten, ast.Assign) and getattr(knoten.targets[0], 'id', '') == 'FORM')
        self.assertEqual(list(wandefeu.FORM), form)
        einheit = Netz(self.b, 0, 'heil', 'Einheitsblatt')
        wandefeu.blatt(einheit, (0,0,0), 1, 0, 0, False)
        self.assertEqual(einheit.dreiecke, len(form))
        self.assertAlmostEqual(math.dist(einheit.flaechen[0][1][1], einheit.flaechen[5][1][1]), 1)
        for n in self.netze:
            flaechen = iter(f for f in n.flaechen if f[0].startswith('efeu'))
            for grund, laenge, neigung, winkel, jung in n.blaetter:
                self.assertTrue(.04 <= laenge <= .08)
                self.assertTrue(.04 <= laenge*1.11/wandefeu.LAENGE <= .07)
                self.assertTrue(0 < neigung <= math.pi/4)
                for i, (_, basis, uv) in enumerate(einheit.flaechen):
                    stoff, ring, karte = next(flaechen)
                    self.assertEqual(stoff, 'efeujung' if jung else 'efeu')
                    self.assertEqual(uv, karte)
                    x,y,z = ring[1]
                    self.assertTrue(.03 <= -y <= .20)
                    # Spielachsen, erst Drehung um -X, danach Z.
                    u,v,w = basis[1][0], basis[1][2], -basis[1][1]
                    t = v*math.cos(neigung)+w*math.sin(neigung)
                    soll = (u*math.cos(winkel)-t*math.sin(winkel),
                            w*math.cos(neigung)-v*math.sin(neigung),
                            u*math.sin(winkel)+t*math.cos(winkel))
                    ist = (x-grund[0], grund[1]-y, z-grund[2])
                    self.assertLess(math.dist(ist, [a*laenge for a in soll]), 1e-12)
                    if i == 0:
                        self.assertEqual(ring[1], grund)
                    if i == 5:
                        self.assertLess(y, grund[1])
            self.assertIsNone(next(flaechen, None))

    def test_tragendes_holz(self) -> None:
        for i, n in enumerate(self.netze):
            holz = Netz(self.b, 0, 'heil', 'Gerüst')
            aeste = list(wandefeu.geruest(holz, bool(i)))
            knoten = {aeste[0][0]}
            self.assertEqual(aeste[0][0][2], 0)
            self.assertEqual(holz.flaechen, [f for f in n.flaechen if f[0]=='rinde'])
            for p, q, _ in aeste:
                self.assertIn(p, knoten)
                self.assertTrue(wandefeu.frei(self.b, q, 0))
                knoten.add(q)
            for grund, laenge, *_ in n.blaetter:
                self.assertTrue(wandefeu.frei(self.b, grund, laenge))
                self.assertTrue(any(abs(math.dist(grund,p)+math.dist(grund,q)-math.dist(p,q)) < 1e-10
                                    for p,q,_ in aeste))

    def test_masse_und_stufen(self) -> None:
        self.assertLessEqual(sum(n.dreiecke for n in self.netze), 95_000)
        links, rechts = self.netze
        self.assertTrue(any(g[2] > self.b['traufe']-.2 for g,*_ in links.blaetter))
        self.assertTrue(any(g[2] < .2 for g,*_ in links.blaetter))
        self.assertTrue(any(g[0] > self.b['achsen']['eingang'][-1] for g,*_ in rechts.blaetter))
        for i, n in enumerate(self.netze):
            for stufe in (1, 2):
                k = Netz(self.b, stufe, 'heil', 'Vergleich')
                wandefeu.efeu(k, bool(i))
                self.assertEqual(n.blaetter, k.blaetter)


    def test_spielbau_deckung_und_blattfall(self) -> None:
        b = reihenspiel.reihenbau()
        karten = wandefeu.karten(b)
        sichtbar = wandefeu.kartensicht(karten,b)
        links = gesamt = rechts = brutto = 0
        for j in range(256):
            z = (j+.5)*b['traufe']/256
            for i in range(256):
                x = (i+.5)*b['laenge']/256
                deckt = sichtbar[j*256+i]>0
                brutto += int(x<2)
                stock = int(z>=b['geschoss'])
                f = b['fenster']
                bank = stock*b['geschoss']+f['bruestung']
                achsen = b['achsen']['obenEingang'] if stock else b['achsen']['eingang'][::2]
                if bank<z<bank+f['hoehe'] and any(abs(x-u)<f['breite']/2 for u in achsen):
                    self.assertFalse(deckt)
                    continue
                if x<2:
                    gesamt += 1
                    links += int(deckt)
                if x>b['rinne']['x'] and z<bank and not stock:
                    rechts += int(deckt)
        self.assertGreaterEqual(links/brutto,.60)
        self.assertGreaterEqual(links/gesamt,.60)
        self.assertGreater(rechts,0)
        for rohr in (False,True):
            nah,mittel,fern = [Netz(b,i,'heil','Wandefeu') for i in range(3)]
            for n in (nah,mittel,fern):
                wandefeu.efeu(n,rohr)
            self.assertEqual(nah.blaetter,mittel.blaetter)
            self.assertFalse(fern.blaetter)
            self.assertLess(fern.dreiecke,mittel.dreiecke)
            self.assertEqual(len(nah.blaetter),len({p for p,*_ in nah.blaetter}))
            aeste = list(wandefeu.geruest(Netz(b,0,'heil','Efeu'),rohr))
            for grund,lang,neigung,winkel,_ in nah.blaetter:
                self.assertTrue(.05<=lang<=.09)
                self.assertTrue(0<neigung<=math.pi/4 and abs(winkel)<math.pi/2)
                self.assertTrue(any(abs(math.dist(grund,p)+math.dist(grund,q)-math.dist(p,q))<1e-10
                                    for p,q,_ in aeste))
            self.assertTrue(all(.03<=-p[1]<=.20 for art,ring,_ in nah.flaechen
                                if art.startswith('efeu') for p in ring))


if __name__ == '__main__':
    unittest.main()
