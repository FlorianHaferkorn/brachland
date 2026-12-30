"""1018 · Gemeinsame Belegung des Traufkeils auf dem Holz von 336."""
from __future__ import annotations

import math
from collections import defaultdict
from copy import copy

import ranklaub303
import trieblage348
from blattdeckung326 import schnitte
from laubgruppen336 import innen
from laubinseln307 import kanten
from netz import minus, plus


def vereinige(teile):
    streifen = []
    for a,b in sorted(teile):
        if streifen and a<=streifen[-1][1]:
            streifen[-1] = streifen[-1][0],max(b,streifen[-1][1])
        elif a<b:
            streifen.append((a,b))
    return streifen


def breite(teile):
    return sum(b-a for a,b in teile)


def werte(teile,soll):
    """Deckung, größte Binnenlücke und Länge des Streifens am belegten Punkt."""
    streifen = vereinige(teile)
    luecke = 0.
    for l,r in soll:
        innenliegend = [(a,b) for a,b in streifen if l<=a and b<=r]
        for (_,b),(a,_) in zip(innenliegend,innenliegend[1:]):
            luecke = max(luecke,a-b)
    return breite(streifen)/breite(soll),luecke,sum((b-a)**2 for a,b in streifen)


def gruppiere(teile,ansaetze):
    """Die äußeren Lappen teilen die Spitze mit dem vorigen Dreieck."""
    gruppen = defaultdict(list)
    wurzel = {}
    for i,(stoff,ring,_) in enumerate(teile):
        if stoff!='efeu':
            continue
        if ring[0] in ansaetze:
            g = ring[0]
            for p in ring:
                wurzel[p] = g
        else:
            g = next((wurzel[p] for p in ring if p in wurzel),None)
        gruppen[g].append(i)
    return gruppen


