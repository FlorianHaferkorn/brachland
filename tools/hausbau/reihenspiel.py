"""Reihenende aus demselben Zuschnitt wie die Blender-Probe exportieren."""
import json
import math
from pathlib import Path

import siedlung
import spiel


def ausgabe():
    b = siedlung.lese()
    quelle = json.loads(siedlung.haus.BLATT.read_text(encoding='utf8'))
    b.update(stein=quelle['stein'], vorplatz=quelle['vorplatz'], offeneTuer=True,
             laube=dict(quelle['laube'],tiefe=0), neigung=math.degrees(math.atan2(b['first']-b['traufe'], b['breite']/2)))
    b['putz']['schaeden'] = []
    b['spiel'] = dict(quelle['spiel'], name=f"reihe-{b['gebaeude']}", ort='reihenende', gebaeude=b['gebaeude'],runde=2)
    b['spiel']['hang']['gefaelle'] = 0
    abdruck = bytearray()
    daten = {}
    for i,stufe in enumerate(spiel.STUFEN):
        haus = siedlung.baue(b,i)
        siedlung.pruefe(haus)
        datei,info = spiel.glb(haus,abdruck)
        if info['dreiecke'] > (60000,12000,1500)[i]:
            raise ValueError(f'{stufe} über Budget')
        daten[f"{b['spiel']['name']}-r8-{stufe}.glb"] = datei
        print(stufe,info)
    if sum(map(len,daten.values())) > spiel.HAUSBUDGET:
        raise ValueError('Haus über Bytebudget')
    daten['reihe-1018.json'] = json.dumps(b,ensure_ascii=False).encode()
    return daten


if __name__ == '__main__':
    ziel = Path(__file__).resolve().parents[2]/'public/hausbau'
    for name,daten in ausgabe().items():
        (ziel/name).write_bytes(daten)
