"""Reihenende 1018 mit Scanbruch und instanziertem Efeu direkt für das Spiel packen."""
import argparse
import json
import math
from pathlib import Path

import siedlung
import spiel
from wandefeu import FORM, karten


def zuschnitt(bewuchs16: bool = False, *, kernlaub: bool = False, trauflaub: bool = False, ecklaub34: bool = False,
              ranklaub303: bool = False, laubinseln307: bool = False, blattkarte312: bool = False) -> dict:
    b = siedlung.lese()
    if sum((bewuchs16,kernlaub,trauflaub,ecklaub34,ranklaub303,laubinseln307,blattkarte312))>1:
        raise ValueError('Nur eine Bewuchsvariante wählen')
    if bewuchs16 or kernlaub or trauflaub or ecklaub34 or ranklaub303 or laubinseln307 or blattkarte312:
        if b['gebaeude'] != 1018:
            raise ValueError('Bewuchsprobe nur für das Reihenende 1018')
        name = 'trauflaub' if trauflaub or ecklaub34 or ranklaub303 or laubinseln307 or blattkarte312 else 'kernlaub' if kernlaub else 'bewuchs'
        pfad = siedlung.BLATT.with_name(f'{name}-1018.json')
        b['efeu'].update(json.loads(pfad.read_text(encoding='utf8')))
    if ecklaub34 or ranklaub303 or laubinseln307 or blattkarte312:
        import ecklaub34 as versuch
        versuch.freistellen(b['efeu'])
        if ranklaub303:
            b['efeu']['ranklaub303'] = b['efeu'].pop('ecklaub34')
        if laubinseln307 or blattkarte312:
            pfad = siedlung.BLATT.with_name('laubinseln-1018.json')
            b['efeu'].pop('ecklaub34')
            b['efeu']['blattkarte312' if blattkarte312 else 'laubinseln307'] = json.loads(pfad.read_text(encoding='utf8'))
    return b


def reihenbau() -> dict:
    """Ein Spielzuschnitt. Die alten Zuschnitte oben bleiben für die Gegenproben."""
    b = zuschnitt(trauflaub=True)
    b['reihenbau'] = True
    b['reihenlicht'] = json.loads(siedlung.BLATT.with_name('reihenlicht-1018.json').read_text(encoding='utf8'))
    b['fenster']['ruecksprung'] = b['reihenlicht']['ruecksprungM']
    quelle = json.loads(siedlung.haus.BLATT.read_text(encoding='utf8'))
    b.update(stein=quelle['stein'], vorplatz=quelle['vorplatz'], offeneTuer=True,
             laube=dict(quelle['laube'],tiefe=0), neigung=math.degrees(math.atan2(b['first']-b['traufe'], b['breite']/2)))
    b['putz']['schaeden'] = []
    b['rinne']['x'] = b['dachbruch']['fallrohrM']
    b['spiel'] = dict(quelle['spiel'], name=f"reihe-{b['gebaeude']}", ort='reihenende', gebaeude=b['gebaeude'],runde=2)
    b['spiel']['hang']['gefaelle'] = 0
    return b


def ausgabe():
    b = reihenbau()
    daten = {}
    vorher = 0
    grundlaub = 2*len(karten(b))
    for i,stufe in enumerate(spiel.STUFEN):
        haus = siedlung.baue(b,i)
        siedlung.pruefe(haus)
        datei,info = spiel.glb(haus,bytearray())
        laub = len(FORM)*sum(len(getattr(t.netz,'blaetter',())) for t in haus.teile)
        # Nur die Hauskörper überblenden. Die Instanzen bleiben gemeinsam.
        if info['dreiecke'] > (170000,60000,15000)[i] or info['dreiecke'] + vorher > spiel.grenze(b,i):
            raise ValueError(f'{stufe} über Budget')
        vorher = info['dreiecke'] - grundlaub - (laub if i==0 else 0)
        daten[f"reihe-1018-r8-{stufe}.glb"] = datei
        print(stufe,info,flush=True)
    gesamt = sum(map(len,daten.values()))
    if gesamt > spiel.HAUSBUDGET:
        raise ValueError(f'Haus über Bytebudget: {gesamt}')
    daten['reihe-1018.json'] = json.dumps(b,ensure_ascii=False).encode()
    return daten


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ziel',type=Path,help='Neues Verzeichnis für eine separate Bauprobe')
    ziel = parser.parse_args().ziel
    if ziel is not None and ziel.exists():
        parser.error('Für die Bauprobe einen neuen Zielordner wählen')
    satz = ausgabe()
    if ziel is None:
        ziel = Path(__file__).resolve().parents[2]/'public/hausbau'
    else:
        ziel.mkdir(parents=True,exist_ok=False)
    for name,daten in satz.items():
        (ziel/name).write_bytes(daten)
