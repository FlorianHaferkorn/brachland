"""D1720/D1721 · Bauprobe am tatsächlichen Zuschnitt, ohne bpy."""
from __future__ import annotations

import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools/hausbau'))
import siedlung
from netz import Lage, kreuz, minus, einheit, Z
from pruefung import hülle, kontakt, nah, schneidet, skalar


def flaechen(teil):
    for _,ring,_ in teil.netz.flaechen:
        yield [teil.lage.punkt(p) for p in ring]


class Reihenende(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b = siedlung.lese()
        cls.stufen = [siedlung.baue(cls.b,i) for i in range(3)]

    def test_ring_first_und_traufe(self):
        # Winkel der OSM-Kante 0→3 im Ost/Süd-System, unabhängig vom Dach.
        self.assertAlmostEqual(self.b['breite'],12.19755,places=4)
        self.assertAlmostEqual(self.b['laenge'],6.21530,places=4)
        for a in self.stufen:
            dach = next(t for t in a.teile if t.art=='Satteldach')
            haut = [p for stoff,ring,_ in dach.netz.flaechen if stoff=='ziegel' for p in ring]
            self.assertAlmostEqual(min(z for x,y,z in haut),6.63)
            self.assertAlmostEqual(max(z for x,y,z in haut),8.87)
            first = sorted((x,y) for x,y,z in haut if abs(z-8.87)<1e-8)
            dx,dy = minus(first[-1],first[0])
            self.assertGreater(dx,5.8)
            self.assertAlmostEqual(152.49687077-90-math.degrees(math.atan2(dy,dx)),57.8,places=5)
            self.assertAlmostEqual(min(x for x,y,z in haut),0)
            self.assertAlmostEqual(max(x for x,y,z in haut),self.b['laenge'])

    def test_brandwand_und_stufen(self):
        zahlen = [siedlung.pruefe(a)['dreiecke'] for a in self.stufen]
        self.assertGreater(zahlen[0],zahlen[1])
        self.assertGreater(zahlen[1],zahlen[2])
        for a in self.stufen:
            self.assertEqual(a.anzahl['Fenster'],13)
            self.assertEqual(a.anzahl['Haustuer'],1)
            self.assertEqual(a.anzahl['Mauer'],4)
            self.assertEqual(sum(l.achsen[1]==(-1,0,0) for l,*_ in a.oeffnungen),6)
            self.assertFalse(any(l.achsen[1]==(1,0,0) for l,*_ in a.oeffnungen))
            for teil in a.teile:
                if teil.art!='Mauer' or teil.netz.seite!='west':
                    continue
                wand = [p for ring in flaechen(teil) for p in ring]
                self.assertAlmostEqual(min(p[0] for p in wand),0)
                self.assertAlmostEqual(max(p[0] for p in wand),self.b['mauer'])

    def test_kontakt_und_laibungen(self):
        for a in self.stufen[:2]:
            netze = [[(hülle(r),r) for r in flaechen(t)] for t in a.teile]
            for teil,netz in zip(a.teile,netze):
                if teil.traeger==(None,):
                    self.assertAlmostEqual(min(h[2][0] for h,_ in netz),0)
                else:
                    for nr in teil.traeger:
                        self.assertTrue(any(kontakt(p,q) for hp,p in netz for hq,q in netze[nr]
                                            if nah(hp,hq)),teil.art)
            for i,(ort,w,h,d) in enumerate(a.oeffnungen):
                raum = hülle([ort.punkt((-w/2,0,0)),ort.punkt((w/2,d,h))])
                for t,netz in zip(a.teile,netze):
                    if t.fuellung!=i:
                        self.assertFalse(any(schneidet(raum,r) for hr,r in netz if nah(raum,hr,-1e-6)),t.art)

    def test_bruch_und_flaechen(self):
        a = self.stufen[0]
        self.assertEqual(a.anzahl['Putzstück'],3)
        bruch = next(t.netz for t in a.teile if t.art=='Putzbruch')
        self.assertEqual({round(y,4) for s,r,_ in bruch.flaechen if s=='bruchkante'
                          for _,y,_ in r},{0,.008,.026})
        for n in a.vorrat.values():
            for i,(stoff,ring,uv) in enumerate(n.flaechen):
                self.assertEqual(len(ring),len(uv))
                self.assertEqual(len(n.brett_uv(i)[1]),len(uv))
                self.assertGreater(math.hypot(*kreuz(minus(ring[1],ring[0]),minus(ring[2],ring[0]))),1e-12,stoff)

    def test_stock_scheiben_und_innenkante(self):
        for a in self.stufen[:2]:
            erhalten = set()
            for t in a.teile:
                if t.art != 'Fenster':
                    continue
                stoffe = {}
                for stoff,ring,_ in t.netz.flaechen:
                    stoffe.setdefault(stoff,[]).extend(ring)
                self.assertEqual(hülle(stoffe['dunkel']),((-.64,.64),(.45,.45),(0,1.32)))
                holz = 'fensterholz' if 'glas' in stoffe else 'brett'
                self.assertEqual(set(stoffe),{'dunkel','nagelfluh',holz} | ({'glas'} if holz=='fensterholz' else set()))
                tiefen = {round(y,4) for x,y,z in stoffe[holz]}
                self.assertTrue({.105,.117,.148,.195} <= tiefen)
                if 'glas' not in stoffe:
                    continue
                x,y,z = t.lage.ort
                erhalten.add((round(x,3),round(y,3),round(z,3)))
                glas = stoffe['glas']
                self.assertEqual({round(y,4) for x,y,z in glas},{.148,.152})
                self.assertEqual({round(x,4) for x,y,z in glas},{-.572,-.034,.034,.572})
                self.assertEqual(len(glas),2*6*4)
                self.assertTrue(any(abs(x)<.035 and y<.15 for x,y,z in stoffe[holz] if .1<z<1.24))
            self.assertEqual(erhalten,{(5.05,-6.099,.88),(6.215,-3.699,.88),
                                       (6.215,3.701,.88),(6.215,.001,4.195)})

    def test_efeu_vom_boden_bis_zur_traufe(self):
        self.assertFalse(self.stufen[2].anzahl['Efeu'])
        for a in self.stufen[:2]:
            t = next(t for t in a.teile if t.art=='Efeu')
            self.assertEqual(a.teile[t.traeger[0]].netz.seite,'sued')
            rinde = [p for m,r,_ in t.netz.flaechen if m=='rinde' for p in r]
            self.assertAlmostEqual(min(z for x,y,z in rinde),0)
            self.assertGreater(max(y for x,y,z in rinde),self.b['putz']['welle'])
            blatt = [r for m,r,_ in t.netz.flaechen if m=='efeu']
            self.assertEqual(len(blatt),1354*(2 if a.stufe else 6))
            self.assertTrue(all(y<0 for r in blatt for x,y,z in r))
            self.assertGreater(max(z for r in blatt for x,y,z in r),6.4)
            # Freiraum auch vor der Fassade, einschließlich Bank und Vordach.
            frei = [(.442,1.858,.88,.93),(.51,1.79,.93,2.2),
                    (2.23,3.97,0,2.57),(2.392,3.808,4.195,5.515)]
            for _,ring,_ in t.netz.flaechen:
                (x,u),_,(z,h) = hülle(ring)
                self.assertGreater(x,0)
                for links,rechts,unten,oben in frei:
                    self.assertFalse(x<rechts and u>links and z<oben and h>unten,(x,u,z,h))

            # Jeder Blattgrund liegt auf der Achse eines angeschlossenen Triebs.
            achsen = []
            verbunden = set()
            for tr in self.b['efeu']['triebeM']:
                self.assertTrue(tuple(tr[0]) in verbunden or tr[0][1]==0)
                verbunden.update(map(tuple,tr))
                achsen.extend(zip(tr,tr[1:]))
            ansatz = {(x,z) for r in blatt for x,y,z in r if abs(y+.017)<1e-9}
            self.assertEqual(len(ansatz),1354)
            for p in ansatz:
                self.assertTrue(any(abs(math.dist(u,p)+math.dist(p,v)-math.dist(u,v))<1e-10
                                    for u,v in achsen))

    def test_bildausschnitt(self):
        for name,(ort,ziel,mm) in self.b['kameras'].items():
            blick = einheit(minus(ziel,ort))
            rechts = einheit(kreuz(blick,Z))
            oben = kreuz(rechts,blick)
            for t in self.stufen[0].teile:
                if name=='nah' and t.art not in ('Haustuer','Putzbruch','Putzstück'):
                    continue
                for ring in flaechen(t):
                    for p in ring:
                        v = minus(p,ort)
                        halb = skalar(v,blick)*18/mm
                        self.assertLess(abs(skalar(v,rechts)),halb)
                        self.assertLess(abs(skalar(v,oben)),halb*853/1280)

    def test_ueberstand_verboten(self):
        a = siedlung.baue(self.b,2)
        a.teile[-1].lage = Lage((-.001,0,0))
        with self.assertRaisesRegex(ValueError,'Satteldach'):
            siedlung.pruefe(a)


if __name__ == '__main__':
    unittest.main()
