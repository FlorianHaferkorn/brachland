"""D1721. GLB aus denselben Zuschnitten wie Cycles, ohne Blender- oder Bildbibliothek.

Lokale Meter (x,y,z) → (x,z,-y). Alle Stufen einschließlich Schürze
verwenden dieselben unskalierten Achsen und Positionen in Float32.
Die Flächen sind konvexe Zuschnitte. Facettennormalen entstehen beim Laden.
"""
from __future__ import annotations

import json
import math
import random
import re
import struct
from collections import defaultdict
from pathlib import Path

from bau import Bau, baue
from teile import ladennagel
from netz import Netz, kreuz, minus

STUFEN = ('nah', 'mittel', 'fern')
# Rollen in COLOR_0.r, siehe src/world/hausstoffe.ts. G Schlagregen,
# B Los je Werkstück oder Fensterglut, A Lage auf der Brettlänge. Alles linear.
ROLLEN = ('putz', 'kalk', 'unterputz', 'feldstein', 'nagelfluh', 'ziegel', 'ersatzton', 'moos',
          'holz', 'brett', 'frisch', 'laden', 'daube', 'rinde', 'hirn', 'spaltholz',
          'rost', 'eisen', 'zink', 'schliff', 'glas', 'dunkel', 'stoff', 'borte', 'leinen',
          'horn', 'querleiste')
KARTEN = ('hof-scans.webp', 'hof-scans-nor.webp', 'hof-scans-arm.webp')
MASKENBYTE = 256*128  # R8, vier Fassaden à 128 × 64
HAUSBUDGET, STOFFBUDGET = 3_000_000, 6_000_000


def hindernisse(haus: Bau) -> list[dict]:
    """Achsparallele Hüllen der festen Einbauten. Ohne lose Späne, Axt und Textilien."""
    gruppen = defaultdict(list)
    for teil in haus.teile:
        art, lage = teil.art, teil.lage
        if art not in ('Scheit', 'Laubenständer', 'Ständerfuß', 'Regentonne', 'Bank und Hackstock'):
            continue
        for stoff, ring, _ in teil.netz.flaechen:
            if art == 'Scheit':
                gruppe = 'Holzstoß', lage.achsen
            elif art in ('Ständerfuß', 'Laubenständer'):
                gruppe = 'Laubenständer', lage.ort[:2]
            elif art == 'Bank und Hackstock':
                if stoff == 'rinde':
                    gruppe = 'Hackstock', lage.ort
                elif stoff in ('holz', 'brett'):
                    gruppe = 'Bank', lage.ort
                else:
                    continue
            else:
                gruppe = art, lage.ort
            gruppen[gruppe].extend(lage.punkt(p) for p in ring)
    ergebnis = []
    for (art, _), punkte in gruppen.items():
        x, y, z = zip(*punkte)
        ergebnis.append(dict(art=art, x0=min(x), x1=max(x), z0=-max(y), z1=-min(y), hoehe=max(z)))
    return ergebnis


def schuerze(b: dict) -> Netz:
    """Ein umlaufender Sockel unter dem Nullniveau. Die Deckfläche schließt Putzrücksprünge."""
    l, w = b['laenge'], b['breite']/2
    n = Netz(b, 2, 'heil', 'Fundament')
    tiefe = b['spiel']['fundamentM']
    n.box('feldstein', (l/2, 0, -tiefe/2), (l, 2*w, tiefe))
    return n


def flaechenteile(haus: Bau):
    for teil in haus.teile:
        if teil.art == 'Efeu':  # Spielpflanzen stehen im selben Koordinatensystem.
            continue
        licht = 0
        if teil.art == 'Fenster':
            # D134 (terrain.ts), 45 % im Wohnhaus. Dieselbe Raumwahl
            # pro Fensterposition in allen Stufen. Die Tonne bleibt dunkel.
            b = haus.b
            x, y, z = teil.lage.ort
            vernagelt = z < b['geschoss'] and (x if x else b['breite']/2) in b['vernagelt']
            if not vernagelt and random.Random(f"{b['saat']}/Glut/{x}/{y}/{z}").random() < .45:
                licht = 255
        for stoff, ring, uv in teil.netz.flaechen:
            if stoff == 'glas' and max(p[1] for p in ring) - min(p[1] for p in ring) > 1e-8:
                continue
            if stoff == 'glas' and kreuz(minus(ring[1], ring[0]), minus(ring[2], ring[0]))[1] >= 0:
                continue  # Nur die Außenseite der Scheibe, sonst doppelte Transmission.
            if stoff == 'laden' and max(p[0] for p in ring)-min(p[0] for p in ring) > haus.b['fenster']['breite']/3:
                stoff = 'querleiste' if not haus.stufe else 'laden'
            if stoff == 'bandrolle':
                stoff = 'rost'
            # Die Längsrichtung der UV läuft bei beiden Leisten von -x nach +x.
            # Am linken Laden sitzt der Kloben am anderen Ende.
            if stoff == 'querleiste' and sum(p[0] for p in ring) < 0:
                uv = [(u,-v) for u,v in uv]
            yield stoff, [teil.lage.punkt(p) for p in ring], uv, licht
    for stoff, ring, uv in schuerze(haus.b).flaechen:
        yield stoff, ring, uv, 0


