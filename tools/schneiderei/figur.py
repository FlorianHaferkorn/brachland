"""D1767. Ein Grundschnitt, viele Körper.

Der Schnitt (`schnitt.py`, `weste.py`, `hose.py`) ist am Förster entstanden. Für jede
weitere Figur kommen die flachen Maße aus `schnittmasse.json`. Die Aufstellung zum Heften
rechnet die Lage am Förster und trägt sie mit dem Körper hinüber: Beide Körper haben
dieselben Ecken, jede Stoffmarke wandert wie die Haut neben ihr. Danach fällt der Stoff frei.

SCHNEIDER_KOERPER nennt den Ordner mit `koerper.glb` und `masse.json` der Figur
(aus koerper.mjs). Ohne Angabe gilt der Förster, dann ändert dieses Modul nichts.
"""
from __future__ import annotations

from functools import lru_cache
import json
import os
from pathlib import Path
import struct

HIER = Path(__file__).resolve().parent
LAGER = HIER.parents[1] / '.cache/schneiderei'
QUELLE = Path(os.environ.get('SCHNEIDER_KOERPER') or LAGER).resolve()
GRUND = LAGER / 'foerster-koerper'
TAFEL = json.loads((HIER / 'schnittmasse.json').read_text(encoding='utf-8'))


@lru_cache
def name() -> str:
    if not os.environ.get('SCHNEIDER_KOERPER'):
        return 'foerster'  # Grundschnitt, auch ohne Lager prüfbar
    return json.loads((QUELLE / 'masse.json').read_text(encoding='utf-8')).get('figur', 'foerster')


def tafel(teil: str) -> dict:
    """Schnittmaße in m. Fehlende Werte einer Figur sind die des Grundschnitts."""
    return {**TAFEL['foerster'][teil], **TAFEL[name()][teil]}


def grund(teil: str) -> dict:
    return TAFEL['foerster'][teil]


def lies(pfad: Path, haltung: str):
    """Ecken in Blender-Achsen und Armanteil, ohne Blender lesbar."""
    import numpy as np
    roh = pfad.read_bytes()
    n = struct.unpack('<I', roh[12:16])[0]
    j, bin_ = json.loads(roh[20:20+n]), roh[28+n:]
    haut = j['meshes'][0]['primitives'][0]

    def feld(k):
        a = j['accessors'][k]
        b = j['bufferViews'][a['bufferView']]
        start = b.get('byteOffset', 0) + a.get('byteOffset', 0)
        schritt = b.get('byteStride', 12)
        return np.ndarray((a['count'], 3), '<f4', bin_, start, (schritt, 4)).astype(float)

    p = feld(haut['attributes']['POSITION'])
    if haltung == 'stand':
        p = p + feld(haut['targets'][0]['POSITION'])
    # Drehung des Imports, siehe `blender` in koerper.mjs.
    p = np.stack((p[:, 0], -p[:, 2], p[:, 1]), axis=1)
    arm = np.array([sum(w for b, w in g if b.startswith(('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb')))
                    for g in haut['extras']['gewichte']])
    return p, arm


def rumpf(haltung: str = 'stand'):
    """Haut der Figur ohne die hängenden Arme: Ecken, Dreiecke und je Ecke, ob sie zum Rumpf zählt. Die Schulterkappe bleibt."""
    import numpy as np
    pfad = QUELLE / 'koerper.glb'
    p, arm = lies(pfad, haltung)
    roh = pfad.read_bytes()
    n = struct.unpack('<I', roh[12:16])[0]
    j = json.loads(roh[20:20+n])
    a = j['accessors'][j['meshes'][0]['primitives'][0]['indices']]
    b = j['bufferViews'][a['bufferView']]
    drei = np.frombuffer(roh, {5123: '<u2', 5125: '<u4'}[a['componentType']], a['count'],
                         28+n+b.get('byteOffset', 0)+a.get('byteOffset', 0)).reshape(-1, 3).astype(int)
    kappe = p[arm > .5, 2].max()-.070
    zaehlt = (arm < .35) | (p[:, 2] > kappe)
    return p, drei[zaehlt[drei].all(axis=1)], zaehlt


@lru_cache
def _hand():
    import numpy as np
    roh = (GRUND / 'koerper.glb').read_bytes()
    n = struct.unpack('<I', roh[12:16])[0]
    gewichte = json.loads(roh[20:20+n])['meshes'][0]['primitives'][0]['extras']['gewichte']
    return np.array([sum(w for b, w in g if b.startswith(('hand', 'index', 'middle', 'ring', 'pinky', 'thumb'))) for g in gewichte])


@lru_cache
def _paar(haltung: str):
    a, arm = lies(GRUND / 'koerper.glb', haltung)
    b, _ = lies(QUELLE / 'koerper.glb', haltung)
    if len(a) != len(b):
        raise ValueError('Körper mit verschiedenen Ecken')
    return a, b - a, arm


