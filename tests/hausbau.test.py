"""D1720 · Konstruktionsprobe ohne bpy, auch in der Sandbox."""
from collections import Counter
from copy import deepcopy
import json
import math
import random
import sys
import unittest
from pathlib import Path

sys.path.insert(0,str(Path(__file__).resolve().parents[1] / 'tools/hausbau'))
import haus
import bruch
import pruefung
import teile
from netz import Lage, kreuz, minus, plus


class Hausprobe(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.blatt = json.loads(haus.BLATT.read_text(encoding='utf8'))
        cls.bau, cls.info = haus.plan(cls.blatt)

    def test_blatt_und_budget(self):
        b = self.blatt
        self.assertEqual((b['laenge'],b['breite'],b['mauer'],b['neigung'],b['ueberstand']),
                         (16.8,8.8,.45,22,1.2))
        for stufe,grenze in zip(('nah','mittel','fern'),(60000,12000,1500)):
            info = self.info[stufe]
            self.assertEqual(info['dreiecke'],sum(t['dreiecke']*t['anzahl'] for t in info['netze']))
            self.assertLessEqual(info['dreiecke'],grenze)
            self.assertLess(info['eindeutig'],info['einbauten'])
        self.assertGreater(self.info['nah']['dreiecke'],self.info['mittel']['dreiecke'])
        self.assertGreater(self.info['mittel']['dreiecke'],self.info['fern']['dreiecke'])

    def test_teilesatz(self):
        satz = dict(haus.muster(self.bau))
        self.assertEqual(len(satz),16)
        self.assertEqual(set(satz),set(self.blatt['fassungen']))
        for art,reihe in satz.items():
            formen = {repr([(s,p) for s,p,_ in n.flaechen]) for n in reihe}
            self.assertEqual(len(formen),3,art)
        for n in self.bau.vorrat.values():
            for stoff,ring,uv in n.flaechen:
                self.assertEqual(len(ring),len(uv))
                for i in range(2,len(ring)):
                    normal = kreuz(minus(ring[i-1],ring[0]),minus(ring[i],ring[0]))
                    self.assertGreater(math.hypot(*normal),0,stoff)

    def test_freies_unteres_band(self):
        idx = next(i for i,_,_ in self.bau.laeden if self.bau.teile[i].fassung == 'kaputt')
        n = self.bau.teile[idx].netz
        # Der bewegliche Beschlag liegt am unteren Drehpunkt vor der Wand.
        stift = self.blatt['laden']['stift']
        ringe = [ring for s,ring,_ in n.flaechen if s == 'bandrolle']
        oben = [r for r in ringe if r[0][2] > -self.blatt['fenster']['hoehe']/4]
        unten = [r for r in ringe if r not in oben]
        self.assertEqual((len(oben),len(unten)),(24,24))
        self.assertLess(max(y for ring in unten for _,y,_ in ring),-stift)
        self.assertGreater(min(math.hypot(x,y) for ring in oben for x,y,_ in ring),stift)

    def test_anstrich_am_nagel(self):
        # Die Rückprojektion auf die Lackmaske muss die vier Nagelköpfe
        # auch nach der kombinierten Drehung des losen Ladens treffen.
        l = self.blatt['laden']
        for i,_,seite in self.bau.laeden:
            n = self.bau.teile[i].netz
            naegel = []
            for stoff,ring,_ in n.flaechen:
                if stoff != 'eisen' or len(ring) != 4:
                    continue
                lokal = [n.brettlage.lokal(p) for p in ring]
                if all(abs(y+l['dicke']/2+2*l['eisen']) < 1e-8 for _,y,_ in lokal):
                    naegel.append(tuple(sum(p[k] for p in lokal)/4 for k in (0,2)))
            for punkt in teile.ladennagel(self.blatt,seite):
                self.assertLess(min(math.dist(punkt,p) for p in naegel),1e-8)

    def test_lastpfad_und_toleranz(self):
        for i,j in self.bau.last:
            t = self.bau.teile[i]
            if t.art == 'Sparren':
                self.assertEqual([self.bau.teile[k].art for k in j],['Pfette','Pfette'])
                self.assertAlmostEqual(math.degrees(math.asin(t.lage.achsen[0][2])),22)
            if t.art == 'Laubenfeld':
                self.assertEqual([self.bau.teile[k].art for k in j],['Balkenkopf','Balkenkopf'])
        p = [(0,0,0),(1,0,0),(0,1,0)]
        self.assertTrue(pruefung.kontakt(p,[plus(v,(0,0,.005)) for v in p]))
        self.assertFalse(pruefung.kontakt(p,[plus(v,(0,0,.006)) for v in p]))

    def test_dichte_mauern(self):
        self.pruefe_mauern(self.bau)

    def pruefe_mauern(self, bau):
        for t in bau.teile:
            if t.art != 'Mauer':
                continue
            kanten = Counter()
            stoffe = set()
            for stoff,ring,_ in t.netz.flaechen:
                stoffe.add(stoff)
                kanten.update(zip(ring,ring[1:]+ring[:1]))
                for _,y,_ in ring:
                    self.assertTrue((-.015 if hasattr(t.netz,'schaeden') else 0) <= y <= self.blatt['mauer'])
            soll = {'putz','kalk'}
            if getattr(t.netz,'schaeden',[]):
                soll.update({'unterputz','bruchkante','grobschnitt','bruchstein','fuge'})
            self.assertEqual(stoffe,soll)
            self.assertTrue(all(n == 1 and kanten[v,u] == 1 for (u,v),n in kanten.items()))

    def test_spiel_scanfelder_und_falzbohlen(self):
        b = deepcopy(self.blatt)
        b['spiel']['runde'] = 2
        bau,info = haus.plan(b,lambda _:None)
        # Runde 7 zählt in hausblatt.test.ts auch Saum und Gelände mit.
        self.assertLessEqual(info['nah']['dreiecke'],170_000)
        self.pruefe_mauern(bau)
        # Farb- und Höhenkarte folgen der fertigen Außenhaut einschließlich
        # der abgeplatzten Ecken mit genau einem Versatz je Dreieck.
        for mauer in (t.netz for t in bau.teile if t.art=='Mauer'):
            versatz = set()
            for stoff,ring,uv in mauer.flaechen:
                if stoff not in ('putz','unterputz','bruchstein','fuge'):
                    continue
                self.assertLessEqual(max(y for x,y,z in ring),b['putz']['welle']+
                                     (0 if stoff=='putz' else .046)+1e-10)
                delta = {(round(u-x,6),round(v-z,6)) for (x,y,z),(u,v) in zip(ring,uv)}
                self.assertEqual(len(delta),1)
                versatz.update(delta)
            self.assertGreater(len(versatz),1)
        for detail in (False,True):
            haus.kamerawahl(b,detail)
            ort,ziel,f = b['kameras']['nah']
            self.assertGreaterEqual(haus.nahformat(b)[0]*f/(36*math.dist(ort,ziel)),1000)
        # Jede Bohle und jeder Stoß sowohl oben als auch unten abgedeckt.
        # In der Projektion auf die Laufebene folgen die Streifen lückenlos.
        laube = b['laube']
        for feld in (t for t in bau.teile if t.art == 'Laubenfeld'):
            for z in (0,laube['diele']):
                streifen = []
                for stoff,ring,_ in feld.netz.flaechen:
                    if stoff != 'diele' or not all(abs(p[2]-z) <= b['holz']['fuge'] for p in ring):
                        continue
                    xs,ys,_ = zip(*ring)
                    self.assertAlmostEqual(min(xs),0)
                    self.assertAlmostEqual(max(xs),math.dist(*(bau.teile[i].lage.ort for i in feld.traeger)))
                    streifen.append((min(ys),max(ys)))
                rand = -laube['tiefe']
                for start,ende in sorted(streifen):
                    self.assertAlmostEqual(start,rand)
                    self.assertGreater(ende,start)
                    rand = ende
                self.assertAlmostEqual(rand,0)

    def test_mauer_gegen_originale(self):
        import subprocess
        subprocess.run(['node',str(haus.HIER/'mauer.mjs'),'--pruefen'],check=True,cwd=haus.HIER.parents[1])
        original = bruch.karte('haus-scans-hoehe',512,3)
        def probe(u,v):
            # Koordinaten im ganzen Atlas, unten rechts, Bildzeilen nach unten.
            x,y = 384+(u-.5)*128-.5,384-(v-.5)*128-.5
            return sum(original[3*(512*j+i)]*(1-abs(x-i))*(1-abs(y-j))
                       for j in {math.floor(y),math.ceil(y)} for i in {math.floor(x),math.ceil(x)})
        # Alle gelieferten Farb- und Normaltexel gegen den Atlas zurücklesen.
        # Das WebP behält auch an der tiefsten Stelle Alpha mindestens 1.
        for quelle,ziel,k in [('haus-scans','farbe',3),('haus-scans-nor','relief',4)]:
            atlas = bruch.karte(quelle,1024,3)
            karte = bruch.karte('haus8/mauer-'+ziel,256,k)
            for y in range(256):
                for x in range(256):
                    i,j = k*(256*y+x),3*(1024*(640+y)+640+x)
                    self.assertEqual(karte[i:i+3],atlas[j:j+3])
                    if k==4:
                        h = probe((x+.5)/256,1-(y+.5)/256)
                        self.assertEqual(karte[i+3],max(1,math.floor(h+.5)))
        b = deepcopy(self.blatt)
        b['spiel']['runde'] = 2
        w = next(t.netz for t in haus.baue(b,0).teile if t.art=='Mauer')
        p = b['putz']
        for stoff,ring,uv in w.flaechen:
            if stoff not in ('bruchstein','fuge'):
                continue
            for (x,y,z),(u,v) in zip(ring,uv):
                self.assertTrue(0<u<1 and 0<v<1)
                rand = min(1,x/.35,(b['laenge']-x)/.35,z/.27,(b['geschoss']-z)/.27)
                welle = p['welle']*rand*(.5+.5*math.sin(math.tau*x/3+1.6*math.sin(2*z)))
                self.assertAlmostEqual(y-welle,p['oberputz']+p['unterputz']+p['fugeM']*(1-probe(u,v)/255))

    def test_scanbruch_und_schutt(self):
        import spiel
        b = deepcopy(self.blatt)
        b['spiel']['runde'] = 2
        a = haus.baue(b,0)
        schutt = bruch.schutt(a,spiel.hindernisse(a))
        wand = next(t.netz for t in a.teile if t.art=='Mauer')
        self.assertEqual([s['ortM'] for s in wand.schaeden],[s['ortM'] for s in b['putz']['schaeden']])
        farbe = bruch.karte('schutt-farbe',1024,4)
        normal = bruch.karte('schutt-normal',1024,3)
        belegt = set()
        for s in wand.schaeden:
            self.assertTrue(8<=s['tiefeMm']<=46.00001)
            self.assertTrue(not s['schollenMm'] or 5<=s['schollenMm']<=15)
            von,bis = s['bereich']
            kanten = Counter()
            volumen = 0.
            for _,r,_ in schutt.flaechen[von:bis]:
                kanten.update(zip(r,r[1:]+r[:1]))
                self.assertGreaterEqual(min(p[2] for p in r),0)
                for j in range(2,len(r)):
                    volumen += pruefung.skalar(r[0],kreuz(r[j-1],r[j]))/6
            self.assertTrue(all(k==1 and kanten[v,u]==1 for (u,v),k in kanten.items()))
            self.assertAlmostEqual(volumen,s['brockenM3'],places=10)
            self.assertTrue(0<volumen<=s['verlustM3'])
            self.assertLessEqual(volumen,.14*s['verlustM3'])
            # Jede Sohle zurück auf dieselben Scanpixel, ein gemeinsamer
            # Ursprung für die gesamte Gruppe. Keine Drehung oder Skalierung.
            i,j = s['ausschnittPx']
            for _,r,_ in schutt.flaechen[von:bis]:
                if any(z for x,y,z in r):
                    continue
                pixel = [(i+512*(x-s['ortM'][0]),j+512*(-y-b['breite']/2)) for x,y,_ in r]
                ring = [(round(x),round(y)) for x,y in pixel]
                self.assertTrue(all(math.dist(p,q)<1e-8 for p,q in zip(pixel,ring)))
                self.assertTrue(belegt.isdisjoint(ring))
                belegt.update(ring)
                def hell(x,y):
                    k = 4*(1024*y+x)
                    return sum(farbe[k:k+3])//3>134  # Otsu am lokalen RGB-Scan
                gruppe = {ring[0]}
                offen = list(gruppe)
                for x,y in offen:
                    self.assertTrue(hell(x,y))
                    for p in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)):
                        if p not in gruppe and hell(*p):
                            gruppe.add(p)
                            offen.append(p)
                self.assertEqual(ring,bruch.huelle(gruppe))
                cx,cy = (sum(a)/len(ring) for a in zip(*ring))
                self.assertGreater(sum((x-cx)*(normal[k]-127.5)-(y-cy)*(normal[k+1]-127.5)
                                       for x,y in ring for k in [3*(1024*y+x)]),0)
        # Am ersten Fenster und zwischen Bank und Tür liegen tiefe
        # offene Fugen. Die Flanken tragen eine eigene Schnittfläche.
        for x in (1.52,6.88):
            stelle = next(s for s in wand.schaeden if s['ortM'][0]==x)
            self.assertGreater(stelle['tiefeMm'],40)
            self.assertGreater(stelle['schollenMm'],5)
        # Ecken und beide Laibungen müssen auch in der Vorderansicht
        # Material verlieren. Querhub von 17 mm als Setzung im Erzeuger.
        for x in (0,b['raster'][0]+b['fenster']['breite']/2,
                  b['tuer']['x']-b['tuer']['breite']/2,b['laenge']):
            rueck = [abs(p[0]-x) for stoff,ring,_ in wand.flaechen if stoff=='kalk'
                     and any(q[0]==x and q[1]==b['mauer'] for q in ring)
                     for p in ring if p[1]<.08 and abs(p[0]-x)<.02 and p[2]>.88]
            self.assertAlmostEqual(max(rueck),.017)
        # Ohne Höhenunterschiede oberhalb der Bruchschwelle bleibt die
        # Wand intakt. Das Hausblatt allein kann kein Loch erzeugen.
        from unittest.mock import patch
        with patch.object(bruch,'hoehe',return_value=1.):
            with self.assertRaisesRegex(ValueError,'ohne Scanvertiefung'):
                haus.baue(b,0)
        for t in a.teile:
            if t.art not in ('Klappladen','Balkenkopf'):
                continue
            kanten = Counter()
            for _,r,_ in t.netz.flaechen:
                kanten.update(zip(r,r[1:]+r[:1]))
            self.assertTrue(all(k==kanten[v,u] for (u,v),k in kanten.items()))
            self.assertTrue(any(s=='hirn' and len(r)==3 for s,r,_ in t.netz.flaechen))

    def test_laubenwege(self):
        g = self.blatt['geschoss']
        ausgaenge = [lage for lage,_,hoehe,_ in self.bau.oeffnungen
                     if lage.ort[2] == g and hoehe > self.blatt['fenster']['hoehe']]
        self.assertEqual(len(ausgaenge),2)
        for t in self.bau.teile:
            if t.art == 'Laubenfeld':
                flaechen = [frozenset(r) for _,r,_ in t.netz.flaechen]
                self.assertEqual(len(flaechen),len(set(flaechen)))
        # Der Abstand von der Wand allein reicht noch aus. Vor der abgesackten
        # Ladenecke fehlt aber bereits Platz zum Vorbeigehen.
        eng = deepcopy(self.blatt)
        eng['laube']['tiefe'] = 1.30
        self.assertGreater(eng['laube']['tiefe']-eng['laube']['pfosten'],1)
        with self.assertRaisesRegex(ValueError,'lichte Laubentiefe'):
            pruefung.pruefe(haus.baue(eng,0),lambda _: None)

    def test_auslauf_ueber_fass(self):
        tonne = next(t for t in self.bau.teile if t.art == 'Regentonne')
        r,h = self.blatt['vorplatz']['fass']
        rinne = next(t for t in self.bau.teile if t.art == 'Rinne' and t.lage.ort[1] < 0)
        kanten = Counter()
        for _,ring,_ in rinne.netz.flaechen:
            punkte = [rinne.lage.punkt(v) for v in ring]
            for u,v in zip(punkte,punkte[1:]+punkte[:1]):
                kanten[frozenset((u,v))] += 1
        rand = [k for k,n in kanten.items() if n == 1 and
                all(math.dist(p[:2],tonne.lage.ort[:2]) < r for p in k)]
        self.assertEqual(len(rand),8)
        self.assertTrue(all(p[2] > h for k in rand for p in k))
        self.assertEqual(set(Counter(p for k in rand for p in k).values()),{2})

        # Der senkrechte Abschnitt muss auch am Eckbalken vorbeikommen.
        eng = deepcopy(self.blatt)
        eng['rinne']['wandabstand'] = 2*eng['rinne']['rohr']
        with self.assertRaisesRegex(ValueError,'Fallrohr'):
            haus.baue(eng,0)

    def test_bretterdach(self):
        """D1784. Tragweg des Vordachs der Vorlage: Bretter, Sparren, Pfetten, Strebe, Wandholz. Kopffreiheit bleibt."""
        import foerstervorlage
        from netz import Netz
        b = deepcopy(self.blatt)
        b['tuer']['bretterdach'] = foerstervorlage.VORLAGE['bretterdach']
        ohne = Netz(b,0,'heil','probe')
        teile.haustuer(ohne)
        mit = Netz(dict(b,tuer={k:v for k,v in b['tuer'].items() if k!='bretterdach'}),0,'heil','probe')
        teile.haustuer(mit)
        self.assertLess(ohne.dreiecke,mit.dreiecke)
        self.assertFalse(any(p[2]>b['tuer']['hoehe']+.2 for _,ring,_ in ohne.flaechen for p in ring))
        n = Netz(b,0,'heil','probe')
        teile.bretterdach(n)
        punkte = [p for _,ring,_ in n.flaechen for p in ring]
        # Unter den Balkenköpfen der Laube, vorne höher als eine große Person mit Hut.
        self.assertLessEqual(max(p[2] for p in punkte),b['geschoss']-b['laube']['balken'])
        self.assertGreater(min(p[2] for p in punkte if p[1]<-.35),2.0)
        # Die Wandhölzer liegen am Putz an und stehen neben der Türöffnung.
        holz = [ring for stoff,ring,_ in n.flaechen if stoff!='vordach']
        tief = [p for ring in holz for p in ring if p[2]<1.7]
        self.assertAlmostEqual(max(p[1] for p in tief),0,delta=.01)
        self.assertGreater(min(abs(p[0]) for p in tief),b['tuer']['breite']/2)
        # Zwei Lagen Bretter übereinander, die Deckleisten sitzen auf den Fugen.
        d = b['tuer']['bretterdach']
        self.assertEqual(sum(stoff=='vordach' for stoff,_,_ in n.flaechen)%(2*d['zahl']+1),0)

    def test_vorplatz(self):
        platz = next(t.netz for t in self.bau.teile if t.art == 'Bank und Hackstock')
        v = self.blatt['vorplatz']
        stoff = [p for s,ring,_ in platz.flaechen if s == 'borte' for p in ring]
        for hoehe in (v['lehne'],v['bank'][2]):
            self.assertLessEqual(min(abs(z-hoehe) for _,_,z in stoff),pruefung.LUFT)
        schneide = [z for s,ring,_ in platz.flaechen if s == 'schliff' for _,_,z in ring]
        self.assertLess(min(schneide),v['klotz'][1])
        self.assertGreater(max(schneide),v['klotz'][1])

    def test_pflanzsaum(self):
        saum = self.blatt['spiel']['saum']
        tuer = self.blatt['tuer']
        zufall = random.Random(self.blatt['saat'])
        for art,radius in [('gras',.10),('farn',math.hypot(.442,.491)*.89)]:
            stellen = haus.saumstellen(self.bau,saum[art],zufall,radius)
            self.assertEqual(len(stellen),saum[art])
            for x,y in stellen:
                self.assertGreaterEqual(abs(x-tuer['x']),tuer['breite'])
                self.assertGreaterEqual(-y-self.blatt['breite']/2,radius)

    def test_scheite_und_kippkante(self):
        scheite = [t for t in self.bau.teile if t.art == 'Scheit']
        self.assertGreater(len(scheite),len({t.netz for t in scheite}))
        self.assertEqual({len(t.netz.flaechen[0][1]) for t in scheite},{5,6})
        for t in scheite:
            self.assertTrue({'rinde','frisch','spaltholz'} <= {s for s,_,_ in t.netz.flaechen})
        # Die obere Spaltfläche bleibt teilweise überdeckt, aber der
        # Schwerpunkt liegt außerhalb. Ein reiner Kontakt-Test wäre grün.
        oben = scheite[-1]
        ort = oben.lage
        try:
            r = self.blatt['vorplatz']['scheit'][0]
            oben.lage = Lage(ort.punkt((1.18*r,0,0)),ort.achsen)
            with self.assertRaisesRegex(ValueError,'kippt'):
                pruefung.pruefe_stapel(self.bau.teile,lambda _:None)
        finally:
            oben.lage = ort
        for saat in (8,1720):
            probe = haus.baue(dict(self.blatt,saat=saat),0)
            pruefung.pruefe_stapel(probe.teile,lambda _:None)
            pruefung.statistik(probe)

    def test_anschluesse_giebel(self):
        teile = self.bau.teile
        kanten = Counter((teile[i].art,teile[j].art) for i,auflager in self.bau.last
                         for j in auflager)
        self.assertEqual(kanten['Balkenkopf','Laubenständer'],3)
        self.assertEqual(kanten['Pfette','Giebelstütze'],2)
        for t in teile:
            if t.art == 'Laubenständer':
                self.assertEqual(teile[t.traeger[0]].art,'Ständerfuß')
            if t.art == 'Giebelstütze':
                self.assertEqual(teile[t.traeger[0]].art,'Laubenfeld')

    def test_ziegel_und_wurzeln(self):
        self.assertEqual(self.bau.anzahl['Efeu'],1)
        polster = Counter()
        laengen = set()
        for t in self.bau.teile:
            if t.art == 'Falzziegel':
                self.assertEqual({s for s,_,_ in t.netz.flaechen},
                                 {'ersatzton' if t.fassung == 'geflickt' else 'ziegel'})
                punkte = [p for _,ring,_ in t.netz.flaechen for p in ring]
                self.assertEqual(min(p[2] for p in punkte),0)
                self.assertGreater(max(p[2] for p in punkte),self.blatt['dach']['ziegel'][2])
                laengen.add(max(p[1] for p in punkte))
            if t.art == 'Moospolster':
                pfanne = self.bau.teile[t.traeger[0]]
                self.assertEqual(pfanne.art,'Falzziegel')
                self.assertNotEqual(pfanne.fassung,'geflickt')
                polster[t.lage.ort[1]>0] += 1
            if t.art == 'Firstziegel':
                self.assertEqual([self.bau.teile[i].art for i in t.traeger],['Schalung']*2)
            if t.art == 'Efeu':
                basis = [t.lage.punkt(p) for s,ring,_ in t.netz.flaechen if s == 'rinde' for p in ring]
                self.assertAlmostEqual(min(p[2] for p in basis),0)
                self.assertGreater(max(p[1] for p in basis),-self.blatt['breite']/2+.5)
        self.assertGreater(polster[False],0)
        self.assertEqual(polster[True],3*polster[False])
        self.assertGreater(len(laengen),4)
        first = [t for t in self.bau.teile if t.art == 'Firstziegel']
        self.assertGreater(len(first),1)
        x = -self.blatt['ueberstand']
        for t in first:
            self.assertAlmostEqual(t.lage.ort[0],x)
            x += max(p[0] for _,ring,_ in t.netz.flaechen for p in ring)
        self.assertAlmostEqual(x,self.blatt['laenge']+self.blatt['ueberstand'])

    def test_kamera(self):
        blatt = deepcopy(self.blatt)
        haus.kamerawahl(blatt,False)
        self.assertEqual(blatt,self.blatt)
        haus.kamerawahl(blatt,True)
        ort = blatt['kameras']['nah'][0]
        self.assertAlmostEqual(-ort[1]-blatt['breite']/2,2)
        blatt['breite'] += 1
        with self.assertRaisesRegex(ValueError,'Detailkamera'):
            haus.kamerawahl(blatt,True)

    def test_fehlerfall(self):
        # Alleinstellungsmerkmal des Gegenlaufs ist ein abgehobenes Laubenfeld.
        feld = next(t for t in self.bau.teile if t.art == 'Laubenfeld')
        vorher = feld.lage
        try:
            feld.lage = Lage(plus(vorher.ort,(0,0,.01)),vorher.achsen)
            with self.assertRaisesRegex(ValueError,'Laubenfeld'):
                pruefung.pruefe(self.bau,lambda _: None)
        finally:
            feld.lage = vorher


if __name__ == '__main__':
    unittest.main()
