"""D1690 · Einstecken am Formbund ohne Blender, Maße in m."""
from math import cos, dist, sin, tau
from pathlib import Path
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools/schneiderei'))
from bund import Bund


def formbund():
    # 40 mm breit, die Oberkante fällt vorn um 12 mm ab.
    p, f = [], []
    for i in range(64):
        w = i*tau/64
        p.extend((.15*cos(w),.12*sin(w),z+.006*sin(w)) for z in (1.03,1.07))
        a,b = 2*i,2*((i+1)%64)
        f.extend(((a,b,a+1),(a+1,b,b+1)))
    return Bund(p,f)


class Bundprobe(unittest.TestCase):
    def test_oberkante_und_knopf(self):
        bund = formbund()
        self.assertAlmostEqual(bund.profil(0.,-.13)[1],1.064)
        self.assertAlmostEqual(bund.profil(0.,.16)[1],1.076)
        a,b = (-.005,-.127,1.074),(.005,-.127,1.078)
        self.assertAlmostEqual(dist(bund.einstecken(a),bund.einstecken(b)),dist(a,b))
        self.assertGreater(bund.einstecken(a)[1],-.12)
        # Am Rücken bleibt die Außenbahn auch bei großer Mehrweite außen.
        innen = bund.einstecken((0.,.18,1.072))
        aussen = bund.einstecken((0.,.181,1.072))
        self.assertLess(innen[1],aussen[1])
        self.assertLess(aussen[1],.12)
        self.assertGreater(bund.einstecken((0.,.18,1.116))[1],.12)

    def test_kuerzen_und_arme(self):
        bund = formbund()
        p = [(0.,-.128,1.),(.001,-.128,1.01),(.002,-.128,1.02),(.003,-.128,1.065),
             (.20,0.,.92),(.21,0.,.92),(.20,0.,.95),(.162,0.,1.16)]
        neu, behalten = bund.zuschnitt(p,[(0,1,2),(1,3,2),(4,5,6),(5,6,7)])
        self.assertEqual(behalten,[1,2,3])
        self.assertEqual(neu[4:],p[4:])
        self.assertGreater(neu[1][2],1.064-.032)
        self.assertLess(neu[1][2],1.064-.018)


if __name__ == '__main__':
    unittest.main()
