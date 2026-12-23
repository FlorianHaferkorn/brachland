"""Spielnetz auf den gelösten Kopf ziehen: ziehen.py <kopf.npz> <aus.json> <name>=<bild>[:x,y,faktor] … [mimik=1] [spiegeln=1] [narbe=u1,v1,u2,v2]. Die Bilder in der Folge des Lösers, das erste von vorn; x, y, faktor nur, wenn der Löser einen vergrösserten Ausschnitt sah; `narbe` ist eine Strecke im ersten Bild, an der die Braue eine Lücke bekommt. Die Unterteilung nach Catmull und Clark ist linear, deshalb
wird gleich die unterteilte Fläche an die Zielfläche gelegt, nicht der Käfig."""
import sys, json, pathlib, time; G = pathlib.Path(__file__).resolve().parents[2] / '.cache/gesicht'; sys.path[:0] = [str(G / 'gnm'), str(pathlib.Path(__file__).parent)]
import numpy as np, scipy.sparse as sp, male as M
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
from gnm.shape import gnm_numpy
wahl = dict(a.split('=') for a in sys.argv[3:]); sicht = [(n, *b.partition(':')[::2]) for n, b in wahl.items() if n not in ('mimik', 'spiegeln', 'narbe')]; t0 = time.time(); d = np.load(sys.argv[1]); k = json.load(open(G / 'aus/kaefig.json'))   # aus kaefig.mjs
gn = gnm_numpy.GNM.from_custom_file(str(G / 'gewichte/gnm_head.npz')); raw = np.load(G / 'gewichte/gnm_head.npz'); gruppe = dict(zip(raw['vertex_group_names'].tolist(), raw['vertex_groups'])); q = raw['quads']
v = np.asarray(gn(identity=d['identitaet'], expression=d['mimik'][0] * float(wahl.get('mimik', 1)))).astype(float)
if float(wahl.get('spiegeln', 1)): s = float(wahl.get('spiegeln', 1)); w = v[raw['mirror_indices']] * [-1, 1, 1]; v = v * (1 - s / 2) + w * s / 2
# Rahmen des Spielnetzes: mm, Ursprung zwischen den Hornhäuten, Pupillen 62 mm auseinander
li, re = [v[gruppe[g] > .5] for g in ('left_eye', 'right_eye')]; ml, mr = li.mean(0), re.mean(0); vorn = max(li[:, 2].max(), re[:, 2].max()); m = 62 / np.abs(ml[0] - mr[0]); Z = (v - [(ml[0] + mr[0]) / 2, (ml[1] + mr[1]) / 2, vorn]) * m
irisy = np.concatenate([Z[(gruppe['pupils'] > .5)]])[:, 1].mean(); Z[:, 1] -= irisy
haut = gruppe['skin_exterior'] > .5
hq = q[haut[q].all(1)]; hf = np.concatenate([hq[:, [0, 1, 2]], hq[:, [0, 2, 3]]])
# Säume im Google-Netz: Lidkante und Lippenlinie sind Ränder der Aussenhaut
kn = np.concatenate([hq[:, [i, (i + 1) % 4]] for i in range(4)]); kn.sort(1); u, c = np.unique(kn, axis=0, return_counts=True); rand = np.unique(u[c == 1]); R = Z[rand]
print('Maßstab', m.round(1), 'Rand', len(rand), 'Haut', len(hq), 'Vierecke')
t68 = np.loadtxt(G / 'gnm/gnm/shape/data/landmarks/head_sparse_68.txt'); l68 = (Z[t68[:, ::2].astype(int)] * t68[:, 1::2][..., None]).sum(1); mundy = l68[60:68, 1].mean()   # ohne Nasenlöcher
gl = {s: rand[(np.abs(R[:, 0] - 31 * s) < 20) & (np.abs(R[:, 1]) < 14)] for s in (-1, 1)}; gm = rand[(np.abs(R[:, 0]) < 34) & (R[:, 2] > -30) & (np.abs(R[:, 1] - mundy) < 9)]
P0 = np.array(k['P']); F = np.array(k['F']); ins = np.array(k['insel']); lk, lp = np.array(k['lidkante']), np.array(k['lippen'])
print('Lidkante', len(gl[-1]), len(gl[1]), 'Lippe', len(gm), '| Spielnetz Lid', len(lk), 'Lippe', len(lp), 'Google x', Z[gl[1]][:, 0].min().round(1), Z[gl[1]][:, 0].max().round(1), 'y', Z[gl[1]][:, 1].min().round(1), Z[gl[1]][:, 1].max().round(1), 'Mund y', Z[gm][:, 1].mean().round(1), 'x', Z[gm][:, 0].max().round(1), 'Spielnetz Mund', P0[lp][:, 1].mean().round(1), P0[lp][:, 0].max().round(1))
# Nur gebrauchte Flächen, wie `baueKopf`
lz = P0[lp][:, 2].min(); an = np.array([ (P0[f][:, None] - P0[lk][None]).__pow__(2).sum(-1).min() < 2.4 ** 2 if i == 'lid' else P0[f][:, 2].min() > lz - 3 if i == 'mund' else True for f, i in zip(F, ins)]); FF = F[an]; art = ins[an]
def teile(F, n):
    """Catmull-Clark als dünne Matrix; Ecken, dann Kanten, dann Flächen (wie in menschkopf.mjs)"""
    e = np.stack([F, np.roll(F, -1, 1)], -1).reshape(-1, 2); es = np.sort(e, 1); u, inv, z = np.unique(es, axis=0, return_inverse=True, return_counts=True); inv = inv.ravel(); nf, ne = len(F), len(u)
    FM = sp.csr_matrix((np.full(4 * nf, .25), (np.repeat(np.arange(nf), 4), F.ravel())), (nf, n)); EM = sp.csr_matrix((np.full(2 * ne, .5), (np.repeat(np.arange(ne), 2), u.ravel())), (ne, n)); fe = np.repeat(np.arange(nf), 4)
    EF = sp.csr_matrix((np.ones(len(inv)), (inv, fe)), (ne, nf)); innen = z == 2; E = sp.diags(np.where(innen, .5, 1.)) @ EM + sp.diags(np.where(innen, .25, 0.)) @ EF @ FM
    val = np.bincount(F.ravel(), minlength=n).astype(float); VF = sp.csr_matrix((np.ones(4 * nf), (F.ravel(), np.repeat(np.arange(nf), 4))), (n, nf)); ke = np.bincount(u.ravel(), minlength=n).astype(float); VE = sp.csr_matrix((np.ones(2 * ne), (u.ravel(), np.repeat(np.arange(ne), 2))), (n, ne))
    ru = u[~innen]; gr = np.bincount(ru.ravel(), minlength=n); VR = sp.csr_matrix((np.full(2 * len(ru), .125), (ru.ravel(), ru[:, ::-1].ravel())), (n, n)); am = gr > 0; w = np.maximum(val, 1)
    V = sp.diags(np.where(am | (val == 0), 0, 1 / w ** 2)) @ VF @ FM + sp.diags(np.where(am | (val == 0), 0, 2 / w / np.maximum(ke, 1))) @ VE @ EM + sp.diags(np.where(val == 0, 1, np.where(am, np.where(gr == 2, .75, 1), (w - 3) / w))) + sp.diags(np.where(gr == 2, 1., 0)) @ VR
    K = n + inv.reshape(nf, 4); C = n + ne + np.arange(nf)
    N = np.stack([np.stack([F[:, j], K[:, j], C, K[:, (j + 3) % 4]], 1) for j in range(4)], 1).reshape(-1, 4); return sp.vstack([V, E, FM]).tocsr(), N, n + ne + nf
