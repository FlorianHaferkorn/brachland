"""D593: Tierkörper als Distanzfeld — Skelett zuerst, Muskeln als Volumen, weich verschmolzen, Fellmasse als Versatz.

Renderfrei, nur NumPy (läuft in Blender und in `python3`). Der Bauplan steht in `content/tierkoerper.json` (je Art:
Skelettpunkte mit Quelle, Ketten für Strich und Landmarken, Formen, Fellzonen, Nahtstellen); eine neue Art braucht nur
einen neuen Eintrag dort.

    feld(art, voxel)  → (Gitter, Ursprung, Voxel)   — Signed Distance Field mit Fellmasse (negativ = innen)
    naht_mass(V, F, stellen)                        — Kerbtiefe und Knick je Nahtstelle (für vorher/nachher)
    python3 tools/tierkoerper.py umriss <netz.npz> <foto.json> <aus.json> [bild.png]   — Silhouette je Körperzone
    python3 tools/tierkoerper.py naht <netz.npz> <aus.json>                             — Nahtmass

Verfahren (Flo 06.12.2026: „jedes Körperteil sieht wie ein aufgeklebtes Einzelstück aus“): Bis D591 waren Rumpf, Läufe,
Hals und Lunte Rohre, hart vereinigt und neu vernetzt; an Achsel, Kniefalte und Halsansatz blieb eine Kerbe, die D591
nachträglich füllte. Hier ist jede Form ein Abstandsfeld; zwei Felder verschmelzen über das **glatte Minimum** mit einem
Radius `k` je Form (Inigo Quilez, „smooth minimum“, polynomiell): Muskeln wachsen aus dem Rumpf, Knochenpunkte
(Ellbogen-, Fersenhöcker, Karpus) mit kleinem `k` treten hervor, Gelenke behalten eine Taille. Das Fell ist ein Versatz
des Felds um die Fellmasse je Zone — Furchen füllen sich, wie echtes Fell sie füllt, und der Umriss trägt Halskrause,
Lunte und Hosen. Die Fläche entsteht aus dem Feld (OpenVDB `convertToQuads`, in Blender eingebaut) — eine Haut ohne Naht.
"""
import json, math, os, sys

import numpy as np

HIER = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HIER)


def lade(art):
    d = json.load(open(os.path.join(REPO, 'content', 'tierkoerper.json'), encoding='utf-8'))
    return d['arten'][art]


# ───────────────────────────── Grundformen (Abstand, Meter) ─────────────────────────────
def smin(a, b, k):
    """Glattes Minimum (polynomiell, Quilez): Übergang über die Breite k."""
    if k <= 0: return np.minimum(a, b)
    h = np.clip(k - np.abs(a - b), 0, None) / k
    return np.minimum(a, b) - h * h * k * 0.25


def d_ellipsoid(P, m, r, R=None):
    """Näherung des Abstands zum Ellipsoid (Quilez): exakt auf der Fläche, gut genug für Glättung und Isofläche."""
    Q = P - np.asarray(m, float)
    if R is not None: Q = Q @ R          # Spalten von R = Achsen der Form
    r = np.asarray(r, float)
    k0 = np.linalg.norm(Q / r, axis=-1); k1 = np.linalg.norm(Q / (r * r), axis=-1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def d_kegel(P, a, b, ra, rb):
    """Abgerundeter Kegel zwischen a (Halbmesser ra) und b (rb) — Quilez „round cone“."""
    a = np.asarray(a, float); b = np.asarray(b, float); ba = b - a; l2 = ba @ ba; rr = ra - rb
    a2 = l2 - rr * rr; il2 = 1.0 / l2
    pa = P - a; y = pa @ ba; z = y - l2
    x = pa * l2 - y[..., None] * ba; x2 = (x * x).sum(-1)
    y2 = y * y * l2; z2 = z * z * l2
    k = np.sign(rr) * rr * rr * x2
    d = np.where(np.sign(z) * a2 * z2 > k, np.sqrt(x2 + z2) * il2 - rb,
                 np.where(np.sign(y) * a2 * y2 < k, np.sqrt(x2 + y2) * il2 - ra,
                          (np.sqrt(x2 * a2 * il2) + y * rr) * il2 - ra))
    return d


def rahmen(achse, quer_hint=(0, 1, 0)):
    """Achsenrahmen (Spalten): längs, quer (Richtung `quer_hint`, senkrecht gemacht), dritte."""
    t = np.asarray(achse, float); t = t / np.linalg.norm(t)
    q = np.asarray(quer_hint, float) - (np.asarray(quer_hint, float) @ t) * t
    if np.linalg.norm(q) < 1e-6: q = np.array([0, 0, 1.0]) - t[2] * t
    q = q / np.linalg.norm(q); b = np.cross(t, q)
    return np.column_stack([t, q, b])


def catmull(P, unter):
    P = np.asarray(P, float); Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); aus = []
    for i in range(len(P) - 1):
        p0, p1, p2, p3 = Q[i:i + 4]
        for s in np.linspace(0, 1, unter, endpoint=False):
            aus.append(0.5 * (2 * p1 + (p2 - p0) * s + (2 * p0 - 5 * p1 + 4 * p2 - p3) * s * s + (3 * p1 - p0 - 3 * p2 + p3) * s ** 3))
    aus.append(P[-1])
    return np.array(aus)


