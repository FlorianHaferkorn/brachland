"""
BRACHLAND — Porenkachel für die Haut der Bewohner (D590) aus dem LPS-Kopfscan (Infinite-Realities, CC-BY 3.0).

    python3 tools/hautporen.py [quelle.jpg] [public/material/haut-poren.webp]

Schneidet aus der 4096er Verschiebungskarte des Scans ein Wangenstück (~3 cm Haut), nimmt nur den Hochpass (Poren,
feinste Linien; die Form des Gesichts bleibt draussen), macht es kachelbar (um eine halbe Kachel versetzt eingeblendet)
und rechnet daraus eine Normalenkarte (Tangentenraum, OpenGL-Richtung wie three.js). Ausgabe 256² WebP.
Quelle liegt nicht im Repo: `.cache/cc0/menschen/lps/` (siehe `bewohnerbau.py`).
"""
import sys, os, math
import numpy as np
from PIL import Image

HIER = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HIER)


def cache():
    p = REPO
    while True:
        k = os.path.join(p, '.cache', 'cc0')
        if os.path.isdir(k): return k
        if os.path.dirname(p) == p: raise SystemExit('kein .cache/cc0 gefunden')
        p = os.path.dirname(p)


def gauss(a, sigma):
    h, w = a.shape; fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.rfftfreq(w)[None, :]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (math.pi * sigma) ** 2 * (fx ** 2 + fy ** 2)), s=a.shape)


def main():
    quelle = sys.argv[1] if len(sys.argv) > 1 else os.path.join(cache(), 'menschen', 'lps', 'Infinite-Level_02_Disp_NoSmoothUV-4096.jpg')
    ziel = sys.argv[2] if len(sys.argv) > 2 else os.path.join(REPO, 'public', 'material', 'haut-poren.webp')
    d = np.asarray(Image.open(quelle).convert('L')).astype(np.float64) / 255
    # Wange (Betrachter links) — Bildzeile oben = UV oben; ~160 px/cm in der 4096er Karte
    cx, cy, n = 1590, 1640, 512
    g = d[cy - n:cy + n, cx - n:cx + n]                    # doppelt so gross filtern: kein Randklingeln
    g = g - gauss(g, 10)                                   # Hochpass: Poren und feinste Linien
    p = g[n // 2:n // 2 + n, n // 2:n // 2 + n]; p = p / p.std()
    # kachelbar: vier um je eine halbe Kachel versetzte Kopien, jede dort ausgeblendet, wo ihre Naht liegt
    t = np.linspace(0, 1, n, endpoint=False) + 0.5 / n; wx = np.sin(t * math.pi) ** 2
    W = [np.outer(a, b) for a in (wx, 1 - wx) for b in (wx, 1 - wx)]           # (y, x)
    K = [p, np.roll(p, n // 2, 1), np.roll(p, n // 2, 0), np.roll(np.roll(p, n // 2, 0), n // 2, 1)]
    k = sum(w * q for w, q in zip([W[0], W[1], W[2], W[3]], K)) / np.sqrt(sum(w ** 2 for w in W))
    k = np.asarray(Image.fromarray(k.astype(np.float32)).resize((256, 256), Image.LANCZOS), np.float64)
    # Normale aus der Höhe (periodische Ableitung), Stärke so, dass die mittlere Neigung ~12° beträgt
    dx = (np.roll(k, -1, 1) - np.roll(k, 1, 1)) / 2; dy = (np.roll(k, -1, 0) - np.roll(k, 1, 0)) / 2
    s = math.tan(math.radians(12)) / np.sqrt(dx ** 2 + dy ** 2).mean()
    nx, ny = -dx * s, dy * s                             # Bildzeile nach unten = −V; OpenGL: +Y nach oben
    nz = np.ones_like(nx); l = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
    rgb = np.stack([nx / l, ny / l, nz / l], -1) * 0.5 + 0.5
    Image.fromarray((rgb * 255 + 0.5).clip(0, 255).astype(np.uint8)).save(ziel, 'WEBP', quality=90)
    print('Porenkachel', ziel, '%.0f KB' % (os.path.getsize(ziel) / 1024))


if __name__ == '__main__':
    main()
