"""D1721. Originale Flächen und Instanzen von siedlung14 vor dem Cycles-Aufruf."""
from __future__ import annotations

import base64
import dataclasses
import importlib.util
import json
import math
import subprocess
import sys
import zlib
from pathlib import Path

HIER = Path(__file__).resolve().parent
REPO = HIER.parents[1]
ORT = json.loads(Path(sys.argv[1]).read_text())
AKTE = ORT['hausbau']
QUELLE = (REPO/AKTE['quelle']).resolve()
STAND = AKTE['stand']
KAMERA = ORT['kameras'][0]
KANTE = KAMERA['format'][1]
BESTAND = AKTE['bestand']
sys.dont_write_bytecode = True
if subprocess.check_output(['git','rev-parse','HEAD'],cwd=QUELLE,text=True).strip()!=STAND:
    raise ValueError('Siedlung 14 am falschen Stand')
subprocess.run(['git','diff','--quiet',STAND,'--','tools/hausbau','content/hausblaetter'],cwd=QUELLE,check=True)
sys.path.insert(0,str(QUELLE/'tools/hausbau'))
import siedlung as s
import bruch
# Derselbe Sharp-Zuschnitt wie bruch.hoehenkarte, als eigener Bauschritt.
hoehen = Path(sys.argv[2]).read_bytes()
if len(hoehen)!=185**2:
    raise ValueError('Falsche Höhe der Putzkarte')
bruch.hoehenkarte = lambda: hoehen
from netz import Netz, einheit, kreuz, minus

# Nur die Hüllen aus der Spielkopie. Der Bau selbst bekommt kein Spiel-Flag.
spec = importlib.util.spec_from_file_location('einbau',HIER/'spiel.py')
einbau = importlib.util.module_from_spec(spec)
spec.loader.exec_module(einbau)


def spielort(p):
    x,y,z = p
    return x,z,-y


def produkt(p,q):
    return sum(a*b for a,b in zip(p,q))


class Vergleich:
    """Getrennte Umrisse direkt aus den Quelldreiecken, noch ohne Achsenwechsel."""
    def __init__(self):
        self.ort = KAMERA['ort']
        self.vor = einheit(minus(KAMERA['blick'],self.ort))
        self.rechts = einheit(kreuz(self.vor,(0,0,1)))
        self.oben = kreuz(self.rechts,self.vor)
        self.masken = {k:bytearray(KANTE**2) for k in ('Haus','Öffnungen','Putzbruch','Efeu','Blätter')}

    def bild(self,p):
        d = minus(p,self.ort)
        mass = KAMERA['format'][0]*KAMERA['brennweite']/KAMERA['sensor']/produkt(d,self.vor)
        return KANTE/2+mass*produkt(d,self.rechts),KANTE/2-mass*produkt(d,self.oben)

    def ring(self,name,punkte):
        bild = self.masken[name]
        ort = [self.bild(p) for p in punkte]
        for j in range(2,len(ort)):
            r = [ort[0],ort[j-1],ort[j]]
            unten,oben = min(y for x,y in r),max(y for x,y in r)
            for zeile in range(max(0,math.ceil(unten-.5)),min(KANTE,math.ceil(oben-.5))):
                h = zeile+.5
                xs = [x+(a-x)*(h-y)/(b-y) for (x,y),(a,b) in zip(r,r[1:]+r[:1]) if min(y,b)<=h<max(y,b)]
                if not xs:
                    continue
                links,rechts = max(0,math.ceil(min(xs)-.5)),min(KANTE,math.ceil(max(xs)-.5))
                if links<rechts:
                    start = KANTE*zeile+links
                    bild[start:start+rechts-links] = bytes([1])*(rechts-links)

    def schreibe(self,ziel):
        daten = {k:base64.b64encode(zlib.compress(v,9)).decode() for k,v in self.masken.items()}
        ziel.write_text(json.dumps(daten,indent=2,ensure_ascii=False)+'\n',encoding='utf8')


def rohbau():
    b = s.lese()
    original = s.efeublatt
    def merke(n,p,l,w):
        if not hasattr(n,'instanzen'):
            n.instanzen = []
        n.instanzen.append((p,l,w))
        original(n,p,l,w)
    s.efeublatt = merke
    try:
        haus = s.baue(b,0)
    finally:
        s.efeublatt = original
    s.pruefe(haus)
    muster = Netz(b,0,'heil','Efeu')
    original(muster,(0,0,0),1,0)
    return haus,muster