def ketten_ellipsoide(punkte, ref, laengs=1.0):
    """Kette (x, y, z, ra, rb) → dicht gesetzte, ausgerichtete Ellipsoide längs der Catmull-Bahn (Abstand ≤ 0,45 des
    kleineren Halbmessers): ra in der Bahnebene (wie `tierframe.bahn`), rb in Richtung `ref`."""
    P = np.asarray(punkte, float)
    C = catmull(P, 24); M = C[:, :3]; R = np.maximum(C[:, 3:5], 1e-4)
    lg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(M, axis=0), axis=1))])
    aus = []; s = 0.0
    while s <= lg[-1] + 1e-9:
        i = min(int(np.searchsorted(lg, s, side='right')) - 1, len(M) - 2); f = (s - lg[i]) / max(lg[i + 1] - lg[i], 1e-9)
        m = M[i] * (1 - f) + M[i + 1] * f; r = R[i] * (1 - f) + R[i + 1] * f
        t = M[i + 1] - M[i]; t = t / max(np.linalg.norm(t), 1e-9)
        A = rahmen(t, ref)                                      # Spalten: längs, quer(ref) = rb, dritte = ra
        aus.append((m, np.array([min(r) * laengs, r[1], r[0]]), A))
        s += 0.45 * min(r)
    return aus