def verlege(haeuser,profil):
    if [h.stufe for h in haeuser]!=[0,1] or any(h.b['gebaeude']!=1018 for h in haeuser):
        raise ValueError('Nah und Mittel von 1018 zusammen übergeben')
    b = haeuser[0].b
    v = b['efeu']
    rand = kanten(dict(b,efeu=dict(v,laubinseln307=v['blattkarte312'])))
    l = v['aussenlaub']['laengeM']
    bank = b['geschoss']+b['fenster']['bruestung']
    hoch = (v['triebeM'][0][-1][1]-bank)/84
    quer = b['laenge']/230
    soll = {r['y']:r['soll'] for r in profil if 133<r['y']<171}
    if sorted(soll)!=[i+.5 for i in range(133,171)]:
        raise ValueError('Keilprofil fehlt')
    zeilen = [(bank+(218-y)*hoch,y) for y in soll]
    aeste = list(ranklaub303.holz(b,trieblage348.punkte('laubgruppen')))
    ansaetze = {g for p,q,_ in aeste for g,_ in ranklaub303.faecher(p,q,v['aussenlaub']['breiteM'])}

    def kern(g):
        return g and g[2]-l>=bank+(218-171)*hoch and innen(g,l,rand)

    # Nur die Siebtelplätze von 303, auch an den kurzen Gabeln von 336.
    plaetze = {tuple(a+(j+.5)/7*(d-a) for a,d in zip(p,q))
               for p,q,_ in aeste for j in range(7)}
    netze = [next(t.netz for t in h.teile if t.art=='Efeu') for h in haeuser]
    teile = [n.flaechen for n in netze]
    gruppen = [gruppiere(t,ansaetze) for t in teile]
    frei = {p for p in plaetze if kern(p)}-gruppen[0].keys()-gruppen[1].keys()
    gemeinsam = sorted(g for g in gruppen[0].keys() & gruppen[1].keys() if kern(g))

    def schnitt(t,ids,delta=(0.,0.,0.)):
        reihen = defaultdict(list)
        for i in ids:
            ring = [plus(p,delta) for p in t[i][1]]
            for a,d,y in schnitte(ring,zeilen,b['laenge']):
                for u,w in soll[y]:
                    if max(a,u)<min(d,w):
                        reihen[y].append((max(a,u),min(d,w)))
        return {y:vereinige(r) for y,r in reihen.items()}

    def belegung(t,gruppenstufe):
        return {g:schnitt(t,ids) for g,ids in gruppenstufe.items()}

    def rest(stufe,ohne=None):
        reihen = {y:[] for y in soll}
        for g,profil_g in stufe.items():
            if ohne is not None and g==ohne:
                continue
            for y,r in profil_g.items():
                reihen[y].extend(r)
        return {y:vereinige(r) for y,r in reihen.items()}

    def diagnose(name,stufe):
        ganz = rest(stufe)
        for von,bis in ((133,171),(146,151),(166,168)):
            ys = [y for y in soll if von<y<bis]
            brutto = sum(breite(r.get(y,())) for r in stufe.values() for y in ys)
            netto = sum(breite(ganz[y]) for y in ys)
            print(name,von,bis,'Ansatzsumme, Union, Überlagerung in px²',brutto,netto,brutto-netto)

    def doppelt(stufe,g):
        # Anteil dieses Ansatzes, der auch ohne ihn belegt bleibt.
        andere = rest(stufe,g)
        return sum(max(0,min(b,d)-max(a,c))
                   for y,r in stufe[g].items() if 146<y<151 or 166<y<168
                   for a,b in r for c,d in andere[y])

    belegungen = [belegung(t,g) for t,g in zip(teile,gruppen)]
    for i,h in enumerate(haeuser):
        # 348 in einer eigenen Flächenliste nachstellen, Indizes bleiben gleich.
        probe = copy(h)
        teil = copy(next(t for t in h.teile if t.art=='Efeu'))
        probe.teile = [teil]
        teil.netz = copy(netze[i])
        teil.netz.flaechen = teile[i].copy()
        trieblage348.versetze(probe)
        diagnose(('336',i),belegungen[i])
        versetzt = belegung(teil.netz.flaechen,gruppen[i])
        diagnose(('348',i),versetzt)
        for g,r in belegungen[i].items():
            if g and r!=versetzt[g] and any(146<y<151 or 166<y<168 for y in r.keys() | versetzt[g].keys()):
                print('Kritische Zeilen, Ansatz 336 in m',g,'doppelt 336/348 in px²',
                      doppelt(belegungen[i],g),doppelt(versetzt,g))
        # Selbst bei unbegrenzt vielen Blättern erreicht kein Ansatz mehr
        # als seinen vollen Radius. Unbewegliche Gruppen exakt dazu nehmen.
        fest = rest({g:r for g,r in belegungen[i].items() if g not in gemeinsam})
        # Jede bewegliche Gruppe höchstens einmal. Ihre günstigste freie
        # Zusatzfläche unabhängig von allen anderen ist eine obere Schranke.
        def zusatz(r):
            return sum((breite(vereinige(fest[y]+a))-breite(fest[y]))/breite(soll[y])
                       for y,a in r.items())

        orte = sorted(frei.union(gemeinsam))
        budget = sum(breite(fest[y])/breite(soll[y]) for y in soll)
        for g in gemeinsam:
            budget += max(zusatz(schnitt(teile[i],gruppen[i][g],minus(p,g))) for p in orte)
        for z,y in zeilen:
            for x,_,h0 in orte:
                if abs(z-h0)>=l:
                    continue
                dx = math.sqrt(l*l-(z-h0)**2)
                fest[y].append((232+(x-dx)/quer,232+(x+dx)/quer))
        raum = sum(min(1,breite(vereinige(fest[y]))/breite(soll[y])) for y in soll)
        grenze = min(raum,budget)/len(soll)
        print('Obergrenze Keil',i,grenze,'Holz',raum/len(soll),'Budget',budget/len(soll))
        ist = rest(belegungen[i])
        if grenze<=sum(breite(ist[y])/breite(soll[y]) for y in soll)/len(soll):
            raise ValueError('Keine Deckungsreserve gegenüber 336')

    def unterschied(basis,eintrag):
        ergebnis = [0.,0.,0.,0.,0.]
        for y,r in eintrag.items():
            alt = werte(basis[y],soll[y])
            neu = werte(basis[y]+r,soll[y])
            for i in range(3):
                ergebnis[i] += neu[i]-alt[i]
            if 146<y<151:
                ergebnis[3] += neu[0]-alt[0]
            if 166<y<168:
                ergebnis[4] += neu[0]-alt[0]
        return ergebnis

    plan = {}
    for g in gemeinsam:
        basis = [rest(s,g) for s in belegungen]
        vorher = [unterschied(r,s[g]) for r,s in zip(basis,belegungen)]
        beste = None
        for p in sorted(frei):
            neu = [schnitt(t,k[g],minus(p,g)) for t,k in zip(teile,gruppen)]
            gewinne = []
            for r,alt,profil_g in zip(basis,vorher,neu):
                a,d,c,oben,unten = minus(unterschied(r,profil_g),alt)
                if a<=0 or d>0 or c<=0 or min(oben,unten)<0:
                    break
                gewinne.append((oben+unten,c,a,-d))
            if len(gewinne)==2:
                wert = tuple(map(min,zip(*gewinne)))
                if beste is None or wert>beste[0]:
                    beste = wert,p,neu
        if beste:
            _,p,neu = beste
            plan[g] = p
            frei.remove(p)
            frei.add(g)
            for s,r in zip(belegungen,neu):
                s[g] = r
    if not plan:
        raise ValueError('Keine gemeinsame Verbesserung im Blattbudget')
    for i,t in enumerate(teile):
        diagnose(('359',i),belegungen[i])
        for g,p in plan.items():
            for j in gruppen[i][g]:
                stoff,ring,uv = t[j]
                t[j] = stoff,[plus(x,minus(p,g)) for x in ring],uv
    return plan
