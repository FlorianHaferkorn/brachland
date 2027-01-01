"""D1690 · Netz- und UV-Prüfungen mit künstlichen Schnittbahnen, ohne Blender."""
from collections import Counter
import json
from pathlib import Path
import struct
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools/schneiderei'))
from schnitt import Schnitt
from tragbar import KLASSEN, auflagenwahl, farbgrenze, kaefighub, richtung, bundanker
from tragbar import SCANS, NAH, FASERAUSGLEICH, bandgewicht, kontrastgrenze, lichtmass, kragen_innen
from tragbar import BAHNEN, BESATZ, GRENZE, KLEIN, art, kennung, kleinern, standpunkte


def probe(n: int) -> Schnitt:
    """Zwei flache Teile mit gemeinsamem Stich. Die zweite Bahn hat andere UV."""
    schnitt = Schnitt()
    for seite in (0,1):
        for j in range(n):
            uv = [(i*.01,j*.01) for i in range(n)]
            p = [(x+seite*(n-1)*.01,y,-.002*abs(i-n//2)) for i,(x,y) in enumerate(uv)]
            reihe = schnitt.reihe(str(seite),uv,p)
            if j:
                schnitt.streifen(letzte,reihe)
            letzte = reihe
    schnitt.naht('Seite',schnitt.teile['0'][n-1::n],schnitt.teile['1'][::n])
    return schnitt


def muster(s: Schnitt, faktor: float, name: str, drehen=False) -> bytes:
    """Kurze GLB-Probe. Rückseite anhängen, um die Wahl der Außenbahn zu prüfen."""
    index = [i for f in s.flaechen for i in f]
    if drehen:
        index[1],index[2] = index[2],index[1]
    index += index[::-1]
    koordinaten = b''.join(struct.pack('<fff',x,z,-y) for x,y,z in s.lage)
    uv = b''.join(struct.pack('<ff',x/faktor,1-y/faktor) for x,y in s.flach)
    daten = koordinaten+uv+struct.pack(f'<{len(index)}H',*index)
    kopf = json.dumps({
        'asset':{'version':'2.0'},'nodes':[{'name':name,'mesh':0}],
        'meshes':[{'primitives':[{'attributes':{'POSITION':0,'TEXCOORD_0':1},'indices':2}]}],
        'accessors':[{'bufferView':0,'componentType':5126,'count':len(s.lage),'type':'VEC3'},
                     {'bufferView':1,'componentType':5126,'count':len(s.lage),'type':'VEC2'},
                     {'bufferView':2,'componentType':5123,'count':len(index),'type':'SCALAR'}],
        'bufferViews':[{'buffer':0,'byteLength':len(koordinaten)},
                       {'buffer':0,'byteOffset':len(koordinaten),'byteLength':len(uv)},
                       {'buffer':0,'byteOffset':len(koordinaten+uv),'byteLength':len(index)*2}],
        'buffers':[{'byteLength':len(daten)}]
    }).encode()
    kopf += b' '*(-len(kopf)%4)
    return (struct.pack('<4sIII4s',b'glTF',2,28+len(kopf)+len(daten),len(kopf),b'JSON')+
            kopf+struct.pack('<I4s',len(daten),b'BIN\0')+daten)


class Tragbar(unittest.TestCase):
    def test_naht_und_uv(self):
        def rand(flaechen):
            kanten = Counter(tuple(sorted((a,b))) for f in flaechen for a,b in zip(f,f[1:]+f[:1]))
            self.assertLessEqual(max(kanten.values()),2)
            return {k for k,zahl in kanten.items() if zahl==1}

        s = probe(12)
        for nr,ecken in s.teile.items():
            f = [t for t in s.flaechen if t[0] in ecken]
            klein = kleinern(s.lage,s.flach,f,80 if nr=='0' else 120)
            self.assertLessEqual(len(klein),80 if nr=='0' else 120)
            self.assertEqual(rand(klein),rand(f))
            for i,j,k in klein:
                a,b = s.flach[i]
                x,y = s.flach[j]
                u,v = s.flach[k]
                self.assertLess((x-a)*(v-b)-(y-b)*(u-a),0)
            with self.assertRaisesRegex(ValueError,'Nahtschutz'):
                kleinern(s.lage,s.flach,f,1)

    def test_stand_in_metern(self):
        s = probe(5)
        for teil,faktor in [('Hemd',1.),('Weste',.160),('Hose',.160)]:
            p = standpunkte(muster(s,faktor,teil),teil.lower(),s)
            for soll,ist in zip(s.lage,p):
                for a,b in zip(soll,ist):
                    self.assertAlmostEqual(a,b,places=7)
        with self.assertRaisesRegex(ValueError,'Reihenfolge'):
            standpunkte(muster(s,1.,'Hemd',True),'hemd',s)
        with self.assertRaisesRegex(ValueError,'Reihenfolge'):
            standpunkte(muster(s,1.,'Hose'),'hose',s)
        s.lage[s.naehte[0].links[1]] = (.02,.01,.004)
        with self.assertRaisesRegex(ValueError,'getrennte Naht'):
            standpunkte(muster(s,1.,'Hemd'),'hemd',s)

    def test_materialpruefung(self):
        werte = {k:8. for k in KLASSEN}
        farbgrenze(werte,lambda _:None)
        for k,name in KLASSEN.items():
            protokoll = []
            with self.assertRaisesRegex(ValueError,name):
                farbgrenze({**werte,k:7.999},protokoll.append)
            self.assertTrue(any(name in z for z in protokoll))
        with self.assertRaisesRegex(ValueError,'Loden'):
            farbgrenze({},lambda _:None)

    def test_melierung(self):
        self.assertEqual(bandgewicht(0),0.)
        for periode in (.005,.05):
            self.assertAlmostEqual(bandgewicht(1/periode)**2,.5,places=7)
        self.assertGreater(bandgewicht(1/.015),.999)
        self.assertLess(bandgewicht(1/.0005),.00011)
        self.assertLess(bandgewicht(1/.160),.01)

    def test_scanwirkung(self):
        self.assertEqual({k for bild in NAH.values() for k in bild},set(SCANS))
        # R3 verfehlte den geforderten Kontrast bei Leinen und Leder.
        # Die Korrektur lässt das Original und die 60-%-Grenze stehen.
        self.assertEqual(FASERAUSGLEICH,{0:1.85,160:1.50})
        for k,alt in [(0,5.42),(160,4.72)]:
            self.assertGreater(alt*FASERAUSGLEICH[k],.60*SCANS[k][-1])
        werte = {}
        for k,(*_,grund,streuung) in SCANS.items():
            for sigma in (11.,27.,34.):
                # Zwei gleich häufige WebP-Helligkeiten, ± eine Streuung.
                for vorzeichen in (-1,1):
                    relativ = 1+vorzeichen*sigma/255*lichtmass(k,sigma)
                    linear = ((grund/255+.055)/1.055)**2.4 * relativ**2.4
                    hell = (1.055*linear**(1/2.4)-.055)*255
                    self.assertAlmostEqual(hell,grund+vorzeichen*streuung)
            werte[k] = (streuung,.60*streuung,1024)
        kontrastgrenze(werte,lambda _:None)
        for k in SCANS:
            for schlecht in [(30.,0.,5000),(0.,30.,5000),(30.,30.,0),(30.,.5999*SCANS[k][-1],5000)]:
                protokoll = []
                with self.assertRaisesRegex(ValueError,KLASSEN[k]):
                    kontrastgrenze({**werte,k:schlecht},protokoll.append)
                self.assertEqual(len(protokoll),len(SCANS))

    def test_seiten_und_kaefig(self):
        kragen = [(.06,0.,1.5),(.06,.02,1.5),(.06,0.,1.54)]
        self.assertFalse(kragen_innen(kragen,[(0,1,2)]))
        self.assertTrue(kragen_innen(kragen,[(0,2,1)]))
        decke = [(0.,0.),(.1,0.),(.1,.1)]
        wand = [(0.,0.),(0.,0.),(.1,0.)]
        self.assertEqual(auflagenwahl([decke,decke[::-1],wand,wand]),([0,2,3],1))
        with self.assertRaisesRegex(ValueError,'Trennung'):
            auflagenwahl([decke,wand,decke])
        self.assertEqual(richtung([(0,1,2),(1,2,3),(3,2,4)]),[1,2])
        self.assertEqual(richtung([(0,1,2),(2,1,3),(5,6,7)]),[])
        for abstand in (0.,.0004,.002,.006,.02):
            self.assertGreater(kaefighub(abstand),0.)
            self.assertLessEqual(2*kaefighub(abstand),.008)
        self.assertLess(kaefighub(.001),kaefighub(.002))

    def test_echter_zuschnitt_wenn_vorhanden(self):
        from tragbar import QUELLE
        if not (QUELLE/'hemd-r8/hemd-hoch.glb').exists():
            self.skipTest('Lokale Schnittmodelle fehlen')
        import hose, schnitt, weste
        m = json.loads((QUELLE/'masse.json').read_text())
        for teil,s,nr in [('hemd',schnitt.zuschnitt(m),8),('weste',weste.zuschnitt(),3),
                          ('hose',hose.zuschnitt(),3)]:
            pfad = QUELLE/f'{teil}-r{nr}'/f'{teil}-hoch.glb'
            p = standpunkte(pfad.read_bytes(),teil,s)
            for name,ecken in s.teile.items():
                k,innen = kennung(name),set(ecken)
                f = [t for t in s.flaechen if t[0] in innen]
                anker = bundanker(teil,k,ecken,p)
                budget = BAHNEN[teil][art(k)]
                klein = kleinern(p,s.flach,f,budget,anker)
                self.assertLessEqual(len(klein),budget)
                self.assertFalse(richtung(klein))
                if teil=='hemd' and k=='kragen':
                    self.assertTrue(kragen_innen(p,klein))
                    self.assertFalse(kragen_innen(p,[f[::-1] for f in klein]))
                self.assertTrue(anker.issubset({i for t in klein for i in t}))

    def test_vorgaben_mit_beidseitigem_besatz(self):
        self.assertEqual(kennung('Ärmel+'),'aermel-p')
        self.assertEqual(kennung('Manschette-'),'manschette-m')
        self.assertEqual(art(kennung('Gesäßtasche rechts')),'gesaesstasche')
        self.assertEqual(GRENZE,{'hemd':17000,'weste':9000,'hose':13000,'klein':3000})
        mehrfach = {'hemd':('vorderteil','aermel','manschette'),
                    'weste':('vorderteil','ruecken'),'hose':('vorderteil','hinterteil')}
        besatz = {'hemd':['saumumschlag','uebertritt-und-manschettenkanten'],
                  'weste':['brustflicken']+2*['huefttasche','leiste'],
                  'hose':['guertelschlaufen','lederguertel','saumbruch','schlitzleiste','umschlagkante']
                          +2*['eingriff','gesaesstasche','knieflicken'],
                  'klein':[*KLEIN,'knopf-manschette']}
        # Die Brusttasche trägt nur der Wirt (D1767), sie gehört nicht ins Budget des Försters.
        self.assertEqual(set(sum(besatz.values(),[]))|{'leiste-brust'},set(BESATZ))
        for teil in GRENZE:
            budget = sum(BAHNEN.get(teil,{}).values())
            budget += sum(BAHNEN[teil][k] for k in mehrfach.get(teil,()))
            budget += sum(BESATZ[k] for k in besatz[teil])
            self.assertLessEqual(budget,GRENZE[teil])


if __name__ == '__main__':
    unittest.main()