def formen(art, A=None):
    """Formen der Art als Liste (Name, Teil, Abstandsfunktion, Hülle lo/hi, k). Gespiegelt, wo `seite`."""
    A = A or lade(art); K = A['ketten']; aus = []
    def spiegel(p): return [p[0], -p[1], p[2]] + list(p[3:])
    for f in A['formen']:
        for s in ((1, -1) if f.get('seite') else (1,)):
            sp = (lambda p: list(p)) if s == 1 else spiegel
            teil = f.get('teil', 'koerper'); k = float(f.get('k', 0.01)); art_ = f['art']
            if art_ == 'kugel':
                m = np.array(sp(f['m']), float); r = float(f['r'])
                aus.append((f['name'], teil, (lambda P, m=m, r=r: np.linalg.norm(P - m, axis=-1) - r), m - r, m + r, k))
            elif art_ == 'ellipsoid':
                m = np.array(sp(f['m']), float); r = np.array(f['r'], float)
                aus.append((f['name'], teil, (lambda P, m=m, r=r: d_ellipsoid(P, m, r)), m - r, m + r, k))
            elif art_ == 'spindel':
                a = np.array(sp(f['a']), float); b = np.array(sp(f['b']), float); m = (a + b) / 2
                R = rahmen(b - a, (0, s, 0)); r = np.array([np.linalg.norm(b - a) / 2, f['quer'], f['breit']])
                g = r.max()
                aus.append((f['name'], teil, (lambda P, m=m, r=r, R=R: d_ellipsoid(P, m, r, R)), m - g, m + g, k))
            elif art_ == 'kegel':
                a = np.array(sp(f['a']), float); b = np.array(sp(f['b']), float); ra, rb = float(f['ra']), float(f['rb'])
                g = max(ra, rb)
                aus.append((f['name'], teil, (lambda P, a=a, b=b, ra=ra, rb=rb: d_kegel(P, a, b, ra, rb)), np.minimum(a, b) - g, np.maximum(a, b) + g, k))
            elif art_ == 'kette':
                pk = K[f['punkte']] if isinstance(f['punkte'], str) else f['punkte']
                pk = [sp(p) for p in pk]
                ref = np.array(f.get('ref', (0, 1, 0)), float) * np.array([1, s, 1])
                els = ketten_ellipsoide(pk, ref, f.get('laengs', 1.0))
                lo_ = np.min([m - r.max() for m, r, R in els], 0); hi_ = np.max([m + r.max() for m, r, R in els], 0)
                def fn(P, els=els):
                    # innerhalb der Kette weich (0,8 des kleineren Halbmessers), erst dann als Ganzes mit k zum Rest
                    d = None
                    for m, r, R in els:
                        x = d_ellipsoid(P, m, r, R); d = x if d is None else smin(d, x, 0.8 * min(r))
                    return d
                aus.append((f['name'], teil, fn, lo_, hi_, max(k, f.get('anschluss', 0.0))))
    z = A.get('zehen')
    if z:
        for kn in ('vl', 'vr', 'hl', 'hr'):
            e = K[kn[0] + 'l'][-1]; y_ = e[1] * (1 if kn[1] == 'l' else -1)
            for dx, dy, dz in z['versatz'] + [z['ballen']['versatz']]:
                m = np.array([e[0] + dx, y_ + dy, dz]); r = np.array(z['r'] if [dx, dy, dz] != z['ballen']['versatz'] else z['ballen']['r'], float)
                aus.append(('Zehe', 'koerper', (lambda P, m=m, r=r: d_ellipsoid(P, m, r)), m - r, m + r, float(z['k'])))
    return aus


def fellmasse(art, P, teil='koerper', A=None):
    """Fellmasse (m) je Punkt: Mischung der Zonen (Gauss-Gewichte gegen einen Grundanteil 0,15) bzw. für eigene Teile
    (Lunte) längs der Kette Wurzel → Mitte → Spitze."""
    A = A or lade(art); Fz = A['fell']
    if teil != 'koerper':
        t_ = Fz['teile'][teil]; pk = np.asarray(A['ketten'][teil], float)[:, :3]
        C = catmull(pk, 24); lg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]); lg /= lg[-1]
        d = np.linalg.norm(P[:, None, :] - C[None, :, :], axis=2); u = lg[d.argmin(1)]
        return np.interp(u, [0, 0.12, 0.5, 1.0], [t_['wurzel'], t_['grund'], t_['mitte'], t_['spitze']])
    w0 = 0.15; summe = np.full(len(P), w0 * Fz['grund']); gew = np.full(len(P), w0)
    for z in Fz['zonen']:
        for s in ((1, -1) if z.get('seite') else (1,)):
            m = np.array(z['m'], float) * np.array([1, s, 1])
            w = np.exp(-(np.linalg.norm(P - m, axis=1) / z['r']) ** 2)
            summe += w * z['dicke']; gew += w
    return summe / gew


