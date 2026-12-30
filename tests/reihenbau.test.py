"""1018 · Zusammenhängende Außenhaut, freie Einbauten und Übergänge ohne Blender."""
from __future__ import annotations

from collections import Counter
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools/hausbau'))
import bruch
import reihenspiel
import siedlung
from pruefung import kontakt, schneidet


def punkte(teil, stoff: str):
    return [p for k,r,_ in teil.netz.flaechen if k==stoff for p in r]


class Reihenbau(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b = reihenspiel.reihenbau()
        cls.stufen = []
        for i in range(3):
            haus = siedlung.baue(cls.b,i)
            statistik = siedlung.pruefe(haus)
            if statistik['dreiecke']>170_000:
                raise ValueError('Haus samt Efeu über 170.000 Dreiecken')
            cls.stufen.append([t for t in haus.teile if t.art not in ('Efeu','Rohrefeu')])
            del haus

    def test_schichten(self):
        for stufe in self.stufen:
            wand = stufe[0]
            # Jede Kante auf der Haut hat eine Gegenkante auch an den Stufen.
            kanten = Counter((r[i-1],r[i]) for _,r,_ in wand.netz.flaechen for i in range(len(r)))
            self.assertTrue(all(kanten[a,b]==kanten[b,a]==1 for a,b in kanten))
            for art in ('bruchkante','grobschnitt'):
                kante = punkte(wand,art)
                self.assertGreater(len(kante),100)
                self.assertEqual(kante,punkte(self.stufen[0][0],art))
            kern = punkte(wand,'ziegelkern')
            self.assertGreater(max(x for x,_,_ in kern)-min(x for x,_,_ in kern),.9)
            self.assertGreater(max(z for _,_,z in kern)-min(z for _,_,z in kern),1)
            self.assertTrue(all(3.77<x<5.86 and 2.76<z<6.13 and .02<=y<=.04 for x,y,z in kern))
            self.assertTrue(all(.008<=y<.026 for _,y,_ in punkte(wand,'unterputz')))
            h = bruch.karte('dorf11/red_brick_plaster_patch_02-hvr',1024,3)[::3]
            oben = max(h)
            for x,y,z in kern:
                wert = h[int(-z/1.64%1*1024)*1024+int(x/1.64%1*1024)]
                self.assertAlmostEqual(y,.026+.014*(1-wert/oben))

    def test_schutt_und_rinne(self):
        n = next(t for t in self.stufen[0] if t.art=='Putzstück')
        schutt = punkte(n,'brocken')
        self.assertEqual(min(z for _,_,z in schutt),0)
        self.assertTrue(all(x>3.77 and y<0 and z<=.026 for x,y,z in schutt))
        for stufe in self.stufen:
            dach = next(t for t in stufe if t.art=='Satteldach')
            self.assertTrue(punkte(dach,'moos'))
            # Ein Blatt liegt mit der Mittelader auf der untersten Rinnenfacette.
            laub = [r for s,r,_ in dach.netz.flaechen if s=='horn']
            self.assertGreater(len(laub),0)
            for x,y,z in {r[0] for r in laub}:
                g = self.b['rinne']
                rohr = self.b['dachbruch']['fallrohrM']
                self.assertGreater(abs(x-rohr),g['rohr'])
                self.assertAlmostEqual(z,self.b['traufe']-g['radius']+
                                      (abs(x-rohr)-self.b['laenge']+rohr)*g['gefaelle'])

    def test_schadensbreite_und_anschluss(self):
        # Bild 3 rechts, bruchPx. Ein halber Meter an der Rinne,
        # die volle Fensterbreite neben dem oberen Stock. Das Rohr
        # läuft vom Knie bis zur Bank rechts am Unterputz entlang.
        b = self.b
        rand = punkte(self.stufen[0][0],'bruchkante')
        traufe = b['traufe']-b['dach']['schalung']
        oben = [x for x,_,z in rand if z>=traufe-b['rinne']['radius']]
        self.assertGreater(max(oben)-min(oben),.5)
        bank = b['geschoss']+b['fenster']['bruestung']
        am_stock = [x for x,_,z in rand if bank<z<bank+b['fenster']['hoehe']]
        self.assertGreater(max(am_stock)-min(am_stock),b['fenster']['breite'])
        rohr = b['dachbruch']['fallrohrM']
        am_rohr = [z for x,_,z in rand if abs(x-rohr)<b['rinne']['wandabstand']]
        self.assertLess(min(am_rohr),bank+b['rinne']['wandabstand'])
        self.assertGreater(max(am_rohr),traufe-b['rinne']['knie'])
        nah,mittel,fern = (sum(t.netz.dreiecke for t in s) for s in self.stufen)
        self.assertGreater(nah,mittel)
        self.assertGreater(mittel,fern)
        self.assertLessEqual(fern,12_000)  # 3.000 Dreiecke für den Bewuchs lassen.

    def test_frontfenster(self):
        for stufe in self.stufen:
            wand = stufe[0]
            fenster = [t for t in stufe if t.art=='Fenster' and t.lage.ort[1]==wand.lage.ort[1]]
            self.assertEqual(len(fenster),3)
            for t in fenster:
                x,_,z = t.lage.ort
                f = self.b['fenster']
                frei = ((x-f['breite']/2,x+f['breite']/2),(0,self.b['mauer']),(z,z+f['hoehe']))
                self.assertFalse(any(schneidet(frei,r) for _,r,_ in wand.netz.flaechen))
                rechts = x==self.b['achsen']['eingang'][-1]
                stock = punkte(t,'fensterholz' if rechts else 'brett')
                self.assertGreaterEqual(min(y for _,y,_ in stock),.14)
                self.assertEqual(len(punkte(t,'glas')),6*6*4 if rechts else 0)
                rest = next(r for r in stufe if r.art=='Fensterrest' and r.lage==t.lage)
                self.assertFalse(punkte(rest,'glas'))
                self.assertEqual(bool(punkte(rest,'altleinen')),rechts)
            self.assertTrue(any(t.art=='Raumgruppe' for t in stufe))

    def test_tuer(self):
        for stufe in self.stufen:
            tuer = next(t for t in stufe if t.art=='Türblatt')
            zarge = stufe[tuer.traeger[0]]
            self.assertAlmostEqual(max(y for x,y,z in punkte(zarge,'nagelfluh')),self.b['mauer'])
            self.assertTrue(any(kontakt(a,b) for k,a,_ in tuer.netz.flaechen if k=='eisen'
                                for stoff,b,_ in zarge.netz.flaechen if stoff=='holz'))
            self.assertTrue(any(t.art=='Vordach' for t in stufe))
            f = self.b['fenster']
            achse = self.b['tuer']['breite']/2-f['stock']
            rand = min(x for _,r,_ in tuer.netz.flaechen for x,_,_ in r)
            self.assertGreaterEqual(rand+achse,self.b['raum']['durchgangM'])
            nummern = {tuer.netz.werkstueck[i] for i,(k,_,_) in enumerate(tuer.netz.flaechen) if k=='brett'}
            self.assertEqual(len(nummern),self.b['tuer']['bohlen'])


if __name__=='__main__':
    unittest.main()