S1, F1, n1 = teile(FF, len(P0)); S2, F2, n2 = teile(F1, n1); S = (S2 @ S1).tocsr(); fa = np.repeat(art, 16); f2 = np.concatenate([F2[:, [0, 1, 2]], F2[:, [0, 2, 3]]]); fart = np.concatenate([fa, fa])
# Freie Ecken: alles, was die gebrauchten Flächen berühren
frei = np.unique(FF); nr = np.full(len(P0), -1); nr[frei] = np.arange(len(frei)); A = S[:, frei]; X = P0[frei].copy()
gesicht = np.zeros(n2, bool); gesicht[np.unique(F2[np.isin(fa, ['gesicht', 'hals'])])] = True; gesicht[n1:] = False   # Datenpunkte: Ecken der ersten Unterteilung
ohr = lambda p: (np.abs(p[:, 0]) > 56) & (p[:, 2] < -58) & (p[:, 1] < 26) & (p[:, 1] > -62)
def bogen(P, ecken, seite=None):
    """Saum als obere und untere Linie, 0..1 vom einen Winkel zum anderen"""
    p = P[ecken]; a, b = p[:, 0].argmin(), p[:, 0].argmax(); t = np.clip((p[:, 0] - p[a, 0]) / (p[b, 0] - p[a, 0]), 0, 1); g = p[a, 1] + t * (p[b, 1] - p[a, 1]); return t, p[:, 1] > g, a, b