def feld(art, voxel=None, rand=0.05, A=None, log=print):
    """Abstandsfeld auf einem Gitter: je Teil (Körper, Lunte) glatt vereinigt, Fellmasse abgezogen, dann die Teile
    vereinigt (Lunte mit dem Anschluss `anschluss`). Rückgabe (Gitter float32 [i,j,k] = x,y,z, Ursprung, Voxel)."""
    A = A or lade(art); vx = float(voxel or A['voxel']); fs = formen(art, A)
    lo = np.min([f[3] for f in fs], 0) - rand; hi = np.max([f[4] for f in fs], 0) + rand
    lo[2] = min(lo[2], -0.01)
    n = np.ceil((hi - lo) / vx).astype(int) + 1
    xs = [lo[i] + vx * np.arange(n[i]) for i in range(3)]
    teile = {}
    # Linke und rechte Formen verschmelzen je mit der Mitte, nicht miteinander: sonst zöge das glatte Minimum die Keulen
    # und Läufe über die Mittellinie zu einer Schwimmhaut zusammen (Riss-Messung D593: ≈ 100 Dreiecke zwischen den
    # Hinterläufen rissen im Gang). Zwei Felder (Mitte + links, Mitte + rechts), am Ende mit kleinem Radius vereinigt.
    for name, teil, fn, flo, fhi, k in fs:
        if teil not in teile: teile[teil] = {s: np.full(tuple(n), 1.0, np.float32) for s in (1, -1)}
        cy = (flo[1] + fhi[1]) / 2; seiten = (1, -1) if abs(cy) < 0.012 else ((1,) if cy > 0 else (-1,))
        g = k + 0.004
        i0 = np.clip(np.floor((flo - g - lo) / vx).astype(int), 0, n - 1); i1 = np.clip(np.ceil((fhi + g - lo) / vx).astype(int) + 1, 1, n)
        X, Y, Z = np.meshgrid(xs[0][i0[0]:i1[0]], xs[1][i0[1]:i1[1]], xs[2][i0[2]:i1[2]], indexing='ij')
        d = fn(np.stack([X, Y, Z], -1)).astype(np.float32)
        for s in seiten:
            G = teile[teil][s]; sub = G[i0[0]:i1[0], i0[1]:i1[1], i0[2]:i1[2]]
            G[i0[0]:i1[0], i0[1]:i1[1], i0[2]:i1[2]] = smin(sub, d, k)
    teile = {t: smin(G[1], G[-1], 0.004) for t, G in teile.items()}
    gesamt = None; band = 0.05
    for teil, G in teile.items():
        # Die Formfelder (Ellipsoid-Näherung, glattes Minimum) stimmen nur auf der Fläche; weiter draussen unterschätzen sie
        # den Abstand (flache Formen wie das Gehör um ein Vielfaches). Der Fellversatz braucht echten Abstand: Haut als
        # Fläche ziehen und daraus ein Abstandsfeld (Level Set, Band ±5 cm) bauen, dann die Fellmasse abziehen.
        G = echter_abstand(G, vx, band)
        idx = np.nonzero(np.abs(G) < band * 0.98)
        P = np.column_stack([xs[0][idx[0]], xs[1][idx[1]], xs[2][idx[2]]])
        G[idx] -= fellmasse(art, P, teil, A).astype(np.float32)
        if gesamt is None: gesamt = G
        else:
            k = max([f.get('anschluss', 0.0) for f in A['formen'] if f.get('teil') == teil] + [0.0])
            gesamt = smin(gesamt, G, k)
    gesamt[:, :, 0] = np.maximum(gesamt[:, :, 0], 0.0005)   # unter dem Boden zu (geschlossene Fläche)
    log('TIERKOERPER Feld %s: %d Formen, Gitter %s, Voxel %.1f mm' % (art, len(fs), tuple(n), vx * 1000))
    return gesamt, lo, vx


def echter_abstand(G, vx, band):
    """Abstandsfeld der Nullfläche von G (OpenVDB `createLevelSetFromPolygons`), dicht, ±`band` begrenzt."""
    import openvdb as vdb
    g = vdb.FloatGrid(1.0); g.copyFromArray(G.astype(np.float32)); g.transform = vdb.createLinearTransform(voxelSize=vx)
    V, Q = g.convertToQuads(0.0)
    tr = vdb.createLinearTransform(voxelSize=vx)
    ls = vdb.FloatGrid.createLevelSetFromPolygons(np.asarray(V, np.float32), quads=np.asarray(Q, np.uint32), transform=tr, halfWidth=band / vx + 2)
    aus = np.full(G.shape, band, np.float32); ls.copyToArray(aus, ijk=(0, 0, 0))
    aus = np.where(G < 0, -np.abs(aus), np.abs(aus))   # Vorzeichen vom Formfeld (das Band füllt innen nicht überall)
    return np.clip(aus, -band, band).astype(np.float32)


