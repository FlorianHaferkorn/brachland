"""
BRACHLAND — Grösse von Zunderschollen und Narben im Bild messen (D599, Flo 06.12.2026: Schollen „großflächig wie
Tarnflecken“). Nur numpy und Pillow.

  python3 tools/schollenmass.py <bild> <x0,y0,x1,y1> <mm_je_px> [name] [sigma_mm]

Misst in einem Ausschnitt (Wange eines Axtkopfs) die Helligkeitsstruktur nach Abzug der groben Schattierung (Hochpass,
Gauss σ = `sigma_mm`, Vorgabe 15 mm): **Autokorrelations-Halbwert** (Abstand, bei dem die Autokorrelation auf 0,5 fällt,
Mittel aus x und y — die typische Fleckbreite) und **Fleckgrössen** (zusammenhängende Flächen über bzw. unter 0,8 σ,
Ø als Kreis gleicher Fläche, Median und p90; Flecken unter 0,4 mm zählen nicht). Gleich gemessen an Referenzfotos
(`.cache/referenz/waffen/`, REFERENZ_WAFFEN) und an den Formbildern aus `tools/teilbild.py` (`nah`: 0,30 mm je px).
"""
import sys
from collections import deque
import numpy as np
from PIL import Image


def gauss(a, s):
    h, b = a.shape
    fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.rfftfreq(b)[None, :]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * (np.pi * s) ** 2 * (fx ** 2 + fy ** 2)), s=a.shape)


def flaechen(m):
    h, w = m.shape; lab = np.zeros((h, w), bool); groessen = []
    for y in range(h):
        for x in range(w):
            if m[y, x] and not lab[y, x]:
                q = deque([(y, x)]); lab[y, x] = True; c = 0
                while q:
                    a, b = q.popleft(); c += 1
                    for da, db in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        u, v = a + da, b + db
                        if 0 <= u < h and 0 <= v < w and m[u, v] and not lab[u, v]:
                            lab[u, v] = True; q.append((u, v))
                groessen.append(c)
    return np.array(groessen)


def miss(datei, box, mm_px, name='', sigma_mm=15.0):
    im = np.asarray(Image.open(datei).convert('L'), float)
    x0, y0, x1, y1 = box
    c = im[y0:y1, x0:x1]
    hp = c - gauss(c, sigma_mm / mm_px)
    f = np.fft.fft2(hp - hp.mean()); ak = np.fft.ifft2(f * np.conj(f)).real; ak /= ak[0, 0]
    halb = (np.argmax(ak[0, :300] < 0.5) + np.argmax(ak[:300, 0] < 0.5)) / 2 * mm_px
    erg = dict(name=name, halbwert_mm=round(float(halb), 2))
    for vz, wort in ((1, 'hell'), (-1, 'dunkel')):
        m = vz * hp > 0.8 * hp.std()
        d = 2 * np.sqrt(flaechen(m) / np.pi) * mm_px; d = d[d > 0.4]
        erg[wort] = dict(n=int(len(d)), median_mm=round(float(np.median(d)), 1), p90_mm=round(float(np.percentile(d, 90)), 1), deckung=round(float(m.mean()), 2))
    return erg


if __name__ == '__main__':
    a = sys.argv[1:]
    box = tuple(int(v) for v in a[1].split(','))
    print(miss(a[0], box, float(a[2]), a[3] if len(a) > 3 else '', float(a[4]) if len(a) > 4 else 15.0))
