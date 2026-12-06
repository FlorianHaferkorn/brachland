"""
BRACHLAND — Gescannte CC0-Oberflächen für die Waffenteile (D598, Flo 06.12.2026: „zu matt und knetig“).

Lädt die Scans (Poly Haven, ambientCG; beide CC0, ohne Konto) nach `.cache/scans/<id>/` (nicht ins Repo) und leitet daraus
Graukarten ab, die `tools/waffenstoffe.py` beim Backen der Teile liest (`SCANS`): je Karte eine Struktur in realer Grösse,
**1 mm je Pixel**, Mittel 0,5, Streuung 0,18 (z-Wert), grosse Verläufe (> ¼ Kachel) entfernt, Weichzeichnung σ 0,7 px —
die Scans liefern Struktur auf Lesegrösse, kein Pixelrauschen (ADR-0018, R13). Farben kommen nicht aus den Scans: die
Töne bleiben die gemessenen Werte aus `waffenstoffe.py` (F0 Eisen, CIELAB-Holz, Rost); die Scans steuern, **wo** und **wie
fein** sie wechseln. Ins Repo kommen nur die gebackenen Karten (`public/material/waffenteile-axt-*.webp`).

  python3 tools/waffenscans.py [.cache/scans]

Quellen (Lizenz CC0 1.0, Herkunft auch in `assets/HERKUNFT.md`):
  * Poly Haven `ash_veneer` (1,0 m) — Esche, Faser; für Hickory mitbenutzt (beide ringporig, Überschlag)
  * Poly Haven `fine_grained_wood` (0,6 m) — gealtertes Holz: Griffpatina, Schmutz in der Faser
  * Poly Haven `rust_coarse_01` (2,2 m) — Narbenfelder (Höhe)
  * Poly Haven `rusty_metal_04` (2,0 m) — Rostflecken (Rotanteil) und Rostrauheit
  * Poly Haven `metal_plate_02` (2,0 m) — Schollen und Flecken der Walz-/Schmiedehaut (Helligkeit)
  * Poly Haven `blue_metal_plate` (2,5 m) — Schleif- und Kratzspuren (Rauheit); längs gestreckt = Schleifriefen
  * Poly Haven `brown_leather` (0,4 m) — Narbung (Höhe), Griffglanz (Rauheit)
  * ambientCG `Metal063` (Grösse nicht angegeben, **angenommen 1,0 m**) — dunkler, gealterter Stahl: Zunder/Schmiedeschwarz
"""
import os, sys, json, subprocess
import numpy as np
from PIL import Image

WURZEL = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', '.cache', 'scans'))
AUS = os.path.join(WURZEL, 'abgeleitet')
MM_JE_PX = 1.0

# id → (Quelle, Kachel in m, {Karte: (Datei-Teil, Art)})
SCANS = {
    'ash_veneer': ('polyhaven', 1.0, {'esche': ('diff', 'hell'), 'esche_rau': ('rough', 'grau')}),
    'fine_grained_wood': ('polyhaven', 0.6, {'altholz': ('col', 'hell'), 'altholz_rau': ('rough', 'grau')}),
    'rust_coarse_01': ('polyhaven', 2.2, {'narben': ('disp', 'grau')}),
    'rusty_metal_04': ('polyhaven', 2.0, {'rost': ('diff', 'rot'), 'rost_rau': ('rough', 'grau')}),
    'metal_plate_02': ('polyhaven', 2.0, {'schollen': ('diff', 'hell')}),
    'blue_metal_plate': ('polyhaven', 2.5, {'kratzer': ('rough', 'grau')}),
    'brown_leather': ('polyhaven', 0.4, {'leder': ('disp', 'grau'), 'leder_rau': ('rough', 'grau')}),
    'Metal063': ('ambientcg', 1.0, {'zunder': ('Color', 'hell'), 'zunder_rau': ('Roughness', 'grau'), 'zunder_hoehe': ('Displacement', 'grau')}),
}
# Faser in den Holzscans läuft im Bild waagrecht (ash_veneer) bzw. senkrecht (fine_grained_wood); abgeleitet immer senkrecht
# (v = Stielachse z bei Würfelprojektion, siehe `waffenstoffe._scan`).
DREHEN = {'esche', 'esche_rau'}


