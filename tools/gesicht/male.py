"""Kopfnetz ohne Grafikkarte zeichnen. male(ecken, dreiecke, drehung°, neigung°, farbe=None, …) -> Bild"""
import numpy as np
def normalen(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); a = np.zeros_like(v)
    for i in range(3): np.add.at(a, f[:, i], n)
    return a / np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-12)
def raster(p, z, f, b, h):
    """p: Ecken in Pixeln, z: Tiefe (gross = nah). Liefert Dreiecksnummer und Gewichte je Pixel. Alles auf einmal gerechnet."""
    P = p[f]; a, q, c = P[:, 0], P[:, 1], P[:, 2]
    det = (q[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (q[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    lo = np.clip(np.ceil(P.min(1) - .5), 0, [b, h]).astype(np.int64); hi = np.clip(np.floor(P.max(1) - .5), -1, [b - 1, h - 1]).astype(np.int64)
    t = np.nonzero((np.abs(det) > 1e-9) & (hi >= lo).all(1))[0]; br = (hi - lo + 1)[t]; n = br[:, 0] * br[:, 1]
    T = np.repeat(t, n); k = np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n); B = np.repeat(br[:, 0], n)
    x, y = lo[T, 0] + k % B, lo[T, 1] + k // B; X, Y = x + .5 - a[T, 0], y + .5 - a[T, 1]; q, c = q - a, c - a
    w1 = (X * c[T, 1] - Y * c[T, 0]) / det[T]; w2 = (q[T, 0] * Y - q[T, 1] * X) / det[T]; w0 = 1 - w1 - w2
    m = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6); T, x, y, w = T[m], x[m], y[m], np.stack([w0[m], w1[m], w2[m]], 1)
    Z = (w * z[f[T]]).sum(1); o = np.argsort(Z, kind='stable'); i = (y * b + x)[o]
    num = np.full(h * b, -1, np.int32); gew = np.zeros((h * b, 3), np.float32); tiefe = np.full(h * b, -np.inf)
    num[i], gew[i], tiefe[i] = T[o], w[o], Z[o]
    return num.reshape(h, b), gew.reshape(h, b, 3), tiefe.reshape(h, b)
def dreh(gier, nick=0):
    g, n = np.radians([gier, nick]); cg, sg, cn, sn = np.cos(g), np.sin(g), np.cos(n), np.sin(n)
    return np.array([[1, 0, 0], [0, cn, -sn], [0, sn, cn]]) @ np.array([[cg, 0, sg], [0, 1, 0], [-sg, 0, cg]])
def male(v, f, gier=0, nick=0, farbe=None, mitte=None, massstab=3200, b=700, h=900, fein=2, grund=(120, 113, 106), abstand=1.1):
    """v in Metern, y hoch, z vorn. abstand: Kamera in Metern (Perspektive)."""
    m = np.asarray(mitte if mitte is not None else v.mean(0)); r = (v - m) @ dreh(gier, nick).T; k = abstand / (abstand - r[:, 2])
    B, HH, M = b * fein, h * fein, massstab * fein
    p = np.stack([B / 2 + r[:, 0] * k * M, HH / 2 - r[:, 1] * k * M], 1); n = normalen(r, f); num, w, _ = raster(p, r[:, 2] * k, f, B, HH)
    bild = np.ones((HH, B, 3)) * np.asarray(grund) / 255; t = num >= 0; e = f[num[t]]; W = w[t][..., None]
    N = (n[e] * W).sum(1); N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
    L = lambda *d: np.clip(N @ (np.array(d) / np.linalg.norm(d)), 0, 1)
    licht = .20 + .10 * (N[:, 1:2] * .5 + .5) + (.72 * L(-.55, .55, .75) + .22 * L(.9, .1, .35))[:, None]
    grundfarbe = (farbe[e] * W).sum(1) if farbe is not None else np.array([[.80, .72, .66]])
    if farbe is not None: licht = .55 + .5 * licht
    bild[t] = np.clip(grundfarbe * licht, 0, 1)
    return (bild.reshape(h, fein, b, fein, 3).mean((1, 3)) * 255).astype(np.uint8)