def linie(P, ecken, oben):
    t, o, a, b = bogen(P, ecken); m = (o if oben else ~o); m[[a, b]] = True; j = np.nonzero(m)[0]; j = j[np.argsort(P[ecken][j, 0], kind='stable')]; p = P[ecken][j]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; return ecken[j], p, l / l[-1]
def paare(Pk, ek, Pz, ez):
    aus = {}
    for o in (True, False):
        e, _, t = linie(Pk, ek, o); _, p, s = linie(Pz, ez, o)
        for i, z in zip(e, np.stack([np.interp(t, s, p[:, c]) for c in range(3)], 1)): aus.setdefault(i, []).append(z)
    return aus
fest = {}
for s in (-1, 1): fest.update(paare(P0, lk[P0[lk][:, 0] * s > 0], Z, gl[s]))
print('Lidpaare', len(fest))
# Mund: Ober- und Unterlippe getrennt über die Nachbarschaft (Lage zur Mitte des Saums)
baum_i = np.unique(hf); MP = np.concatenate([Z[baum_i], Z[hf].mean(1)]); nn = M.normalen(Z, hf); MN = np.concatenate([nn[baum_i], nn[hf].mean(1)]); MN /= np.linalg.norm(MN, axis=1, keepdims=True) + 1e-12; baum = cKDTree(MP)
kanten = np.unique(np.sort(nr[np.stack([FF, np.roll(FF, -1, 1)], -1).reshape(-1, 2)], 1), axis=0); D = sp.csr_matrix((np.tile([1., -1.], len(kanten)), (np.repeat(np.arange(len(kanten)), 2), kanten.ravel())), (len(kanten), len(frei))); L0 = D.T @ D; gd = np.maximum(L0.diagonal(), 1); LL = sp.diags(1 / gd) @ L0; LL = LL.T @ LL
li_ = np.array(sorted(fest)); lz_ = np.array([np.mean(fest[i], 0) for i in li_]); mk = lp; mt = P0[mk]
mz = Z[gm]; bx = max(abs(mz[:, 0].max()), abs(mz[:, 0].min())); bk = np.abs(mt[:, 0]).max()
def saumziel(x):   # Lippenlinie im Google-Netz: Mittel oben/unten, damit der Mund geschlossen bleibt
    g = np.exp(-((mz[None, :, 0] - x[:, None]) / 1.5) ** 2) + 1e-12; return (g @ mz) / g.sum(1, keepdims=True)
mzi = saumziel(mt[:, 0] * bx / bk); mzi[:, 0] = mt[:, 0] * bx / bk
# Leitpunkte: Nase, Lippenrand, Kinn. Erst weich dorthin biegen, dann Fläche an Fläche legen.
nase = Z[gruppe['nose_region'] > .5]; nase = nase[(nase[:, 2] > -15) & (nase[:, 1] < l68[30, 1] + 6)]
def kaefigpunkt(x, y):
    i = frei[(P0[frei, 2] > -25)]; return i[(np.hypot(P0[i, 0] - x, P0[i, 1] - y) - .05 * P0[i, 2]).argmin()]
leit = {kaefigpunkt(0, 1): l68[27], kaefigpunkt(0, -34): l68[30], kaefigpunkt(0, -49): l68[33], kaefigpunkt(0, -63.6): l68[51], kaefigpunkt(0, -79.5): l68[57], kaefigpunkt(0, -111): l68[8]}
for s in (-1, 1): leit[kaefigpunkt(18 * s, -42)] = nase[(nase[:, 0] * s).argmax()]
von = np.concatenate([P0[li_], P0[mk], P0[list(leit)]]); nach = np.concatenate([lz_, mzi, np.array(list(leit.values()))]); RB = lambda a, b, r: np.exp(-((a[:, None] - b[None]) ** 2).sum(-1) / (2 * r * r))
PW = P0.copy()
for r in (28., 14., 8.):
    W = RB(von, von, r); koef = np.linalg.solve(W + .15 * np.eye(len(von)), nach - von); PW = PW + RB(PW, von, r) @ koef; von = von + W @ koef
