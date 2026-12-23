"""
BRACHLAND — Haltung aus einem Video mit sichtbarer Klinge (D953): 2D-Skelett von macOS (Vision) → 3D → Posenfelder.
**Nicht im Gate.** Ersetzt für solche Videos die Tiefenschätzung aus `videoposen.py` (D430 §7.6: Unterarm schwankt ±20 %,
Waffe unbekannt). Hier trägt ein festes Gerippe: Knochenlängen, Handabstand am Griff und Klingenlänge sind bekannt, die
Tiefe folgt daraus. Die Richtung der Klinge ist je Bild von Hand abgelesen (Datei `auftrag.json`, Feld `klinge`).

  python3 tools/videohaltung.py <auftrag.json> <aus.json>        dann  PROBE=<aus.json> … tools/clipnachbau.py

Bildraum: x rechts, y hoch, z zur Kamera, Meter; Ursprung am vorderen Fuss. Körperraum: rechts, vorn, hoch.
Auftrag: { posen, massstab (Bildpunkte je Meter), fuss [x, y] (Bildpunkte, vorderer Fuss), ziel_grad (so weit dreht das Ziel aus
der Bildebene zur Kamera), klinge {bild: [x, y, z]}, clips [{ name, von, bis, takt [[videobild, clipbild], …], vor, nach }] }.
"""
import json, math, sys
import numpy as np
from scipy.optimize import least_squares
from scipy.sparse import lil_matrix

RIG = dict(huefte_h=0.962, rumpf=0.40, arm=0.446, schulter=0.115, huefte_v=-0.032, neig0=-1.6)   # Wanderin, wie `videoposen.py`
OBER, UNTER, SCHULTER, RUMPF, GRIFF = 0.285, 0.255, 0.19, 0.50, 0.20                              # Person im Video, 1,75 m
einheit = lambda v: v / max(1e-9, np.linalg.norm(v))


def lies(auftrag):
    d = json.load(open(auftrag['posen']))
    W, H, s = d['breite'], d['hoehe'], auftrag['massstab']
    fx, fy = auftrag['fuss']
    namen = dict(sr='right_shoulder_1', er='right_forearm', hr='right_hand', sl='left_shoulder_1', el='left_forearm', hl='left_hand', w='root')
    P, G = [], []
    for b in d['bilder']:
        z = max(b['zwei'], key=lambda p: p['neck_1_joint'][1] * (p['neck_1_joint'][2] > .2))
        q = {k: (z.get(n + '_joint') or z.get(n) or [0, 0, 0]) for k, n in namen.items()}
        P.append([[(q[k][0] * W - fx) / s, (fy - (1 - q[k][1]) * H) / s] for k in namen])
        G.append([max(0, q[k][2] - .15) for k in namen])
    return np.array(P), np.array(G)


def loese(P, G, klinge, f, r):
    """Je Bild 17 Grössen: Becken (3), Neigung vor/seit, Gier, Ellbogen (6), rechte Hand (3), Spiel der linken Hand am Griff (2)."""
    n, m, auf = len(P), 17, np.array([0, 1, 0.])
    x0 = np.zeros((n, m))
    for i in range(n):
        x0[i, :3] = [*P[i, 6], 0]
        x0[i, 3:6] = [.1, 0, .8]
        x0[i, 6:9] = [*P[i, 1], .1]; x0[i, 9:12] = [*P[i, 4], .3]; x0[i, 12:15] = [*P[i, 2], .1]

    def stelle(x):
        b, nv, ns, g = x[:3], x[3], x[4], x[5]
        hals = b + RUMPF * einheit(auf + math.tan(nv) * f + math.tan(ns) * r)
        quer = math.cos(g) * r + math.sin(g) * f                  # + = rechte Schulter vor
        return hals, hals + SCHULTER * quer, hals - SCHULTER * quer

    def rest(X):
        X = X.reshape(n, m); R = []
        for i, x in enumerate(X):
            _, sr, sl = stelle(x); er, el, hr = x[6:9], x[9:12], x[12:15]
            hl = hr - GRIFF * klinge[i] + np.array([x[15], x[16], 0])
            a = [(p[:2] - P[i, k]) * 12 * G[i, k] for k, p in ((0, sr), (1, er), (2, hr), (3, sl), (4, el), (5, hl), (6, x[:3]))]
            a.append([(np.linalg.norm(er - sr) - OBER) * 25, (np.linalg.norm(hr - er) - UNTER) * 25, (np.linalg.norm(el - sl) - OBER) * 25, (np.linalg.norm(hl - el) - UNTER) * 25])
            a.append([x[2] * 1.0, x[4] * 1.0, (x[3] - .15) * .5, x[15] * 8, x[16] * 8])
            # Ellbogen hängen eher tiefer und nach aussen als höher und innen (nur zur Wahl der Seite, schwach).
            a.append([((er + hr - 2 * sr) @ f < 0) * ((er + hr - 2 * sr) @ f) * 2, ((el + hl - 2 * sl) @ f < 0) * ((el + hl - 2 * sl) @ f) * 2])
            # Hände und Unterarme vor dem Rumpf, nicht in ihm: mindestens 0,27 m vor der Körperachse, in Blickrichtung der Brust.
            brust = math.cos(x[5]) * f - math.sin(x[5]) * r
            a.append([min(0, (p - x[:3]) @ brust - .27) * 14 for p in (hr, hl)])
            a.append([max(0, x[5] - 1.2) * 12])      # weiter als ~70° dreht die Schulterlinie über stehenden Füssen nicht
            b = np.zeros(m)
            if 0 < i < n - 1:
                b = (X[i - 1] - 2 * x + X[i + 1]) * np.array([4, 4, 5, 2, 2, 1.6] + [2.2, 2.2, 3] * 3 + [3, 3])
            R.append(np.concatenate([np.ravel(np.concatenate([np.ravel(q) for q in a])), b]))
        return np.concatenate(R)

    k = len(rest(x0)) // n; M = lil_matrix((n * k, n * m), dtype=int)
    for i in range(n):
        for j in (i - 1, i, i + 1):
            if 0 <= j < n: M[i * k:(i + 1) * k, j * m:(j + 1) * m] = 1
    e = least_squares(rest, x0.ravel(), jac_sparsity=M, loss='soft_l1', f_scale=.6, max_nfev=120)
    return e.x.reshape(n, m), stelle


