"""BRACHLAND: Baustofftexturen für alte Dorfhäuser (D1410), vollständig gerechnet, ohne fremde Vorlage.

    python3 tools/dorftexturen.py [ausgabe=public/material] [name ...]

Jede Kachel ist nahtlos, weil alles Rauschen auf dem Ring gefiltert wird. Kontraste sind absichtlich klein: Große
Unterschiede (Abbrüche, Wasserrand, Läufer) kommen aus der Schadenskarte je Haus (`src/world/wandschaden.ts`), sonst
wiederholten sich Flecken alle paar Meter. `-relief`: RG = Normale (OpenGL), B = Höhe.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

RNG = np.random.default_rng(1410)


def rauschen(n, grob, fein, steil=1.0, streckung=(1.0, 1.0), rng=RNG):
    """Periodisches Rauschen mit Wellenlängen von `grob` bis `fein` (Anteil der Kachel), Mittel 0, Streuung 1.
    `streckung` < 1 zieht die Zeichnung in dieser Richtung (Breite, Höhe) in die Länge."""
    h, b = (n, n) if np.isscalar(n) else n
    fy = np.fft.fftfreq(h)[:, None] * h / streckung[1]
    fx = np.fft.fftfreq(b)[None, :] * b / streckung[0]
    f = np.hypot(fx, fy)
    spektrum = np.where(f > 0, 1 / np.maximum(f, 1e-6) ** steil, 0) * np.exp(-(f * fein) ** 2) * (1 - np.exp(-(f * grob) ** 2))
    r = np.fft.ifft2(np.fft.fft2(rng.standard_normal((h, b))) * spektrum).real
    return (r - r.mean()) / r.std()


def weich(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mische(a, b, t):
    return a + (b - a) * t[..., None] if np.ndim(a) and np.shape(a)[-1:] == (3,) or np.ndim(b) and np.shape(b)[-1:] == (3,) else a + (b - a) * t


def ton(hexwert):
    return np.array([int(hexwert[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def relief(hoehe, meter):
    """Höhe in Metern auf einer Kachel von `meter` Kantenlänge in Normale und normierte Höhe."""
    h, b = hoehe.shape
    dx = (np.roll(hoehe, -1, 1) - np.roll(hoehe, 1, 1)) / (2 * meter / b)
    dy = (np.roll(hoehe, -1, 0) - np.roll(hoehe, 1, 0)) / (2 * meter / h)
    n = np.stack([-dx, dy, np.ones_like(dx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    lo, hi = np.percentile(hoehe, [.5, 99.5])
    return np.stack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, np.clip((hoehe - lo) / (hi - lo), 0, 1)], -1)


def putz(n=1024, meter=3.0):
    """Alter Kalkputz: flache Kellenschläge, weiche Senken, wenige Haarrisse. Fast ohne Farbunterschied."""
    kelle = np.zeros((n, n))
    y, x = np.mgrid[0:n, 0:n] / n
    # Jeder Kellenschlag ist eine leicht gekippte, weich auslaufende Fläche von 12 bis 30 cm.
    for _ in range(520):
        cx, cy, w = RNG.random(), RNG.random(), RNG.uniform(0, np.pi)
        a, b = RNG.uniform(.035, .085), RNG.uniform(.018, .040)
        dx, dy = (x - cx + .5) % 1 - .5, (y - cy + .5) % 1 - .5
        u, v = dx * np.cos(w) + dy * np.sin(w), -dx * np.sin(w) + dy * np.cos(w)
        r = np.maximum(np.abs(u) / a, np.abs(v) / b)
        f = 1 - weich(.72, 1.0, r + .10 * np.sin(u * 90 + cx * 9))
        kelle = kelle * (1 - f) + f * (RNG.uniform(-1, 1) * .0010 + (u / a) * RNG.uniform(-1, 1) * .0009 + (v / b) * RNG.uniform(-1, 1) * .0007)
    h = kelle + .0028 * rauschen(n, .5, .05, 1.6) + .00050 * rauschen(n, .05, .004, 1.0) + .00016 * rauschen(n, .01, .0012, .4)
    # Haarrisse: Nulllinien eines Rauschens, nur wo ein zweites es zulässt.
    linie = np.abs(rauschen(n, .4, .012, 1.7))
    riss = (1 - weich(.0, .022, linie)) * weich(1.0, 1.7, rauschen(n, .5, .08, 1.5))
    poren = weich(2.1, 2.9, rauschen(n, .02, .0022, .3))
    h -= .0011 * riss + .0009 * poren
    farbe = .5 + .035 * rauschen(n, .5, .04, 1.5) + .016 * rauschen(n, .05, .003, .9) + 16 * (kelle - kelle.mean()) - .13 * riss - .07 * poren
    r = relief(h, meter)
    r[..., 2] = np.clip(farbe, 0, 1)
    return {'dorf-putz': r}


def mauer(n=1024, meter=2.4):
    """Lagerhafter Bruchstein in Kalkmörtel: Scharen von 9 bis 17 cm, Steine bis 45 cm, Kanten gerundet und ausgebrochen."""
    y, x = (np.mgrid[0:n, 0:n] + .5) / n
    x = x + .0065 * rauschen(n, .3, .02, 1.4) + .0016 * rauschen(n, .04, .004)
    y = y + .0060 * rauschen(n, .4, .02, 1.5) + .0016 * rauschen(n, .04, .004)
    scharen = RNG.uniform(.09, .17, 60) / meter
    scharen = scharen[:int(np.searchsorted(np.cumsum(scharen), 1))]
    grenze = np.concatenate([[0], np.cumsum(scharen / scharen.sum())])
    schar = np.clip(np.searchsorted(grenze, y % 1, 'right') - 1, 0, len(scharen) - 1)
    hoehe, farbe, abstand = np.zeros((n, n)), np.zeros((n, n, 3)), np.full((n, n), -1.0)
    toene = [ton(t) for t in ('#ab9b80', '#a08f74', '#b4a489', '#978871', '#a69073', '#a49b89', '#ae9576', '#a08067')]
    for s in range(len(scharen)):
        br = RNG.uniform(.15, .45, 30) / meter
        br = br[:max(4, int(np.searchsorted(np.cumsum(br), 1)))]
        gr = np.concatenate([[0], np.cumsum(br / br.sum())])
        maske = schar == s
        px = (x[maske] + RNG.random()) % 1
        k = np.clip(np.searchsorted(gr, px, 'right') - 1, 0, len(br) - 1)
        u = (px - gr[k]) * meter
        w = (gr[k + 1] - gr[k]) * meter
        v, hoch = ((y[maske] % 1) - grenze[s]) * meter, (grenze[s + 1] - grenze[s]) * meter
        fuge = RNG.uniform(.005, .014, len(br))[k]
        rund = RNG.uniform(.018, .040, len(br))[k]
        qx, qy = np.abs(u - w / 2) - (w / 2 - fuge - rund), np.abs(v - hoch / 2) - (hoch / 2 - fuge - rund)
        d = rund - np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) - np.minimum(np.maximum(qx, qy), 0)
        kipp, quer, stand = RNG.uniform(-.09, .09, len(br))[k], RNG.uniform(-.07, .07, len(br))[k], RNG.uniform(-.007, .009, len(br))[k]
        abstand[maske] = d
        hoehe[maske] = stand + kipp * (u - w / 2) + quer * (v - hoch / 2)
        wahl = RNG.choice(len(toene), len(br), p=[.19, .17, .17, .14, .11, .10, .08, .04])
        farbe[maske] = np.array(toene)[wahl][k] * RNG.uniform(.90, 1.08, len(br))[k][:, None]
    rauh, korn = rauschen(n, .06, .006, 1.1), rauschen(n, .012, .0014, .5)
    d = abstand + .0026 * rauschen(n, .05, .005, .9)
    stein = weich(.0, .012, d)
    woelbung = np.sqrt(np.clip(d / .03, 0, 1))
    schicht = rauschen(n, .15, .006, 1.2, (.35, 2.2))
    h_stein = .012 + hoehe + .013 * woelbung + .0016 * rauh + .0012 * schicht + .0006 * korn
    h_moertel = .004 + .0026 * rauschen(n, .12, .01, 1.2) + .0011 * korn
    h = h_moertel * (1 - stein) + np.maximum(h_stein, h_moertel) * stein
    f_stein = farbe * (1 + .055 * rauh + .045 * korn + .045 * schicht)[..., None]
    f_moertel = ton('#b8a888') * (1 + .05 * rauschen(n, .3, .02, 1.3) + .07 * korn)[..., None]
    f = f_moertel * (1 - stein[..., None]) + f_stein * stein[..., None]
    # Verdeckung in der Fuge: Mörtel neben hohem Stein bekommt weniger Himmel.
    tief = sum(np.roll(h, (a, b), (0, 1)) for a, b in ((7, 0), (-7, 0), (0, 7), (0, -7), (5, 5), (-5, -5), (5, -5), (-5, 5))) / 8 - h
    f *= (1 - np.clip(tief / .030, -.10, .34))[..., None]
    return {'dorf-mauer': f, 'dorf-mauer-relief': relief(h, meter)}


# Pfannendach: 8 x 6 Pfannen je Kachel, eine Pfanne 25 cm breit, 35 cm sichtbar. Dieselben Maße benutzt `pfannendach.ts`.
def welle(u):
    """Querschnitt einer Hohlpfanne über die Breite 0..1, Höhe 0..1: flache Mulde, runder Wulst rechts."""
    u = u % 1
    return np.where(u < .62, .10 * np.cos(u / .62 * np.pi) ** 2 * np.where(u < .31, .9, 1), np.sin(np.clip((u - .62) / .38, 0, 1) * np.pi) ** .9)


def dach(n=1024):
    y, x = (np.mgrid[0:n, 0:n] + .5) / n
    sx = 8 * (x + .0010 * rauschen(n, .2, .01)); sy = 6 * (y + .0012 * rauschen(n, .12, .008))
    k, r = np.floor(sx).astype(int) % 8, np.floor(sy).astype(int) % 6
    u, v = sx % 1, sy % 1   # v = 0 am Ende der oberen Pfanne, 1 an der Tropfkante
    je = RNG.random((6, 8, 4))[r, k]
    h = .030 * welle(u) + .020 * v
    rauh, korn = rauschen(n, .08, .006, 1.0), rauschen(n, .012, .0014, .4)
    h += .0009 * rauh + .0004 * korn
    toene = np.array([ton(t) for t in ('#86543d', '#7c4d39', '#8f5f46', '#744937', '#825642', '#95674c')])
    f = toene[(je[..., 0] * 6).astype(int)] * (.90 + .20 * je[..., 1])[..., None]
    f *= (1 + .09 * rauh + .06 * korn)[..., None]
    # Verwitterung: Läufer in Falllinie, dunkler Algenbelag unten an der Pfanne, helle Krustenflechten.
    lauf = rauschen(n, .3, .008, 1.0, (1.6, .25))
    f = f * (1 - .17 * np.clip(lauf + .4, 0, 1.6) * (.35 + .65 * v))[..., None]
    belag = weich(.35, 1.5, rauschen(n, .25, .012, 1.2) + 1.0 * v - .3)
    f = f * (1 - .42 * belag)[..., None] + ton('#3b352b') * (.42 * belag)[..., None]
    flechte = weich(1.55, 2.0, rauschen(n, .05, .006, .8) + .35 * rauschen(n, .4, .1, 1.5))
    f = f * (1 - .55 * flechte)[..., None] + ton('#a39a7c') * (.55 * flechte)[..., None]
    # Überdeckung: Unter der Tropfkante der oberen Reihe liegt Schatten, in der Seitenfuge auch.
    f *= (1 - .62 * (1 - weich(.0, .10, v)) - .0)[..., None] * (1 - .38 * (1 - weich(.0, .055, np.minimum(u, 1 - u))))[..., None]
    h -= .012 * (1 - weich(.0, .05, v))
    rel = relief(h, 2.05)
    return {'dorf-dach': np.clip(f, 0, 1), 'dorf-dach-relief': rel}


def holz(n=1024, meter=1.0):
    """Verwittertes Nadelholz, Faser entlang v. Fast farblos um 0,5: Der Ton kommt vom Bauteil."""
    y, x = (np.mgrid[0:n, 0:n] + .5) / n
    zug = rauschen(n, .6, .04, 1.8, (.8, .55))
    lage = x * 26 + .42 * zug
    ast = np.zeros((n, n))
    for _ in range(9):
        cx, cy, s = RNG.random(), RNG.random(), RNG.uniform(.010, .022)
        dx, dy = (x - cx + .5) % 1 - .5, (y - cy + .5) % 1 - .5
        d = np.hypot(dx / s, dy / (s * 1.7))
        lage += np.sign(dx) * 1.1 * np.exp(-(d / 2.6) ** 2)
        ast = np.maximum(ast, 1 - weich(.75, 1.05, d))
    # Frühholz wittert aus, Spätholz bleibt als Rippe stehen: Sägezahn statt Sinus. 26 ganze Jahrringe, also nahtlos.
    ring = lage % 1
    rippe = ring ** 2.2 * (1 - weich(.93, 1.0, ring))
    faser = rauschen(n, .05, .0016, .55, (1.0, .045))
    grob = rauschen(n, .3, .01, 1.1, (1.0, .10))
    riss = weich(1.75, 2.3, rauschen(n, .04, .0022, .6, (1.0, .028)) + .35 * grob)
    h = .0011 * rippe + .00030 * faser + .0006 * grob - .0032 * riss - .0008 * ast
    f = .52 + .14 * (rippe - .3) + .055 * faser + .060 * grob - .30 * riss - .18 * ast
    return {'dorf-holz': np.repeat(np.clip(f, 0, 1)[..., None], 3, -1) * np.array([1.02, 1.0, .97]), 'dorf-holz-relief': relief(h, meter)}


def blech(n=512):
    """Altes Zink- und Kupferblech um 0,5: stumpfe Oxidflecken, grünspanige Läufer, etwas Rost."""
    wolke, korn = rauschen(n, .4, .012, 1.2), rauschen(n, .03, .003, .5)
    lauf = rauschen(n, .3, .01, 1.0, (1.4, .2))
    f = np.full((n, n, 3), .5) * (1 + .13 * wolke + .06 * korn)[..., None]
    gruen = weich(.2, 1.5, lauf + .4 * wolke)
    f = f * (1 - .62 * gruen)[..., None] + np.array([.40, .56, .50]) * (.62 * gruen * (1 + .1 * korn))[..., None]
    rost = weich(1.1, 1.9, rauschen(n, .12, .008, 1.0) + .3 * lauf)
    f = f * (1 - .72 * rost)[..., None] + np.array([.62, .38, .23]) * (.72 * rost * (1 + .15 * korn))[..., None]
    return {'dorf-blech': f}


def erde(n=1024, meter=3.0):
    """Festgetretener Hofboden: Lehm, eingetretener Kies, flache Trittmulden."""
    y, x = np.mgrid[0:n, 0:n] / n
    grob, mittel, korn = rauschen(n, .5, .04, 1.5), rauschen(n, .08, .008, 1.0), rauschen(n, .012, .0014, .4)
    h = .006 * grob + .0030 * mittel + .0010 * korn
    f = ton('#6d5a44') * (1 + .07 * grob + .10 * mittel + .10 * korn)[..., None]
    toene = [ton(t) for t in ('#8d8474', '#7a7264', '#9c9383', '#6b6459', '#8a7660', '#a59c8c')]
    dichte = weich(-.6, 1.3, rauschen(n, .5, .06, 1.4))
    for _ in range(15000):
        cx, cy = RNG.integers(0, n, 2)
        if RNG.random() > .10 + .9 * dichte[cy, cx]:
            continue
        r = min(.030, .0045 * RNG.pareto(2.1) + .0045) / meter * n
        q = int(r * 1.7) + 2
        ys, xs = np.arange(cy - q, cy + q + 1), np.arange(cx - q, cx + q + 1)
        w, s = RNG.uniform(0, np.pi), RNG.uniform(.6, .95)
        gx, gy = np.meshgrid(xs - cx, ys - cy)
        a, b = gx * np.cos(w) + gy * np.sin(w), -gx * np.sin(w) + gy * np.cos(w)
        d = np.sqrt((a / r) ** 2 + (b / (r * s)) ** 2) + .10 * np.sin(np.arctan2(b, a) * 3 + w * 5)
        voll = 1 - weich(.86, 1.04, d)
        ix = np.ix_(ys % n, xs % n)
        kuppe = np.sqrt(np.clip(1 - d * d, 0, 1)) * r / n * meter * RNG.uniform(.35, .75)
        h[ix] = np.maximum(h[ix], h[ix] * (1 - voll) + (h[cy, cx] - .0008 + kuppe) * voll)
        farbe = toene[RNG.integers(len(toene))] * RNG.uniform(.78, 1.12)
        rand = 1 - .35 * weich(.6, 1.0, d) * voll
        f[ix] = f[ix] * (1 - voll)[..., None] + (farbe * (1 + .06 * korn[ix])[..., None]) * voll[..., None]
        f[ix] *= rand[..., None]
    # Zertretene Halme und Nadeln.
    halm = weich(2.1, 2.7, rauschen(n, .05, .0016, .6, (1.0, .10))) + weich(2.1, 2.7, rauschen(n, .05, .0016, .6, (.10, 1.0)))
    f = mische(f, ton('#97835a'), np.clip(halm, 0, 1) * .7)
    return {'dorf-erde': f, 'dorf-erde-relief': relief(h, meter)}


ALLE = {'putz': putz, 'mauer': mauer, 'dach': dach, 'holz': holz, 'blech': blech, 'erde': erde}
if __name__ == '__main__':
    ziel = Path(sys.argv[1] if len(sys.argv) > 1 else 'public/material')
    for i, (name, bau) in enumerate(ALLE.items()):
        if len(sys.argv) > 2 and name not in sys.argv[2:]:
            continue
        RNG = np.random.default_rng(1410 + i)
        rauschen.__defaults__ = (*rauschen.__defaults__[:-1], RNG)
        for datei, bild in bau().items():
            Image.fromarray((np.clip(bild, 0, 1) * 255 + .5).astype(np.uint8)).save(
                ziel / f'{datei}.webp', quality=88 if 'relief' in datei or datei == 'dorf-putz' else 82, method=6)
            print(datei, (ziel / f'{datei}.webp').stat().st_size // 1024, 'KB')