print('Leitpunkte Rest mm', np.linalg.norm(von - nach, axis=1).max().round(2)); X = PW[frei].copy(); le = np.array(list(leit)); lez = np.array(list(leit.values()))
RUNDEN = 20
for r in range(RUNDEN):
    st = 60 * .66 ** r + .35; Y = A @ X; N = M.normalen(Y, f2); N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
    i = np.nonzero(gesicht)[0]; ab, j = baum.query(Y[i]); o = ohr(Y[i]); ok = (ab < (14 if r < 8 else 7)) & ((N[i] * MN[j]).sum(1) > (.4 if r < 10 else .6)) & ~o & (Y[i, 1] > -128) ; i, j = i[ok], j[ok]
    NN = MN[j]; W = np.full(len(i), 1.)
    # Abstand entlang der Zielnormalen voll, seitlich schwach (sonst wandern die Ecken)
    AA = A[i]; zeilen = [sp.hstack([sp.diags(NN[:, c]) @ AA for c in range(3)])]; rhs = [(NN * MP[j]).sum(1)]; g = .12
    for c in range(3): zeilen.append(sp.hstack([g * AA if c == e else sp.csr_matrix(AA.shape) for e in range(3)])); rhs.append(g * Y[i, c])
    B3 = lambda T: sp.block_diag([T] * 3); H = sum(z.T @ z for z in zeilen); b = sum(z.T @ y for z, y in zip(zeilen, rhs))
    gl_ = 5.; AL = A[li_]; H = H + gl_ ** 2 * B3(AL.T @ AL); b = b + gl_ ** 2 * np.concatenate([AL.T @ lz_[:, c] for c in range(3)])
    gm_ = 3.; AM = A[mk]; H = H + gm_ ** 2 * B3(AM.T @ AM); b = b + gm_ ** 2 * np.concatenate([AM.T @ mzi[:, c] for c in range(3)])
    hs = 2 * st; H = H + B3(hs * LL + 1e-4 * sp.eye(len(frei))); b = b + np.concatenate([(hs * LL + 1e-4 * sp.eye(len(frei))) @ PW[frei][:, c] for c in range(3)])
    if r < 14: AE = A[le]; H = H + 2.5 * B3(AE.T @ AE); b = b + 2.5 * np.concatenate([AE.T @ lez[:, c] for c in range(3)])
    X = splu(H.tocsc()).solve(b).reshape(3, -1).T
Y = A @ X; i = np.nonzero(gesicht)[0]; ab, j = baum.query(Y[i]); nah = np.abs(((Y[i] - MP[j]) * MN[j]).sum(1)); g = ~ohr(Y[i]) & (Y[i, 1] > -105) & (Y[i, 2] > -70)
print('Abstand zur Google-Fläche mm: Mittel', nah[g].mean().round(2), 'p95', np.percentile(nah[g], 95).round(2), 'max', nah[g].max().round(2), '| Lid', np.linalg.norm(A[li_] @ X - lz_, axis=1).max().round(2), '|', round(time.time() - t0, 1), 's')
# Kamera je Ansicht: mm im Spielnetz -> Bildpunkt (3x4, kleinste Quadrate, nur sichtbare Haut). Damit liegt das Zielbild so auf der Form, wie der Löser es sah.
def loese_kamera(X3, p):
    c, s3 = X3.mean(0), X3.std(); c2, s2 = p.mean(0), p.std(); Q = np.c_[(X3 - c) / s3, np.ones(len(X3))]; q2 = (p - c2) / s2; w = np.ones(len(p))
    for _ in range(12):
        O = np.zeros_like(Q); M_ = np.r_[np.c_[Q, O, -q2[:, :1] * Q] * w[:, None], np.c_[O, Q, -q2[:, 1:] * Q] * w[:, None]]; K = np.linalg.svd(M_, full_matrices=False)[2][-1].reshape(3, 4); h = Q @ K.T; r = np.linalg.norm(h[:, :2] / h[:, 2:] - q2, axis=1) * s2; w = 1 / np.abs(h[:, 2]) / (1 + (r / 2) ** 2) ** .5
    K = np.array([[s2, 0, c2[0]], [0, s2, c2[1]], [0, 0, 1]]) @ K @ np.r_[np.c_[np.eye(3) / s3, -c / s3], [[0, 0, 0, 1]]]; return K / K[2, 3], r
