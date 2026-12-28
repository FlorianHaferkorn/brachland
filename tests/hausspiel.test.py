"""D1721. GLB-Schreibweg im Speicher, ohne Blender und ohne vorhandenen Haus-Export."""
from collections import Counter
import json
import math
from pathlib import Path
import struct
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools/hausbau'))
import haus
import pruefung
import spiel


class Hausspiel(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.blatt = json.loads(haus.BLATT.read_text(encoding='utf8'))
        cls.blatt['spiel']['runde'] = 2
        bau = haus.baue(cls.blatt, 0)
        cls.dateien, cls.info = spiel.ausgabe(bau)
        print(json.dumps(cls.info, ensure_ascii=False))

    def lese(self, stufe: str) -> tuple[dict, bytes]:
        daten = self.dateien[self.blatt['spiel']['name']+'-r8-'+stufe+'.glb']
        self.assertEqual(len(daten), self.info[stufe]['byte'])
        kopf = struct.unpack_from('<4sIII4s', daten)
        self.assertEqual(kopf[:3], (b'glTF', 2, len(daten)))
        self.assertEqual(kopf[4], b'JSON')
        ende = 20+kopf[3]
        g = json.loads(daten[20:ende])
        self.assertEqual(struct.unpack_from('<I4s', daten, ende), (len(daten)-ende-8, b'BIN\0'))
        self.assertEqual(g['buffers'][0]['byteLength'], len(daten)-ende-8)
        return g, daten[ende+8:]

    def test_budget(self) -> None:
        self.assertEqual(len(self.dateien), 3)
        self.assertLessEqual(sum(map(len, self.dateien.values())), 3_000_000)
        self.assertEqual(self.info['neu_byte'],sum(map(len,self.dateien.values()))+
                         sum(self.info['karten'][k] for k in spiel.SCANS))
        self.assertLessEqual(self.info['neu_byte'],14_000_000)
        self.assertLessEqual(self.info['atlas_rgba8_mit_mips_byte']+self.info['hausmaske_rgba8_byte'],137_000_000)
        self.assertEqual(self.info['hausmaske_rgba8_byte'], 512*256*4)

    def test_scanbreiten(self) -> None:
        # 256 px je Streifen minus zwei Filterränder von je vier Pixeln.
        # Die beiden längsten Scans belegen 1800 Pixel auf 1,80 m.
        for name in spiel.SCANS:
            w,h = spiel.bildmass(haus.HIER.parents[1]/'public/material'/name)
            if 'holz' in name:
                self.assertEqual(w,6*256)
                self.assertGreaterEqual(h/1.80,1000)
            elif 'haus8/mauer-' in name:
                self.assertEqual((w,h),(256,256))  # 1 m aus 512 Texeln auf 2 m
            elif 'rest' not in name:
                self.assertGreaterEqual(min(w,h)/(1.85 if 'bruch' in name else 1.80),1000)
        bau = haus.baue(self.blatt,0)
        arten = set()
        for teil in bau.teile:
            for i,(stoff,ring,_) in enumerate(teil.netz.flaechen):
                if stoff not in ('holz','brett','frisch','laden','diele'):
                    continue
                arten.add(teil.art)
                _, uv = teil.netz.brett_uv(i)
                for j,(u,v,_) in enumerate(uv):
                    a,b,_ = uv[j-1]
                    self.assertTrue(0<=u<=1)
                    if abs(b-v)<1e-8 and abs(a-u)>.01:
                        breite = math.dist(ring[j-1],ring[j])/abs(a-u)
                        self.assertLessEqual(breite,.248,(teil.art,stoff,breite))
        self.assertTrue({'Giebelbrett','Klappladen','Laubenfeld','Blockbalken','Schalung'}<=arten)

    def test_stufen(self) -> None:
        for stufe in spiel.STUFEN:
            g, daten = self.lese(stufe)
            self.assertTrue({'EXT_meshopt_compression','KHR_mesh_quantization'} <= set(g['extensionsRequired']))
            knoten = g['nodes'][0]
            extras = g['scenes'][0]['extras']
            self.assertEqual((extras['stufe'], extras['blatt']), (stufe, self.blatt))
            teile = g['meshes'][0]['primitives']
            self.assertEqual(len(teile), self.info[stufe]['aufrufe'])
            self.assertEqual(len(teile),dict(nah=4,mittel=3,fern=2)[stufe])
            self.assertEqual(sum(t['extras']['scheibe'] for t in teile), int(stufe != 'fern'))
            zahl, fuss = 0, 0
            for teil in teile:
                a = g['accessors']
                idx = a[teil['indices']]
                self.assertEqual(idx['componentType'], 5123)
                # Die Indizes stehen nun im komprimierten Block. Ihre
                # Grenzen prüft hausblatt.test.ts an der dekodierten Datei.
                for k in (teil['indices'],*teil['attributes'].values()):
                    sicht = g['bufferViews'][a[k]['bufferView']]
                    block = sicht['extensions']['EXT_meshopt_compression']
                    self.assertLessEqual(block.get('byteOffset',0)+block['byteLength'],len(daten))
                self.assertEqual(idx['count']%3, 0)
                zahl += idx['count']//3
                ort, uv, maske = [a[teil['attributes'][k]] for k in ('POSITION', 'TEXCOORD_0', 'COLOR_0')]
                self.assertEqual(ort['componentType'], 5122)
                self.assertTrue(ort['normalized'])
                self.assertEqual(maske['type'], 'VEC4')
                self.assertTrue(maske['normalized'] and uv['normalized'])
                self.assertEqual(ort['count'], uv['count'])
                self.assertEqual(ort['count'], maske['count'])
                fuss = min(fuss, knoten['translation'][1]+knoten['scale'][1]*ort['min'][1]/32767)
            self.assertEqual(zahl, self.info[stufe]['dreiecke'])
            self.assertAlmostEqual(fuss, -self.blatt['spiel']['fundamentM'], delta=knoten['scale'][1]/32767)

    def test_einbauten(self) -> None:
        g, _ = self.lese('nah')
        extras = g['scenes'][0]['extras']
        b, tuer = self.blatt, self.blatt['tuer']
        teile = extras['hindernisse']
        self.assertEqual(Counter(t['art'] for t in teile), {
            'Laubenständer': 3, 'Holzstoß': 2, 'Bank': 1, 'Hackstock': 1, 'Regentonne': 1})
        for t in teile:
            self.assertTrue(t['x1'] < tuer['x']-tuer['breite']/2 or t['x0'] > tuer['x']+tuer['breite']/2)
            if t['art'] == 'Laubenständer':
                self.assertAlmostEqual(t['hoehe'], b['geschoss']-b['laube']['balken'])
        bank = next(t for t in teile if t['art'] == 'Bank')
        self.assertAlmostEqual((bank['x0']+bank['x1'])/2, b['vorplatz']['bankachse'])
        self.assertGreater(bank['z0'], b['breite']/2)
        tritt = extras['tritt']
        self.assertEqual(len(tritt)%9, 0)
        self.assertAlmostEqual(max(tritt[1::3]), tuer['schwelle'])
        self.assertGreater(max(tritt[2::3]), b['breite']/2)

    def test_regenschatten(self) -> None:
        b = self.blatt
        x, y = b['laenge']/2, -b['breite']/2
        oben = spiel.bewitterung(b, (x, y, b['traufe']))
        unten = spiel.bewitterung(b, (x, y, 0))
        self.assertLess(oben, unten)
        self.assertLess(spiel.bewitterung(b, (x, y, b['geschoss'])),
                        spiel.bewitterung(b, (0, y, b['geschoss'])))

    def test_spaltholz_und_bruestung(self) -> None:
        b = self.blatt
        bau = haus.baue(b,0)
        pruefung.pruefe_stapel(bau.teile,lambda _: None)
        formen, hoehen = set(), set()
        for teil in bau.teile:
            if teil.art != 'Scheit':
                continue
            stirn, _, *mantel = teil.netz.flaechen
            _, ring, uv = stirn
            formen.add(len(ring))
            hoehen.add(max(p[2] for p in ring))
            # Jede Rindenfacette liegt mit beiden Kanten auf dem Kreis
            # um das echte Mark, auch am umgedrehten Spaltkeil.
            radien = [math.hypot(*uv[j]) for i,(stoff,_,_) in enumerate(mantel)
                      if stoff == 'rinde' for j in (i-1,i)]
            self.assertAlmostEqual(max(radien),min(radien))
            self.assertEqual(len(radien),16 if len(ring)==10 else 8)
            for punkt,(u,v) in zip(ring,uv):
                self.assertAlmostEqual(u,punkt[0])
                self.assertAlmostEqual(v-uv[0][1],punkt[2]-ring[0][2])
        self.assertEqual(formen,{8,10})
        self.assertGreater(len(hoehen),12)

        bruestung = [t.netz for t in bau.teile if t.art=='Laubenfeld']
        self.assertTrue(bruestung)
        holz = b['spiel']['laubenholz']
        luecken = []
        boegen = []
        for feld,netz in enumerate(bruestung):
            bretter = {}
            for i,(stueck,breite,hoehe) in netz.brettteile.items():
                if breite <= b['laube']['diele']:
                    continue
                bretter.setdefault(stueck,[]).extend(netz.flaechen[i][1])
            grenzen = []
            for punkte in bretter.values():
                xs,_,zs = zip(*punkte)
                grenzen.append((min(xs),max(xs)))
                unten = min(zs)
                oben = max(zs)
                self.assertAlmostEqual(unten,b['laube']['diele']+b['laube']['holm'])
                self.assertAlmostEqual(oben,unten+hoehe)
                y0 = max(y for _,y,z in punkte if z==unten)
                self.assertAlmostEqual(y0,max(y for _,y,z in punkte if z==oben))
                innen = [y for _,y,z in punkte if unten+.2*hoehe<z<oben-.2*hoehe]
                boegen.append(abs(max(innen)-y0))
            grenzen.sort()
            for (_,rechts),(links,_) in zip(grenzen,grenzen[1:]):
                if links-rechts > b['laube']['brett']:
                    luecken.append(feld)
                else:
                    self.assertAlmostEqual(links-rechts,holz['fugeM'])
            # Vorderkante über dem Holm, Hinterkante trägt durchgehend.
            laube = b['laube']
            unten = laube['diele']+laube['holm']
            vorne = -laube['tiefe']+laube['pfosten']/2
            kanten = [ring for stoff,ring,_ in netz.flaechen if stoff=='hirn'
                      and laube['diele']<max(p[2] for p in ring)<unten+.05]
            self.assertTrue(kanten)
            self.assertGreater(max(p[2] for ring in kanten for p in ring),unten)
            for ring in kanten:
                for _,y,z in ring:
                    self.assertGreaterEqual(z,unten)
                    if y>vorne:
                        self.assertAlmostEqual(z,unten)

        self.assertEqual(luecken,holz['fehlstellen'])
        self.assertLessEqual(max(boegen),holz['stichM'])
        self.assertGreater(max(boegen),.75*holz['stichM'])


if __name__ == '__main__':
    unittest.main()
