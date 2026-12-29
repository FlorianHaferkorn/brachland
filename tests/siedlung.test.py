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

    def test_dachbruch_bis_zu_den_sparren(self):
        # Lot von oben durch ausgewählte Felder. Eine unversehrte Grundplatte
        # unter fehlenden Pfannen würde auch das offene Feld schneiden.
        b = self.b
        l = b['laenge']
        lauf = (b['breite']+b['ueberstand'])/2
        for a in self.stufen[:2]:
            dach = next(t.netz for t in a.teile if t.art=='Satteldach')
            def lot(spalte,reihe):
                x = spalte*l/19
                y = b['schraege']*(x-l/2)-lauf+reihe*(lauf-b['dach']['first'])/16
                raum = ((x-.001,x+.001),(y-.001,y+.001),(b['traufe'],b['first']))
                return {stoff for stoff,ring,_ in dach.flaechen if schneidet(raum,ring)}
            self.assertEqual(lot(8.5,3.5),set())
            self.assertEqual(lot(8.5,4.5),{'holz'})  # erhaltene Querlatte
            self.assertEqual(lot(9.5,3.5),{'holz'})  # mittlerer Sparren
            self.assertEqual(lot(6.5,3.5),{'brett'})
            self.assertEqual(lot(3.5,3.5),{'brett','ziegel'})
        self.assertEqual(self.stufen[0].anzahl['Vordach'],1)
        for t in self.stufen[0].teile:
            if t.art in ('Vordach','Satteldach'):
                self.assertTrue({'moos','ziegel'} <= {s for s,_,_ in t.netz.flaechen})

    def test_ausgerissene_bohlen(self):
        zahlen = [next(t.netz.dreiecke for t in a.teile if t.art=='Satteldach') for a in self.stufen]
        self.assertLessEqual(zahlen[0],7313+1350)
        self.assertEqual(zahlen[1:],[1453,28])
        b,d = self.b,self.b['dach']
        l = b['laenge']
        dx = l/19
        dy = math.hypot((b['breite']+b['ueberstand'])/2-d['first'],
                        b['first']-d['first']-d['falz']/2-b['traufe'])/16
        rand = d['ortgang']+d['sparren']/2
        anzahl = math.ceil(l/d['abstand'])
        achsen = [rand+i*(l-2*rand)/anzahl for i in range(anzahl+1)]
        for j,reihe in enumerate(b['dachbruch']['reihen']):
            if 'x' not in reihe:
                continue
            n = siedlung.Netz(b,0,'heil','Bruchprobe')
            siedlung.dachausbruch(n,reihe,j,dx,dy)
            anfaenge = sorted({nr for nr,_,_ in n.brettteile.values()})
            self.assertEqual(len(anfaenge),4)
            enden = []
            for start,ende in zip(anfaenge,anfaenge[1:]+[len(n.flaechen)]):
                kanten = []
                for i in range(start,ende):
                    stoff,ring,uv = n.flaechen[i]
                    kanten.extend(zip(ring,ring[1:]+ring[:1]))
                    if stoff=='brett' and all(z==0 for x,y,z in ring):
                        self.assertEqual(n.brett_uv(i)[0],start)
                        for (x,y,z),(u,v) in zip(ring,uv):
                            self.assertAlmostEqual(v,x if len(enden)%2==0 else l-x)
                # Geschlossener Körper, alle Kanten paarweise gegenläufig.
                self.assertCountEqual(kanten,[(q,p) for p,q in kanten])
                self.assertEqual({p[2] for p,q in kanten},{-d['schalung'],0})
                schnitt = {p[0] for p,q in kanten if 0<p[0]<l}
                self.assertGreater(len(schnitt),2)
                links = len(enden)%2==0
                wurzel = min(schnitt) if links else max(schnitt)
                self.assertAlmostEqual(wurzel,dx*(reihe.index('x') if links else reihe.rindex('x')+1))
                self.assertGreaterEqual(sum((x<wurzel if links else x>wurzel) for x in achsen),2)
                enden.append(max(schnitt) if links else min(schnitt))
            for links,rechts in zip(enden[::2],enden[1::2]):
                self.assertLess(links,rechts)

    def test_rinne_und_fallrohr(self):
        b = self.b
        dach = next(t.netz for t in self.stufen[0].teile if t.art=='Satteldach')
        zink = [p for stoff,ring,_ in dach.flaechen if stoff=='zink' for p in ring if p[1]<0]
        g,x = b['rinne'],b['dachbruch']['fallrohrM']
        # Senkrechter Rohrabschnitt, vor der Wand. Die Scherung entlang der
        # Traufe darf die Achse des Fallrohrs nicht aus dem Lot schieben.
        rohr = hülle(p for p in zink if .6<p[2]<6)
        self.assertAlmostEqual(sum(rohr[0])/2,x)
        self.assertAlmostEqual(rohr[0][1]-rohr[0][0],2*g['rohr'])
        self.assertAlmostEqual(sum(rohr[1])/2,-b['breite']/2-g['wandabstand'])
        self.assertGreater(rohr[2][1]-rohr[2][0],4)
        def rand(u):
            return max(z for a,_,z in zink if abs(a-u)<1e-8)
        for ende in (0,b['laenge']):
            self.assertAlmostEqual((rand(ende)-rand(x))/abs(ende-x),g['gefaelle'])

    def test_falscher_dachzuschnitt(self):
        for fehler in ({'reihen':['x']},{'fallrohrM':0}):
            b = dict(self.b,dachbruch={**self.b['dachbruch'],**fehler})
            n = siedlung.Netz(b,0,'heil','Probe')
            with self.assertRaisesRegex(ValueError,'Dachbruch|Fallrohr'):
                siedlung.dach(n)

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

    def test_blick_durchs_haus(self):
        for a in self.stufen[:2]:
            decke = next(t for t in a.teile if t.art=='Geschossdecken')
            z = {round(p[2],4) for r in flaechen(decke) for p in r}
            self.assertTrue({0,self.b['geschoss'],self.b['traufe']-self.b['dach']['schalung']} <= z)
            for t in a.teile:
                if t.art=='Fenster':
                    # Der innere Rand bleibt, aber keine dunkle Platte versperrt den Durchblick.
                    for stoff,ring,_ in t.netz.flaechen:
                        if stoff=='dunkel':
                            self.assertFalse(schneidet(((-.02,.02),(.44,.46),(.6,.7)),ring))

    def test_aufwuchs_am_rohr(self):
        a = self.stufen[0]
        t = next(t for t in a.teile if t.art=='Rohrefeu')
        self.assertAlmostEqual(min(z for r in flaechen(t) for x,y,z in r),0)
        grenze = self.b['rinne']['rohr']-self.b['rinne']['wandabstand']
        for _,ring,_ in t.netz.flaechen:
            (x,u),(v,w),(z,h) = hülle(ring)
            self.assertGreater(v,grenze)
            self.assertGreater(x,3.97)
            self.assertFalse(x<5.758 and 4.342<u and z<2.2 and .88<h)

    def test_schichten_an_beiden_waenden(self):
        for art in ('Giebelbruch','Putzbruch'):
            self.assertEqual(self.stufen[0].anzahl[art],1)
            self.assertFalse(any(a.anzahl[art] for a in self.stufen[1:]))
            n = next(t.netz for t in self.stufen[0].teile if t.art==art)
            self.assertEqual({s for s,_,_ in n.flaechen},{'putz','kalk','unterputz','bruchkante','ziegelkern'})
            self.assertEqual({round(y,4) for s,r,_ in n.flaechen if s=='bruchkante'
                              for x,y,z in r},{0,.008,.026})
            for stoff,ring,_ in n.flaechen:
                if stoff=='ziegelkern':
                    for _,y,_ in ring:
                        self.assertAlmostEqual(y,.026)
                if stoff in ('putz','unterputz','ziegelkern'):
                    # Kein umgeklapptes Dreieck an einem gezackten Rand.
                    for i in range(2,len(ring)):
                        self.assertLess(kreuz(minus(ring[i-1],ring[0]),minus(ring[i],ring[0]))[1],0)

    def test_seitentriebe(self):
        a = self.stufen[0]
        t = next(t for t in a.teile if t.art=='Seitentriebe')
        self.assertEqual(a.teile[t.traeger[0]].art,'Efeu')
        self.assertFalse(any(a.anzahl['Seitentriebe'] for a in self.stufen[1:]))
        self.assertGreater(sum(s=='efeu' for s,_,_ in t.netz.flaechen),1354*6)
        for _,ring,_ in t.netz.flaechen:
            (x,u),(v,w),(z,h) = hülle(ring)
            self.assertTrue(0<x and w<0 and z>0)
            for l,r,unten,oben in [(.442,1.858,.88,2.2),(2.23,3.97,0,2.57),(2.392,3.808,4.195,5.515)]:
                self.assertFalse(x<r and l<u and z<oben and unten<h)

    def test_diele_mit_durchgang(self):
        for a in self.stufen[:2]:
            t = next(t for t in a.teile if t.art=='Raumgruppe')
            frei = ((2.9,3.3),(-5.3,-1.7),(.1,2.1))
            self.assertFalse(any(schneidet(frei,r) for r in flaechen(t)))
            # Die Querwand schließt den seitlichen Raum auch oben ab.
            for h in (1.5,1.5+self.b['geschoss']):
                wand = ((1.,1.2),(-2.2,-2.),(h,h+.1))
                self.assertTrue(any(schneidet(wand,r) for r in flaechen(t)))
        b = dict(self.b,raum=dict(self.b['raum'],tiefeM=2.4-self.b['mauer']))
        with self.assertRaisesRegex(ValueError,'Querwand trifft Fenster'):
            siedlung.innenwaende(siedlung.Netz(b,0,'heil','Probe'))

    def test_fluegel_und_vorhaenge(self):
        def reste(a):
            return [t for t in a.teile if t.art=='Fensterrest']
        teile = reste(self.stufen[0])
        self.assertEqual(len(teile),7)
        self.assertFalse(any(reste(a) for a in self.stufen[1:]))
        stoffe = [{k for k,_,_ in t.netz.flaechen} for t in teile]
        self.assertTrue(all('eisen' in s for s in stoffe))
        self.assertEqual(sum('altleinen' in s for s in stoffe),6)
        for t in teile:
            rahmen = [p for k,r,_ in t.netz.flaechen if k=='brett' for p in r]
            if rahmen:
                self.assertGreater(max(p[1] for p in rahmen),self.b['mauer'])
        self.assertEqual(sum('brett' in s for s in stoffe),3)

    def test_gegenfluegel_mit_freiem_blick(self):
        front = {}
        for t in self.stufen[0].teile:
            if t.art!='Fensterrest':
                continue
            glas = [r for k,r,_ in t.netz.flaechen if k=='glas']
            if glas:
                front[t.lage.ort[0]] = t,glas
        self.assertEqual(set(front),{1.15,3.10})
        for x,(teil,glas) in front.items():
            self.assertAlmostEqual(teil.lage.ort[1],-self.b['breite']/2)
            self.assertEqual(len(glas),18)
            offen = -1 if x==1.15 else 1
            felder = set()
            for i in range(0,18,6):
                (l,r),(v,h),(u,o) = hülle([p for ring in glas[i:i+6] for p in ring])
                self.assertAlmostEqual(h-v,.004)
                self.assertGreater(r-l,.50)
                self.assertLess(offen*(r+l),0)
                felder.add((u,o))
            self.assertEqual(len(felder),3)
            for unten,oben in zip(sorted(felder),sorted(felder)[1:]):
                self.assertAlmostEqual(oben[0]-unten[1],self.b['fenster']['sprosse'])
            blick = ((offen*.13-.05,offen*.13+.05),(0,.75),(.3,1.))
            self.assertFalse(any(schneidet(blick,r) for _,r,_ in teil.netz.flaechen))

    def test_ueberhaenge(self):
        v = self.b['efeu']
        t = next(t for t in self.stufen[0].teile if t.art=='Rohrefeu')
        ansatz = {r[0] for k,r,_ in t.netz.flaechen if k=='efeu'}
        for x,z,dx in v['ueberhangM']:
            self.assertTrue(any([x,z] in tr for tr in v['rohrM']))
            self.assertIn((x+dx*3/3,-v['trieb']*4,z-3*v['blatt']),ansatz)
        self.assertTrue(any(x<4.3 and z>3 for x,z,_ in v['ueberhangM']))

    def test_schafgarbe_am_wegrand(self):
        n = siedlung.Netz(self.b,0,'heil','Schafgarbe')
        siedlung.schafgarbe(n)
        horste = self.b['saum']['horste']
        self.assertEqual(sum(k=='weiss' for k,_,_ in n.flaechen),len(horste)*4*15*7*5)
        seiten = set()
        for k,ring,_ in n.flaechen:
            for x,y,z in ring:
                weg = self.b['tuer']['x']+max(0,-y-self.b['breite']/2-1)*.52
                self.assertGreater(abs(x-weg),1.02)
                seiten.add(x>weg)
                if k=='weiss':
                    self.assertTrue(.52<=z<=.78)
                    self.assertAlmostEqual(math.dist(ring[0][:2],ring[1][:2]),.003)
        self.assertEqual(seiten,{True,False})

    def test_fahrt_auf_augenhoehe(self):
        kameras = self.b['kameras']
        f = siedlung.kamerafahrt(kameras)
        self.assertEqual(list(f),[f'{i:03d}' for i in range(72)])
        for i,(ort,blick,mm) in enumerate(f.values()):
            self.assertAlmostEqual(ort[2],1.58)
            self.assertEqual(mm,kameras['ganz' if i<36 else 'nah'][2])
            if i%36:
                alt = f[f'{i-1:03d}'][0]
                self.assertTrue(.11 < math.dist(alt,ort) < .16)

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