def hole(sid, quelle):
    ordner = os.path.join(WURZEL, sid)
    os.makedirs(ordner, exist_ok=True)
    if quelle == 'polyhaven':
        info = os.path.join(ordner, 'dateien.json')
        if not os.path.exists(info):
            subprocess.run(['curl', '-sf', '-A', 'brachland-werkzeug', '-o', info, f'https://api.polyhaven.com/files/{sid}'], check=True)
        d = json.load(open(info))
        for k in ('Diffuse', 'Rough', 'nor_gl', 'Displacement'):
            if k in d:
                url = d[k]['2k']['png']['url']
                ziel = os.path.join(ordner, os.path.basename(url))
                if not os.path.exists(ziel):
                    subprocess.run(['curl', '-sf', '-A', 'brachland-werkzeug', '-o', ziel, url], check=True)
    else:
        z = os.path.join(ordner, f'{sid}_2K-PNG.zip')
        if not os.path.exists(z):
            subprocess.run(['curl', '-sfL', '-A', 'brachland-werkzeug', '-o', z, f'https://ambientcg.com/get?file={sid}_2K-PNG.zip'], check=True)
        if not any(f.endswith('_Color.png') for f in os.listdir(ordner)):
            import zipfile
            zipfile.ZipFile(z).extractall(ordner)
    return ordner


def lies(ordner, teil):
    f = next(f for f in sorted(os.listdir(ordner)) if f.endswith('.png') and (f'_{teil}_' in f or f.endswith(f'_{teil}.png') or f'-PNG_{teil}' in f))
    im = Image.open(os.path.join(ordner, f))
    a = np.asarray(im).astype(np.float32)
    a /= 65535.0 if a.max() > 255 else 255.0
    return a, f


def weich(g, sigma):
    """Gauss über FFT, kachelbar (die Scans sind nahtlos)."""
    h, b = g.shape
    fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.rfftfreq(b)[None, :]
    return np.fft.irfft2(np.fft.rfft2(g) * np.exp(-2 * (np.pi * sigma) ** 2 * (fx ** 2 + fy ** 2)), s=g.shape).astype(np.float32)


def ableiten(a, art, px):
    if a.ndim == 3 and a.shape[-1] <= 2:
        a = a[..., 0]
    if a.ndim == 3:
        rgb = a[..., :3]
        if art == 'rot':   # Rostanteil: Rot über Blau, nach Helligkeit gewichtet (oxidrot gegen blankes Grau)
            g = np.clip(rgb[..., 0] - rgb[..., 2], 0, None) / (rgb.mean(-1) + 0.05)
        else:
            g = rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    else:
        g = a
    im = Image.fromarray(g.astype(np.float32), mode='F').resize((px, px), Image.LANCZOS)
    g = np.asarray(im, dtype=np.float32)
    # grosse Verläufe weg (Hochpass über ¼ Kachel, kachelbar gerollt)
    gross = weich(g, px / 8)
    g = g - gross
    g = (g - g.mean()) / (g.std() + 1e-6)
    g = weich(g, 0.7)
    return np.clip(0.5 + 0.18 * g / (g.std() + 1e-6), 0, 1)


def main():
    os.makedirs(AUS, exist_ok=True)
    liste = {}
    for sid, (quelle, kachel, karten) in SCANS.items():
        ordner = hole(sid, quelle)
        px = int(min(2048, max(256, round(kachel * 1000 / MM_JE_PX))))
        for name, (teil, art) in karten.items():
            a, datei = lies(ordner, teil)
            g = ableiten(a, art, px)
            if name in DREHEN: g = np.rot90(g).copy()
            Image.fromarray((g * 255 + 0.5).astype(np.uint8), mode='L').save(os.path.join(AUS, name + '.png'))
            liste[name] = dict(scan=sid, quelle=quelle, datei=datei, kachel_m=kachel, px=px, lizenz='CC0 1.0')
            print(f'{name:12} ← {quelle}/{sid}/{datei}: {px} px für {kachel} m ({kachel * 1000 / px:.2f} mm/px)')
    json.dump(liste, open(os.path.join(AUS, 'karten.json'), 'w'), indent=1)


if __name__ == '__main__':
    main()