def ausgabe(ziel):
    haus,muster = rohbau()
    b = haus.b
    if AKTE.get('steildach'):
        # Nach dem Zielbild ersetztes Dach, dasselbe Netz wie in der Blender-Szene.
        spec = importlib.util.spec_from_file_location('reihendach',HIER/'reihendach.py')
        reihendach = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(reihendach)
        blatt = reihendach.lese(b)
        i = next(i for i,t in enumerate(haus.teile) if t.art=='Satteldach')
        haus.teile[i:i+1] = [dataclasses.replace(haus.teile[i],art=art,netz=n) for art,n in reihendach.bauteile(reihendach.dach(blatt))]
        b['first'] = b['traufe']+b['breite']/2*math.tan(math.radians(blatt['dachform']['neigungGrad']))
    vergleich = Vergleich()
    teile,orte,tritt,netze = [],[],[],{}
    laub = 0
    for nr,t in enumerate(haus.teile):
        n = t.netz
        teile.append(dict(art=t.art,netz=netze.setdefault(n,nr),ort=t.lage.ort,
                          schleifen=sum(len(r) for _,r,_ in n.flaechen),
                          material=sorted({m for m,_,_ in n.flaechen}),dreiecke=n.dreiecke))
        for p,l,w in getattr(n,'instanzen',[]):
            orte.append((*spielort(t.lage.punkt(p)),l,w))
        for m,r,_ in n.flaechen:
            ring = [t.lage.punkt(p) for p in r]
            vergleich.ring('Efeu' if hasattr(n,'instanzen') else 'Haus',ring)
            if t.art=='Putzbruch' and m in ('bruchkante','unterputz','ziegelkern'):
                vergleich.ring('Putzbruch',ring)
            if m=='efeu':
                vergleich.ring('Blätter',ring)
                laub += 1
                continue
            if (t.art=='Haustuer' and m=='nagelfluh') or (t.art=='Geschossdecken' and
                    all(abs(z-b['holz']['schalung'])<1e-6 for x,y,z in ring)):
                for j in range(2,len(ring)):
                    tritt.extend(k for p in (ring[0],ring[j-1],ring[j]) for k in spielort(p))
    for lage,w,h,_ in haus.oeffnungen[:BESTAND['oeffnungen']]:
        vergleich.ring('Öffnungen',[lage.punkt((x,0,z)) for x,z in [(-w/2,0),(w/2,0),(w/2,h),(-w/2,h)]])
    if sum(t['dreiecke'] for t in teile)!=BESTAND['dreiecke'] or len(teile)!=BESTAND['teile']:
        raise ValueError('Andere Fassung als Siedlung 14')
    if laub!=6*len(orte):
        raise ValueError('Blattfaltung stimmt nicht')
    form = [(*spielort(p),u,1-v) for _,r,uv in muster.flaechen for p,(u,v) in zip(r,uv)]
    satz = json.loads(s.haus.BLATT.read_text())
    # Spielanschluss erst nach dem Bau. Diese Felder ändern in wand.py die Topologie.
    b.update(stein=satz['stein'],vorplatz=satz['vorplatz'],laube=dict(satz['laube'],tiefe=0),
             neigung=math.degrees(math.atan2(b['first']-b['traufe'],b['breite']/2)))
    b['putz']['schaeden'] = []
    b['spiel'] = dict(satz['spiel'],name=AKTE['name'],ort=AKTE['ort'],gebaeude=AKTE['haus'],runde=2)
    b['spiel']['hang']['gefaelle'] = 0
    extras = dict(stand=STAND,blatt=b,hindernisse=einbau.hindernisse(haus),tritt=tritt)
    daten = dict(form=form,orte=orte,extras=extras)
    ziel.mkdir(parents=True,exist_ok=False)
    vergleich.schreibe(ziel/'vorlage-masken.json')
    (ziel/'bestand.json').write_text(json.dumps(teile,ensure_ascii=False,indent=2)+'\n')
    (ziel/'efeu.json').write_text(json.dumps(daten,allow_nan=False,separators=(',',':')))


if __name__=='__main__':
    ausgabe(Path(sys.argv[3]))
