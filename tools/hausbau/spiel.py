"""D1721. GLB aus denselben Zuschnitten wie Cycles, ohne Blender- oder Bildbibliothek.

Lokale Meter (x,y,z) → (x,z,-y). Alle Stufen einschließlich Schürze
beginnen in Float32. Für die Auslieferung setzt packen.mjs die Knotenmatrix.
Die Flächen sind konvexe Zuschnitte. Facettennormalen entstehen beim Laden.
"""
from __future__ import annotations

import json
import math
import random
import re
import struct
import subprocess
from collections import defaultdict
from pathlib import Path

from bau import Bau, baue
from pruefung import grenze
from teile import ladennagel
from netz import Netz, kreuz, minus

STUFEN = ('nah', 'mittel', 'fern')
# Rollen in COLOR_0.r, siehe src/world/hausstoffe.ts. G Schlagregen,
# B Los je Werkstück oder Fensterglut, A Lage auf der Brettlänge oder Höhe des Ziegelfalzes. Alles linear.
ROLLEN = ('putz', 'kalk', 'unterputz', 'feldstein', 'nagelfluh', 'ziegel', 'ersatzton', 'moos',
          'holz', 'brett', 'frisch', 'laden', 'daube', 'rinde', 'hirn', 'spaltholz',
          'rost', 'eisen', 'zink', 'schliff', 'glas', 'dunkel', 'stoff', 'borte', 'leinen',
          'horn', 'querleiste')
KARTEN = ('hof-scans.webp', 'hof-scans-nor.webp', 'hof-scans-arm.webp')
KARTEN_R3 = (*KARTEN, 'hof-scans-hoehe.webp', 'hof-kies-farbe.webp', 'hof-kies-normal.webp', 'gras-horste.webp',
             *(f'dorf-1684-{art}-{kanal}.webp' for art in ('white_rough_plaster', 'grey_plaster_02')
               for kanal in ('Diffuse', 'nor_gl')))
MASKENBYTE = 256*128  # R8, vier Fassaden à 128 × 64
HAUSBUDGET, STOFFBUDGET = 3_000_000, 6_000_000
SPIELSTOFFE = 8_000_000  # Byte, Flo D1721 Runde 3 einschließlich Horstatlas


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


def schuerze(haus: Bau) -> Netz:
    """Ein umlaufender Sockel unter dem Nullniveau. Die Deckfläche schließt Putzrücksprünge."""
    b = haus.b
    l, w = b['laenge'], b['breite']/2
    n = Netz(b, 2, 'heil', 'Fundament')
    tiefe = b['spiel']['fundamentM']
    n.box('feldstein', (l/2, 0, -tiefe/2), (l, 2*w, tiefe))
    if b['spiel'].get('runde') == 2:
        # Zwei Steinlagen unter dem Planum (Setzung). Die obere Lage im
        # Bau bleibt das Auflager, auch wenn das gröbere Netz tiefer liegt.
        einband = 2*b['stein']['hoehe']
        for teil in haus.teile:
            x,y,_ = teil.lage.ort
            if teil.art == 'Ständerfuß':
                d = 2*b['laube']['pfosten']
                n.box('nagelfluh',(x,y,-einband/2),(d,d,einband))
            if teil.art == 'Regentonne':
                n.stab('nagelfluh',(x,y,-einband),(x,y,0),b['vorplatz']['fass'][0]+b['stein']['tiefe']/2,14)
    return n


