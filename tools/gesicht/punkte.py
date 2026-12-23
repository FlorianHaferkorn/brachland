"""Bildpunkte (GLR) je Bild erkennen: punkte.py <klein|gross> <aus.npz> <bild> [<bild> …]"""
import sys, time, pathlib
G = pathlib.Path(__file__).resolve().parents[2] / '.cache/gesicht'; sys.path.insert(0, str(G / 'gnm'))
import numpy as np
from PIL import Image, ImageDraw
from gnm.prediction.models import model_loader
from gnm.prediction.predictors import landmarks
from gnm.prediction.predictors.detectors import iterative_detector
art, aus, *bilder = sys.argv[1:]
t = time.time()
geladen = model_loader.load_checkpoint_from_directory(G / 'gewichte' / {'klein': 'glr_small', 'gross': 'glr_large'}[art])
modell = landmarks.LandmarkModel._build_from_loaded_checkpoint(geladen)
print('Modell', round(time.time() - t, 1), 's', flush=True)
finder = iterative_detector.IterativeDetector(model=modell)
alles = {}
for i, p in enumerate(bilder):
    bild = np.asarray(Image.open(p).convert('RGB')); t = time.time()
    kasten = finder.predict_from_image(bild)
    v = modell.predict_from_image(bild, roi=modell.roi_from_box(kasten[0]))
    xy, s = np.asarray(v.image_coordinates[0]), np.asarray(v.image_sigmas[0])
    print(pathlib.Path(p).name, 'Kästen', len(kasten), kasten[0], 'Sigma Median', np.round(np.median(s), 2), 'p90', np.round(np.percentile(s, 90), 2), round(time.time() - t, 1), 's', flush=True)
    alles[f'xy{i}'], alles[f'sigma{i}'], alles[f'pfad{i}'] = xy, s, p
    k = kasten[0]; alles[f'kasten{i}'] = np.asarray([k.x_min, k.y_min, k.x_max, k.y_max]) if hasattr(k, 'x_min') else np.zeros(4)
    b = Image.fromarray(bild); z = ImageDraw.Draw(b)
    for (x, y), q in zip(xy, np.ravel(s if s.ndim == 1 else s.max(-1))):
        f = (80, 255, 120) if q < np.median(s) * 1.5 else (255, 170, 40); z.ellipse([x - 2.5, y - 2.5, x + 2.5, y + 2.5], fill=f)
    b.save(str(aus).replace('.npz', f'-{i}.png'))
np.savez(aus, **alles)