def isoflaeche(G, lo, vx):
    """Fläche des Felds bei 0 (OpenVDB, in Blender enthalten): Punkte und Vierecke in Metern."""
    import openvdb as vdb
    g = vdb.FloatGrid(1.0); g.copyFromArray(G.astype(np.float32)); g.transform = vdb.createLinearTransform(voxelSize=vx)
    V, Q = g.convertToQuads(0.0)
    V = np.asarray(V, float) + lo
    return V, np.asarray(Q, np.int64)


# ───────────────────────────── Feinform: Strich ─────────────────────────────
def strich(art, P, N, fluss, A=None, saat=593):
    """Strähnenrillen längs des Strichs: Rauschen schmal quer, lang längs (Tiefe ≈ 1 mm, mit der Fellmasse skaliert) —
    Verschiebung entlang der Normalen, gebacken in die Normalkarte."""
    A = A or lade(art); s = A['fell'].get('strich')
    if not s: return np.zeros(len(P))
    f = fluss - (fluss * N).sum(1)[:, None] * N; f /= np.linalg.norm(f, axis=1)[:, None] + 1e-9
    q = np.cross(N, f)
    u = (P * f).sum(1) * s['laengs']; v = (P * q).sum(1) * s['quer']
    rng = np.random.default_rng(saat); ph = rng.uniform(0, 2 * math.pi, 4)
    w = (np.sin(v + 1.7 * np.sin(u * 0.9 + ph[0]) + ph[1]) * 0.6 + np.sin(v * 2.13 + 2.1 * np.sin(u * 1.3 + ph[2]) + ph[3]) * 0.4)
    dicke = fellmasse(art, P, 'koerper', A)
    return s['tiefe'] * w * np.clip(dicke / 0.02, 0.2, 1.2)


# ───────────────────────────── Messung ─────────────────────────────
def kanten_von(F):
    F = np.asarray(F); n = F.shape[1]
    E = np.vstack([F[:, [i, (i + 1) % n]] for i in range(n)]); E.sort(1)
    return np.unique(E, axis=0)


def normalen(V, F):
    T = np.asarray(F)[:, :3]
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    N = np.zeros_like(V)
    for j in range(3): np.add.at(N, T[:, j], fn)
    return N / (np.linalg.norm(N, axis=1)[:, None] + 1e-12), fn / (np.linalg.norm(fn, axis=1)[:, None] + 1e-12)


def naht_mass(V, F, stellen, glatt_m=0.02):
    """Je Nahtstelle (Kugel m, r): **Kerbtiefe** = 95. Perzentil der Höhlung (mm) — wie tief die Haut unter ihrer über
    `glatt_m` geglätteten Lage liegt (Laplace, Schrittzahl aus der Kantenlänge: gleiches Mass für feine und grobe Netze);
    **Knick** = 95. Perzentil des Winkels zwischen Nachbarflächen (Grad). Kleiner ist glatter."""
    V = np.asarray(V, float); F = np.asarray(F, np.int64)
    E = kanten_von(F); n = len(V)
    kl = np.linalg.norm(V[E[:, 0]] - V[E[:, 1]], axis=1).mean()
    schritte = int(min(4000, max(4, 2 * (glatt_m / kl) ** 2)))
    grad = np.bincount(E.ravel(), minlength=n).astype(float) + 1e-12
    Q = V.copy()
    for _ in range(schritte):
        S = np.column_stack([np.bincount(E[:, 0], Q[E[:, 1], k], n) + np.bincount(E[:, 1], Q[E[:, 0], k], n) for k in range(3)])
        Q = 0.5 * Q + 0.5 * S / grad[:, None]
    N, fn = normalen(V, F)
    hohl = ((Q - V) * N).sum(1)
    # Höhlung gegen den Median (Glätten schrumpft alles ein wenig)
    hohl = hohl - np.median(hohl)
    # Flächenwinkel: Kanten mit zwei Flächen
    T = F[:, :3]; kf = {}
    for fi, t in enumerate(T):
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            kf.setdefault((min(a, b), max(a, b)), []).append(fi)
    paare = np.array([v for v in kf.values() if len(v) == 2]); ke = np.array([k for k, v in kf.items() if len(v) == 2])
    wink = np.degrees(np.arccos(np.clip((fn[paare[:, 0]] * fn[paare[:, 1]]).sum(1), -1, 1)))
    km = (V[ke[:, 0]] + V[ke[:, 1]]) / 2
    NE = N; NK = fn[paare[:, 0]] + fn[paare[:, 1]]; NK /= np.linalg.norm(NK, axis=1)[:, None] + 1e-12
    aus = {}
    for name, st in stellen.items():
        for s in (1, -1):
            # Die Stelle ist eine Röhre quer durchs Tier (x–z-Abstand < r), gemessen wird die nach aussen gewandte Seitenhaut:
            # so trifft sie die Haut unabhängig davon, wie dick Fell und Muskeln an dieser Stelle auftragen.
            m = np.array(st['m'], float); r = st['r']
            iv = (np.hypot(V[:, 0] - m[0], V[:, 2] - m[2]) < r) & (s * V[:, 1] > 0) & (s * NE[:, 1] > 0.3)
            ik = (np.hypot(km[:, 0] - m[0], km[:, 2] - m[2]) < r) & (s * km[:, 1] > 0) & (s * NK[:, 1] > 0.3)
            if iv.sum() < 5: continue
            e = aus.setdefault(name, dict(kerbe_mm=[], knick_grad=[], ecken=0))
            e['kerbe_mm'].append(float(np.percentile(hohl[iv], 95) * 1000)); e['knick_grad'].append(float(np.percentile(wink[ik], 95)))
            e['ecken'] += int(iv.sum())
    for e in aus.values():
        e['kerbe_mm'] = round(float(np.mean(e['kerbe_mm'])), 2); e['knick_grad'] = round(float(np.mean(e['knick_grad'])), 1)
    aus['_netz'] = dict(ecken=n, kante_mm=round(kl * 1000, 2), glaettschritte=schritte)
    return aus


