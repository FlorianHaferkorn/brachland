"""D1721. GLB aus denselben Zuschnitten wie Cycles, ohne Blender- oder Bildbibliothek.

Lokale Meter (x,y,z) → (x,z,-y). Alle Stufen einschließlich Schürze
beginnen in Float32. Für die Auslieferung setzt packen.mjs die Knotenmatrix.
Die Flächen sind konvexe Zuschnitte. Facettennormalen entstehen beim Laden.
"""
from __future__ import annotations

import base64
import json
import math
import random
import re
import struct
import subprocess
from collections import defaultdict
from pathlib import Path

from bau import Bau, baue
from bruch import schutt
from pruefung import grenze
from netz import Netz, kreuz, minus

STUFEN = ('nah', 'mittel', 'fern')
# Rollen in COLOR_0.r, siehe src/world/hausstoffe.ts. G Schlagregen,
# B Los je Werkstück oder Fensterglut, A Lage auf der Brettlänge oder Höhe des Ziegelfalzes. Alles linear.
ROLLEN = ('putz', 'kalk', 'unterputz', 'feldstein', 'nagelfluh', 'ziegel', 'ersatzton', 'moos',
          'holz', 'brett', 'frisch', 'laden', 'daube', 'rinde', 'hirn', 'spaltholz',
          'rost', 'eisen', 'zink', 'schliff', 'glas', 'dunkel', 'stoff', 'borte', 'leinen',
          'horn', 'querleiste', 'bruchkante', 'grobschnitt', 'bruchstein', 'fuge', 'brocken')
SCANS = tuple(f'haus6/{name}-{kanal}.webp' for name in ('kalk','bruch','holz','rest')
              for kanal in ('farbe','relief')) + ('haus8/mauer-farbe.webp','haus8/mauer-relief.webp')
KARTEN = (*SCANS,'hof-kies-farbe.webp','hof-kies-normal.webp','gras-horste.webp')
ABDRUCK = (1792,112)  # RGBA8, ohne Mipstufen
HAUSBUDGET = 3_000_000
NEU = 14_000_000  # Byte inkl. Meshopt, Flo D1721 Runde 6
SPEICHER = 137_000_000


def bildmass(pfad: Path) -> tuple[int,int]:
    """Tatsächliche Breite und Höhe aus dem WebP-Kopf."""
    with pfad.open('rb') as datei:
        kopf = datei.read(32)
    if kopf[12:16] == b'VP8X':
        w,h = (int.from_bytes(kopf[i:i+3],'little')+1 for i in (24,27))
    elif kopf[12:16] == b'VP8 ':
        w,h = struct.unpack_from('<HH',kopf,26)
    elif kopf[12:16] == b'VP8L':
        wert = struct.unpack_from('<I',kopf,21)[0]
        w,h = 1+(wert&16383),1+((wert>>14)&16383)
    else:
        raise ValueError(f'Kein WebP: {pfad}')
    return w,h


def bildspeicher(pfad: Path) -> int:
    w,h = bildmass(pfad)
    stufen = 6 if pfad.name=='gras-horste.webp' else max(w,h).bit_length()
    return 4*sum(max(1,w>>i)*max(1,h>>i) for i in range(stufen))