fz, pz = d['kam_focal_length'].reshape(-1, 2), d['kam_principal_point'].reshape(-1, 2); ansichten, vn = [], []
for i, (name, datei, lage) in enumerate(sicht):
    ax, ay, fk = [float(w) for w in lage.split(',')] if lage else (0, 0, 1)
    n3 = d['netze'][i]; px = np.stack([o + (fz[i, c] * n3[:, c] / n3[:, 2] + pz[i, c]) / fk for c, o in enumerate((ax, ay))], 1); nr3 = M.normalen(n3, d['dreiecke']); nr3 /= np.linalg.norm(nr3, axis=1, keepdims=True) + 1e-12; sb = (nr3 * -n3 / np.linalg.norm(n3, axis=1, keepdims=True)).sum(1)
    if np.median(sb[np.argsort(n3[:, 2])[:2000]]) < 0: sb = -sb
    e = haut & (sb > .35) & (Z[:, 1] > -110) & (Z[:, 1] < 60) & (Z[:, 2] > -95); K, r = loese_kamera(Z[e], px[e]); vn.append((Z[e], px[e]))
    # Augpunkt der Kamera für den Blickwinkel; `halb`: Schrägansichten gelten gespiegelt für beide Hälften, von vorn jede für sich
    au = np.linalg.solve(K[:, :3], -K[:, 3]); ansichten.append({'name': name, 'datei': datei, 'kamera': [float(f'{x:.7g}') for x in K.ravel()], 'auge': au.round(1).tolist(), 'halb': 0 if abs(au[0]) < .12 * abs(au[2]) else int(np.sign(au[0]))}); print('Kamera', ansichten[-1], 'Rest Bildpunkte Mittel', r.mean().round(2), 'p95', np.percentile(r, 95).round(2))
# Brauenlinie: Dunkelschwerpunkt je Spalte über dem Auge in der Vorderansicht, auf die Form übertragen
from PIL import Image; from scipy.interpolate import LinearNDInterpolator
zz, pp = vn[0]; ip = LinearNDInterpolator(pp, zz); bild = np.asarray(Image.open(sicht[0][1]).convert('L')).astype(float); fl = LinearNDInterpolator(zz[:, :2], pp); bl = []
for sg in (-1, 1):
    for x in np.arange(8, 60, 2.):
        y = np.arange(8.5, 24, .25); uv = fl(np.c_[np.full(len(y), sg * x), y]); g = np.isfinite(uv).all(1)
        if g.sum() < 30: continue
        w = bild[uv[g, 1].astype(int), uv[g, 0].astype(int)]; w = np.clip(np.percentile(w, 75) * .8 - w, 0, None)
        if w.sum() > 60 / max(.3, np.ptp(pp[:, 0]) / 500): bl.append([x, (w * y[g]).sum() / w.sum(), sg])
bl = np.array(bl); bx_ = np.arange(10, 53, 3.); braue = []
for x in bx_: g = np.exp(-((bl[:, 0] - x) / 2.5) ** 2); braue.append([float(x), round(float((g * bl[:, 1]).sum() / g.sum()), 2)])
for sg in (-1, 1): print('Braue Seite', sg, [(int(a), round(b, 1)) for a, b, c in bl if c == sg])
print('Braue', braue)
narbe = ip(np.array(wahl['narbe'].split(','), float).reshape(2, 2))[:, :2].round(2).tolist() if 'narbe' in wahl else None; print('Narbe', narbe)
P = PW.copy(); P[frei] = X; json.dump({'ansichten': ansichten, 'braue': braue, 'narbe': narbe, 'P': {str(i): [round(float(c), 3) for c in P[i]] for i in np.unique(F)}}, open(sys.argv[2], 'w'), separators=(',', ':'))
np.savez(sys.argv[2].replace('.json', '.npz'), ruhe=Y / 1000, dreiecke=f2[np.isin(fart, ['gesicht', 'hals', 'mund', 'lid'])], google=Z / 1000, gf=hf)
