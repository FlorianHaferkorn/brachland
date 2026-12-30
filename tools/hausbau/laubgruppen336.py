"""1018 · Kurze Seitentriebe in den Putzstreifen von 326."""
from __future__ import annotations

import json
import math
from collections import defaultdict
from pathlib import Path

import blattkarte312
import ranklaub303
from blattdeckung326 import faecher, schnitte
from laubinseln307 import kanten
from netz import Netz


def bueschel(b, stufe, blatt, rand, *, unterwuchs=False, teile=None):
    pfad = Path(__file__).resolve().parents[2]/'content/hausblaetter/zuschnitte/laubgruppen-1018.json'
    gruppen = json.loads(pfad.read_text(encoding='utf8'))['gruppenPx']
    alt = list(ranklaub303.holz(b,gruppen if unterwuchs else ()))
    innen_ab = len(gruppen) if unterwuchs else None
    if unterwuchs:
        zusatz = json.loads(pfad.with_name('efeudach-1018.json').read_text(encoding='utf8'))
        gruppen.extend(zusatz['gruppenPx'])
    aeste = list(ranklaub303.holz(b,gruppen,innen_ab=innen_ab))[len(alt):]
    v = b['efeu']
    a = v['aussenlaub']
    l,breite = a['laengeM'],a['breiteM']
    putz = b['putz']
    haft = putz['welle']+putz['oberputz']+putz['unterputz']
    befestigt = {p for p,_,heften in alt if heften}
    n = Netz(b,stufe,'heil','')
    for p,q,heften in aeste:
        anfang = len(n.flaechen)
        n.stab('rinde',p,q,v['trieb']*.17,3)
        if heften and p not in befestigt:
            n.stab('rinde',p,(p[0],haft,p[2]),v['trieb']*.17,3)
            befestigt.add(p)
        achse = math.atan2(q[0]-p[0],p[2]-q[2])
        # Äußere und übernächste Gruppe der Siebtelplätze von 303.
        # 375 auch die mittleren Plätze belegen. Die beiden offenen
        # Dreierfächer sitzen in beiden Stufen auf derselben Holzachse.
        plaetze = list(ranklaub303.faecher(p,q,breite))
        for g,winkel in (plaetze if unterwuchs else plaetze[::-2]):
            if not innen(g,l,rand):
                if unterwuchs:
                    continue
                raise ValueError('Büschel zu nahe an Saum oder Putzauge')
            falte = Netz(b,1,'heil','')
            for w in winkel:
                for seite in (0,1):
                    blatt(falte,g,l,achse+w+seite*math.pi,breite)
            if not stufe and not unterwuchs:
                n.flaechen.extend(falte.flaechen)
                continue
            # Zwei Dreierfächer aus den sechs Nahspitzen. Keine Sehne
            # über die beiden weiten Winkel oder zwischen Ansätzen.
            spitzen = {p for _,ring,uv in falte.flaechen for p,(_,t) in zip(ring,uv) if t<.1}
            formen = list(faecher(g,spitzen,rand,b))
            if len(formen)!=4:
                raise ValueError('Unvollständiger Fächer')
            n.flaechen.extend(formen)
        if teile is not None:
            teile.append(n.flaechen[anfang:])
    return n


def innen(g, l, rand):
    x,_,z = g
    for u,h,a,b in rand:
        t = max(0,min(1,((x-u)*a+(z-h)*b)/(a*a+b*b)))
        if math.hypot(x-u-t*a,z-h-t*b)<=l:
            return False
    return sum((h>z)!=(h+d>z) and x<u+c*(z-h)/d for u,h,c,d in rand)%2==1


