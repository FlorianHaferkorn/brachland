"""1018 · Blattgruppen mit ihrem tragenden Holz in die Bildpolster legen."""
from __future__ import annotations

import json
import math
from pathlib import Path

import ranklaub303
from laubgruppen336 import innen
from laubinseln307 import kanten
from netz import Netz, plus


def punkte(name: str) -> list:
    pfad = Path(__file__).resolve().parents[2]/'content/hausblaetter/zuschnitte'
    return json.loads((pfad/f'{name}-1018.json').read_text(encoding='utf8'))['gruppenPx']


def verschiebung(p, q, u, w, g):
    """Den relativen Ansatz beibehalten, ohne Rundungsversatz in der Tiefe."""
    t = math.dist(p,g)/math.dist(p,q)
    def delta(i):
        return (1-t)*(u[i]-p[i])+t*(w[i]-q[i])
    return delta(0),0.,delta(2)


def lage(b: dict, aeste: list) -> dict:
    """Wie 303 ab Mauerecke und Traufe, OG-Bank und EG-Sturz registrieren."""
    v = b['efeu']
    rand = kanten(dict(b,efeu=dict(v,laubinseln307=v['blattkarte312'])))
    stamm = v['triebeM'][0]
    reichweite = 2*max(map(math.dist,stamm,stamm[1:]))
    bank = b['geschoss']+b['fenster']['bruestung']
    oben = (stamm[-1][1]-bank)/84
    unten = (b['geschoss']-b['fenster']['hoehe'])/77
    breite = v['aussenlaub']['breiteM']
    blatt = v['aussenlaub']['laengeM']
    knoten = {(round(232+x*230/b['laenge']),round(218-(z-bank)/(oben if z>=bank else unten))):q
              for _,q,_ in aeste for x,_,z in [q]}
    neu = {}

    def passt(knotenpunkt):
        # Auch hinter einer verschobenen Gabel gilt die freie Länge
        # bis zur nächsten Haftung. Keine weitere Haftstelle einsetzen.
        frei = {}
        for p,q,heften in aeste:
            u,w = neu.get(p,p),neu.get(q,q)
            frei[q] = (0 if heften else frei.get(p,0))+math.dist(u,w)
            if frei[q]>reichweite or u==w:
                return False
            if knotenpunkt not in (p,q):
                continue
            # Auch an einem angeschnittenen Blatt den ganzen Radius
            # freihalten. Dieselbe Entscheidung vor beiden Vereinfachungen.
            for g,_ in ranklaub303.faecher(p,q,breite):
                ziel = plus(g,verschiebung(p,q,u,w,g))
                if not innen(ziel,blatt,rand):
                    return False
        return True

    for alt,(x,y) in punkte('trieblage'):
        q = knoten[tuple(alt)]
        neu[q] = ((x-232)*b['laenge']/230,q[1],bank+(218-y)*(oben if y<=218 else unten))
        if not passt(q):
            neu.pop(q)
    if not neu:
        raise ValueError('Keine tragfähige Zuordnung zur Vorlage')
    return neu


def versetze(haus) -> dict:
    """Nach 336. Alle Dreiecke eines Ansatzes erfahren dieselbe Translation."""
    if haus.stufe not in (0,1) or haus.b['gebaeude']!=1018:
        raise ValueError('Nur Nah und Mittel an 1018')
    b = haus.b
    v = b['efeu']
    aeste = list(ranklaub303.holz(b,punkte('laubgruppen')))
    neu = lage(b,aeste)
    putz = b['putz']
    haft = putz['welle']+putz['oberputz']+putz['unterputz']
    befestigt = set()
    alt,ziel = (Netz(b,haus.stufe,'heil','') for _ in range(2))
    versatz = {}
    for p,q,heften in aeste:
        u,w = neu.get(p,p),neu.get(q,q)
        for n,start,ende in ((alt,p,q),(ziel,u,w)):
            n.stab('rinde',start,ende,v['trieb']*.17,3)
            if heften and p not in befestigt:
                n.stab('rinde',start,(start[0],haft,start[2]),v['trieb']*.17,3)
        if heften:
            befestigt.add(p)
        if p in neu or q in neu:
            for g,_ in ranklaub303.faecher(p,q,v['aussenlaub']['breiteM']):
                versatz[g] = verschiebung(p,q,u,w,g)

    netz = next(t.netz for t in haus.teile if t.art=='Efeu')
    teile = netz.flaechen
    holz = [i for i,(stoff,_,_) in enumerate(teile) if stoff=='rinde'][-len(alt.flaechen):]
    if [teile[i] for i in holz]!=alt.flaechen:
        raise ValueError('Tragholz weicht von 336 ab')
    for i,form in zip(holz,ziel.flaechen,strict=True):
        teile[i] = form
    # Die äußeren Lappendreiecke beginnen an der Schulter. Sie teilen
    # Punkte mit der inneren Falte, auch wenn der Ansatz selbst fehlt.
    verschoben = {}
    for stoff,ring,_ in teile[holz[0]:]:
        if stoff=='efeu' and ring[0] in versatz:
            for p in ring:
                verschoben[p] = versatz[ring[0]]
    for i in range(holz[0],len(teile)):
        stoff,ring,uv = teile[i]
        if stoff=='efeu':
            delta = next((verschoben[p] for p in ring if p in verschoben),None)
            if delta is not None:
                teile[i] = stoff,[plus(p,delta) for p in ring],uv
    return neu
