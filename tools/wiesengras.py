"""Vier Wiesenhorste und ihre offenen Wuchsformen als sRGB-Albedo mit geradem Alpha backen.

python3 tools/wiesengras.py [ausgabe.webp]  (Pillow, NumPy, SciPy, OpenCV)
0,68 m je Kante, Fuß unten. Blattfotos und Rispen: Poly Haven grass_medium_02 und grass_medium_01 (CC0).
"""

from hashlib import md5
from math import pi
from urllib.request import Request, urlopen
from pathlib import Path
from random import Random
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, distance_transform_edt, find_objects, label


KANTE = 512
ABTASTUNG = 3
ZIEL = Path(__file__).resolve().parents[1] / "public/material/wiesengras.webp"
# Stammzahl, Blattzahl je Stamm, Höhe, Blattbreite, trockenes Altgras, Samenstände
# Kammgras-Wiesenmatrix, feuchter Pfeifengras-Horst, krautreicher Kalkrasen, alte Borstgrasmatte.
FORMEN = (
    (11, 13, .65, .90, .14, 3),
    (7, 21, .86, 1.18, .24, 8),
    (10, 11, .43, .94, .08, 1),
    (8, 22, .58, .98, .78, 2),
)


def misch(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


def ton(rgb, licht):
    return tuple(round(min(255, max(0, c * licht))) for c in rgb)


def bildpunkt(x, hoehe):
    return (round(KANTE * ABTASTUNG * x), round(KANTE * ABTASTUNG * (1 - hoehe)))


def blattkarte(karte, endung, pruefsumme, art="grass_medium_02"):
    name = f"{art}_{karte}_2k.{endung}"
    pfad = ZIEL.parents[2] / ".cache/cc0" / art / "textures" / name
    daten = pfad.read_bytes() if pfad.exists() else b""
    if md5(daten).hexdigest() != pruefsumme:
        url = f"https://dl.polyhaven.org/file/ph-assets/Models/{endung}/2k/{art}/{name}"
        with urlopen(Request(url, headers={"User-Agent": "BRACHLAND-Assetwerkstatt/1"}), timeout=60) as antwort:
            daten = antwort.read()
        if md5(daten).hexdigest() != pruefsumme:
            raise ValueError(f"Unerwartete Blattaufnahme: {name}")
        pfad.parent.mkdir(parents=True, exist_ok=True)
        pfad.write_bytes(daten)
    return np.asarray(Image.open(pfad))


def blattstreifen(farbe, maske):
    """Den Blattverlauf entzerren. Die Maske behält Risse, Rand und den wechselnden Querschnitt."""
    rechts = maske.shape[1] - np.argmax(maske[:, ::-1] > .10, axis=1)
    links = np.argmax(maske > .10, axis=1)
    y = np.linspace(maske.shape[0] - 1, 0, 257, dtype=np.float32)
    mitte = np.interp(y, np.arange(len(links)), .5 * (rechts + links))
    breite = np.interp(y, np.arange(len(links)), rechts - links)
    # Der transparente Rand liegt im Streifen, damit geknickte und geteilte Spitzen erhalten bleiben.
    x = mitte[:, None] + np.linspace(-.57, .57, 48)[None, :] * breite[:, None]
    rgba = np.dstack((farbe, np.rint(maske * 255).astype(np.uint8)))
    textur = cv2.remap(rgba, x.astype(np.float32), np.broadcast_to(y[:, None], x.shape).copy(),
                       cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return textur, breite / np.percentile(breite, 83)


def blattproben():
    nass = blattkarte("diff", "jpg", "3431e6de76f40f25bef48755f4c6a76a")
    alt = blattkarte("dry_diff", "jpg", "453fbbca1b45348a485ce7517fbbbedc")
    a = blattkarte("alpha", "png", "3b2ba296de3cffad18e8119e6ca693e5") / 65535.
    element, _ = label(a > .10)
    # Je ein Punkt innerhalb der fünf unbeschnittenen aufrechten Blätter der 2K-Aufnahme.
    # An diesen Stellen erschließt die Alphamaske auch gegabelte Blätter vollständig.
    rechtecke = find_objects(element)
    proben = []
    for x, y in ((107,1023), (1908,1093), (332,1148), (1398,1289), (787,1102)):
        i = element[y, x]
        if i == 0:
            raise ValueError(f"Das gesuchte Grasblatt bei ({x}, {y}) fehlt")
        rechteck = rechtecke[i-1]
        alpha = np.where(element[rechteck] == i, a[rechteck], 0.)
        proben.append([blattstreifen(bild[rechteck], alpha) for bild in (nass, alt)])
    return proben


def spreite(bild, probe, wurzel, ziel, hoehe, ueberhang, halbbreite, licht, drehung):
    """Eine fotografierte Spreite von der Scheide bis zur Spitze in ihren Wuchsbogen legen."""
    textur, profil = probe
    textur = textur.copy()
    # Diffuse Blattaufnahme; der Halmfuß erhält seinen Kontakt erst im Spiellicht.
    # Etwas weniger Licht am ineinander greifenden Blattgrund; einzelne Triebe
    # behalten dort die Zeichnung des Originals. Keine gerichteten Schlagschatten.
    fuss = 1.0 - .18 * (1.0 - np.clip(np.arange(257) / 88., 0, 1))**2
    textur[:, :, :3] = np.rint(textur[:, :, :3] * (licht * fuss[:, None, None])
                                * (.90, .96, .84)).clip(0, 255).astype(np.uint8)
    stufe = np.arange(0, 257, 8)
    t = stufe / 256
    x = wurzel + ziel * (.18*t + .82*t**1.8)
    y = hoehe*t - ueberhang*t**2.8
    dx = ziel*(.18 + 1.476*t**.8)
    dy = hoehe - 2.8*ueberhang*t**1.8
    laenge = np.maximum(.001, np.hypot(dx, dy))
    radius = halbbreite * np.clip(profil[stufe], .025, 1.7)
    radius *= .71 + .29*np.abs(np.cos(drehung + 1.8*t))
    x, y = x*KANTE*ABTASTUNG, (1-y)*KANTE*ABTASTUNG
    nx, ny = dy/laenge*radius*KANTE*ABTASTUNG, dx/laenge*radius*KANTE*ABTASTUNG
    links, rechts = np.stack((x-nx, y-ny), axis=1), np.stack((x+nx, y+ny), axis=1)
    ursprung = np.floor(np.minimum(links.min(axis=0), rechts.min(axis=0))).astype(int)
    ende = np.ceil(np.maximum(links.max(axis=0), rechts.max(axis=0))).astype(int)
    blatt = np.zeros((ende[1]-ursprung[1]+1, ende[0]-ursprung[0]+1, 4), dtype=np.uint8)
    for n, zeile in enumerate(stufe[:-1]):
        original = np.float32([[0, zeile], [47, zeile], [47, zeile+8], [0, zeile+8]])
        ecken = np.float32([links[n], rechts[n], rechts[n+1], links[n+1]])
        x0, y0, w, h = cv2.boundingRect(ecken)
        lokal = ecken - np.float32([x0, y0])
        verschiebung = cv2.getPerspectiveTransform(original, lokal)
        band = cv2.warpPerspective(textur, verschiebung, (w, h))
        # Die Filterung kann über das Segmentende hinaus ins nächste Stück
        # derselben Aufnahme lesen. So gibt es quer zum Blatt keine dunklen Nähte.
        maske = np.zeros((h, w), dtype=np.uint8)
        cv2.fillConvexPoly(maske, np.rint(lokal * 16).astype(np.int32), 1, shift=4)
        l, o = x0 - ursprung[0], y0 - ursprung[1]
        zielband = blatt[o:o+h, l:l+w]
        belegt = (maske > 0) & (band[:, :, 3] > 0)
        zielband[belegt] = band[belegt]
    bild.alpha_composite(Image.fromarray(blatt), tuple(ursprung))


def rispenproben():
    farbe = blattkarte("diff", "jpg", "000814eb2149add70695cf71bfb52c4b", "grass_medium_01")
    a = blattkarte("alpha", "png", "0810166131307c1094d37e73a8490542", "grass_medium_01") / 65535.
    # Begrenzungen der drei Fruchtstände in den 2K-Quellen; letzter Wert ist
    # die Halmachse am unteren Rand. Fremde Nachbarblätter liegen im selben UV-Atlas.
    proben = []
    for x, y, rechts, unten, stiel, kontur in (
        (1650,2,1880,325,1749, ((0,0),(.98,0),(.89,.46),(.57,.74),(.49,1),(.41,1),(.39,.50),(.28,.29),(0,.22))),
        (1883,25,2048,375,1892, ((0,0), (1,0), (1,1), (0,1))),
        (1915,455,2048,1138,1955, ((.16,0),(.83,0),(.92,.44),(1,.49),(1,.65),(.41,.70),(.35,1),(.26,1),(.16,.76),(0,.59),(.08,.38)))
    ):
        alpha = a[y:unten, x:rechts].copy()
        fenster = np.zeros(alpha.shape, dtype=np.uint8)
        cv2.fillPoly(fenster, [np.rint(np.array(kontur) * (rechts-x, unten-y)).astype(np.int32)], 1)
        alpha *= fenster
        teile, _ = label(alpha > .115, structure=np.ones((3, 3)))
        wurzel = np.where(alpha[-3] > .50)[0]
        achse = wurzel[np.argmin(np.abs(wurzel - (stiel-x)))]
        m = binary_dilation(teile == teile[-3, achse], iterations=2)
        rgba = np.dstack((farbe[y:unten, x:rechts], np.uint8(alpha * m * 255)))
        proben.append((Image.fromarray(rgba), achse / rgba.shape[1]))
    return proben


def rispe(bild, proben, zufall, wurzel, hoch, neigung):
    """Die durchlichteten Ährchen behalten die Verzweigungen und Lücken der Fotomaske."""
    kopf, fuss = zufall.choice(proben)
    laenge = hoch * zufall.uniform(.22, .37)
    ansatz = hoch - laenge
    achse = wurzel + .82 * neigung
    grund = bildpunkt(achse, ansatz)
    # Der eigene gebogene Stiel trägt den fotografierten Fruchtstand.
    t = np.linspace(0, 1, 21)
    bogen = [bildpunkt(wurzel + (achse-wurzel)*a**1.6, ansatz*a) for a in t]
    ImageDraw.Draw(bild).line(bogen, fill=(104,106,65), width=ABTASTUNG*2)
    h = max(1, round(laenge * KANTE * ABTASTUNG))
    w = max(1, round(h * kopf.width / kopf.height * zufall.uniform(.81, 1.05)))
    kopf = kopf.resize((w, h), Image.Resampling.LANCZOS)
    if zufall.random() < .5:
        kopf = kopf.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        fuss = 1 - fuss
    bild.alpha_composite(kopf, (round(grund[0] - w*fuss), grund[1]-h+1))


def pippau(zeichner, wurzel, x, hoch, zufall):
    """Lockere, gegabelte gelbe Köpfchen im Kalkrasen. Durchmesser ungefähr 1–2 cm."""
    stiel = (89, 107, 53)
    zeichner.line([bildpunkt(wurzel, .025), bildpunkt(x, hoch * .83)], fill=stiel, width=3)
    for dx in (-.052, .044):
        y = hoch * zufall.uniform(.90, 1.04)
        a = x + dx
        zeichner.line([bildpunkt(x, hoch * .71), bildpunkt(a, y)], fill=stiel, width=3)
        zeichner.ellipse([bildpunkt(a-.010, y+.010), bildpunkt(a+.010, y-.004)], fill=(197, 153, 49))
        zeichner.ellipse([bildpunkt(a-.006, y+.009), bildpunkt(a+.005, y+.002)], fill=(235, 190, 65))


def wiesenhorst(index, proben, aehren, jung=False):
    staemme, zahl, hoch, breite, alt, rispen = FORMEN[index]
    zufall = Random(54153 + index + 47 * jung)
    if jung:
        # Auf lückiger Narbe steht zwischen Mutterpflanze und jungen Seitentrieben
        # noch Erde. Die einzelnen Blätter behalten ihre physische Breite.
        staemme, zahl = 6, 6 if index == 1 else 5
        hoch *= .79
        rispen = 0
    bild = Image.new("RGBA", (KANTE * ABTASTUNG,) * 2)
    zeichner = ImageDraw.Draw(bild)
    # Lose Nachbarhorste stehen in verschiedener Tiefe. Aus dem Wurzelherz
    # ragen aufrechte junge Blätter, außen lagern ältere Blätter über.
    bestand = []
    for n in range(staemme):
        wurzel = (zufall.choice((.29, .41, .70)) + zufall.uniform(-.032, .032)
                  if index == 1 else zufall.uniform(.13, .84))
        if index == 3:
            wurzel = zufall.uniform(.10, .45)
        wachstum = zufall.uniform(.68, 1.13)
        gruppe = zufall.uniform(.26, .49) if index == 3 else zufall.uniform(-.13, .13)
        if jung:
            wurzel = .12 + .14 * n + zufall.uniform(-.043, .043)
            # Ein älterer Trieb und kleinere Tochterpflanzen an den Ausläufern.
            wachstum = (1.13 if n == 2 + index % 2 else zufall.uniform(.33, .77))
            gruppe *= .69
        for j in range(zahl):
            seite = zufall.uniform(-1, 1)
            laenge = hoch * wachstum * zufall.uniform(.55, 1.25)
            ziel = max(.035 - wurzel, min(.965 - wurzel, gruppe + seite * zufall.uniform(.09, .40)))
            haengt = laenge * (.10 + abs(seite)**1.15 * zufall.uniform(.32, .77))
            if index == 3:
                # Das Lager liegt in einer Richtung: steiler Ansatz, dann ein flacher Bogen.
                haengt = laenge * zufall.uniform(.65, .94)
            trocken = zufall.random() < alt
            tiefe = zufall.random()
            # Durchhängende Außenblätter und einzelne geknickte trockene Spreiten
            # verbinden die stehende Pflanze mit der liegenden Streu.
            if trocken and zufall.random() < .46:
                haengt = laenge * zufall.uniform(.80, 1.00)
            blatt = zufall.randrange(len(proben))
            bestand.append((tiefe, blatt, trocken, wurzel + zufall.uniform(-.020, .020),
                            ziel, laenge, haengt, breite * zufall.uniform(.0028, .0068),
                            zufall.uniform(.72, .88) + .09 * tiefe, zufall.uniform(-pi, pi)))
    for k in range(rispen):
        rispe(bild, aehren, zufall, zufall.uniform(.22, .76),
              zufall.uniform(*((.79, .97) if index == 1 else (.54, .82))), zufall.uniform(-.18, .16))
    for _, nr, trocken, *blatt in sorted(bestand):
        spreite(bild, proben[nr][trocken], *blatt)
    if index == 2 and not jung:
        for wurzel, x, h in ((.24, .20, .58), (.64, .69, .69), (.77, .87, .50)):
            pippau(zeichner, wurzel, x, h, zufall)
    # In zugehörigem Alpha filtern, dann die Randfarbe bis unter die durchsichtigen
    # Texel ziehen. Jede Variante erhält ihre eigene Isolation am Atlasrand.
    kante = KANTE // 2 if jung else KANTE
    klein = np.array(bild.resize((kante, kante), Image.Resampling.LANCZOS))
    leer = klein[:, :, 3] < 6
    py, px = distance_transform_edt(leer, return_distances=False, return_indices=True)
    klein[leer, :3] = klein[py[leer], px[leer], :3]
    return Image.fromarray(klein)


def main():
    ziel = Path(sys.argv[1]) if len(sys.argv) > 1 else ZIEL
    atlas = Image.new("RGBA", (2 * KANTE + KANTE // 2, 2 * KANTE))
    proben, aehren = blattproben(), rispenproben()
    for index in range(len(FORMEN)):
        atlas.paste(wiesenhorst(index, proben, aehren), (index % 2 * KANTE, index // 2 * KANTE))
        atlas.paste(wiesenhorst(index, proben, aehren, jung=True), (2 * KANTE, index * KANTE // 2))
    atlas.save(ziel, "WEBP", quality=94, alpha_quality=99, exact=True, method=6)


if __name__ == "__main__":
    main()