def flaechenteile(haus: Bau):
    for nr,teil in enumerate(haus.teile):
        if teil.art == 'Efeu':  # Spielpflanzen stehen im selben Koordinatensystem.
            continue
        kennwert = 0
        if teil.art == 'Fenster':
            # D134 (terrain.ts), 45 % im Wohnhaus. Dieselbe Raumwahl
            # pro Fensterposition in allen Stufen. Die Tonne bleibt dunkel.
            b = haus.b
            x, y, z = teil.lage.ort
            vernagelt = z < b['geschoss'] and (x if x else b['breite']/2) in b['vernagelt']
            if not vernagelt and random.Random(f"{b['saat']}/Glut/{x}/{y}/{z}").random() < .45:
                kennwert = 255
        for index,(stoff, ring, uv) in enumerate(teil.netz.flaechen):
            if stoff == 'glas' and max(p[1] for p in ring) - min(p[1] for p in ring) > 1e-8:
                continue
            if stoff == 'glas' and kreuz(minus(ring[1], ring[0]), minus(ring[2], ring[0]))[1] >= 0:
                continue  # Nur die Außenseite der Scheibe, sonst doppelte Transmission.
            if stoff == 'laden' and max(p[0] for p in ring)-min(p[0] for p in ring) > haus.b['fenster']['breite']/3:
                stoff = 'querleiste' if not haus.stufe else 'laden'
            if teil.art == 'Falzziegel' and len(teil.netz.flaechen) == 2:
                # Deckfläche: Grat in Zehntelmillimetern, Nase: kein Grat.
                grat = haus.b['dach']['falz']*(.19 if teil.fassung == 'kaputt' else 1)
                kennwert = round(10000*grat) if ring[2][1] else 0
            if stoff == 'bandrolle':
                stoff = 'rost'
            # Die Längsrichtung der UV läuft bei beiden Leisten von -x nach +x.
            # Am linken Laden sitzt der Kloben am anderen Ende.
            if stoff == 'querleiste' and sum(p[0] for p in ring) < 0:
                uv = [(u,-v) for u,v in uv]
            brett = teil.netz.brettteile.get(index)
            yield stoff, [teil.lage.punkt(p) for p in ring], uv, kennwert, (nr,*brett) if brett else None
    for stoff, ring, uv in schuerze(haus).flaechen:
        yield stoff, ring, uv, 0, None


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
    lose = {}
    for stoff, ring, uv, kennwert, stueck in flaechenteile(haus):
        rolle = ROLLEN.index(stoff)
        brett = 8 <= rolle <= 13 or stoff == 'querleiste'
        los = zufall.randrange(256) if brett or stoff in ('ziegel', 'ersatzton', 'spaltholz') else 128
        if stoff in ('glas', 'dunkel'):
            los = kennwert
        us, vs = zip(*uv)
        if stueck:
            # Über die Schnittlinien am unteren Ende läuft dieselbe Faser.
            nr, index, breite, hoehe = stueck
            los = lose.setdefault((nr,index),los)
            us, vs = (0,breite), (0,hoehe)
        ecken = []
        # Runde 2: nur um ganze Perioden des jeweiligen Cycles-Scans verschieben.
        kachel = 4
        if b['spiel'].get('runde') == 2 and rolle <= 2:
            kachel = 1.45 if rolle == 2 else 1.65
        for (x,y,z), (u,v) in zip(ring, uv):
            p = struct.unpack('<fff', struct.pack('<fff', x, z, -y))
            laengs = kennwert if rolle in (5,6) else 0
            if brett:
                u = (u-min(us))/max(1e-8, max(us)-min(us))
                laengs = round(255*(v-min(vs))/max(1e-8, max(vs)-min(vs)))
            # Pro Fläche auf denselben Kachelanfang versetzen. Kein Überlauf
            # bei kurzen Teilen weit vom Hausursprung (16 Bit, 1024 Schritte/m).
            uu = u if brett else u-math.floor(min(us)/kachel)*kachel
            vv = v-math.floor(min(vs)/kachel)*kachel
            ecken.append((p, (round(1024*uu), round(1024*vv)),
                          (rolle, bewitterung(b, (x,y,z)), los, laengs)))
        for j in range(2, len(ecken)):
            a, c, d = ecken[0], ecken[j-1], ecken[j]
            if any(kreuz(minus(c[0], a[0]), minus(d[0], a[0]))):
                gruppe = 'glas' if stoff == 'glas' else 'fest'
                if b['spiel'].get('runde') == 2 and rolle <= 2:
                    gruppe = 'grob' if rolle == 2 else 'kalk'
                yield gruppe, (a, c, d)


