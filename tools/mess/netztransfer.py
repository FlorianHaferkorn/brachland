"""G-150 – separate Feinskulptur und Rückübertragung mit Mesh Data Transfer 2.1.0.
Blender im Hintergrund, Argumente nach -- : Erweiterungsordner, Ausgangsnetz, Zielordner, optional Fisher-S-GLB.
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np


def normiere(v):
    return v / np.maximum(np.linalg.norm(v, axis=1, keepdims=True), 1e-12)


def normalen(v, f):
    p, q, r = v[f].transpose(1, 0, 2)
    n = np.zeros_like(v)
    np.add.at(n, f, np.cross(q-p, r-p)[:, None, :])
    return normiere(n)


def teile(v, f):
    paare = np.stack((f, np.roll(f, -1, axis=1)), axis=2).reshape(-1, 2)
    kanten, i = np.unique(np.sort(paare, axis=1), axis=0, return_inverse=True)
    a, b, c = f.T
    d, e, h = (len(v)+i.reshape(-1, 3)).T
    return (np.vstack((v, v[kanten].mean(axis=1))),
            np.vstack((np.c_[a,d,h], np.c_[d,b,e], np.c_[h,e,c], np.c_[d,e,h])), kanten)


def glatte_flaeche(v, f):
    # UV-Doppelungen erst für die Nachbarschaft zusammenschließen.
    _, ids, naht = np.unique(v.round(5), axis=0, return_index=True, return_inverse=True)
    naht = naht.ravel()
    p = v[ids].copy()
    i, j = np.stack((naht[f], naht[np.roll(f, -1, axis=1)])).reshape(2, -1)
    grad = np.bincount(i, minlength=len(p))
    for _ in range(3):
        mittel = np.zeros_like(p)
        np.add.at(mittel, i, p[j])
        p += .36*(mittel/np.maximum(grad[:, None], 1)-p)*(grad >= 4)[:, None]
    return p[naht]


def g(t):
    return np.exp(-t*t)


def weich(t):
    u = np.clip(t, 0, 1)
    return u*u*(3-2*u)


def maske(v):
    x, y, z = v.T
    a = abs(x)
    # Augenöffnung, Lippenkontakt und Haarwurzeln nicht über die Spalten ziehen.
    front = weich((y-1514)/18)*weich((1701-y)/24)*weich((17-z)/34)*weich((78-a)/15)
    lid = weich((21-abs(a-32))/5)*weich((8.5-abs(y-1634))/2.4)
    mund = weich((28-a)/6)*weich((5-abs(y-1563))/3)
    innen = weich((19-a)/5)*weich((1598-y)/4)*weich((-z-77)/7)*weich((y-1581)/5)
    return front*(1-lid)*(1-mund)*(1-innen)


def skulptur(v, f):
    x, y, z = v.T
    a = abs(x)
    seite = np.sign(x)
    # Große Formen in Millimetern, mit asymmetrisch auslaufendem Jochbogen.
    wange = g((a-45)/20)*g((y-1608-.06*x)/15)
    mulde = g((a-53-.37*(y-1584))/16)*g((y-1584)/19)
    kiefer = g((a-52)/22)*g((y-1551-.14*a)/16)
    kinn = g((a-23)/14)*g((y-1536)/14)
    fluegel = g((a-14)/5.3)*g((y-1595)/5.1)*g((z+86)/9)
    nase = g(a/10)*g((y-1598)/6)
    # Lidpolster und Tränenrinne, aus der Lidfalte bis zur Wange.
    b = a-32
    augen = g(b/16)
    polster = augen*g((y-1625-.018*b*b)/4.3)
    rinne = g((b+6)/13)*g((y-1618+.27*b)/3.3)
    braue = g((b-1)/18)*g((y-1648)/7)
    schlaefe = g((a-52)/10)*g((y-1635)/9)
    r = 1592-y
    bogen = a-17-.85*r+.012*r*r-.65*seite
    lippe = g((a-19)/10)*g((y-1569)/8)
    zug = g((r-16)/18)*g((bogen+3)/6)
    tiefe = (1.14*wange-.85*mulde+.42*kiefer+.43*kinn+.72*fluegel+.22*nase
             +1.05*polster-.35*rinne-1.16*braue+.58*schlaefe+1.17*lippe+.55*zug)
    falten = .41*g((r-16)/15)*g(bogen/1.65)
    falten += .23*augen*g((y-1622.6-.015*b*b+.06*b)/.87)
    falten += .31*augen*g((y-1643+.023*b*b)/1.07)
    for h, neigung in [(1635,.34), (1632,-.12), (1630,-.52)]:
        falten += .134*g((a-51)/6)*g((y-h-neigung*(a-46))/.79)
    for h in (1664,1671,1680):
        falten += .105*g(x/31)*g((y-h-.003*x*x-.48*np.sin(x*.33+h))/.91)
    falten += .39*g((y-1594)/6)*g((a-18+.05*(y-1594)**2)/1.45)
    # In der Frontalansicht breiterer Kiefer und weicherer Übergang zur Schläfe.
    quer = seite*(1.45*kiefer+.78*kinn+.38*wange-.81*mulde-.26*fluegel)
    glattung = glatte_flaeche(v, f)-v
    n = normalen(v, f)
    form = glattung*1.22 + n*(tiefe-falten)[:, None]
    form[:, 0] += quer
    # Breitere, flach auslaufende Wangenfläche unterhalb des Auges.
    form[:, 2] -= 1.65*g((a-29)/13)*g((y-1603)/19)
    form[:, 2] += 1.25*g((a-45)/16)*g((y-1585)/18)
    form[:, 2] -= 1.35*g((a-25)/9)*g((y-1569)/13)
    form[:, 2] += .74*g((a-10)/13)*g((y-1575)/5)
    form[:, 2] += .94*g((a-5)/10)*g((y-1612)/6)
    form[:, 2] -= .86*g((a-18)/6)*g((y-1622)/7)
    form[:, 1] += .88*fluegel
    return v + form*maske(v)[:, None]


def objekt(name, v, f):
    netz = bpy.data.meshes.new(name)
    netz.from_pydata(v.tolist(), [], f.tolist())
    netz.update()
    o = bpy.data.objects.new(name, netz)
    bpy.context.scene.collection.objects.link(o)
    return o


def lauf(erweiterung, quelle, ordner, scan=None):
    sys.path.insert(0, str(erweiterung / 'core'))
    from mesh_data_transfer import MeshDataTransfer
    ordner.mkdir(parents=True, exist_ok=False)
    daten = json.loads(quelle.read_text())
    v = ursprung = np.array(daten['xyz'])
    f = np.array(daten['index']).reshape(-1, 3)
    uv = np.array(daten['uv'])
    if scan:
        sys.path.insert(0, str(Path(__file__).parent))
        from gesichtsscan import ausrichten, vorform
        v = vorform(v)
    fein, dreiecke = np.c_[v, uv], f
    kanten = []
    for _ in range(2):
        fein, dreiecke, paar = teile(fein, dreiecke)
        kanten.append(paar)
    if scan:
        flaeche, fl, versatz = ausrichten(scan, v, f)
        vorlage = objekt('Fisher S Gesichtsfläche', flaeche, fl)
        hoch = fein[:, :3].copy()
        hoch[:, 2] -= versatz(hoch)
        print('Scanfläche', len(fl))
    else:
        hoch = skulptur(fein[:, :3], dreiecke)
        vorlage = objekt('G-150 Skulptur', hoch, dreiecke)
    basis = objekt('G-150 Animationsnetz', v, f)
    bpy.context.view_layer.objects.active = basis
    bpy.context.view_layer.update()
    transfer = MeshDataTransfer(source=vorlage, target=basis, search_method='CLOSEST')
    try:
        if transfer.has_zero_area_faces:
            raise ValueError('Entartete Fläche im Quellnetz')
        neu = transfer.get_projected_vertices_on_source().astype(float)
    finally:
        transfer.free()
    if not np.isfinite(neu).all() or neu.shape != v.shape:
        raise ValueError('Ungültige Projektion')
    # Zwei UV-Inseln einer Naht dürfen sich auch bei Rundungsfehlern nicht trennen.
    _, ids, naht = np.unique(v, axis=0, return_index=True, return_inverse=True)
    naht = naht.ravel()
    neu = neu[ids][naht]
    if scan:
        abstand = np.linalg.norm(neu-v, axis=1)
        hub = versatz(v)
        neu = v+(neu-v)*(weich(abs(hub)/.18)*weich((abs(hub)+.55-abstand)/.5))[:, None]
    neu[maske(v) == 0] = v[maske(v) == 0]
    # Verhindert Überschläge an konkaven Stellen bei Nahpunktprojektion.
    p, q, r = ursprung[f].transpose(1, 0, 2)
    richtung = np.cross(q-p, r-p)
    for _ in range(12):
        p, q, r = neu[f].transpose(1, 0, 2)
        falsch = (np.cross(q-p, r-p)*richtung).sum(axis=1) < .27*(richtung**2).sum(axis=1)
        if not falsch.any():
            break
        auswahl = np.isin(naht, naht[f[falsch]])
        neu[auswahl] = (neu[auswahl]+ursprung[auswahl])*.5
    else:
        raise ValueError('Projektion verzerrt einzelne Dreiecke zu stark')
    n = normalen(neu[ids], naht[f])[naht]
    # Resthöhe des hochaufgelösten Reliefs über dem zurückprojizierten Netz.
    dicht = np.c_[neu, n]
    for paar in kanten:
        dicht = np.vstack((dicht, dicht[paar].mean(axis=1)))
    hoehe = ((hoch-dicht[:, :3])*normiere(dicht[:, 3:])).sum(axis=1)
    delta = np.linalg.norm(neu-ursprung, axis=1)
    print('Flächen', len(f), 'Reliefnetz', len(dreiecke), 'Punkte >0.1 mm', (delta>.1).sum(),
          'Maximum', delta.max(), 'mm', 'Resthöhe p95', np.percentile(abs(hoehe[maske(hoch)>.5]), 95))
    daten.update(xyz=neu.round(5).tolist(), n=n.round(6).tolist())
    daten['transfer'] = dict(punkte=len(hoch), datei='relief.bin')
    with (ordner/'relief.bin').open('xb') as aus:
        np.c_[fein[:, 3:], hoehe].astype('<f4').tofile(aus)
        dreiecke.astype('<u4').tofile(aus)
    (ordner/'netz.json').write_text(json.dumps(daten, separators=(',', ':')))


if __name__ == '__main__':
    lauf(*(Path(arg).resolve() for arg in sys.argv[sys.argv.index('--')+1:]))
