"""Exportiert OSM-Straßenausstattung aus API-0.6-XML. Ausgabe: content/strassenpunkte.json.

python3 tools/strassenpunkte.py oental=<bbox.osm> fahlmoos=<bbox.osm> > content/strassenpunkte.json
"""
from __future__ import annotations

import json
import math
import sys
from collections import defaultdict
from pathlib import Path
from xml.etree import ElementTree as ET


FAHRBAHN = {'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service'}
Punkt = tuple[float, float]


def tags(element: ET.Element) -> dict[str, str]:
    return {tag.attrib['k']: tag.attrib['v'] for tag in element.iterfind('tag')}


def abstand(a: Punkt, b: Punkt) -> float:
    x = (b[1] - a[1]) * math.cos(math.radians((a[0] + b[0]) / 2))
    return math.hypot(x, b[0] - a[0]) * 111_320


def blick(von: Punkt, nach: Punkt) -> float:
    x = (nach[1] - von[1]) * math.cos(math.radians(von[0]))
    return round(math.degrees(math.atan2(x, nach[0] - von[0])) % 360, 1) % 360


def winkel(wert: str | None) -> float | None:
    if wert is None:
        return None
    try:
        return float(wert) % 360
    except ValueError:
        return None


def exportiere(datei: Path, bbox: list[float]) -> list[dict]:
    wurzel = ET.parse(datei).getroot()
    knoten = {int(e.attrib['id']): e for e in wurzel.iterfind('node')}
    orte: dict[int, Punkt] = {i: (float(e.attrib['lat']), float(e.attrib['lon'])) for i, e in knoten.items()}
    sued, west, nord, ost = bbox

    def innen(p: Punkt) -> bool:
        return sued <= p[0] <= nord and west <= p[1] <= ost

    ergebnis: list[dict] = []
    lampen: list[Punkt] = []
    for i, ort in orte.items():
        if not innen(ort):
            continue
        t = tags(knoten[i])
        basis = {'quelle': 'knoten', 'osmId': i, 'ort': ort}
        zeichen = t.get('traffic_sign', '')
        richtung = winkel(t.get('traffic_sign:direction', t.get('direction')))
        if richtung is not None:
            basis['richtung'] = richtung
        if t.get('highway') == 'street_lamp':
            lampen.append(ort)
            ergebnis.append({**basis, 'art': 'laterne'})
        elif zeichen in {'city_limit', 'DE:310'} and t.get('name'):
            ergebnis.append({**basis, 'art': 'ortstafel', 'text': t['name']})
        elif zeichen.startswith('DE:274-') and zeichen[7:].isdigit():
            ergebnis.append({**basis, 'art': 'tempo', 'tempo': int(zeichen[7:])})

    strassen = []
    anschluesse: dict[int, set[str]] = defaultdict(set)
    for e in wurzel.iterfind('way'):
        t = tags(e)
        if t.get('highway') not in FAHRBAHN or t.get('bridge') == 'yes' or t.get('tunnel') == 'yes':
            continue
        punkte = [int(nd.attrib['ref']) for nd in e.iterfind('nd') if int(nd.attrib['ref']) in orte]
        if len(punkte) < 2:
            continue
        strassen.append((int(e.attrib['id']), t, punkte))
        for knoten_id in punkte:
            anschluesse[knoten_id].add(t.get('name', ''))

    namensorte: dict[str, list[Punkt]] = defaultdict(list)
    for i, t, punkte in sorted(strassen):
        name = t.get('name')
        for erster, zweiter in ((punkte[0], punkte[1]), (punkte[-1], punkte[-2])):
            ort = orte[erster]
            if not name or len(anschluesse[erster]) < 2 or not innen(ort):
                continue
            if any(abstand(ort, p) < 85 for p in namensorte[name]):
                continue
            namensorte[name].append(ort)
            ergebnis.append({'quelle': 'weg', 'osmId': i, 'ort': ort, 'art': 'strassenname', 'text': name,
                             'richtung': blick(orte[zweiter], ort)})
        if t.get('lit') != 'yes':
            continue
        station = 18 + i % 17
        for a, b in zip(punkte, punkte[1:]):
            p, q = orte[a], orte[b]
            laenge = abstand(p, q)
            while laenge > 0 and station <= laenge:
                f = station / laenge
                ort = (round(p[0] + (q[0] - p[0]) * f, 7), round(p[1] + (q[1] - p[1]) * f, 7))
                if innen(ort) and all(abstand(ort, l) >= 26 for l in lampen):
                    ergebnis.append({'quelle': 'weg', 'osmId': i, 'ort': ort, 'art': 'laterne'})
                    lampen.append(ort)
                station += 43 + i % 13
            station -= laenge
    return ergebnis


def main() -> None:
    regionen = {}
    haltestellen = "--haltestellen" in sys.argv
    for argument in (a for a in sys.argv[1:] if a != "--haltestellen"):
        region, pfad = argument.split('=', 1)
        bbox = json.loads(Path(f'content/regions/{region}.json').read_text())['bbox']
        if haltestellen:
            regionen[region] = [
                [int(n.attrib['id']), float(n.attrib['lat']), float(n.attrib['lon'])]
                for n in ET.parse(pfad).getroot().iterfind('node')
                if tags(n).get('highway') == 'bus_stop'
                and bbox[0] <= float(n.attrib['lat']) <= bbox[2]
                and bbox[1] <= float(n.attrib['lon']) <= bbox[3]
            ]
        else:
            regionen[region] = exportiere(Path(pfad), bbox)
    if not regionen:
        raise SystemExit(__doc__)
    print(json.dumps(regionen, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
