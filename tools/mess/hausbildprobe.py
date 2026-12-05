"""Prüft die bewegte Weststraßen-Hauskamera. Aufruf mit einem ortsblick-Ausgabeordner.
Kamera: tools/mess/weststrasse-blicke.json#haus über ortsblick.mjs, 112 Bilder bei 1120 × 630.
Dachkante: Bild 56, 131 Spalten gegen den Himmel. Helligkeit in 8-Bit-Graustufen.
Schwarzbild in dieser Tageslichtprobe: mindestens 99 % der Bildpunkte höchstens 8/255.
Ein lokaler Impuls liegt unter 55/255 und mindestens 20 Stufen unter beiden angrenzenden,
bewegungskompensierten Bildern, die sich gegenseitig um weniger als 16 Stufen unterscheiden.
Mit --stand: 48 PNGs der feststehenden Kamera aus blattlauf.mjs, gleiche AO-/TAA-Startphase.
Die Bildfelder geben in Pixeln links, oben, rechts und unten an.
Benötigt OpenCV und NumPy.
Lokale Dunkelimpulse sind ein Suchsignal: Auch reale bewegte Verdeckungen können es auslösen.
"""
import argparse
import json
from pathlib import Path

import cv2
import numpy as np


def dachkante(pfad):
    bild = cv2.imread(str(pfad), cv2.IMREAD_GRAYSCALE)
    if bild is None or bild.shape != (630, 1120):
        raise ValueError('Für die Dachkante wird das Originalbild 56 in 1120 × 630 benötigt.')
    # Gegen den freien Himmel auf der rechten Seite des Firsts, frei von Ästen.
    breite = []
    for x in range(760, 891):
        y = round(0.293 * (x - 760) + 70)
        streifen = bild[y - 20:y + 21, x].astype(float)
        oben, unten = np.median(streifen[:5]), np.median(streifen[-5:])
        if oben - unten < 70:
            continue
        # Lineare Interpolation zwischen Pixelzentren, getrennt für 10 und 90 % Deckung.
        kante = np.maximum.accumulate((oben - streifen) / (oben - unten))
        a, b = np.interp([0.1, 0.9], kante, np.arange(len(kante)))
        breite.append(b - a)
    if len(breite) < 100:
        raise ValueError('Dachkante nicht ausreichend sichtbar.')
    return {'spalten': len(breite), 'breite10bis90MedianPx': float(np.median(breite))}


def dunkelimpulse(pfad):
    video = cv2.VideoCapture(str(pfad))
    folge, anteile, helligkeiten, schwarzbilder = [], [], [], []
    breite, hoehe = 560, 315
    xx, yy = np.meshgrid(np.arange(breite, dtype=np.float32), np.arange(hoehe, dtype=np.float32))
    while True:
        ok, bild = video.read()
        if not ok:
            break
        grau = cv2.resize(cv2.cvtColor(bild, cv2.COLOR_BGR2GRAY), (breite, hoehe), interpolation=cv2.INTER_AREA)
        helligkeiten.append(float(grau.mean()))
        if np.count_nonzero(grau <= 8) >= 0.99 * grau.size:
            schwarzbilder.append(len(helligkeiten) - 1)
        folge.append(grau)
        if len(folge) < 3:
            continue
        alt, mitte, neu = folge
        def ausrichten(nachbar):
            fluss = cv2.calcOpticalFlowFarneback(mitte, nachbar, None, 0.5, 3, 15, 2, 5, 1.2, 0)
            return cv2.remap(nachbar, xx + fluss[:, :, 0], yy + fluss[:, :, 1],
                             cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(np.int16)

        vor, nach = ausrichten(alt), ausrichten(neu)
        impuls = (mitte < 55) & (vor - mitte > 20) & (nach - mitte > 20) & (np.abs(vor - nach) < 16)
        anteile.append(float(impuls[10:-10, 10:-10].mean()))
        folge.pop(0)
    video.release()
    if len(helligkeiten) != 112:
        raise ValueError('Erwartet werden die 112 Bilder der vollständigen Hausfahrt.')
    return {'bilder': len(helligkeiten), 'schwarzbilder': schwarzbilder, 'minMittlereHelligkeit': min(helligkeiten),
            'impulsPixelProzentMittel': float(np.mean(anteile) * 100),
            'impulsPixelProzentP95': float(np.percentile(anteile, 95) * 100)}



def standprobe(ort, bericht):
    if bericht.get('startphase') != {'ao': 0, 'versatzX': 0} or bericht.get('modus') != 'taa':
        raise ValueError('Die statische Probe benötigt die gemeinsame AO-/TAA-Anfangsphase 0.')
    if 'kamera=1352.1,37.45,410.3,1366.6,39.95,399.8' not in bericht.get('extra', ''):
        raise ValueError('Die statische Probe benötigt die Weststraßen-Hauskamera.')
    dateien = [ort / f'{i:03}.png' for i in range(48)]
    bilder = np.stack([cv2.imread(str(p), cv2.IMREAD_GRAYSCALE) for p in dateien]).astype(np.int16)
    if bilder.shape != (48, 540, 960):
        raise ValueError('Die statische Probe benötigt 48 PNG-Bilder in 960 × 540.')
    felder = {'gesamt': (0, 0, 960, 540), 'laub': (210, 0, 335, 271),
              'dach': (395, 20, 746, 139), 'fassade': (354, 163, 740, 359),
              'gras': (232, 365, 749, 474)}
    werte = {}
    for name, (x, y, rechts, unten) in felder.items():
        folge = bilder[:, y:unten, x:rechts]
        vor, mitte, nach = folge[:-2], folge[1:-1], folge[2:]
        dunkel = (mitte < 55) & (vor - mitte > 20) & (nach - mitte > 20) & (np.abs(vor - nach) < 16)
        werte[name] = {'feld': felder[name], 'dunkleImpulsPixelProBild': float(dunkel.sum() / len(mitte)),
                       'dunkleImpulsProzent': float(100 * dunkel.mean()),
                       'betroffeneBildpunkte': int(np.any(dunkel, axis=0).sum()),
                       'mittlereAbweichung': float(np.abs(folge - folge.mean(axis=0)).mean())}
    return werte


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ordner', type=Path)
    parser.add_argument('--stand', action='store_true', help='Die feststehende 48-Bilder-Probe auswerten.')
    args = parser.parse_args()
    ort = args.ordner
    bericht = json.loads((ort / 'bericht.json').read_text())
    if args.stand:
        print(json.dumps(standprobe(ort, bericht), indent=2, ensure_ascii=False))
        raise SystemExit(0)
    probe = bericht['probe']
    kamera = Path(__file__).with_name('weststrasse-blicke.json')
    if probe != json.loads(kamera.read_text())['haus']:
        parser.error('Abweichende Hauskamera.')
    werte = {'dach': dachkante(ort / 'blick-56.jpg'), 'fahrt': dunkelimpulse(ort / 'gang.mp4')}
    print(json.dumps(werte, indent=2, ensure_ascii=False))
    if werte['fahrt']['schwarzbilder']:
        raise SystemExit(1)
