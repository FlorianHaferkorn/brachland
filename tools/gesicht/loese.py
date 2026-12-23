"""Ein gemeinsamer GNM-Kopf aus mehreren Ansichten: loese.py <punkte.npz> <aus.npz> [gmr] [fov=Grad] [schritte=N] [breite=B] [hoehe=H] [prior=x]"""
import sys, time, pathlib
G = pathlib.Path(__file__).resolve().parents[2] / '.cache/gesicht'; sys.path.insert(0, str(G / 'gnm'))
import numpy as np, dataclasses
from PIL import Image
ein, aus, *rest = sys.argv[1:]
wahl = dict(r.split('=') for r in rest if '=' in r); mitgmr = 'gmr' in rest
import jax.numpy as jnp
from gnm.prediction import gnm_loader
from gnm.prediction.fitter import collection as C, correspondences as K, first_order_fitter as F, forward, landmarks as L, parameters as P, optimizer as O
from gnm.prediction.fitter.losses import face_losses
from gnm.prediction.fitter.processors import image_io, intrinsics, landmark_weights, landmarks as LP, pipeline, pnp_initializer, box, gmr as GP
from gnm.prediction.fitter.scenarios import collection_builder, presets, scenario
from gnm.shape import gnm_jax, gnm_numpy
t0 = time.time(); d = np.load(ein, allow_pickle=True); n = len([k for k in d.files if k.startswith('xy')])
gn = gnm_numpy.GNM.from_custom_file(str(G / 'gewichte/gnm_head.npz')); gn = gnm_loader.register_fitter_vertex_groups(gn) or gn; gj = gnm_jax.GNM.from_gnm(gn)
bilder = [np.asarray(Image.open(str(d[f'pfad{i}'])).convert('RGB')) for i in range(n)]
H, B = max(b.shape[0] for b in bilder), max(b.shape[1] for b in bilder)
bilder = [np.pad(b, ((0, H - b.shape[0]), (0, B - b.shape[1]), (0, 0)), mode='edge') for b in bilder]
import json
meta = json.load(open(G / 'gewichte/glr_small/metadata.json'))
def suche(o, k):
    if isinstance(o, dict):
        if k in o: return o[k]
        o = list(o.values())
    if isinstance(o, list):
        for x in o:
            r = suche(x, k)
            if r is not None: return r
idx = suche(meta, 'landmark_indices') or suche(meta, 'gnm_landmark_indices')
if idx is None: print('Schlüssel', {k: type(v).__name__ for k, v in meta.items()}, str(meta)[:600]); sys.exit(1)
gew = np.stack([.5 / np.mean(np.square(np.maximum(d[f'sigma{i}'].reshape(len(idx), -1), 1e-3)), -1) for i in range(n)])
pkt = L.Landmarks.from_same_person_images(points=np.stack([d[f'xy{i}'] for i in range(n)]), correspondences=K.LandmarkCorrespondences.create(indices=np.asarray(idx, np.int32)), weights=gew)
sz = scenario.Scenario.SINGLE_PERSON_IMAGES
bau = collection_builder.CollectionBuilder.from_scenario(sz, gnm_np=gn, image_processor=image_io.ImageProcessor.from_images(bilder))
stufen = presets.same_person_preset()
if 'schritte' in wahl:
    N = int(wahl['schritte']); stufen = tuple(dataclasses.replace(s, num_steps=N, learning_rate=presets.warmup_cosine_schedule(N)) for s in stufen)
kw = {'overrides': {'identity_prior': {'weight': float(wahl['prior'])}}} if 'prior' in wahl else {}
fit = F.FirstOrderFitter(stages=stufen, forward_fn=lambda parameters, collection: forward.landmark_fitting_forward(gnm_jnp=gj, parameters=parameters, collection=collection), losses=face_losses.build_face_loss(gnm_np=gn, **kw), verbose=False)
kette = [bau.processors[0], LP.ConstantLandmarksProcessor.create(pkt), *bau.processors[1:], landmark_weights.OutOfFrameWeightsProcessor(), intrinsics.IntrinsicsFromImageSizeProcessor(**({'fov_degrees': float(wahl['fov'])} if 'fov' in wahl else {})), pnp_initializer.GNMPnPInitializer(gnm_np=gn), fit]
print('bereit', round(time.time() - t0, 1), 's', flush=True)
col, par = pipeline.ProcessorPipeline(processors=tuple(kette)).process(C.Collection(), P.FittingParameters())
g, k = par.gnm, par.camera
v = lambda x: np.asarray(getattr(x, 'value', x))
idn, exp, rot, tra = v(g.identity), v(g.expression), v(g.rotations), v(g.translation)
print('gelöst', round(time.time() - t0, 1), 's  Formen', idn.shape, exp.shape, rot.shape, tra.shape, 'Identität rms', np.round(np.sqrt((idn ** 2).mean()), 2), 'max', np.round(np.abs(idn).max(), 2), 'Mimik rms', np.round(np.sqrt((exp ** 2).mean((-1))).ravel(), 2), flush=True)
aussen = forward.landmark_fitting_forward(gnm_jnp=gj, parameters=par, collection=col)
felder = {f.name: getattr(aussen, f.name) for f in dataclasses.fields(aussen)}
xy = None
for name, w in felder.items():
    if hasattr(w, 'shape') and w.shape[-2:] == (len(idx), 2): xy = np.asarray(w).reshape(n, -1, 2)
ident = idn.reshape(-1, idn.shape[-1])[0]
netze = [np.asarray(gn(identity=ident, expression=exp.reshape(-1, exp.shape[-1])[i], rotations=rot.reshape(-1, 4, 3)[i], translation=tra.reshape(-1, 3)[i])) for i in range(n)]
ruhe = np.asarray(gn(identity=ident))
sp = {}
if xy is not None:
    for i in range(n):
        f = np.linalg.norm(xy[i] - d[f'xy{i}'], axis=-1); s = d[f'sigma{i}'].reshape(len(idx), -1).max(-1); gut = s < np.median(s) * 1.5
        print(f'Bild {i}: Abstand sichere Punkte Median {np.median(f[gut]):.1f}, p90 {np.percentile(f[gut], 90):.1f} Pixel von {H}')
        sp[f'fit{i}'] = xy[i]
else: print('Ausgabefelder', {a: getattr(b, 'shape', type(b).__name__) for a, b in felder.items()})
kam = {f.name: v(getattr(k, f.name)) for f in dataclasses.fields(k) if getattr(getattr(k, f.name), 'value', None) is not None or hasattr(getattr(k, f.name), 'shape')}
print('Kamera', {a: (b.shape if b.size > 8 else np.round(b, 3).tolist()) for a, b in kam.items() if hasattr(b, 'shape')})
np.savez(aus, identitaet=ident, mimik=exp.reshape(n, -1), drehung=rot.reshape(-1, 4, 3), lage=tra.reshape(-1, 3), ruhe=ruhe, netze=np.stack(netze), dreiecke=np.asarray(gn.triangles), bilder=np.stack(bilder), **{f'kam_{a}': b for a, b in kam.items() if hasattr(b, 'dtype') and b.dtype != object}, **sp)