def hindernisse(haus: Bau) -> list[dict]:
    """Achsparallele Hüllen der festen Einbauten. Ohne lose Späne, Axt und Textilien."""
    if 'nachbar' in haus.b:
        # Wandstücke und Türdurchgänge aus denselben Maßen wie innenwaende().
        b = haus.b
        l,w,m = b['laenge'],b['breite']/2,b['mauer']
        t,r = b['tuer'], b['raum']
        x = t['x']
        spalt = t['breite']/2 - b['fenster']['stock']
        ende = w-m-r['tiefeM']
        d,a = r['staerkeM']/2,r['durchgangM']/2
        teile = []
        def wand(x0,x1,z0,z1):
            teile.append(dict(art='Wand',x0=x0,x1=x1,z0=z0,z1=z1,hoehe=b['geschoss']))
        wand(0,l,-w,-w+m)
        for u in (0,l-m):
            wand(u,u+m,-w+m,w-m)
        wand(0,x-spalt,w-m,w)
        wand(x+spalt,l,w-m,w)
        wand(m,x-a,ende-d,ende+d)
        wand(x+a,l-m,ende-d,ende+d)
        for u in b['achsen']['eingang'][::2]:
            mitte = (u+x)/2
            wand(mitte-d,mitte+d,ende+d+2*a,w-m)
        if b.get('reihenbau'):
            # Das geöffnete Türblatt liegt innen am rechten Pfosten.
            blatt = b['holz']['schalung']
            achse = w-b['fenster']['ruecksprung']-b['fenster']['tiefe']
            wand(x+spalt-blatt,x+spalt+blatt,achse-2*spalt,achse)
        return teile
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
        if teil.art == 'Efeu' and 'nachbar' not in haus.b:  # Spielpflanzen stehen im selben Koordinatensystem.
            continue
        glut = 0
        if teil.art == 'Fenster' and 'nachbar' not in haus.b:
            # D134 (terrain.ts), 45 % im Wohnhaus. Dieselbe Raumwahl
            # pro Fensterposition in allen Stufen. Die Tonne bleibt dunkel.
            b = haus.b
            x, y, z = teil.lage.ort
            vernagelt = z < b['geschoss'] and (x if x else b['breite']/2) in b['vernagelt']
            if not vernagelt and random.Random(f"{b['saat']}/Glut/{x}/{y}/{z}").random() < .45:
                glut = 255
        for index,(stoff, ring, uv) in enumerate(teil.netz.flaechen):
            if haus.b.get('reihenbau') and stoff in ('efeu','efeujung'):
                continue  # Ein gemeinsames Instanznetz in der Nahdatei.
            kern = stoff == 'ziegelkern'
            kennwert = glut
            if stoff=='efeu' and haus.b.get('efeu',{}).get('blattkarte312'):
                # Rolle 7 teilt sich Efeu mit Dachmoos. Nur Blatt-UV markieren.
                kennwert = 255
            if 'nachbar' in haus.b:
                stoff = {'innenkalk':'kalk','fensterholz':'laden','altleinen':'leinen',
                         'ziegelkern':'ersatzton','efeu':'moos'}.get(stoff,stoff)
            if teil.art=='Mauer' and stoff in ('putz','unterputz','bruchstein','fuge'):
                if not haus.stufe or all(y==0 for x,y,z in ring):
                    kennwert = 1+('sued','west','nord','ost').index(teil.netz.seite)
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
            if kern:
                # Kennung im unbenutzten Falzkanal der senkrechten Ziegelwand.
                kennwert = 255
            if stoff == 'hirn':
                # Alle Facetten am selben Kopf teilen den Zuschnitt.
                kennwert = (haus.b['saat']+nr*157) % 256
            if stoff == 'diele':
                stoff = 'brett'
            if stoff == 'bandrolle':
                stoff = 'rost'
            brett = None
            if stoff in ('brett','holz','frisch','daube','laden','querleiste','rinde'):
                nummer, brett = teil.netz.brett_uv(index)
                kennwert = (haus.b['saat']+nr*157+nummer*71)%256
            yield stoff, [teil.lage.punkt(p) for p in ring], uv, kennwert, brett
    if haus.stufe==0 and 'nachbar' not in haus.b:
        for stoff, ring, uv in schutt(haus,hindernisse(haus)).flaechen:
            yield stoff,ring,uv,0,None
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
    for stoff, ring, uv, kennwert, stueck in flaechenteile(haus):
        rolle = ROLLEN.index(stoff)
        los = zufall.randrange(256) if stoff in ('ziegel','ersatzton','spaltholz') else kennwert
        us, vs = zip(*uv)
        # Nur die nach oben gerichteten Bankflächen tragen Kalkstaub.
        staub = ((stoff=='nagelfluh' and abs(ring[0][2]-b['fenster']['bruestung']-b['fenster']['bank'])<1e-6)
                 or (stoff=='brett' and abs(ring[0][2]-b['vorplatz']['bank'][2])<1e-6))
        staub = staub and all(p[2]==ring[0][2] for p in ring)
        ecken = []
        for i, ((x,y,z), (u,v)) in enumerate(zip(ring, uv)):
            p = struct.unpack('<fff', struct.pack('<fff', x, z, -y))
            laengs = kennwert if rolle in (5,6) else 0
            if stoff=='brocken':
                # Höhe über dem Aufstand in 0,1 mm, auch nach Meshopt.
                laengs = round(z*10000)
            if stueck:
                uu, vv, anteil = stueck[i]
                laengs = round(255*anteil)
                vv += 4  # gleicher Ursprung wie Cycles, auch bei negativen Brett-UV
            elif rolle <= 2 or rolle>=27:
                uu,vv = (u+4,v+4) if rolle<27 or rolle in (29,30) else (u+24,v+24)
            else:
                uu,vv = u-math.floor(min(us)/4)*4,v-math.floor(min(vs)/4)*4
            ecken.append((p, (round(1024*uu), round(1024*vv)),
                          (rolle, 0 if staub else bewitterung(b, (x,y,z)), los, laengs)))
        if 'nachbar' in b:
            # Beim tieferen Giebel können Meter-UV negativ werden. Immer das
            # ganze Polygon verschieben, nie eine einzelne Ecke abschneiden.
            du,dv = (max(0,-min(e[1][k] for e in ecken)) for k in (0,1))
            if du or dv:
                ecken = [(p,(u+du,v+dv),c) for p,(u,v),c in ecken]
        for j in range(2, len(ecken)):
            a, c, d = ecken[0], ecken[j-1], ecken[j]
            if any(kreuz(minus(c[0], a[0]), minus(d[0], a[0]))):
                gruppe = 'glas' if stoff == 'glas' else 'fest'
                if rolle <= 2 or rolle>=27:
                    gruppe = 'kalk'
                yield gruppe, (a, c, d)


