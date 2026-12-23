"""Eigene belaubte Zweige heimischer Sträucher (D543), RGBA-Atlas für den Landschaftsbestand."""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

KACHEL = 256
FAKTOR = 2


def blatt(zeichner, wurzel, winkel, laenge, art, ton, zufall):
    """Blatt mit Mittelrippe und abgesetzter Schattenhälfte, in Blattkoordinaten."""
    breite = laenge * (0.44, 0.31, 0.28)[art] * zufall.uniform(0.70, 1.12)
    dx, dy = math.cos(winkel), math.sin(winkel)
    biegung = zufall.uniform(-0.15, 0.15) * laenge

    def punkt(x, y):
        y += biegung * x * x
        return (wurzel[0] + dx * laenge * x - dy * y, wurzel[1] + dy * laenge * x + dx * y)

    links, rechts = [], []
    for i in range(25):
        t = i / 24
        dicke = (math.sin(math.pi * t) ** (0.68 if art == 0 else 0.87)) * breite
        if art == 0:
            dicke *= (1.32 - .60 * t) * (1 if i % 2 else .91)
        links.append(punkt(t, -dicke))
        rechts.append(punkt(t, dicke))
    grund = ((94, 122, 60), (85, 110, 53), (76, 110, 62))[art]
    farbe = lambda f: tuple(int(min(255, v * ton * f)) for v in grund)
    schatten = zufall.uniform(.82, .96)
    zeichner.polygon([*links, *reversed(rechts)], fill=farbe(1))
    rippe = [punkt(t/12, 0) for t in range(13)]
    zeichner.polygon([*links, *reversed(rippe)], fill=farbe(schatten))
    zeichner.line(rippe, fill=farbe(1.13), width=max(1, round(laenge * .020)))
    if laenge >= 18:
        for i in range(1, 5):
            t = i * .15
            for seite in [-1, 1]:
                tief = (math.sin(math.pi * t) * breite * .84) * seite
                zeichner.line([punkt(t, 0), punkt(t + .06, tief * .55), punkt(t + .14, tief)],
                              fill=farbe(1.04 if seite > 0 else .98), width=1)


def zweig(art, alter, variante):
    zufall = random.Random(5431 + 199 * art + 73 * alter + 287 * variante)
    s = KACHEL * FAKTOR
    im = Image.new('RGBA', (2*s, 2*s))
    zeichner = ImageDraw.Draw(im)
    holz = ((88, 82, 58), (113, 66, 49), (83, 80, 57))[art]
    blaetter = []
    farbspiel = zufall.uniform(.92, 1.06)

    def trieb(a, b, d, ebene, laenge):
        dx, dy = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dx, dy)
        winkel = math.atan2(dy, dx)
        abstand = (.128, .099, .079)[alter] * (1.35 if art == 1 else 1.0)
        anzahl = max(2, round(l / (s * abstand)))
        zeichner.line([a, b], fill=holz, width=max(1, round(d)))
        for j in range(1, anzahl + 1):
            t = j / (anzahl + .6)
            basis = (a[0] + dx*t, a[1] + dy*t)
            for seite in ([-1, 1] if art == 1 else [1 if (j + ebene) % 2 else -1]):
                dreh = winkel + seite * zufall.uniform(.62, 1.38)
                if ebene == 0 and j < anzahl:
                    radius = s * (.11 + .27 * math.sin(t * math.pi)**.72) * (1.14 - .49*t) * zufall.uniform(.75, 1.1)
                    spitze = (basis[0] + math.cos(dreh)*radius, basis[1] + math.sin(dreh)*radius)
                    trieb(basis, spitze, d*.53, 1, laenge)
                else:
                    if ebene == 1 and alter == 2 and j % 4 == 2 and zufall.random() < .34:
                        radius = s * (.105 + .045*zufall.random())
                        trieb(basis, (basis[0]+math.cos(dreh)*radius, basis[1]+math.sin(dreh)*radius),
                              d*.6, 2, laenge*.93)
                    stiel = laenge * zufall.uniform(.085, .14)
                    wurzel = (basis[0]+math.cos(dreh)*stiel, basis[1]+math.sin(dreh)*stiel)
                    zeichner.line([basis, wurzel], fill=holz, width=max(1, round(d*.32)))
                    blaetter.append((zufall.random()*.55+t*.45, wurzel, dreh+zufall.uniform(-.24,.24),
                                     laenge*zufall.uniform(.71,1.15), farbspiel*zufall.uniform(.75,1.2)))

    trieb((s,s*1.455),(s*zufall.uniform(.94,1.05),s*.62),s*.012,0,s*(.132,.100,.080)[alter])
    for _, wurzel, winkel, laenge, ton in sorted(blaetter):
        blatt(zeichner, wurzel, winkel, laenge, art, ton, zufall)
    # Alle Zweige bleiben im eigenen Atlasfeld, auch wenn ein Blatt seitlich übersteht.
    box = im.getbbox()
    im = im.crop(box)
    im.thumbnail((s*.96,s*.96), Image.Resampling.LANCZOS)
    karte = Image.new('RGBA', (s,s))
    karte.paste(im, ((s-im.width)//2,s-int(s*.02)-im.height))
    return karte.resize((KACHEL,KACHEL),Image.Resampling.LANCZOS)


def main():
    atlas = Image.new('RGBA', (4*KACHEL, 4*KACHEL))
    for art in range(3):
        for spalte in range(4):
            atlas.paste(zweig(art,min(spalte,2),spalte), (spalte*KACHEL,art*KACHEL))
    ziel = Path(__file__).resolve().parents[1] / 'public/material/strauchzweige.webp'
    atlas.save(ziel,'WEBP',method=6,quality=91)


if __name__ == '__main__':
    main()