def bewitterung(b: dict, p: tuple) -> int:
    """Schlagregen nach D373/stoffe.py. Drift 1:2, stärker aus Westen (Setzung)."""
    x, y, z = p
    rand = min(x, b['laenge']-x, b['breite']/2-abs(y))
    west = .64*max(0, min(1, 1-3*x/b['laenge']))
    fall = .5*(b['traufe']-z)-b['ueberstand']-rand+west
    return round(255*(.12+.88*max(0, min(1, (fall+.85)/2.15))))


def zuschnitt(haus: Bau):
    """20 Byte je Ecke, Längs-UV in m. Die Farbe bleibt bis zur Beleuchtung ungebunden."""
    b = haus.b
    zufall = random.Random(f"{b['saat']}/Bretter")
    for stoff, ring, uv, licht in flaechenteile(haus):
        rolle = ROLLEN.index(stoff)
        brett = 8 <= rolle <= 13 or stoff == 'querleiste'
        los = zufall.randrange(256) if brett or stoff in ('ziegel', 'ersatzton', 'spaltholz') else 128
        if stoff in ('glas', 'dunkel'):
            los = licht
        us, vs = zip(*uv)
        ecken = []
        for (x,y,z), (u,v) in zip(ring, uv):
            p = struct.unpack('<fff', struct.pack('<fff', x, z, -y))
            laengs = 0
            if brett:
                u = (u-min(us))/max(1e-8, max(us)-min(us))
                laengs = round(255*(v-min(vs))/max(1e-8, max(vs)-min(vs)))
            # Pro Fläche auf denselben Kachelanfang versetzen. Kein Überlauf
            # bei kurzen Teilen weit vom Hausursprung (16 Bit, 1024 Schritte/m).
            uu = u if brett else u-math.floor(min(us)/4)*4
            vv = v-math.floor(min(vs)/4)*4
            ecken.append((p, (round(1024*uu), round(1024*vv)),
                          (rolle, bewitterung(b, (x,y,z)), los, laengs)))
        for j in range(2, len(ecken)):
            a, c, d = ecken[0], ecken[j-1], ecken[j]
            if any(kreuz(minus(c[0], a[0]), minus(d[0], a[0]))):
                yield stoff == 'glas', (a, c, d)