class Puffer:
    """Ein indexierter Zeichenaufruf. Getrennte Sichten vermeiden dreifache GPU-Kopien."""
    def __init__(self, gross: bool = False) -> None:
        self.gross = gross
        self.ecken = {}
        self.indizes = bytearray()

    def dreieck(self, dreieck: tuple) -> None:
        for ecke in dreieck:
            self.indizes.extend(struct.pack('<I' if self.gross else '<H', self.ecken.setdefault(ecke, len(self.ecken))))

    def schreiben(self, g: dict, daten: bytearray, gruppe: str) -> None:
        anzahl = len(self.ecken)

        def feld(inhalt, typ, format, **werte):
            idx = len(g['accessors'])
            index = format == 'SCALAR'
            g['bufferViews'].append(dict(buffer=0, byteOffset=len(daten), byteLength=len(inhalt),
                                         target=34963 if index else 34962))
            g['accessors'].append(dict(bufferView=idx, componentType=typ, type=format,
                                       count=len(inhalt)//(4 if typ==5125 else 2) if index else anzahl, **werte))
            daten.extend(inhalt)
            daten.extend(bytes(-len(daten)%4))
            return idx

        ort, uv, farbe = zip(*self.ecken)
        position = feld(b''.join(struct.pack('<fff', *p) for p in ort), 5126, 'VEC3',
                        min=list(map(min, zip(*ort))), max=list(map(max, zip(*ort))))
        kartierung = feld(b''.join(struct.pack('<HH', *p) for p in uv), 5123, 'VEC2', normalized=True)
        maske = feld(b''.join(map(bytes, farbe)), 5121, 'VEC4', normalized=True)
        attribute = dict(POSITION=position, TEXCOORD_0=kartierung, COLOR_0=maske)
        g['meshes'][0]['primitives'].append(dict(attributes=attribute, indices=feld(self.indizes, 5125 if self.gross else 5123, 'SCALAR'),
                                               extras=dict(scheibe=gruppe == 'glas', gruppe=gruppe)))


def laubdaten(haus: Bau) -> dict:
    """Eine Vorlage und ihre Lage je Blatt, ohne Streuung beim Laden."""
    from wandefeu import blatt,kartensicht,karten
    n = Netz(haus.b,0,'heil','Efeu')
    blatt(n,(0,0,0),1,0,0,False)
    muster = [(x,z,-y) for _,ring,_ in n.flaechen for i in range(2,len(ring))
              for x,y,z in (ring[0],ring[i-1],ring[i])]
    orte = []
    for teil in haus.teile:
        for grund,laenge,neigung,winkel,jung in getattr(teil.netz,'blaetter',()):
            x,y,z = teil.lage.punkt(grund)
            orte.append((x,z,-y,laenge,neigung,winkel,jung))
    if not orte or not muster:
        raise ValueError('Kein Wandefeu')
    teile = karten(haus.b)
    sicht = base64.b64encode(kartensicht(teile,haus.b)).decode()
    return dict(muster=muster,orte=orte,karten=teile,sicht=sicht)


def glb(haus: Bau, abdruck: bytearray) -> tuple[bytes, dict]:
    """Spielmodell als vollständiges GLB im Speicher. Erst nach allen Budgetprüfungen schreiben."""
    b = haus.b
    extras = dict(stufe=STUFEN[haus.stufe], blatt=b)
    reihe = b.get('reihenbau')
    if reihe and haus.stufe==0:
        extras['laub'] = laubdaten(haus)
    if haus.stufe == 1 and not reihe:
        extras['abdruck'] = dict(breite=ABDRUCK[0],hoehe=ABDRUCK[1],rgba=base64.b64encode(abdruck).decode())
    if haus.stufe == 0:
        extras['hindernisse'] = hindernisse(haus)
        extras['tritt'] = [k for t in haus.teile if t.art == 'Haustuer'
                           for stoff, ring, _ in t.netz.flaechen if stoff == 'nagelfluh'
                           for i in range(2,len(ring)) for p in (ring[0],ring[i-1],ring[i])
                           for x,y,z in (t.lage.punkt(p),) for k in (x,z,-y)]
        if b.get('offeneTuer'):
            for t in haus.teile:
                if t.art != 'Geschossdecken':
                    continue
                for _,ring,_ in t.netz.flaechen:
                    if all(abs(p[2]-b['holz']['schalung'])<1e-6 for p in ring):
                        extras['tritt'].extend(k for i in range(2,len(ring))
                            for x,y,z in (ring[0],ring[i-1],ring[i]) for k in (x,z,-y))
    g = dict(asset=dict(version='2.0', generator='BRACHLAND D1721'), scene=0,
             scenes=[dict(nodes=[0], extras=extras)],
             nodes=[dict(mesh=0)],
             accessors=[], bufferViews=[], meshes=[dict(primitives=[])])
    daten = bytearray()
    gruppen = {k: Puffer(bool(reihe)) for k in ('fest', 'kalk', 'glas')}
    dreiecke = 0
    for art, dreieck in zuschnitt(haus):
        # Ab 65.535 Ecken wechselt der Packer auf 32-Bit-Indizes.
        # Vor dem nächsten Dreieck bis zu drei neue Ecken einplanen.
        if not gruppen[art].gross and len(gruppen[art].ecken) > 65531:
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
    # Das Haus selbst bleibt bei Kalk, Holz und Glas, auch in der Ferne.
    if aufrufe > (3 if reihe else (5,3,2)[haus.stufe]):
        raise ValueError(f'Zu viele Zeichenaufrufe am Hauskörper: {aufrufe}')
    if reihe:
        # Karten gelten durchgehend. Die Vorblätter enden mit der Mittelstufe.
        from wandefeu import FORM,karten
        dreiecke += 2*len(karten(b))
        dreiecke += len(FORM)*sum(len(getattr(t.netz,'blaetter',())) for t in haus.teile)
        aufrufe += 2 if haus.stufe<2 else 1
    befehl = ['node', str(Path(__file__).with_name('packen.mjs'))]
    if not haus.stufe and not reihe:
        befehl.extend(map(str,ABDRUCK))
    datei = subprocess.run(befehl,input=datei, stdout=subprocess.PIPE, check=True).stdout
    if not haus.stufe and not reihe:
        ende = struct.unpack_from('<I',datei,8)[0]
        abdruck.extend(datei[ende:])
        datei = datei[:ende]
        if len(abdruck)!=4*math.prod(ABDRUCK):
            raise ValueError('Unvollständige Wandabwicklung')
    if datei[:4] != b'glTF' or len(datei) != struct.unpack_from('<I',datei,8)[0]:
        raise ValueError('Meshopt-Ausgabe unvollständig')
    return datei, dict(byte=len(datei), dreiecke=dreiecke, aufrufe=aufrufe)


def ausgabe(haus: Bau) -> tuple[dict, dict]:
    name = haus.b['spiel']['name']
    if not re.fullmatch('[a-z0-9][a-z0-9-]*', name):
        raise ValueError(f'Ungültiger Dateistamm {name}')
    if haus.b['spiel'].get('runde') != 2:
        raise ValueError('Auslieferung nur mit dem Spielzuschnitt')
    name += '-r8'
    dateien, info = {}, {}
    abdruck = bytearray()
    for i, stufe in enumerate(STUFEN):
        dateien[f'{name}-{stufe}.glb'], info[stufe] = glb(haus if not i else baue(haus.b, i),abdruck)
    ordner = Path(__file__).resolve().parents[2]/'public/material'
    karten = {k: (ordner/k).stat().st_size for k in KARTEN}
    gesamt = sum(map(len, dateien.values()))
    limit = grenze(haus.b, 0)
    if info['nah']['dreiecke'] > limit:
        raise ValueError(f'Nahstufe über {limit} Dreiecken')
    neu = gesamt+sum(karten[k] for k in SCANS)
    maske = 512*256*4
    speicher = sum(bildspeicher(ordner/k) for k in KARTEN)+len(abdruck)
    if gesamt > HAUSBUDGET or neu > NEU or speicher+maske > SPEICHER:
        raise ValueError(f'Budget überschritten: Haus {gesamt}, neu {neu}, RGBA8 {speicher+maske} Byte')
    info.update(abdruck_byte=len(abdruck),haus_byte=gesamt, karten=karten, atlas_byte=sum(karten.values()), neu_byte=neu,
                atlas_rgba8_mit_mips_byte=speicher, hausmaske_rgba8_byte=maske)
    return dateien, info


def schreibe(haus: Bau, ordner: Path, log=print) -> dict:
    dateien, info = ausgabe(haus)
    ordner.mkdir(parents=True, exist_ok=True)
    for name, daten in dateien.items():
        (ordner/name).write_bytes(daten)
    log('D1721 · ' + json.dumps(info, ensure_ascii=False))
    return info
