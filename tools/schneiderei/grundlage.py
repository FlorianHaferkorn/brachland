"""D1767. Gefallene Kleidung einer Figur in die Lage am Grundkörper legen.

python3 tools/schneiderei/grundlage.py <kleid-hoch.glb> <ziel.glb>   mit SCHNEIDER_KOERPER

Einbau, Nähte, Gewichte und Karten sind am Förster abgestimmt. Dort läuft die Kette auch für
weitere Figuren. wirt.mjs legt danach jede Ecke mit derselben Abbildung an die Figur zurück,
der gerechnete Fall bleibt damit erhalten.
"""
from __future__ import annotations

from concurrent.futures import ProcessPoolExecutor
import json
from pathlib import Path
import struct
import sys

import numpy as np

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import figur


def _teil(auftrag):
    ort, rumpf = auftrag
    return figur.zurueck(ort, rumpf=rumpf)


def verteilt(ort, rumpf):
    """Große Netze auf drei Prozesse verteilen, nach Höhe geordnet, damit jeder zusammenhängende Zellen bekommt."""
    if len(ort) < 6000:
        return figur.zurueck(ort, rumpf=rumpf)
    folge = np.argsort(ort[:, 2], kind='stable')
    stuecke = np.array_split(folge, 6)
    with ProcessPoolExecutor(3) as pool:
        teile = list(pool.map(_teil, [(ort[i], rumpf) for i in stuecke]))
    p, J = np.empty_like(ort), np.empty((len(ort), 3, 3))
    for i, (a, b, _) in zip(stuecke, teile):
        p[i], J[i] = a, b
    return p, J, max(r for _, _, r in teile)


def umlegen(quelle: Path, ziel: Path) -> None:
    rumpf = not quelle.name.startswith('hemd')  # Weste und Hose haben keine Ärmel
    roh = bytearray(quelle.read_bytes())
    n = struct.unpack_from('<I', roh, 12)[0]
    j = json.loads(roh[20:20+n])

    def feld(k):
        a, b = j['accessors'][k], j['bufferViews'][j['accessors'][k]['bufferView']]
        return np.ndarray((a['count'], 3), '<f4', roh, 28+n+b.get('byteOffset', 0)+a.get('byteOffset', 0),
                          (b.get('byteStride', 12), 4))

    fertig = set()
    for knoten in j['nodes']:
        if any(k in knoten for k in ('matrix', 'scale', 'rotation', 'translation')):
            raise ValueError(f"{knoten['name']}: Weltkoordinaten erwartet")
    for netz in j['meshes']:
        for teil in netz['primitives']:
            lage, normale = (teil['attributes'][k] for k in ('POSITION', 'NORMAL'))
            if lage in fertig:
                continue
            fertig.add(lage)
            P, N = feld(lage), feld(normale)
            q = np.stack((P[:, 0], -P[:, 2], P[:, 1]), axis=1).astype(float)
            m = np.stack((N[:, 0], -N[:, 2], N[:, 1]), axis=1).astype(float)
            # Harte Kanten und Nähte liegen mehrfach im Netz, jeder Ort wird einmal gerechnet.
            ort, um = np.unique(q, axis=0, return_inverse=True)
            p, J, rest = verteilt(ort, rumpf)
            p, J = p[um.ravel()], J[um.ravel()]
            # Normalen gehen mit der transponierten Ableitung der Abbildung zurück.
            m = np.einsum('nji,nj->ni', J, m)
            m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-12)
            P[:], N[:] = np.stack((p[:, 0], p[:, 2], -p[:, 1]), axis=1), np.stack((m[:, 0], m[:, 2], -m[:, 1]), axis=1)
            a = j['accessors'][lage]
            print(f"{netz['name']}: {len(p)} Punkte, Rest {1000*rest:.4f} mm, "
                  f"kleinste Dehnung {np.linalg.det(J).min():.3f}, Höhe {p[:, 2].min():.3f} bis {p[:, 2].max():.3f} m")
            # An Zellgrenzen springen die Gewichte: einzelne Punkte liegen dort bis 0,9 mm daneben (Hemd des Wirts 7 von 76.936 über 0,2 mm).
            if rest > 1e-3 or np.linalg.det(J).min() <= 0:
                raise ValueError(f"{netz['name']}: Abbildung nicht umkehrbar")
            # Grenzwerte im Kopf, gleiche Länge ist nicht nötig.
            a['min'], a['max'] = P.min(axis=0).tolist(), P.max(axis=0).tolist()
    kopf = json.dumps(j, separators=(',', ':'), ensure_ascii=False).encode()
    kopf += b' '*(-len(kopf) % 4)
    rest = bytes(roh[20+n:])
    ziel.parent.mkdir(parents=True, exist_ok=True)
    ziel.write_bytes(struct.pack('<4sII', b'glTF', 2, 20+len(kopf)+len(rest))+struct.pack('<I4s', len(kopf), b'JSON')+kopf+rest)


if __name__ == '__main__':
    umlegen(Path(sys.argv[1]), Path(sys.argv[2]))