def auswahl(b, flaechen, ersatz, schritt, anzahl):
    """Exklusive Strecke je Dreieck in den Zeilenmitten von 321."""
    v = b['efeu']
    bank = b['geschoss']+b['fenster']['bruestung']
    oben = (v['triebeM'][0][-1][1]-bank)/84
    unten = (b['geschoss']-b['fenster']['hoehe'])/77
    ys = [y for _,y in v['blattkarte312']['randPx']]
    zeilen = [(bank+(217.5-y)*(oben if y<218 else unten),[]) for y in range(min(ys),max(ys))]
    for i,(stoff,ring,_) in enumerate(flaechen):
        if stoff=='efeu':
            for x,u,reihe in schnitte(ring,zeilen,b['laenge']):
                reihe.extend([(x,i),(u,i)])
    # Jede Teilstrecke führt die noch deckenden Blattgruppen. Nach
    # jeder Entnahme den Verlust der letzten verbliebenen Gruppe erhöhen.
    kosten = defaultdict(float)
    strecken = defaultdict(list)
    gruppe = {j:i for i,neu in ersatz.items() for j in range(i,i+schritt+len(neu))}
    for _,reihe in zeilen:
        aktiv = set()
        links = 0.
        for x,i in sorted(reihe):
            if aktiv and x>links and aktiv<=gruppe.keys():
                traeger = {gruppe[j] for j in aktiv}
                for j in traeger:
                    strecken[j].append((traeger,x-links))
                if len(traeger)==1:
                    kosten[next(iter(traeger))] += x-links
            aktiv.symmetric_difference_update((i,))
            links = x
    frei = set(ersatz)
    for _ in range(anzahl):
        i = min(frei,key=lambda j:(kosten[j],j))
        frei.remove(i)
        for traeger,breite in strecken[i]:
            traeger.remove(i)
            if len(traeger)==1:
                kosten[next(iter(traeger))] += breite
        yield i


def vorbereitung(haus, blatt):
    b = haus.b
    v = b['efeu']
    stufe = haus.stufe
    if stufe not in (0,1) or b['gebaeude']!=1018:
        raise ValueError('Nur Nah und Mittel an 1018')
    rand = kanten(dict(b,efeu=dict(v,laubinseln307=v['blattkarte312'])))
    neu = bueschel(b,stufe,blatt,rand)
    netz = next(t.netz for t in haus.teile if t.art=='Efeu')
    budget = netz.dreiecke
    alt = Netz(b,stufe,'heil','')
    blattkarte312.baue(alt,blatt)
    start = len(netz.flaechen)-len(alt.flaechen)
    teile = netz.flaechen[start:]
    if any(vor!=nach and (not stufe or vor[0]!='efeu' or vor[1][0]!=nach[1][0])
           for vor,nach in zip(alt.flaechen,teile,strict=True)):
        raise ValueError('Abweichender Anschluss zum Satz 326')
    l = v['aussenlaub']['laengeM']
    ersatz = {}
    for i,(stoff,ring,uv) in enumerate(teile):
        if stoff!='efeu' or not innen(ring[0],l,rand):
            continue
        if stufe:
            ersatz[i] = []
        elif uv[0]==(.5,1.) and uv[1][1]>.8:
            # Gelapptes Blatt mit sechs Dreiecken auf die vorhandenen
            # Schultern und Mittelader falten. Alle Nahspitzen bleiben.
            g = ring[0]
            _,links,spitze = teile[i+2][1]
            _,rechts_spitze,rechts = teile[i+5][1]
            if spitze!=rechts_spitze:
                raise ValueError('Fehlende gemeinsame Blattspitze')
            ersatz[i] = [('efeu',[g,links,spitze],[(.5,1.),(.07,.44),(.5,.08)]),
                         ('efeu',[g,spitze,rechts],[(.5,1.),(.5,.08),(.93,.44)])]
    schritt = 1 if stufe else 4
    return netz,budget,start,teile,neu,ersatz,schritt,rand


def belegung(b, plan, zusatz, reserve=0):
    _,_,_,alt,neu,ersatz,schritt,_ = plan
    teile = alt.copy()
    kosten = neu.dreiecke-reserve+sum(len(r)-2 for _,r,_ in zusatz)
    anzahl = kosten//schritt
    if kosten%schritt or len(ersatz)<anzahl:
        raise ValueError('Zu wenig innere Blattflächen')
    gewaehlt = auswahl(b,teile+neu.flaechen+zusatz,ersatz,schritt,anzahl)
    for i in sorted(gewaehlt,reverse=True):
        teile[i:i+schritt+len(ersatz[i])] = ersatz[i]
    return teile+neu.flaechen+zusatz


def einsetzen(plan, flaechen, reserve=0):
    netz,budget,start,*_ = plan
    netz.flaechen[start:] = flaechen
    if netz.dreiecke!=budget+reserve:
        raise ValueError('Veränderte Dreieckszahl')


def verteile(haus, blatt):
    plan = vorbereitung(haus,blatt)
    einsetzen(plan,belegung(haus.b,plan,[]))


