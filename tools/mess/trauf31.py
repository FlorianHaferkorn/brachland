"""Offlinevergleich 1018. Aufruf mit Vorher-PNG nur bei identischem Bildstand."""
import argparse
from pathlib import Path
import zlib


def zeilen(pfad, groesse):
    """8-Bit-RGB ohne Interlacing wie in beiden Originalen."""
    daten = pfad.read_bytes()
    if daten[:8] != b'\x89PNG\r\n\x1a\n' or daten[12:16] != b'IHDR':
        raise ValueError(f'{pfad}: kein PNG')
    breite, hoehe = groesse
    if daten[16:29] != breite.to_bytes(4, 'big') + hoehe.to_bytes(4, 'big') + bytes((8, 2, 0, 0, 0)):
        raise ValueError(f'{pfad}: erwartet RGB8 {groesse} ohne Interlacing')
    i, strom = 8, bytearray()
    while i < len(daten):
        ende = i + 8 + int.from_bytes(daten[i:i+4], 'big')
        if daten[i+4:i+8] == b'IDAT':
            strom.extend(daten[i+8:ende])
        i = ende + 4
    roh = zlib.decompress(strom)
    oben = bytearray(3 * breite)
    if len(roh) != hoehe * (len(oben) + 1):
        raise ValueError(f'{pfad}: falsche Datenlänge')
    for i in range(0, len(roh), len(oben) + 1):
        art = roh[i]
        neu = bytearray(roh[i+1:i+1+len(oben)])
        if art > 4:
            raise ValueError('Unbekannter PNG-Filter')
        if art:
            for j, wert in enumerate(neu):
                a, b, c = neu[j-3] if j >= 3 else 0, oben[j], oben[j-3] if j >= 3 else 0
                if art == 4:
                    # Paeth, bei Gleichstand zuerst links, dann oben
                    da, db, dc = abs(b-c), abs(a-c), abs(a+b-2*c)
                    zusatz = a if da <= db and da <= dc else b if db <= dc else c
                else:
                    zusatz = a if art == 1 else b if art == 2 else (a+b)//2
                neu[j] = (wert + zusatz) & 255
        yield neu
        oben = neu


def kreuz(p, q):
    a, b, c = p
    x, y, z = q
    return b*z-c*y, c*x-a*z, a*y-b*x


def linie(p, q):
    return kreuz((*p, 1), (*q, 1))


def wert(l, p):
    return sum(a*b for a, b in zip(l, p))


def basis(links, rechts, oben, unten):
    # Projektive Koordinaten der Wand. Die Diagonale rechts oben – links
    # unten legt die gemeinsame Skalierung der drei Geradengleichungen fest.
    diagonal = kreuz(kreuz(rechts, oben), kreuz(links, unten))
    def normiert(l, ecke):
        return tuple(v * wert(diagonal, ecke) / wert(l, ecke) for v in l)
    ecke = kreuz(rechts, unten)
    u, v = normiert(links, ecke), normiert(oben, ecke)
    # Diagonale in homogenen Wandkoordinaten: u + v - w = 0.
    return u, v, tuple(x+y-d for x, y, d in zip(u, v, diagonal))


# Ablesungen in Originalpixeln ab links oben. Linke Putzkante, rechter
# OG-Anschluss, OG-Sturz, gemeinsame Flucht der beiden EG-Stürze.
vorlage = basis(linie((423, 238), (421, 490)), linie((684, 308), (685, 393)),
                linie((595, 307), (684, 308)), linie((454, 541), (823, 541)))
sicht = basis(linie((978, 512), (946, 1100)), linie((1665, 488), (1704, 713)),
              linie((1390, 558), (1665, 488)), linie((1024, 1303), (2019, 1249)))


def uebertragen(x, y):
    u, v, w = (wert(l, (x, y, 1)) for l in vorlage)
    a, b, c = sicht
    i, j, k = kreuz(tuple(w*t-u*s for t, s in zip(a, c)),
                    tuple(w*t-v*s for t, s in zip(b, c)))
    return i/k, j/k


# Sichtbarer Kern unter der Traufe und waagerechter Zug unter der Bank.
# Grenzen aus der Vorlage, unverändert für beide Spielstände.
felder = {'Traufe': (425, 245, 590, 275), 'Quertrieb': (505, 405, 635, 430)}


def pruefen(pfad, original=False):
    print(pfad)
    bild = list(zeilen(pfad, (1280, 853) if original else (2304, 1536)))
    abbilden = (lambda x, y: (x, y)) if original else uebertragen
    for name, (l, o, r, u) in felder.items():
        ecken = [abbilden(x, y) for x, y in ((l,o), (r,o), (r,u), (l,u))]
        print(name, 'Ecken ab links oben', [(round(x), round(y)) for x,y in ecken])
        gruen = 0
        for y in range(o, u):
            for x in range(l, r):
                i, j = abbilden(x + .5, y + .5)
                if not (0 <= j < len(bild) and 0 <= i < len(bild[0])//3):
                    raise ValueError('Feld außerhalb des Bildes')
                start = 3 * int(i)
                rot, g, blau = bild[int(j)][start:start+3]
                gruen += g > max(rot, blau)
        anzahl = (r-l)*(u-o)
        print(f'G > R und G > B: {gruen}/{anzahl} = {gruen/anzahl:.2%}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--vorher-gleiche-kamera', type=Path, help='Nur nach Abgleich der Wandkanten')
    args = parser.parse_args()
    print('Kontrolle in Sicht (px): Projektion und abgelesene Lage')
    for name, punkt, ziel in [('OG links oben', (595, 307), (1390, 558)),
                              ('EG links oben', (454, 541), (1024, 1303)),
                              ('EG links rechts oben', (545, 541), (1290, 1289))]:
        print(name, tuple(round(v) for v in uebertragen(*punkt)), ziel)
    # Die sichtbare Holzunterkante liegt vor dem Putz. Nur Sichtkontrolle,
    # kein Passpunkt. Die linke Ecke ist auf der Vorlage von Laub verdeckt.
    print('Traufbereich: projizierte Linie der Vorlage auf Höhe y=240',
          [tuple(round(v) for v in uebertragen(x, 240)) for x in (425, 590, 685)])
    print('Am Putz unter den Sparren prüfen. Überdeckt das Feld Holz, Vergleich verwerfen.')
    pruefen(Path('.cache/vorlagen16/vorlage.png'), True)
    if args.vorher_gleiche_kamera:
        pruefen(args.vorher_gleiche_kamera)
    pruefen(Path('.cache/ef31-nach/sicht.png'))
