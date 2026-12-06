# BRACHLAND — R3 aus echten Fotos (D600): Kopf : Schliffband und helle Kopfpixel, gemessen wie tools/teilbild.py `miss`.
#
#   python3 tools/r3foto.py [--schreibe]
#
# Liest Zonen und Ausschnitte aus tools/r3foto.json, die Fotos aus .cache/referenz/waffen/ (lokal, nicht im Repo, Quellen
# in quellen.json dort). Ohne --schreibe nur Ausgabe und Vergleich mit dem gespeicherten `ergebnis`; mit --schreibe wird
# `ergebnis` ersetzt. Pillow und numpy (wie die anderen Bildwerkzeuge hier); nicht Teil von `make check`.
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

WURZEL = Path(__file__).resolve().parent.parent
JSON = WURZEL / 'tools' / 'r3foto.json'
FOTOS = WURZEL / '.cache' / 'referenz' / 'waffen'


def maske(groesse: tuple[int, int], polygone: list) -> np.ndarray:
    m = Image.new('L', groesse, 0)
    d = ImageDraw.Draw(m)
    for p in polygone:
        d.polygon([tuple(x) for x in p], fill=255)
    return np.array(m) > 0


def miss(f: dict) -> dict:
    bild = Image.open(FOTOS / f['datei']).convert('RGB').crop(tuple(f['kasten']))
    a = np.asarray(bild).astype(np.float32)
    L = 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]
    gruen = a[..., 1] - np.maximum(a[..., 0], a[..., 2]) > 10
    orange = a[..., 0] - a[..., 2] > 45
    kopf_roh = maske(bild.size, [f['kopf']]) & ~gruen & ~orange
    band_poly = maske(bild.size, f['band'])
    band, kopf = kopf_roh & band_poly, kopf_roh & ~band_poly
    mb, mk = float(np.median(L[band])), float(np.median(L[kopf]))
    stahl = kopf | band
    return dict(kopf_band=round(mk / mb, 3), hell_kopf=round(float(((L > 0.8 * mb) & kopf).sum() / kopf.sum()), 3),
                hell_stahl=round(float(((L > 0.8 * mb) & stahl).sum() / stahl.sum()), 3),
                band_flaeche=round(float(band.sum() / stahl.sum()), 3), L_kopf=round(mk, 1), L_band=round(mb, 1))


def main() -> None:
    daten = json.loads(JSON.read_text())
    neu = {n: miss(f) for n, f in daten['fotos'].items()}
    for n, e in neu.items():
        alt = daten['ergebnis'].get(n, {})
        abw = max((abs(e[k] - alt[k]) for k in ('kopf_band', 'hell_kopf') if k in alt), default=None)
        print(f"{n} {daten['fotos'][n]['klasse']:10s} Kopf:Band {e['kopf_band']:.3f}  hell Kopf {e['hell_kopf']:.3f}  "
              f"hell Stahl {e['hell_stahl']:.3f}  Band {e['band_flaeche']:.3f}" + (f"  (Abweichung zum Gespeicherten {abw:.3f})" if abw is not None else ''))
    if '--schreibe' in sys.argv:
        daten['ergebnis'] = neu
        JSON.write_text(json.dumps(daten, ensure_ascii=False, indent=2) + '\n')


if __name__ == '__main__':
    main()