def raster(V, F, lo, hi, px):
    """Seitenumriss (x–z) der Dreiecke als Maske (PIL), `px` Bildpunkte je Meter."""
    from PIL import Image, ImageDraw
    B = int(math.ceil((hi[0] - lo[0]) * px)); H = int(math.ceil((hi[1] - lo[1]) * px))
    im = Image.new('L', (B, H), 0); d = ImageDraw.Draw(im)
    P = np.column_stack([(V[:, 0] - lo[0]) * px, (hi[1] - V[:, 2]) * px])
    for t in np.asarray(F)[:, :3]:
        d.polygon([tuple(P[t[0]]), tuple(P[t[1]]), tuple(P[t[2]])], fill=255)
    return np.asarray(im) > 0


ZONEN_UMRISS = ('kopf', 'hals', 'rumpf', 'laeufe', 'lunte')


def umriss_mass(V, F, foto, art='spuerfuchs', bild=None):
    """Silhouette je Körperzone gegen eine Massreferenz (`foto`: Umriss als Polygon in Bildpunkten des Fotos, Boden-y,
    Widerrist-Punkt, Vorderpfote-x; siehe `tools/tierkoerper-umriss.json`). Ausgerichtet: Boden auf Boden, Massstab
    über die Höhe der Rückenlinie (Lende bis Widerrist, samt Fell), x über die Mitte der Vorderpfote.
    Mass je Zone: symmetrische Differenz / Fläche der Referenz in der Zone (%) — kleiner ist näher."""
    from PIL import Image, ImageDraw
    A = lade(art); Kt = A['ketten']; V = np.asarray(V, float)
    sx = A['skelett']['punkte']['schulter'][0]
    # Massstab über die Rückenlinie samt Fell (Mittel der Oberkante von Lende bis Widerrist): flach und an Foto wie Modell
    # sicher abzunehmen. Ein einzelner Widerrist-Punkt griff am Modell in den aufsteigenden Hals (Messung D593: +21 %).
    oben = [V[(V[:, 0] >= x0) & (V[:, 0] < x0 + 0.01), 2].max() for x0 in np.arange(sx - 0.27, sx - 0.07, 0.01) if ((V[:, 0] >= x0) & (V[:, 0] < x0 + 0.01)).any()]
    ruecken = float(np.mean(oben))
    xv = Kt['vl'][-1][0] - 0.010                                            # Mitte der Vorderpfote
    boden, wid, fx = foto['boden_y'], foto['ruecken_y'], foto['pfote_vorn_x']
    s = (boden - wid) / ruecken                                             # Bildpunkte je Meter
    def zu_m(p): return np.array([xv + (p[0] - fx) / s * foto.get('richtung', 1), (boden - p[1]) / s])
    poly = np.array([zu_m(p) for p in foto['umriss']])
    lo = np.array([min(V[:, 0].min(), poly[:, 0].min()) - 0.02, -0.01]); hi = np.array([max(V[:, 0].max(), poly[:, 0].max()) + 0.02, max(V[:, 2].max(), poly[:, 1].max()) + 0.02])
    px = 1000.0
    M = raster(V, F, lo, hi, px)
    im = Image.new('L', (M.shape[1], M.shape[0]), 0); ImageDraw.Draw(im).polygon([((x - lo[0]) * px, (hi[1] - z) * px) for x, z in poly], fill=255)
    R = np.asarray(im) > 0
    # Zonen im Modellraum (Meter), aus den Ketten: Lunte hinter dem Sitzbein und unter der Kruppe, Kopf vor dem Genick,
    # Hals zwischen Schulter und Genick, Läufe unter der Brustunterkante, Rest Rumpf
    sp = A['skelett']['punkte']; S = A['widerrist']
    xx = lo[0] + (np.arange(M.shape[1]) + 0.5) / px; zz = hi[1] - (np.arange(M.shape[0]) + 0.5) / px
    X, Z = np.meshgrid(xx, zz)
    genick = Kt['kopf'][0][0] - 0.02; hals_x = sp['schulter'][0]; brust_z = 0.55 * S; heck = sp['sitzbein'][0] - 0.03
    zone = np.full(X.shape, 'rumpf', dtype=object)
    zone[(X < heck)] = 'lunte'
    zone[(X >= heck) & (Z < brust_z)] = 'laeufe'
    zone[(X > hals_x) & (Z >= brust_z)] = 'hals'
    zone[(X > genick)] = 'kopf'
    aus = {}
    for zn in ZONEN_UMRISS:
        m = zone == zn; ref = (R & m).sum()
        if ref == 0 or zn in foto.get('ausgenommen', ()): continue
        diff = ((R ^ M) & m).sum()
        aus[zn] = dict(abweichung_prozent=round(100.0 * diff / ref, 1), modell_cm2=round((M & m).sum() / px / px * 1e4, 1), referenz_cm2=round(ref / px / px * 1e4, 1))
    aus['_ausrichtung'] = dict(bildpunkte_je_m=round(float(s), 1), widerrist_modell_m=round(float(ruecken), 4))
    if bild:
        rgb = np.zeros(M.shape + (3,), np.uint8) + 235
        rgb[R & ~M] = (210, 90, 60); rgb[M & ~R] = (70, 110, 200); rgb[M & R] = (150, 150, 150)
        for gx in (heck, hals_x, genick):
            i = int((gx - lo[0]) * px)
            if 0 <= i < M.shape[1]: rgb[:, i] = (40, 40, 40)
        j = int((hi[1] - brust_z) * px); rgb[j, :] = (40, 40, 40)
        Image.fromarray(rgb).save(bild)
    return aus


def lade_npz(pfad):
    d = np.load(pfad); return d['V'], d['F']


if __name__ == '__main__':
    modus = sys.argv[1]
    if modus == 'umriss':
        V, F = lade_npz(sys.argv[2]); foto = json.load(open(sys.argv[3], encoding='utf-8'))
        aus = umriss_mass(V, F, foto, bild=sys.argv[5] if len(sys.argv) > 5 else None)
        json.dump(aus, open(sys.argv[4], 'w'), indent=1, ensure_ascii=False); print(json.dumps(aus, ensure_ascii=False))
    elif modus == 'naht':
        V, F = lade_npz(sys.argv[2]); A = lade(os.environ.get('TIER', 'spuerfuchs'))
        aus = naht_mass(V, F, A['naht']['stellen'])
        json.dump(aus, open(sys.argv[3], 'w'), indent=1, ensure_ascii=False); print(json.dumps(aus, ensure_ascii=False))