STREUUNG, ZELLE = .030, .050  # m


@lru_cache
def _feld(haltung: str, rumpf: bool):
    """Hautstellen nach Zellen geordnet."""
    import numpy as np
    a, weg, arm = _paar(haltung)
    # Die Hand hängt neben dem Oberschenkel und wandert anders als er. Kein Stoff liegt auf ihr.
    nur = arm < .35 if rumpf else _hand() < .5
    a, weg = a[nur], weg[nur]
    zellen = {}
    for i, k in enumerate(map(tuple, np.floor(a/ZELLE).astype(int).tolist())):
        zellen.setdefault(k, []).append(i)
    return a, weg, zellen


def weg(p, haltung: str, rumpf: bool = False):
    """Verschiebung vom Grundkörper zur Figur, 30 mm gestreut, damit keine Bahn bricht.

    Die gleiche Rechnung steht als `koerperweg` in wirt.mjs. Beide lesen dieselben Körper.
    """
    import numpy as np
    a, v, zellen = _feld(haltung, rumpf)
    p = np.asarray(p, dtype=float)
    aus = np.empty_like(p)
    ort = np.floor(p/ZELLE).astype(int)
    folge = np.lexsort(ort.T)
    grenzen = np.flatnonzero(np.any(np.diff(ort[folge], axis=0) != 0, axis=1))+1
    for ids in np.split(folge, grenzen):
        x, y, z = ort[ids[0]]
        for r in range(2, 9):
            nah = [i for i in (zellen.get((x+i, y+j, z+k)) for i in range(-r, r+1)
                               for j in range(-r, r+1) for k in range(-r, r+1)) if i]
            if nah:
                nah = np.concatenate(nah)
                w = np.exp(-((p[ids][:, None]-a[nah])**2).sum(axis=2)/(2*STREUUNG**2))
                summe = w.sum(axis=1)
                if summe.min() > 1e-12:
                    break
        else:
            raise ValueError(f'Kein Körper bei {p[ids[0]]}')
        aus[ids] = w@v[nah]/summe[:, None]
    return aus


def lage(punkte, haltung: str, rumpf: bool = False):
    """Stoffmarken vom Förster auf die Figur tragen. `rumpf` lässt die Arme außer Acht."""
    if name() == 'foerster':
        return punkte
    import numpy as np
    p = np.asarray(punkte, dtype=float)
    return [tuple(q) for q in (p+weg(p, haltung, rumpf)).tolist()]


def ableitung(p, haltung: str, rumpf: bool, h: float = .001):
    """Ableitung von `lage` je Punkt, Spalten nach den Achsen."""
    import numpy as np
    e = np.eye(3)
    return np.stack([e[k]+(weg(p+h*e[k], haltung, rumpf)-weg(p-h*e[k], haltung, rumpf))/(2*h) for k in range(3)], axis=2)


def zurueck(q, haltung: str = 'stand', rumpf: bool = False):
    """Umkehrung von `lage`: Lage am Grundkörper, dortige Ableitung und größter Rest in m."""
    import numpy as np
    q = np.asarray(q, dtype=float)
    p = q-weg(q, haltung, rumpf)
    p = p+.8*(q-p-weg(p, haltung, rumpf))
    J = ableitung(p, haltung, rumpf)
    offen = np.arange(len(q))
    # An Zellgrenzen springt die Abbildung, einzelne Punkte pendeln dort. Es gilt der beste Schritt, nicht der letzte.
    beste, kleinst = p.copy(), np.full(len(q), np.inf)
    for _ in range(30):
        rest = q[offen]-p[offen]-weg(p[offen], haltung, rumpf)
        laenge = np.linalg.norm(rest, axis=1)
        besser = laenge < kleinst[offen]
        beste[offen[besser]], kleinst[offen[besser]] = p[offen[besser]], laenge[besser]
        weit = np.linalg.norm(rest, axis=1) > 1e-6
        offen, rest = offen[weit], rest[weit]
        if not len(offen):
            break
        # Weit gewanderte Punkte brauchen die Ableitung an ihrem neuen Ort, höchstens 15 mm je Schritt.
        schritt = np.linalg.solve(J[offen], rest[:, :, None])[:, :, 0]
        schritt *= np.minimum(1, .015/np.maximum(np.linalg.norm(schritt, axis=1), 1e-12))[:, None]
        p[offen] += schritt
        J[offen] = ableitung(p[offen], haltung, rumpf) if np.linalg.norm(schritt, axis=1).max() > .002 else J[offen]
    rest = np.linalg.norm(q-p-weg(p, haltung, rumpf), axis=1)
    p[rest > kleinst] = beste[rest > kleinst]
    return p, J, float(np.linalg.norm(q-p-weg(p, haltung, rumpf), axis=1).max())