def main():
    A = json.load(open(sys.argv[1])); P, G = lies(A)
    w = math.radians(A['ziel_grad']); f = np.array([-math.cos(w), 0, math.sin(w)]); r = np.array([-math.sin(w), 0, -math.cos(w)]); auf = np.array([0, 1, 0.])
    kb = sorted(int(k) for k in A['klinge']); KL = np.array([einheit(np.array(A['klinge'][str(k)], float)) for k in kb])
    von, bis = kb[0], kb[-1]; idx = range(von, bis + 1)
    klinge = np.array([einheit(np.array([np.interp(i, kb, KL[:, a]) for a in range(3)])) for i in idx])
    P, G = P[von:bis + 1], G[von:bis + 1]
    X, stelle = loese(P, G, klinge, f, r)
    lok = lambda v: np.array([v @ r, v @ f, v[1]])
    posen, fehler = {}, []
    for i, x in zip(idx, X):
        hals, sr, sl = stelle(x); er, el, hr = x[6:9], x[9:12], x[12:15]; hl = hr - GRIFF * klinge[i - von] + np.array([x[15], x[16], 0])
        for k, p in ((0, sr), (1, er), (2, hr), (3, sl), (4, el), (5, hl)):
            if G[i - von, k] > .3: fehler.append(np.linalg.norm(p[:2] - P[i - von, k]) * 100)
        g, nv = x[5], x[3]
        # Hand hängt an der Schulter der Wanderin, mit dem Armweg des Videos auf ihre Armlänge.
        s_arm = RIG['arm'] / (OBER + UNTER)
        b = lok(x[:3])
        posen[i] = dict(gier=math.degrees(g), neig=math.degrees(nv), becken=b, arm_r=lok(hr - sr) * s_arm, richt=lok(klinge[i - von]), ell=lok(er - (sr + hr) / 2))
    print(f'  {len(posen)} Bilder, Abstand Gerippe zu Bild: Median {np.median(fehler):.1f} cm, 95 % {np.percentile(fehler, 95):.1f} cm')
    ruhe_h = A['becken_h']; aus = []
    for c in A['clips']:
        T = c['takt']; keys = [[b, k] for b, k in c.get('vor', [])]
        for cb in range(int(math.ceil(T[0][1])), int(T[-1][1]) + 1):
            v = np.interp(cb, [t[1] for t in T], [t[0] for t in T]); i, t = int(v), v - int(v); a, b = posen[i], posen[min(bis, i + 1)]
            q = {k: a[k] * (1 - t) + b[k] * t for k in a}
            dr, nv = math.radians(q['gier'] + c.get('gier', 0)), math.radians(q['neig'])
            kv, kh = c['fuss'][0] - (c['fuss_becken'] - (q['becken'][1] - A['becken_v'])), min(0, (q['becken'][2] - ruhe_h) * RIG['huefte_h'] / ruhe_h)
            mitte = np.array([0, RIG['huefte_v'] + kv, RIG['huefte_h'] + kh]) + RIG['rumpf'] * np.array([0, math.sin(nv), math.cos(nv)])
            hand = mitte + RIG['schulter'] * np.array([math.cos(dr), math.sin(dr), 0]) + q['arm_r']
            keys.append([cb, dict(hand=[round(float(z), 3) for z in hand], richt=[round(float(z), 3) for z in einheit(q['richt'])], zwei='messer',
                                  rumpf=[round(math.degrees(dr), 1), round(q['neig'] - RIG['neig0'], 1)], huefte=round(-.45 * math.degrees(dr) + c.get('becken', 0), 1),
                                  koerper=[round(float(kv), 3), round(float(kh), 3)], fuss_r=c['fuss'], fuss_l=c['fuss_l'])])
        keys += [[b, k] for b, k in c.get('nach', [])]
        aus.append(dict(name=c['name'], grund=c['grund'], art='einmal', achse='messer', treffer=c['treffer'], schluessel=keys))
        for b, k in keys: print(c['name'], b, k if isinstance(k, str) else {x: k[x] for x in ('hand', 'richt', 'rumpf', 'huefte', 'koerper') if x in k})
    json.dump(dict(hiebe=aus), open(sys.argv[2], 'w'), indent=1)


main()
