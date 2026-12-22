"""Liest die Bahnformeln und die gemessenen Kontaktphasen aus Bau06."""
from pathlib import Path
import ast
import json
import math
import sys

quelle, messung, ziel = map(Path, sys.argv[1:])
baum = ast.parse(quelle.read_text())
# Nur die drei Blender-freien Funktionen. Der originale Posenexport bleibt unberührt.
fn = [n for n in baum.body if isinstance(n, ast.FunctionDef) and n.name in {'glatt', 'weg', 'gefaelle'}]
ns = {'math': math, 'punkt': lambda x=0, y=0, z=0: (x, y, z)}
exec(compile(ast.Module(body=fn, type_ignores=[]), str(quelle), 'exec'), ns)
mess = json.loads(messung.read_text())
pfoten = ['Vorn.L', 'Vorn.R', 'Hinten.L', 'Hinten.R']
ergebnis = {}
for name, clip in mess.items():
    daten = []
    for rahmen in clip['bilderwerte']:
        t = rahmen['t_s']
        (x, y, _), winkel = ns['weg'](name, t)
        maske = sum(1 << i for i, fuss in enumerate(pfoten) if fuss in rahmen['bodenstand'])
        hub = rahmen["körperhub_m"] - clip["gefaelle"] * x
        daten.append([round(x, 8), round(y, 8), round(winkel, 8), maske, round(hub, 8)])
    ergebnis[name] = {'gefaelle': clip['gefaelle'], 'bahn': daten}
with ziel.open('x') as out:
    out.write('{"fps":60,"clips":{\n')
    for nr, (name, clip) in enumerate(ergebnis.items()):
        if nr:
            out.write(',\n')
        out.write(f'  {json.dumps(name)}: {{"gefaelle": {clip["gefaelle"]}, "bahn": [\n')
        out.write(',\n'.join('    '+json.dumps(rahmen) for rahmen in clip['bahn']))
        out.write('\n  ]}')
    out.write('\n}}\n')
