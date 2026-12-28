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
                    self.assertTrue(0 <= y <= self.blatt['mauer'])
            self.assertTrue({'putz','unterputz','nagelfluh','feldstein'} <= stoffe)
            self.assertTrue(all(n == 1 and kanten[v,u] == 1 for (u,v),n in kanten.items()))

    def test_spiel_bruchkante_und_falzbohlen(self):
        b = deepcopy(self.blatt)
        b['spiel']['runde'] = 2
        bau,info = haus.plan(b,lambda _:None)
        # Für den reinen Zuschnitt bleibt die strengere Grenze von Runde 3.
        # Die Gesamtgrenze aus Runde 4 prüft hausblatt.test.ts mit Saum und Gelände.
        self.assertLessEqual(info['nah']['dreiecke'],90_000)
        self.pruefe_mauern(bau)
        # Bruch bis zum Grobputz. Die Welligkeit der unversehrten
        # Oberfläche darf den Sprung von 1–2 cm nicht vortäuschen.
        p = b['putz']
        absatz = p['oberputz'] + p['unterputz']/3
        self.assertAlmostEqual(absatz,.014)
        sued = next(t.netz for t in bau.teile if t.art == 'Mauer')
        ausbruch = kerbe = 0
        for stoff,ring,_ in sued.flaechen:
            if stoff != 'unterputz':
                continue
            ys = [y for _,y,_ in ring]
            if min(ys) <= p['welle'] and max(ys) >= absatz:
                self.assertGreaterEqual(max(ys)-min(ys),.01)
                self.assertLessEqual(max(ys)-min(ys),.02)
                ausbruch += 1
            if max(ys) < absatz and max(ys)-min(ys) > p['welle']:
                kerbe += 1
        self.assertGreater(ausbruch,0)
        self.assertGreater(kerbe,0)
        # Jede Bohle und jeder Stoß sowohl oben als auch unten abgedeckt.
        # In der Projektion auf die Laufebene folgen die Streifen lückenlos.
        laube = b['laube']
        for feld in (t for t in bau.teile if t.art == 'Laubenfeld'):
            for z in (0,laube['diele']):
                streifen = []
                for stoff,ring,_ in feld.netz.flaechen:
                    if stoff != 'holz' or not all(abs(p[2]-z) <= b['holz']['fuge'] for p in ring):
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