class Puffer:
    """Ein indexierter Zeichenaufruf. Getrennte Sichten vermeiden dreifache GPU-Kopien."""
    def __init__(self) -> None:
        self.ecken = {}
        self.indizes = bytearray()

    def dreieck(self, dreieck: tuple) -> None:
        for ecke in dreieck:
            self.indizes.extend(struct.pack('<H', self.ecken.setdefault(ecke, len(self.ecken))))

    def schreiben(self, g: dict, daten: bytearray, gruppe: str) -> None:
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
                                               extras=dict(scheibe=gruppe == 'glas', gruppe=gruppe)))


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
    gruppen = {k: Puffer() for k in ('fest', 'kalk', 'grob', 'glas')}
    dreiecke = 0
    for art, dreieck in zuschnitt(haus):
        if len(gruppen[art].ecken) > 65532:
            gruppen[art].schreiben(g, daten, art)
            gruppen[art] = Puffer()
        gruppen[art].dreieck(dreieck)
        dreiecke += 1
    for art, puffer in gruppen.items():
        if puffer.ecken:
            puffer.schreiben(g, daten, art)
    g['buffers'] = [dict(byteLength=len(daten))]
    kopf = json.dumps(g, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()
    kopf += b' '*(-len(kopf)%4)
    laenge = 28+len(kopf)+len(daten)
    datei = struct.pack('<4sIII4s', b'glTF', 2, laenge, len(kopf), b'JSON') + kopf
    datei += struct.pack('<I4s', len(daten), b'BIN\0') + daten
    aufrufe = len(g['meshes'][0]['primitives'])
    if aufrufe > (4 if haus.stufe == 2 else 5):
        raise ValueError(f'Zu viele Zeichenaufrufe: {aufrufe}')
    if b['spiel'].get('runde') == 2:
        datei = subprocess.run(['node', str(Path(__file__).with_name('packen.mjs'))],
                               input=datei, stdout=subprocess.PIPE, check=True).stdout
        if datei[:4] != b'glTF' or len(datei) != struct.unpack_from('<I',datei,8)[0]:
            raise ValueError('Meshopt-Ausgabe unvollständig')
    return datei, dict(byte=len(datei), dreiecke=dreiecke, aufrufe=aufrufe)


def ausgabe(haus: Bau) -> tuple[dict, dict]:
    name = haus.b['spiel']['name']
    if not re.fullmatch('[a-z0-9][a-z0-9-]*', name):
        raise ValueError(f'Ungültiger Dateistamm {name}')
    neu = haus.b['spiel'].get('runde') == 2
    if neu:
        name += '-r3'
    dateien, info = {}, {}
    for i, stufe in enumerate(STUFEN):
        dateien[f'{name}-{stufe}.glb'], info[stufe] = glb(haus if not i else baue(haus.b, i))
    ordner = Path(__file__).resolve().parents[2]/'public/material'
    karten = {k: (ordner/k).stat().st_size for k in (KARTEN_R3 if neu else KARTEN)}
    gesamt = sum(map(len, dateien.values()))
    limit = grenze(haus.b, 0)
    if info['nah']['dreiecke'] > limit:
        raise ValueError(f'Nahstufe über {limit} Dreiecken')
    if gesamt > HAUSBUDGET or sum(karten.values()) > (SPIELSTOFFE if neu else STOFFBUDGET):
        raise ValueError(f'Budget überschritten: Haus {gesamt} Byte, D298-Atlas {sum(karten.values())} Byte')
    info.update(haus_byte=gesamt, karten=karten, atlas_byte=sum(karten.values()),
                atlas_rgba8_mit_mips_byte=3*4*sum(4**i for i in range(12)), hausmaske_r8_byte=MASKENBYTE)
    if neu:
        # D298, D365, zweimal Putzfarbe und -normale, Kies. Abmessungen in Pixeln.
        kanten = (2048,2048,2048,1024,1024,1024,1280,1280,1280,1280)
        horste = sum((1536 >> i)*(2304 >> i) for i in range(6))  # grashorst.ts
        info.update(atlas_rgba8_mit_mips_byte=4*(horste+sum((k >> i)**2 for k in kanten for i in range(k.bit_length()))),
                    hausmaske_rgba8_byte=512*256*4)
        del info['hausmaske_r8_byte']
    return dateien, info


def schreibe(haus: Bau, ordner: Path, log=print) -> dict:
    if haus.b['spiel'].get('runde') != 2:
        raise ValueError('Auslieferung nur mit Meshopt und Quantisierung')
    dateien, info = ausgabe(haus)
    ordner.mkdir(parents=True, exist_ok=True)
    for name, daten in dateien.items():
        (ordner/name).write_bytes(daten)
    log('D1721 · ' + json.dumps(info, ensure_ascii=False))
    return info
