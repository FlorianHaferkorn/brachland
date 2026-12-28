"""D1721. GLB-Schreibweg im Speicher, ohne Blender und ohne vorhandenen Haus-Export."""
from collections import Counter
import json
from pathlib import Path
import struct
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools/hausbau'))
import haus
import spiel


class Hausspiel(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.blatt = json.loads(haus.BLATT.read_text(encoding='utf8'))
        bau = haus.baue(cls.blatt, 0)
        cls.dateien, cls.info = spiel.ausgabe(bau)
        print(json.dumps(cls.info, ensure_ascii=False))

    def lese(self, stufe: str) -> tuple[dict, bytes]:
        daten = self.dateien[self.blatt['spiel']['name']+'-'+stufe+'.glb']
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
        self.assertLessEqual(self.info['atlas_byte'], 6_000_000)
        self.assertEqual(self.info['hausmaske_r8_byte'], 256*128)

    def test_stufen(self) -> None:
        for stufe in spiel.STUFEN:
            g, daten = self.lese(stufe)
            extras = g['scenes'][0]['extras']
            self.assertEqual((extras['stufe'], extras['blatt']), (stufe, self.blatt))
            teile = g['meshes'][0]['primitives']
            self.assertEqual(len(teile), self.info[stufe]['aufrufe'])
            self.assertLessEqual(len(teile), 4 if stufe == 'fern' else 5)
            self.assertEqual(sum(t['extras']['scheibe'] for t in teile), int(stufe != 'fern'))
            zahl, fuss = 0, 0
            for teil in teile:
                a = g['accessors']
                idx = a[teil['indices']]
                self.assertEqual(idx['componentType'], 5123)
                i = g['bufferViews'][idx['bufferView']]['byteOffset']
                indizes = struct.unpack_from(f"<{idx['count']}H", daten, i)
                self.assertEqual(len(indizes)%3, 0)
                zahl += len(indizes)//3
                ort, uv, maske = [a[teil['attributes'][k]] for k in ('POSITION', 'TEXCOORD_0', 'COLOR_0')]
                self.assertLess(max(indizes), ort['count'])
                self.assertEqual(ort['componentType'], 5126)
                self.assertEqual(maske['type'], 'VEC4')
                self.assertTrue(maske['normalized'] and uv['normalized'])
                self.assertEqual(ort['count'], uv['count'])
                self.assertEqual(ort['count'], maske['count'])
                fuss = min(fuss, ort['min'][1])
            self.assertEqual(zahl, self.info[stufe]['dreiecke'])
            self.assertAlmostEqual(fuss, -self.blatt['spiel']['fundamentM'], places=5)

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


if __name__ == '__main__':
    unittest.main()
