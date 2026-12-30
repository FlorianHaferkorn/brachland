"""D1721. Standorte aus Siedlung 14 ohne Blender, keine zweite Aussaat."""
from __future__ import annotations

import hashlib
import json
import math
import random
import struct
import sys
from pathlib import Path
from types import SimpleNamespace

HIER = Path(__file__).resolve().parent
WURZEL = HIER.parents[1]
AKTE = json.loads(Path(sys.argv[1]).read_text())['hausbau']
QUELLE = (WURZEL/AKTE['quelle']).resolve()
sys.dont_write_bytecode = True
sys.path.insert(0,str(QUELLE/'tools/hausbau'))
import siedlung


def glb(datei: str) -> dict:
    pfad = Path('public')/datei
    d = (QUELLE/pfad).read_bytes()
    if d != (WURZEL/pfad).read_bytes():
        raise ValueError(f'Abweichende Spielvorlage {datei}')
    return json.loads(d[20:20+struct.unpack_from('<I',d,12)[0]])


def stauden() -> dict:
    """Hülle in Metern nach der glTF-Knotenmatrix, Blender-Z entspricht Spiel-Y."""
    daten = glb('props/kraut_scan_hof.glb')
    arten = {}
    for o in daten['nodes']:
        if not o['name'].endswith('_nah'):
            continue
        p = daten['meshes'][o['mesh']]['primitives'][0]
        a = daten['accessors'][p['attributes']['POSITION']]
        assert a['normalized'] and a['componentType']==5122 and 'rotation' not in o
        def punkt(v):
            x,y,z = [wert/32767*s+t for wert,s,t in zip(v,o['scale'],o['translation'])]
            return (x,-z,y)
        arten[o['name']] = SimpleNamespace(name=o['name'],bound_box=[punkt(a['min']),punkt(a['max'])])
    return arten


def ernte(b: dict, paare: list) -> dict:
    # Die Zeilen zwischen den bpy-Aufrufen unverändert ausführen. Die Prüfsumme
    # bindet diese Ausschnitte an 281296d2. Die Spielmodelle ersetzen bpy-Kopien.
    quelltext = (QUELLE/'tools/hausbau/siedlungsrand.py').read_bytes()
    if hashlib.sha256(quelltext).hexdigest() != 'db97ee5775fd3030965e4dead5528ed31e64ef0696c1da5b31182cc414c932f9':
        raise ValueError('Siedlungsrand stimmt nicht mit 281296d2 überein')
    zeilen = quelltext.decode().splitlines()
    def abschnitt(a,z):
        return '\n'.join(zeilen[a-1:z])+'\n'
    def lade(datei):
        if datei=='material/dorf11/wiese.glb':
            return [SimpleNamespace(name=o['name']) for o in glb(datei)['nodes']]
        glb(datei)
        return [SimpleNamespace(name=Path(datei).stem)]
    orte: dict[str,list] = {}
    def pflanze(objekt,x,y,z,winkel,skala=1.):
        # Float32 der Instanzmatrizen. Für die Textablage auf 1 µm bzw. µrad.
        ort = [round(w,6) for w in (x,-y,z,winkel,skala)]
        orte.setdefault(objekt.name,[]).append(ort)
    def staffel(objekt,stellen):
        for ort in stellen:
            pflanze(objekt,*ort)
    platten: list = []
    pflanzen = [SimpleNamespace(name=f'strauch{i}') for i in range(9)]
    arten = stauden()
    funktionen = (
        abschnitt(22,28)+abschnitt(93,93)+abschnitt(99,104)+abschnitt(115,118)
        +abschnitt(156,165)+abschnitt(167,187)+'        staffel(v,gruppen[art])\n'
        +abschnitt(190,190)+abschnitt(193,199)
        +abschnitt(218,218)+abschnitt(239,254)
        +abschnitt(266,266)+abschnitt(270,284)+'            platten.append(punkte)\n'
        +abschnitt(293,300)+abschnitt(302,308)+abschnitt(319,349)
        +abschnitt(363,367)+abschnitt(369,369))
    umfeld = dict(globals(),**locals())
    exec(funktionen,umfeld)
    rng = random.Random(b['saat'])
    umfeld['wald'](rng)
    umfeld['saum'](b,rng)
    umfeld['gebuesch'](rng,None)
    umfeld['zugang'](b,paare)
    umfeld['totholz']()
    umfeld['wurzeln']()
    umfeld['hochstauden'](b)
    return dict(orte=orte,platten=platten,horste=[(x,-y,w) for x,y,w in b['saum']['horste']])


def blueten(b: dict) -> None:
    # Alle dreizehn Horste unterscheiden sich allein in Ort und Drehung.
    b['saum']['horste'] = [(0,0,0)]
    netz = siedlung.Netz(b,0,'heil','Schafgarbe')
    siedlung.schafgarbe(netz)
    punkte = {}
    for stoff,ring,_ in netz.flaechen:
        for i in range(2,len(ring)):
            for x,y,z in (ring[0],ring[i-1],ring[i]):
                punkte.setdefault(stoff,[]).extend((x,z,-y))
    print(json.dumps(punkte))


if __name__ == '__main__':
    blatt = siedlung.lese()
    saum = json.loads((QUELLE/'.cache/hausbau/saum.json').read_text())
    daten = ernte(blatt,saum['paare'])
    ziel = Path(sys.argv[2])
    ziel.write_text(json.dumps(daten,separators=(',',':'))+'\n')
    blueten(blatt)