def efeudach375(paar, blatt):
    """Gemeinsame kurze Seitentriebe im verfügbaren Blattbudget beider Stufen."""
    if [h.stufe for h in paar]!=[0,1]:
        raise ValueError('Nah und Mittel zusammen übergeben')
    plaene = [vorbereitung(h,blatt) for h in paar]
    # Unterhalb der OG-Bank nur bereits in 336 reduzierte Blätter zulassen.
    b = paar[0].b
    bank = b['geschoss']+b['fenster']['bruestung']
    for _,_,_,t,n,ersatz,schritt,_ in plaene:
        vorher = set(auswahl(b,t+n.flaechen,ersatz,schritt,n.dreiecke//schritt))
        for i in list(ersatz):
            if t[i][1][0][2]<bank and i not in vorher:
                del ersatz[i]
    # Prüfung 372, Mittel 8889 von 8945. Gleiche Reserve für Nah.
    reserve = 8945-8889
    frei = reserve+min(len(ersatz)*schritt-neu.dreiecke
               for _,_,_,_,neu,ersatz,schritt,_ in plaene)
    aeste = []
    bueschel(b,1,blatt,plaene[0][-1],unterwuchs=True,teile=aeste)
    # Freie Streifen in der Hülle beider Stufen. Die jeweils neue
    # Überdeckung sofort abziehen, auch innerhalb desselben Triebs.
    from efeupolster359 import vereinige, breite
    hoch = (b['efeu']['triebeM'][0][-1][1]-bank)/84
    zeilen = [(bank+(217.5-y)*hoch,y) for y in range(133,218)]

    def streifen(teile):
        reihen = defaultdict(list)
        for stoff,ring,_ in teile:
            if stoff=='efeu':
                for l,r,y in schnitte(ring,zeilen,b['laenge']):
                    reihen[y].append((l,r))
        return {y:vereinige(r) for y,r in reihen.items()}

    basis = [streifen(belegung(b,plan,[])) for plan in plaene]

    def flaeche(reihen,ende):
        return sum(breite(r) for y,r in reihen.items() if y<ende)

    vorher = [(flaeche(r,171),flaeche(r,218)) for r in basis]
    def zusammen(reihen):
        # Fläche mal ununterbrochener Breite. Eine geschlossene Lücke
        # verbindet die beiden Nachbarstreifen zu einem einzigen.
        return sum((r-l)**2 for y,zeile in reihen.items() if y<171 for l,r in zeile)

    verbunden = list(map(zusammen,basis))
    bestwert = None
    versuch = []
    kandidaten = [(teil,streifen(teil),sum(len(r)-2 for _,r,_ in teil)) for teil in aeste]
    auswahl375 = []
    while kandidaten:
        def wert(eintrag):
            _,profil,kosten = eintrag
            if kosten>frei:
                return (0,0)
            return tuple(min(sum(breite(vereinige(alt.get(y,[])+r))-breite(alt.get(y,[]))
                                 for y,r in profil.items() if y<ende) for alt in basis)/kosten
                         for ende in (171,218))

        bester = max(kandidaten,key=wert)
        if wert(bester)[1]<=0:
            break
        kandidaten.remove(bester)
        teil,profil,kosten = bester
        frei -= kosten
        versuch.extend(teil)
        # Holz und Haftung mitbezahlen. Ganze Triebe nur übernehmen,
        # wenn nach Rückbau in BEIDEN Stufen netto Blattfläche hinzukommt.
        netze = [belegung(b,plan,versuch,reserve) for plan in plaene]
        reihen = list(map(streifen,netze))
        gewinn = [(flaeche(r,171)-keil,flaeche(r,218)-ecke)
                  for r,(keil,ecke) in zip(reihen,vorher)]
        schluss = min(zusammen(r)-alt for r,alt in zip(reihen,verbunden))
        keil = min(k for k,_ in gewinn)
        ecke = min(e for _,e in gewinn)
        rang = (schluss>0,keil,schluss,ecke)
        if min(keil,ecke)>0 and (bestwert is None or rang>bestwert):
            bestwert = rang
            auswahl375 = versuch.copy()
        for alt in basis:
            for y,r in profil.items():
                alt[y] = vereinige(alt.get(y,[])+r)
    if not auswahl375:
        raise ValueError('Kein gemeinsamer Unterwuchs möglich')
    for plan in plaene:
        einsetzen(plan,belegung(b,plan,auswahl375,reserve),reserve)
    return auswahl375