class Puffer:
    """Ein indexierter Zeichenaufruf. Getrennte Sichten vermeiden dreifache GPU-Kopien."""
    def __init__(self) -> None:
        self.ecken = {}
        self.indizes = bytearray()

    def dreieck(self, dreieck: tuple) -> None:
        for ecke in dreieck:
            self.indizes.extend(struct.pack('<H', self.ecken.setdefault(ecke, len(self.ecken))))

    def schreiben(self, g: dict, daten: bytearray, glas: bool) -> None:
        anzahl = len(self.ecken)

        def feld(inhalt, typ, format, **werte):
            idx = len(g['accessors'])
            index = format == 'SCALAR'
            g['bufferViews'].append(dict(buffer=0, byteOffset=len(daten), byteLength=len(inhalt),
                                         target=34963 if index else 34962))
            g['accessors'].append(dict(bufferView=idx, componentType=typ, type=format,
                                       count=len(inhalt)//2 if index else anzahl, **werte))
            daten.extend(inhalt)
            daten.extend(bytes(-len(daten)%4))
            return idx

        ort, uv, farbe = zip(*self.ecken)
        position = feld(b''.join(struct.pack('<fff', *p) for p in ort), 5126, 'VEC3',
                        min=list(map(min, zip(*ort))), max=list(map(max, zip(*ort))))
        kartierung = feld(b''.join(struct.pack('<HH', *p) for p in uv), 5123, 'VEC2', normalized=True)
        maske = feld(b''.join(map(bytes, farbe)), 5121, 'VEC4', normalized=True)
        attribute = dict(POSITION=position, TEXCOORD_0=kartierung, COLOR_0=maske)
        g['meshes'][0]['primitives'].append(dict(attributes=attribute, indices=feld(self.indizes, 5123, 'SCALAR'),
                                               extras=dict(scheibe=glas)))


def glb(haus: Bau) -> tuple[bytes, dict]:
    """Spielmodell als vollständiges GLB im Speicher. Erst nach allen Budgetprüfungen schreiben."""
    b = haus.b
    l, f = b['laden'], b['fenster']
    quer = .88*(f['breite']/2+l['anker']-2*l['luft'])
    nagel = [x/quer for x, _ in ladennagel(b, 1)[:2]]
    radius = l['eisen']*1.35
    extras = dict(stufe=STUFEN[haus.stufe], blatt=b,
                  naegel=[*nagel, radius/quer, radius/l['band']])
    if haus.stufe == 0:
        extras['hindernisse'] = hindernisse(haus)
        extras['tritt'] = [k for t in haus.teile if t.art == 'Haustuer'
                           for stoff, ring, _ in t.netz.flaechen if stoff == 'nagelfluh'
                           for i in range(2,len(ring)) for p in (ring[0],ring[i-1],ring[i])
                           for x,y,z in (t.lage.punkt(p),) for k in (x,z,-y)]
    g = dict(asset=dict(version='2.0', generator='BRACHLAND D1721'), scene=0,
             scenes=[dict(nodes=[0], extras=extras)],
             nodes=[dict(mesh=0)],
             accessors=[], bufferViews=[], meshes=[dict(primitives=[])])
    daten = bytearray()
    fest, scheibe = Puffer(), Puffer()
    dreiecke = 0
    for glas, dreieck in zuschnitt(haus):
        if len(fest.ecken) > 65532:
            fest.schreiben(g, daten, False)
            fest = Puffer()
        (scheibe if glas else fest).dreieck(dreieck)
        dreiecke += 1
    for puffer in (fest, scheibe):
        if puffer.ecken:
            puffer.schreiben(g, daten, puffer is scheibe)
    g['buffers'] = [dict(byteLength=len(daten))]
    kopf = json.dumps(g, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()
    kopf += b' '*(-len(kopf)%4)
    laenge = 28+len(kopf)+len(daten)
    datei = struct.pack('<4sIII4s', b'glTF', 2, laenge, len(kopf), b'JSON') + kopf
    datei += struct.pack('<I4s', len(daten), b'BIN\0') + daten
    aufrufe = len(g['meshes'][0]['primitives'])
    if aufrufe > (4 if haus.stufe == 2 else 5):
        raise ValueError(f'Zu viele Zeichenaufrufe: {aufrufe}')
    return datei, dict(byte=laenge, dreiecke=dreiecke, aufrufe=aufrufe)


def ausgabe(haus: Bau) -> tuple[dict, dict]:
    name = haus.b['spiel']['name']
    if not re.fullmatch('[a-z0-9][a-z0-9-]*', name):
        raise ValueError(f'Ungültiger Dateistamm {name}')
    dateien, info = {}, {}
    for i, stufe in enumerate(STUFEN):
        dateien[f'{name}-{stufe}.glb'], info[stufe] = glb(haus if not i else baue(haus.b, i))
    ordner = Path(__file__).resolve().parents[2]/'public/material'
    karten = {k: (ordner/k).stat().st_size for k in KARTEN}
    gesamt = sum(map(len, dateien.values()))
    if gesamt > HAUSBUDGET or sum(karten.values()) > STOFFBUDGET:
        raise ValueError(f'Budget überschritten: Haus {gesamt} Byte, D298-Atlas {sum(karten.values())} Byte')
    info.update(haus_byte=gesamt, karten=karten, atlas_byte=sum(karten.values()),
                atlas_rgba8_mit_mips_byte=3*4*sum(4**i for i in range(12)), hausmaske_r8_byte=MASKENBYTE)
    return dateien, info


def schreibe(haus: Bau, ordner: Path, log=print) -> dict:
    dateien, info = ausgabe(haus)
    ordner.mkdir(parents=True, exist_ok=True)
    for name, daten in dateien.items():
        (ordner/name).write_bytes(daten)
    log('D1721 · ' + json.dumps(info, ensure_ascii=False))
    return info
