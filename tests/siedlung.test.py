"""D1720/D1721 · Bauprobe am tatsächlichen Zuschnitt, ohne bpy."""
from __future__ import annotations

import math
import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools/hausbau'))
import siedlung
import reihenspiel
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

    def test_haftwurzeln_und_blattgruppen(self):
        def mitte(ring):
            return tuple(round(sum(k)/len(k),10) for k in zip(*ring))

        def durchstoss(p,q):
            # Lot auf die wirklichen Dreiecke, auch im abgesenkten Ziegelfeld.
            x,y,z = p
            for (a,b,c),(d,e,f),(g,h,i) in wand:
                det = (d-a)*(i-c)-(g-a)*(f-c)
                if abs(det)<1e-12:
                    continue
                u = ((x-a)*(i-c)-(g-a)*(z-c))/det
                v = ((d-a)*(z-c)-(x-a)*(f-c))/det
                if min(u,v,1-u-v)>=-1e-9 and y<b+u*(e-b)+v*(h-b)<q[1]:
                    return True
            return False

        for haus in self.stufen[:2]:
            wand = [(r[0],r[j-1],r[j]) for t in haus.teile
                    if t.art in ('Mauer','Putzbruch') and t.lage.ort==(0,-self.b['breite']/2,0)
                    for _,r,_ in t.netz.flaechen for j in range(2,len(r))]
            knoten = set()
            for t in haus.teile:
                if t.art not in ('Efeu','Rohrefeu','Seitentriebe'):
                    continue
                rinde = [r for m,r,_ in t.netz.flaechen if m=='rinde']
                if t.art!='Seitentriebe':
                    # Stammfuß, dann die Deckel jedes Stabs in Wachstumsrichtung.
                    self.assertEqual({z for _,_,z in rinde[0]},{0})
                    self.assertAlmostEqual(hülle(rinde[0])[0][1]-hülle(rinde[0])[0][0],.10)
                    knoten.add(mitte(rinde[1]))
                    rinde = rinde[10:]
                haupttrieb = self.b['efeu'].get('gruppen') and not haus.stufe and t.art!='Seitentriebe'
                if not haupttrieb:
                    self.assertEqual(len(rinde)%5,0)
                haft = set()
                j = 0
                while j<len(rinde):
                    # In der Kernlaubprobe hat der alte Haupttrieb sechs Mantelflächen.
                    seiten = len(rinde[j])
                    self.assertIn(seiten,(3,6) if haupttrieb else (3,))
                    self.assertEqual(len(rinde[j+1]),seiten)
                    p,q = map(mitte,rinde[j:j+2])
                    j += seiten+2
                    self.assertIn(p,knoten)
                    if q[1]>0:
                        self.assertTrue(durchstoss(p,q),(p,q))
                        haft.add(p)
                    else:
                        knoten.add(q)
                self.assertEqual(j,len(rinde))
                if t.art!='Seitentriebe':
                    tr = self.b['efeu']['triebeM' if t.art=='Efeu' else 'rohrM'][0]
                    self.assertTrue(all((x,-self.b['efeu']['trieb'],z) in haft for x,z in tr[1:]))
                    continue
                laub = [r for m,r,_ in t.netz.flaechen if m=='efeu']
                self.assertEqual(len(laub),len(rinde)//5*3*6)
                for j in range(0,len(laub),6):
                    grund = laub[j][0]
                    self.assertEqual(tuple(round(x,10) for x in grund),mitte(rinde[j//18*5+1]))
                    punkte = set(p for r in laub[j:j+6] for p in r)
                    self.assertEqual(len(punkte),8)
                    self.assertTrue(.04<=max(math.dist(grund,p) for p in punkte)<=.12)
                    for a,b,c in laub[j:j+6]:
                        self.assertLess(kreuz(minus(b,a),minus(c,a))[1],0)

    def test_grenzen_der_eingangswand(self):
        b = self.b
        for haus in self.stufen[:2]:
            for t in haus.teile:
                if t.art not in ('Efeu','Rohrefeu','Seitentriebe'):
                    continue
                for _,ring,_ in t.netz.flaechen:
                    (x,u),(y,_),(z,h) = hülle(ring)
                    self.assertTrue(0<x<=u<b['laenge'] and 0<=z<=h<b['traufe']-b['rinne']['radius'])
                    if u>b['dachbruch']['fallrohrM']-b['rinne']['rohr']:
                        self.assertGreater(y,b['rinne']['rohr']-b['rinne']['wandabstand'])
                    for l,r,unten,oben in [(2.23,3.97,0,2.57),(4.342,5.758,.88,2.2),
                                           (.442,1.858,.88,.93),(.51,1.79,.93,2.2),(2.392,3.808,4.195,5.515)]:
                        self.assertFalse(x<r and l<u and z<oben and unten<h,(t.art,ring))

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


class Bewuchs1018(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b = reihenspiel.zuschnitt(bewuchs16=True)
        cls.stufen = [siedlung.baue(cls.b,i) for i in range(3)]

    test_haftwurzeln_und_blattgruppen = Reihenende.test_haftwurzeln_und_blattgruppen
    test_grenzen_der_eingangswand = Reihenende.test_grenzen_der_eingangswand
    test_brandwand_und_stufen = Reihenende.test_brandwand_und_stufen
    test_ueberhaenge = Reihenende.test_ueberhaenge

    def test_offene_gabel(self):
        alt = reihenspiel.zuschnitt()
        self.assertEqual(alt,siedlung.lese())
        self.assertEqual({k:v for k,v in self.b.items() if k!='efeu'},
                         {k:v for k,v in alt.items() if k!='efeu'})
        for art in ('triebeM','rohrM'):
            knoten = set()
            for i,tr in enumerate(self.b['efeu'][art]):
                if i:
                    self.assertIn(tuple(tr[0]),knoten)
                else:
                    self.assertEqual(tr[0][1],0)
                    knoten.add(tuple(tr[0]))
                for p in tr[1:]:
                    self.assertNotIn(tuple(p),knoten)
                    knoten.add(tuple(p))
            self.assertLess(len(knoten)-1,sum(len(tr)-1 for tr in alt['efeu'][art]))
        for a in self.stufen[:2]:
            # Rechts bleiben Sockel und Außenkante ab Fenstermitte frei.
            rechts = [p for t in a.teile if t.art in ('Rohrefeu','Seitentriebe')
                      for _,ring,_ in t.netz.flaechen for p in ring if p[0]>self.b['tuer']['x']]
            self.assertTrue(all(x<self.b['achsen']['eingang'][-1] or z>2.2 for x,_,z in rechts))
            self.assertTrue(any(x<3.97 and z>2.57 for x,_,z in rechts))
            self.assertTrue(any(x>5.05 and z>2.57 for x,_,z in rechts))


class Kernlaub1018(Bewuchs1018):
    @classmethod
    def setUpClass(cls):
        cls.b = reihenspiel.zuschnitt(kernlaub=True)
        cls.stufen = [siedlung.baue(cls.b,i) for i in range(3)]

    def test_isolierung_und_besatz(self):
        self.assertNotIn('gruppen',reihenspiel.zuschnitt(bewuchs16=True)['efeu'])
        with self.assertRaises(ValueError):
            reihenspiel.zuschnitt(bewuchs16=True,kernlaub=True)
        v = self.b['efeu']
        for art,teil in [('triebeM','Efeu'),('rohrM','Rohrefeu')]:
            reihen = v['gruppen'][art]
            self.assertEqual(set(''.join(reihen)),set('-srbk'))
            self.assertTrue(reihen[0].startswith('--'))
            anzahl = sum({'-':0,'s':1,'r':3,'b':9,'k':12}[k] for k in ''.join(reihen))
            for haus in self.stufen[:2]:
                netz = next(t.netz for t in haus.teile if t.art==teil)
                laub = [r for m,r,_ in netz.flaechen if m=='efeu']
                zusatz = 9*len(v['ueberhangM']) if art=='rohrM' and not haus.stufe else 0
                self.assertEqual(len(laub),(anzahl+zusatz)*(2 if haus.stufe else 6))
                self.assertTrue(all(p[2]>.22 for r in laub for p in r))
                if not haus.stufe:
                    self.assertTrue(any(m=='rinde' and len(r)==6 for m,r,_ in netz.flaechen))
        for haus in self.stufen[:2]:
            enden = {tuple(round(sum(k)/len(k),6) for k in zip(*ring))
                     for t in haus.teile if t.art in ('Efeu','Rohrefeu')
                     for m,ring,_ in t.netz.flaechen if m=='rinde' and len(ring)==3}
            for x,z,d in v['gruppen']['kreuzungenM']:
                self.assertIn((x,-d,z),enden)
        frei = next(t.netz for t in self.stufen[0].teile if t.art=='Seitentriebe')
        for links in (True,False):
            tiefe = [-y for m,r,_ in frei.flaechen if m=='efeu'
                     for x,y,z in r if (x<self.b['tuer']['x'])==links]
            self.assertTrue(.20<max(tiefe)<.30)


class Trauflaub1018(Bewuchs1018):
    @classmethod
    def setUpClass(cls):
        cls.b = reihenspiel.zuschnitt(trauflaub=True)
        cls.stufen = [siedlung.baue(cls.b,i) for i in range(3)]

    def test_aussenholz_und_einzelblaetter(self):
        a = self.b['efeu']['aussenlaub']
        self.assertEqual((a['laengeM'],a['breiteM']),(.115,.07))
        self.assertEqual(len(a['zweigeM']),100)
        kanten = {((x,z),(u,h)) for x,z,u,h,_ in a['zweigeM']}
        # EG-Laibung, Unterkante am Quertrieb und die Gabeln der Krone.
        for zug in [
            [(.24,1.13),(.38,1.36),(.37,1.53),(.3,1.84)],
            [(1.17,3.51),(1.12,3.83),(1.45,3.81),(1.73,3.87),(1.97,3.93)],
            [(.76,4.68),(.6,4.88)],
            [(.76,4.68),(.97,4.96),(.93,5.35),(1.13,5.54),(1.03,5.68),(1.26,5.92),(1.4,6.12)],
            [(1.21,6.42),(1.54,6.37),(1.73,6.14)],
        ]:
            self.assertTrue(set(zip(zug,zug[1:])) <= kanten)
        for haus in self.stufen[:2]:
            netz = next(t.netz for t in haus.teile if t.art=='Efeu')
            pro_blatt,besatz = (2,4) if haus.stufe else (6,12)
            laub = [r for m,r,_ in netz.flaechen if m=='efeu']
            innen = sum({'-':0,'s':1,'r':3,'b':9,'k':12}[k]
                        for k in ''.join(self.b['efeu']['gruppen']['triebeM']))
            self.assertEqual(len(laub),(innen+100*besatz)*pro_blatt)
            # Helle Einzüge über dem EG-Sturz und zwischen Krone und Diagonale.
            for l,r,u,o in [(.92,1.18,2.71,2.84),(1.41,1.62,5.55,5.85)]:
                self.assertFalse(any(l<x<r and u<z<o for ring in laub for x,_,z in ring))
            grund = [tuple(round(k,8) for k in r[0])
                     for r in laub[-100*besatz*pro_blatt::pro_blatt]]
            for i in range(100):
                self.assertEqual(len(set(grund[i*besatz:(i+1)*besatz])),besatz)
            if not haus.stufe:
                nah = grund
            else:
                self.assertEqual(grund,nah[2::3])

    def test_wechsel_zur_traufe(self):
        alt = reihenspiel.zuschnitt(trauflaub=True)
        alt['efeu']['aussenlaub']['wechselM'] = []
        for haus in self.stufen[:2]:
            vorher = siedlung.Netz(alt,haus.stufe,'heil','Efeu')
            siedlung.efeu(vorher)
            jetzt = next(t.netz for t in haus.teile if t.art=='Efeu')
            self.assertEqual([m for m,_,_ in vorher.flaechen],[m for m,_,_ in jetzt.flaechen])
            pro_blatt = 2 if haus.stufe else 6
            def ansatz(n):
                return [ring[0] for m,ring,_ in n.flaechen if m=='efeu'][::pro_blatt]
            versetzt = [(p,q) for p,q in zip(ansatz(vorher),ansatz(jetzt)) if p!=q]
            self.assertEqual(len(versetzt),48 if haus.stufe else 144)
            for (x,_,z),(u,y,h) in versetzt:
                self.assertTrue(x<=2.04 and 2.4<=z<=5.515)
                self.assertTrue(0<u<=2.43 and 5.64<h<=6.48)
                self.assertAlmostEqual(y,-self.b['efeu']['trieb'])

    def test_kontur_und_sockel(self):
        alt = reihenspiel.zuschnitt(kernlaub=True)['efeu']
        self.assertNotIn('aussenlaub',alt)
        with self.assertRaises(ValueError):
            reihenspiel.zuschnitt(kernlaub=True,trauflaub=True)
        v = self.b['efeu']
        self.assertEqual(v['rohrM'],alt['rohrM'])
        self.assertEqual(v['gruppen']['rohrM'],alt['gruppen']['rohrM'])
        for haus in self.stufen[:2]:
            netz = next(t.netz for t in haus.teile if t.art=='Efeu')
            laub = [r for m,r,_ in netz.flaechen if m=='efeu']
            spitzen = {(x,-d,z) for _,_,x,z,d in v['aussenlaub']['zweigeM']}
            ansatz = {tuple(round(k,8) for k in r[0]) for r in laub}
            self.assertTrue(spitzen <= ansatz)
            # Putz unter der Diagonale und zwischen den zwei Quertrieben.
            for l,r,u,o in [(1.89,2.25,4.34,5.04),(1.35,1.78,2.72,3.55)]:
                self.assertFalse(any(l<x<r and u<z<o for ring in laub for x,_,z in ring))
            self.assertTrue(all(-.30<y<0 and z>0 for ring in laub for _,y,z in ring))
            self.assertTrue(any(x<.5 and z<.05 and y<-.15 for ring in laub for x,y,z in ring))
            # Kein blattloses Höhenband im Kern zwischen Fuß und Traufe.
            for i in range(1,65):
                self.assertTrue(any(x<1.2 and i/10<=z<(i+1)/10 for x,_,z in ansatz),i)
            for x,z in [(.14,.14),(1.25,.16),(.38,2.06),(1.17,3.51),(1.21,6.42)]:
                self.assertTrue(any(math.hypot(u-x,h-z)<.04 for u,_,h in ansatz))
        self.assertFalse(self.stufen[2].anzahl['Efeu'])


class Ranklaub303(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b = reihenspiel.zuschnitt(ranklaub303=True)
        cls.stufen = [siedlung.baue(cls.b,i) for i in range(3)]

    test_haftwurzeln_und_blattgruppen = Reihenende.test_haftwurzeln_und_blattgruppen
    test_grenzen_der_eingangswand = Reihenende.test_grenzen_der_eingangswand
    test_brandwand_und_stufen = Reihenende.test_brandwand_und_stufen

    def test_getrennte_probe(self):
        with self.assertRaises(ValueError):
            reihenspiel.zuschnitt(ranklaub303=True,ecklaub34=True)
        self.assertNotIn('ecklaub34',self.b['efeu'])
        for option in ({},{'ecklaub34':True},{'trauflaub':True}):
            self.assertNotIn('ranklaub303',reihenspiel.zuschnitt(**option)['efeu'])
        self.assertFalse(self.stufen[2].anzahl['Efeu'])

    def test_ansatz_und_wiederholung(self):
        import ranklaub303
        from netz import Netz

        # Wirkliche Stabdeckel und Blattbasen der Ergänzung, ohne Altlaub.
        def mitte(ring):
            return tuple(round(sum(k)/len(k),10) for k in zip(*ring))

        v = self.b['efeu']
        for stufe in (0,1):
            n = Netz(self.b,stufe,'heil','')
            ranklaub303.baue(n,siedlung.efeublatt)
            knoten = {(x,-v['trieb'],z) for x,z in v['triebeM'][0]}
            rinde = [r for m,r,_ in n.flaechen if m=='rinde']
            aeste = []
            for j in range(0,len(rinde),5):
                p,q = map(mitte,rinde[j:j+2])
                self.assertIn(p,knoten)
                if q[1]<0:
                    self.assertNotIn(q,knoten)
                    knoten.add(q)
                    aeste.append((p,q))
            self.assertTrue(any(x>3.45 and z>6.3 for x,_,z in knoten))
            self.assertTrue(any(x>2.85 and 3.8<z<4.19 for x,_,z in knoten))
            self.assertTrue(any(2.2<x<2.39 and z>4.5 for x,_,z in knoten))
            laub = [r for m,r,_ in n.flaechen if m=='efeu']
            schritt = 1 if stufe else 18  # drei Faltblätter zu je sechs Flächen
            grund = [r[0] for r in laub[::schritt]]
            self.assertEqual(len(laub),len(grund)*schritt)
            self.assertEqual(len(set(grund)),len(grund))
            for i,g in enumerate(grund):
                for ring in laub[i*schritt:(i+1)*schritt:6]:
                    self.assertEqual(g,ring[0])
                self.assertTrue(any(abs(math.dist(p,g)+math.dist(g,q)-math.dist(p,q))<1e-10
                                    for p,q in aeste),g)
            if not stufe:
                nah = grund
            else:
                self.assertEqual(grund,nah)

            self.assertFalse(self.wiederholung(grund))

    @staticmethod
    def wiederholung(grund):
        # Sieben Basen in einer Flucht, auch diagonal. Die Endpunkte
        # bestimmen den Schritt, damit sich Rundungsfehler nicht addieren.
        punkte = {(round(x*1000),round(z*1000)) for x,_,z in grund}
        def belegt(x,z):
            return any((round(x)+i,round(z)+j) in punkte
                       for i in (-1,0,1) for j in (-1,0,1))
        for x,z in punkte:
            for u,h in punkte:
                if (u,h)<=(x,z) or math.hypot(u-x,h-z)>6*115:
                    continue
                if all(belegt(x+j*(u-x)/6,z+j*(h-z)/6) for j in (3,1,5,2,4)):
                    return True
        return False

    def test_reihen_erkennen(self):
        for dz in (0,.013,-.013):
            self.assertTrue(self.wiederholung([(.043*i,-.12,dz*i) for i in range(7)]))


class Laubinseln307(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b = reihenspiel.zuschnitt(laubinseln307=True)
        cls.stufen = [siedlung.baue(cls.b,i) for i in range(3)]

    test_haftwurzeln_und_blattgruppen = Reihenende.test_haftwurzeln_und_blattgruppen
    test_grenzen_der_eingangswand = Reihenende.test_grenzen_der_eingangswand
    test_brandwand_und_stufen = Reihenende.test_brandwand_und_stufen

    def test_isoliert(self):
        with self.assertRaises(ValueError):
            reihenspiel.zuschnitt(ranklaub303=True,laubinseln307=True)
        for option in ({},{'ecklaub34':True},{'trauflaub':True},{'ranklaub303':True}):
            self.assertNotIn('laubinseln307',reihenspiel.zuschnitt(**option)['efeu'])
        self.assertNotIn('ranklaub303',self.b['efeu'])
        self.assertNotIn('ecklaub34',self.b['efeu'])
        self.assertFalse(self.stufen[2].anzahl['Efeu'])

    def test_traeger_und_deckung(self):
        import laubinseln307
        import ranklaub303
        from netz import Netz

        def liegt_auf(g,p,q):
            return abs(math.dist(p,g)+math.dist(g,q)-math.dist(p,q))<1e-10

        def belegt(x,y,dreiecke):
            u = (x-232)*self.b['laenge']/230
            h = 4.195+(218-y)*((6.48-4.195)/84 if y<=218 else (4.195-2.20)/77)
            for ring in dreiecke:
                if all((c-a)*(h-b)>=(d-b)*(u-a)-1e-10
                       for (a,_,b),(c,_,d) in zip(ring,ring[1:]+ring[:1])):
                    return True
            return False

        for stufe in (1,0):
            alt = Netz(self.b,stufe,'heil','')
            neu = Netz(self.b,stufe,'heil','')
            ranklaub303.baue(alt,siedlung.efeublatt)
            laubinseln307.baue(neu,siedlung.efeublatt)
            def holz(n):
                return [r for m,r,_ in n.flaechen if m=='rinde']
            self.assertEqual(holz(alt),holz(neu))
            self.assertLessEqual(neu.dreiecke,alt.dreiecke)
            laub = [r for m,r,_ in neu.flaechen if m=='efeu']
            if stufe:
                kern = laub
                aeste = list(ranklaub303.holz(self.b))
                for g in set(r[0] for r in kern):
                    self.assertTrue(any(liegt_auf(g,p,q) for p,q,_ in aeste))
                self.assertFalse(Ranklaub303.wiederholung(set(r[0] for r in kern)))
            else:
                falten = {tuple(r) for r in kern}
                self.assertTrue(falten.issubset(map(tuple,laub)))
                saum = [r for r in laub if tuple(r) not in falten]
                self.assertGreater(len(saum),0)
                self.assertEqual(len(saum)%6,0)
                for r in saum[::6]:
                    self.assertTrue(any(liegt_auf(r[0],p,q) for p,q,_ in kern))
            # Innere Querschnitte der drei Massen. Höchstens eine
            # Blattlänge Putz je Schnitt, das große Putzfeld bleibt offen.
            for y,l,r in ((141,238,350),(185,239,274),(232,238,300),(278,238,278)):
                fehlt = sum(not belegt(x,y,laub) for x in range(l,r))
                self.assertLessEqual(fehlt*self.b['laenge']/230,self.b['efeu']['aussenlaub']['laengeM'],y)
            for x,y in ((263,206.4),(296,190),(294,259)):
                self.assertFalse(belegt(x,y,laub),(x,y))


class Blattkarte312(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.b = reihenspiel.zuschnitt(blattkarte312=True)
        cls.stufen = [siedlung.baue(cls.b,i) for i in range(3)]

    test_haftwurzeln_und_blattgruppen = Reihenende.test_haftwurzeln_und_blattgruppen
    test_grenzen_der_eingangswand = Reihenende.test_grenzen_der_eingangswand
    test_brandwand_und_stufen = Reihenende.test_brandwand_und_stufen

    def test_isoliert(self):
        with self.assertRaises(ValueError):
            reihenspiel.zuschnitt(laubinseln307=True,blattkarte312=True)
        alt = reihenspiel.zuschnitt(laubinseln307=True)['efeu']
        self.assertNotIn('blattkarte312',alt)
        self.assertNotIn('laubinseln307',self.b['efeu'])
        self.assertEqual(alt['laubinseln307'],self.b['efeu']['blattkarte312'])
        self.assertFalse(self.stufen[2].anzahl['Efeu'])

    def test_blattachsen(self):
        import blattkarte312
        import ranklaub303
        from netz import Netz

        a = self.b['efeu']['aussenlaub']
        l,b = a['laengeM'],a['breiteM']
        for stufe in (0,1):
            n = Netz(self.b,stufe,'heil','')
            blattkarte312.baue(n,siedlung.efeublatt)
            holz = list(ranklaub303.holz(self.b))
            achsen = set()
            for stoff,ring,uv in n.flaechen:
                if stoff!='efeu':
                    continue
                self.assertEqual(len(ring),3)
                # Jede Kante in der Wandprojektion muss der gedrehten
                # lokalen Blattkarte entsprechen, auch quer zur Ader.
                for i,(u,v) in enumerate(uv):
                    self.assertTrue(0<=u<=1 and 0<=v<=1)
                    x,_,z = ring[i]
                    h,_,k = ring[i-1]
                    du,dv = u-uv[i-1][0],v-uv[i-1][1]
                    self.assertAlmostEqual(math.hypot(x-h,z-k),math.hypot(du*b/.86,dv*l))
                    self.assertLess(math.dist(ring[i],ring[i-1]),.12)
                if uv[0]!=(.5,1.):
                    continue
                g = ring[0]
                self.assertTrue(any(abs(math.dist(p,g)+math.dist(g,q)-math.dist(p,q))<1e-10
                                    for p,q,_ in holz))
                for (x,_,z),(u,v) in zip(ring,uv):
                    if abs(u-.5)<1e-9 and v<.1:
                        achsen.add(round(math.atan2(z-g[2],x-g[0])%math.pi,3))
            self.assertGreater(len(achsen),len(ranklaub303.RANKEN))
            # Wie 307 auf den vier inneren Schnitten prüfen. In 312
            # sollen zwischen Blattgruppen auch kleine Putzstellen bleiben.
            def bedeckt(x,y):
                u = (x-232)*self.b['laenge']/230
                h = 4.195+(218-y)*((6.48-4.195)/84 if y<=218 else (4.195-2.20)/77)
                return any(all((c-a)*(h-b)>=(d-b)*(u-a)-1e-10
                               for (a,_,b),(c,_,d) in zip(r,r[1:]+r[:1]))
                           for stoff,r,_ in n.flaechen if stoff=='efeu')

            for x,y in ((263,206.4),(296,190),(294,259)):
                self.assertFalse(bedeckt(x,y))
            for y,links,rechts in ((141,238,350),(185,239,274),(232,238,300),(278,238,278)):
                schnitt = [bedeckt(x,y) for x in range(links,rechts)]
                self.assertTrue(any(schnitt),y)
                self.assertFalse(all(schnitt),y)


class Blattdeckung326(unittest.TestCase):
    def test_mittelprofil(self):
        import json
        import os
        import blattdeckung326 as versuch
        import blattkarte312
        from netz import Netz

        b = reihenspiel.zuschnitt(blattkarte312=True)
        with self.assertRaises(ValueError):
            versuch.profil(b,[])
        if 'BLATTPROFIL326' not in os.environ:
            self.skipTest('Nahprofil der lokalen Ortungsprobe 321 fehlt')
        zeilen = json.loads(Path(os.environ['BLATTPROFIL326']).read_text(encoding='utf8'))['zeilen']
        haus = siedlung.baue(b,1)
        netz = next(t.netz for t in haus.teile if t.art=='Efeu')
        alt = list(netz.flaechen)
        nah = Netz(b,0,'heil','')
        blattkarte312.baue(nah,siedlung.efeublatt)
        spitzen = {}
        for stoff,ring,uv in nah.flaechen:
            if stoff=='efeu' and uv[0]==(.5,1.):
                spitzen.setdefault(ring[0],set()).update(p for p,(_,v) in zip(ring,uv) if v<.1)
        versuch.verdichte(haus,siedlung.efeublatt,zeilen)
        self.assertEqual(len(alt),len(netz.flaechen))
        self.assertNotEqual(alt,netz.flaechen)
        for vorher,nachher in zip(alt,netz.flaechen):
            if vorher==nachher:
                continue
            stoff,(g,p,q),uv = nachher
            self.assertEqual((stoff,g),('efeu',vorher[1][0]))
            self.assertEqual(vorher[0],'efeu')
            self.assertTrue({p,q}<=spitzen[g])
            self.assertLess(kreuz(minus(p,g),minus(q,g))[1],0)
            self.assertLess(max(math.dist(g,p),math.dist(g,q),math.dist(p,q)),.12)
            self.assertTrue(all(0<=u<=1 and 0<=v<=1 for u,v in uv))


class Laubgruppen336(unittest.TestCase):
    @classmethod
    def setUpClass(cls, *, verteilen=True):
        import json
        import os
        import blattdeckung326
        import laubgruppen336
        if 'BLATTPROFIL326' not in os.environ:
            raise unittest.SkipTest('Nahprofil der lokalen Ortungsprobe 321 fehlt')
        zeilen = json.loads(Path(os.environ['BLATTPROFIL326']).read_text(encoding='utf8'))['zeilen']
        cls.b = reihenspiel.zuschnitt(blattkarte312=True)
        cls.stufen = [siedlung.baue(cls.b,i) for i in range(3)]
        blattdeckung326.verdichte(cls.stufen[1],siedlung.efeublatt,zeilen)
        cls.budget = []
        for haus in cls.stufen[:2]:
            cls.budget.append(siedlung.pruefe(haus)['dreiecke'])
            if verteilen:
                laubgruppen336.verteile(haus,siedlung.efeublatt)

    test_haftwurzeln_und_blattgruppen = Reihenende.test_haftwurzeln_und_blattgruppen
    test_grenzen_der_eingangswand = Reihenende.test_grenzen_der_eingangswand
    test_brandwand_und_stufen = Reihenende.test_brandwand_und_stufen

    def test_bueschel(self):
        import laubgruppen336
        from laubinseln307 import kanten
        v = self.b['efeu']
        rand = kanten(dict(self.b,efeu=dict(v,laubinseln307=v['blattkarte312'])))
        stufen = []
        for i,haus in enumerate(self.stufen[:2]):
            self.assertEqual(self.budget[i],siedlung.pruefe(haus)['dreiecke'])
            n = laubgruppen336.bueschel(self.b,i,siedlung.efeublatt,rand)
            teile = next(t.netz.flaechen for t in haus.teile if t.art=='Efeu')
            self.assertEqual(teile[-len(n.flaechen):],n.flaechen)
            spitzen = {}
            for stoff,ring,uv in n.flaechen:
                if stoff!='efeu':
                    continue
                g,p,q = ring
                self.assertLess(kreuz(minus(p,g),minus(q,g))[1],0)
                self.assertLess(max(math.dist(g,p),math.dist(g,q),math.dist(p,q)),.12)
                spitzen.setdefault(g,set()).update([p,q] if i else [x for x,(_,t) in zip(ring,uv) if t<.1])
            self.assertTrue(spitzen)
            self.assertEqual({len(s) for s in spitzen.values()},{6})
            stufen.append(spitzen)
        self.assertEqual(*stufen)
        with self.assertRaises(ValueError):
            laubgruppen336.verteile(self.stufen[2],siedlung.efeublatt)


class Trieblage348(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import trieblage348
        # Eigener Satz, damit die Probe 336 ihre unveränderten Netze behält.
        Laubgruppen336.setUpClass.__func__(cls)
        cls.lagen = []
        cls.vorher = []
        for haus in cls.stufen[:2]:
            netz = next(t.netz for t in haus.teile if t.art=='Efeu')
            cls.vorher.append(netz.flaechen.copy())
            cls.lagen.append(trieblage348.versetze(haus))

    test_haftwurzeln_und_blattgruppen = Reihenende.test_haftwurzeln_und_blattgruppen
    test_grenzen_der_eingangswand = Reihenende.test_grenzen_der_eingangswand
    test_brandwand_und_stufen = Reihenende.test_brandwand_und_stufen

    def test_lage_und_blattform(self):
        import trieblage348
        self.assertEqual(*self.lagen)
        bank = self.b['geschoss']+self.b['fenster']['bruestung']
        for i,haus in enumerate(self.stufen[:2]):
            self.assertEqual(self.budget[i],siedlung.pruefe(haus)['dreiecke'])
            netz = next(t.netz for t in haus.teile if t.art=='Efeu')
            bereiche = set()
            for (stoff,alt,uv),(material,neu,karte) in zip(self.vorher[i],netz.flaechen,strict=True):
                self.assertEqual(stoff,material)
                if stoff!='efeu':
                    continue
                self.assertEqual(uv,karte)
                delta = minus(neu[0],alt[0])
                self.assertEqual(delta[1],0)
                for p,q in zip(alt,neu,strict=True):
                    self.assertLess(math.dist(minus(q,p),delta),1e-12)
                if alt!=neu:
                    bereiche.add(alt[0][2]>bank)
            self.assertEqual(bereiche,{False,True})
        with self.assertRaises(ValueError):
            trieblage348.versetze(self.stufen[2])


class Efeudach375(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import laubgruppen336
        Laubgruppen336.setUpClass.__func__(cls,verteilen=False)
        cls.neu = laubgruppen336.efeudach375(cls.stufen[:2],siedlung.efeublatt)

    test_haftwurzeln_und_blattgruppen = Reihenende.test_haftwurzeln_und_blattgruppen
    test_grenzen_der_eingangswand = Reihenende.test_grenzen_der_eingangswand
    test_brandwand_und_stufen = Reihenende.test_brandwand_und_stufen

    def test_innenlage_und_gleiche_faecher(self):
        import laubgruppen336
        import ranklaub303
        import trieblage348
        alt = trieblage348.punkte('laubgruppen')
        alle = alt+trieblage348.punkte('efeudach')
        holz = list(ranklaub303.holz(self.b,alle,innen_ab=len(alt)))
        neu = holz[len(list(ranklaub303.holz(self.b,alt))):]
        for i,haus in enumerate(self.stufen[:2]):
            self.assertEqual(self.budget[i]+56,siedlung.pruefe(haus)['dreiecke'])
            netz = next(t.netz for t in haus.teile if t.art=='Efeu')
            self.assertEqual(netz.flaechen[-len(self.neu):],self.neu)
        formen = {}
        for stoff,ring,_ in self.neu:
            if stoff!='efeu':
                continue
            g,p,q = ring
            self.assertTrue(any(abs(math.dist(a,g)+math.dist(g,b)-math.dist(a,b))<1e-12
                                for a,b,_ in neu))
            self.assertLess(kreuz(minus(p,g),minus(q,g))[1],0)
            for x in (p,q):
                self.assertAlmostEqual(g[1]-x[1],.44*.115)
                self.assertLess(math.dist(g,x),.12)
            formen.setdefault(g,set()).update((p,q))
        self.assertEqual({len(f) for f in formen.values()},{6})
        self.assertTrue(any(g[1]>-.17 for g in formen))
        with self.assertRaises(ValueError):
            laubgruppen336.efeudach375(self.stufen,siedlung.efeublatt)


class Efeupolster359(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import json
        import os
        import efeupolster359
        Laubgruppen336.setUpClass.__func__(cls)
        profil = json.loads(Path(os.environ['BLATTPROFIL326']).read_text(encoding='utf8'))['zeilen']
        cls.teile = [next(t.netz.flaechen for t in h.teile if t.art=='Efeu') for h in cls.stufen[:2]]
        cls.alt = [t.copy() for t in cls.teile]
        cls.plan = efeupolster359.verlege(cls.stufen[:2],profil)

    test_haftwurzeln_und_blattgruppen = Reihenende.test_haftwurzeln_und_blattgruppen
    test_grenzen_der_eingangswand = Reihenende.test_grenzen_der_eingangswand
    test_brandwand_und_stufen = Reihenende.test_brandwand_und_stufen

    def test_anschluss_und_gemeinsamer_plan(self):
        import ranklaub303
        import trieblage348
        import efeupolster359
        aeste = list(ranklaub303.holz(self.b,trieblage348.punkte('laubgruppen')))
        self.assertTrue(self.plan)
        self.assertEqual(len(set(self.plan.values())),len(self.plan))
        for ziel in self.plan.values():
            self.assertTrue(any(abs(math.dist(p,ziel)+math.dist(ziel,q)-math.dist(p,q))<1e-12
                                for p,q,_ in aeste))
        for i,(alt,neu) in enumerate(zip(self.alt,self.teile)):
            self.assertEqual(self.budget[i],siedlung.pruefe(self.stufen[i])['dreiecke'])
            gesehen = set()
            for (art,ring,uv),(stoff,form,karte) in zip(alt,neu,strict=True):
                self.assertEqual((art,uv),(stoff,karte))
                if art!='efeu':
                    self.assertEqual(ring,form)
                if ring[0] in self.plan:
                    gesehen.add(ring[0])
                    self.assertLess(math.dist(form[0],self.plan[ring[0]]),1e-12)
                for p,q in zip(ring,form,strict=True):
                    self.assertLess(math.dist(minus(q,p),minus(form[0],ring[0])),1e-12)
            self.assertEqual(gesehen,set(self.plan))
        with self.assertRaises(ValueError):
            efeupolster359.verlege(self.stufen,[])

    def test_ueberlagerung_und_getrennte_lappen(self):
        from efeupolster359 import werte
        self.assertEqual(werte([(0,2),(1,3),(4,5),(8,9)],[(0,5),(8,9)]),(5/6,1,11))


if __name__ == '__main__':
    unittest.main()
