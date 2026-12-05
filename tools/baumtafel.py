"""Kontaktbogen der gebackenen Baumformen. Aufruf: python tools/baumtafel.py <ausgabe.jpg>"""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


def schrift(groesse, fett=False):
    for datei in (('DejaVuSans-Bold.ttf', 'Arial Bold.ttf') if fett else ('DejaVuSans.ttf', 'Arial.ttf')):
        try:
            return ImageFont.truetype(datei, groesse)
        except OSError:
            pass
    return ImageFont.load_default(size=groesse)


def zeichne_baum(bild, baum, name, x, y, breite, massstab, texturen):
    rahmen = baum['impostor']
    grund = y + 320
    atlas = Image.open(texturen / (baum['datei'] + '-farbe.webp')).convert('RGBA')
    kachelbreite, kachelhoehe = rahmen['zelle']
    # Ein echter Blick aus dem Fernatlas, gleiche Richtung für jede Kronenform.
    baumfoto = atlas.crop((0, 0, kachelbreite, kachelhoehe)).resize(
        (round(rahmen['breite'] * massstab), round(rahmen['hoehe'] * massstab)), Image.Resampling.LANCZOS)
    oben = grund - round((rahmen['hoehe'] + rahmen['unten']) * massstab)
    links = x + (breite - baumfoto.width) // 2
    bild.paste(baumfoto, (links, oben), baumfoto)
    stift = ImageDraw.Draw(bild)
    # Je Altersgruppe gemeinsamer Maßstab. Separater Meterstab für die vergrößerten Jungformen.
    meter = 2 if massstab >= 25 else 5
    richtwert = round(meter * massstab)
    stift.line((x+14, grund-richtwert, x+14, grund), fill='#617069', width=2)
    for hoehe in (grund-richtwert, grund):
        stift.line((x+11, hoehe, x+19, hoehe), fill='#617069', width=2)
    stift.text((x+21, grund-richtwert-5), f'{meter} m', font=schrift(14), fill='#486158')
    stift.line((x+8, grund+2, x+breite-8, grund+2), fill='#a4aea7', width=1)
    stift.text((x+12, grund+10), name, font=schrift(24, True), fill='#1d3229')
    masse = f"Höhe {baum['hoehe']:.1f} m  ·  Ø Stamm {100 * baum['bhd']:.1f} cm".replace('.', ',')
    stift.text((x+12, grund+42), masse, font=schrift(18), fill='#345347')


def baue_tafel(ziel):
    wurzel = Path(__file__).resolve().parents[1]
    protokoll = json.loads((wurzel / 'public/props/baeume.json').read_text())
    baeume = {(b['art'], b['variante']): b for b in protokoll['baeume'] if b['stufe'] == 'fern'}
    reihen = [
        ('Rotbuchen im Altbestand', 9.5, [('buche', i, 'Rotbuche ' + str(i+1) + (' · Zwiesel' if i == 0 else '')) for i in range(4)]),
        ('Fichten im Altbestand', 9.5, [('fichte', i, 'Fichte ' + str(i+1)) for i in range(4)]),
        ('Jungwuchs', 30., [('jungbuche', 0, 'Junge Rotbuche'), ('jungfichte', 0, 'Junge Fichte'),
                             ('jungweisstanne', 0, 'Junge Weißtanne'), ('jungmoorbirke', 0, 'Junge Moorbirke')]),
        ('Standortformen', 9.5, [('weisstanne', 0, 'Alte Weißtanne'), ('moorbirke', 0, 'Moorbirke')]),
    ]
    erfasst = {(art, v) for _, _, zeile in reihen for art, v, _ in zeile}
    if set(baeume) != erfasst:
        raise ValueError(f'Kontaktbogen und Register stimmen bei diesen Formen nicht überein: {set(baeume) ^ erfasst}')
    innen, rand, kopf, reihe = 1344, 28, 91, 439
    bild = Image.new('RGB', (innen + 2*rand, kopf + reihe*len(reihen) + 10), '#e6e9df')
    stift = ImageDraw.Draw(bild)
    stift.text((rand+8, 10), 'BRACHLAND · Baumformen', fill='#1c3229', font=schrift(36, True))
    stift.text((rand+8, 57), 'Gebautes Modell in Metern. Stammdurchmesser auf 1,30 m Höhe. Jungwuchs vergrößert.', font=schrift(20), fill='#345347')
    for nummer, (titel, massstab, zeile) in enumerate(reihen):
        y = kopf + nummer*reihe
        stift.rounded_rectangle((rand, y, rand+innen, y+33), radius=3, fill='#364b40')
        stift.text((rand+10, y+4), titel, font=schrift(19, True), fill='#f4f6ed')
        breite = innen // len(zeile)
        for spalte, (art, variante, name) in enumerate(zeile):
            zeichne_baum(bild, baeume[art, variante], name, rand+spalte*breite, y+35, breite,
                         massstab, wurzel/'public/material')
    ziel.parent.mkdir(parents=True, exist_ok=True)
    bild.save(ziel, quality=94)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('ausgabe', type=Path)
    baue_tafel(parser.parse_args().ausgabe)
