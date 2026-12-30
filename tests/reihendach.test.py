"""Steildach des Reihenendes 1018 nach siedlung-1.png, ohne Blender."""
from __future__ import annotations

import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools/hausbau'))
import reihendach
from pruefung import schneidet


class Steildach(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b = reihendach.lese()
        cls.n = reihendach.dach(cls.b)
        cls.f = cls.b['dachform']
        cls.steigung = math.tan(math.radians(cls.f['neigungGrad']))

    def punkte(self,*stoffe):
        return [p for s,r,_ in self.n.flaechen if s in stoffe for p in r]

    def test_ueberstand_und_first(self):
        b,f = self.b,self.f
        haut = self.punkte('ziegel')
        self.assertAlmostEqual(min(y for _,y,_ in haut),-b['breite']/2-f["traufeM"],delta=.06)
        self.assertAlmostEqual(max(x for x,_,_ in haut),b['laenge']+f['giebelM'],delta=.05)
        self.assertAlmostEqual(min(x for x,_,_ in haut),-f['brandwandM'],delta=.05)
        first = b['traufe']+b['breite']/2*self.steigung
        self.assertAlmostEqual(max(z for _,_,z in haut),first,delta=.2)
        self.assertGreater(max(z for _,_,z in self.punkte('nagelfluh')),first+f['kamin']['ueberFirst'])
        self.assertLess(self.n.dreiecke,60_000)

    def test_offene_felder(self):
        # Lot durch die Mitte jeder Fehlstelle: keine Pfanne, höchstens Holz.
        b,f = self.b,self.f
        c = math.cos(math.radians(f['neigungGrad']))
        lauf = b['breite']/2+f['traufeM']
        reihen = f['reihen']
        dx = (b['laenge']+f['giebelM']+f['brandwandM'])/len(reihen[0])
        dy = (lauf/c-.09)/len(reihen)
        frei = 0
        for j,reihe in enumerate(reihen):
            for i in range(1,len(reihe)-1):
                if reihe[i-1:i+2]!='xxx' or j+1>=len(reihen) or reihen[j+1][i] not in 'xh':
                    continue
                x,y = (i+.5)*dx-f['brandwandM'],(j+.5)*dy*c-lauf
                raum = ((x-.002,x+.002),(y-.002,y+.002),(b['traufe']-1,b['traufe']+6))
                oben = {s for s,r,_ in self.n.flaechen if schneidet(raum,r)}
                self.assertNotIn('ziegel',oben,(j,i))
                frei += not oben
        self.assertGreater(frei,8)

    def test_fallrohr_und_module(self):
        b,f = self.b,self.f
        rohr = [p for p in self.punkte('zink') if p[1]<0 and .6<p[2]<5.6]
        self.assertAlmostEqual((min(x for x,_,_ in rohr)+max(x for x,_,_ in rohr))/2,b['dachbruch']['fallrohrM'],delta=.02)
        self.assertAlmostEqual((min(y for _,y,_ in rohr)+max(y for _,y,_ in rohr))/2,
                               -b['breite']/2-b['rinne']['wandabstand'],delta=.02)
        glas = [r for s,r,_ in self.n.flaechen if s=='solarglas']
        self.assertEqual(len(glas),len(f['module']['felder']))
        for r in glas:
            for x,y,z in r:
                self.assertLess(x,b['laenge']+f['giebelM'])
                dach = b['traufe']+(b['breite']/2-abs(y))*self.steigung
                self.assertGreater(z,dach+.1)

    def test_bauteile(self):
        n = reihendach.dach(reihendach.lese())
        paare = reihendach.bauteile(n)
        self.assertEqual([k for k,_ in paare],['Satteldach','SatteldachMoos','SatteldachHolz'])
        self.assertEqual(sum(m.dreiecke for _,m in paare),n.dreiecke)
        self.assertEqual({s for s,_,_ in paare[0][1].flaechen},{'ziegel'})
        # Jede Holzfläche behält ihr Brett, sonst springt die Maserung.
        alt = [n.brett_uv(i) for i,f in enumerate(n.flaechen) if f[0] not in reihendach.GRUPPEN]
        holz = paare[2][1]
        self.assertEqual(alt,[holz.brett_uv(i) for i in range(len(holz.flaechen))])

    def test_gleicher_bau(self):
        # Blender-Szene und Übertragung bauen getrennt, beide müssen dasselbe Netz liefern.
        self.assertEqual(reihendach.dach(reihendach.lese()).flaechen,self.n.flaechen)


if __name__=='__main__':
    unittest.main()
