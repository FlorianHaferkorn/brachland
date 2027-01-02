"""D1818. Die Hose ohne Blender anlegen und fallen lassen, zum Prüfen eines Schnitts in rund zwei Minuten.

    SCHNEIDER_KOERPER=<ordner> python3 tools/schneiderei/trocken.py <bild.png> [anlegen]

Rechnet mit denselben Dateien wie hose.py (Zuschnitt, Anlegen, Fall, Saum), nur die Suche am Körper läuft über
scipy statt Blender. Braucht numpy, scipy und Pillow. Zeigt vorn, Seite und hinten. Das fertige Modell mit Taschen
und Stichen schreibt weiter nur hose.py in Blender. Werte im Schnitt vor dem Aufruf in schnittmasse.json ändern.
"""
from __future__ import annotations

from pathlib import Path
import sys
import time
import types

import numpy as np
from PIL import Image
from scipy.spatial import cKDTree

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))


class Attrappe(types.ModuleType):
    """Steht für bpy und mathutils, die hier niemand aufruft."""
    def __getattr__(s,n):
        if n.startswith('__'): raise AttributeError(n)
        return Attrappe(n)
    def __call__(s,*a,**k): return Attrappe('x')
for n in ('bpy','mathutils','mathutils.bvhtree','bmesh'): sys.modules[n]=Attrappe(n)
import hose,hemd,anlegen,fall,figur
hemd.np = hose.np = np  # In Blender lädt sie der Hauptlauf
class Baum:
    def __init__(s,p,f):
        s.t=p[f]; n=np.cross(s.t[:,1]-s.t[:,0],s.t[:,2]-s.t[:,0]); l=np.linalg.norm(n,axis=1); g=l>1e-12; s.t=s.t[g]; s.n=n[g]/l[g,None]
        m=s.t.mean(1); s.r=np.linalg.norm(s.t-m[:,None],axis=2).max(); s.k=cKDTree(m)
    def nah(s,q,k=20):
        _,I=s.k.query(q,k=k); P=np.repeat(q[:,None],k,1); T=s.t[I]; a,b,c=T[:,:,0],T[:,:,1],T[:,:,2]
        n=s.n[I]; d=((P-a)*n).sum(2); best=P-d[...,None]*n; 
        def seite(u,v,w): return (np.cross(v-u,best-u)*n).sum(2)>=0
        drin=seite(a,b,c)&seite(b,c,a)&seite(c,a,b)
        def strecke(u,v):
            e=v-u; t=np.clip(((P-u)*e).sum(2)/np.maximum((e*e).sum(2),1e-18),0,1); return u+t[...,None]*e
        K=np.stack([strecke(a,b),strecke(b,c),strecke(c,a)]); D=np.linalg.norm(K-P,axis=3); j=D.argmin(0); r=np.take_along_axis(K,j[None,...,None],0)[0]
        ort=np.where(drin[...,None],best,r); D=np.linalg.norm(ort-P,axis=2); m=D.argmin(1); z=np.arange(len(q)); return ort[z,m],n[z,m],D[z,m]
def koerper():
    p,arm=figur.lies(figur.QUELLE/'koerper.glb','stand')[:2]; import json,struct
    roh=(figur.QUELLE/'koerper.glb').read_bytes(); n=struct.unpack('<I',roh[12:16])[0]; j=json.loads(roh[20:20+n]); a=j['accessors'][j['meshes'][0]['primitives'][0]['indices']]; b=j['bufferViews'][a['bufferView']]
    f=np.frombuffer(roh,{5123:'<u2',5125:'<u4'}[a['componentType']],a['count'],28+n+b.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,3).astype(int)
    if hose.MASS.get('arme_frei'): f=f[~(arm[f]>.5).all(1)]
    return p,f
def male(p,f,yaw,h=700,z0=0.05,z1=1.08):
    c,s=np.cos(yaw),np.sin(yaw); q=np.stack((p[:,0]*c+p[:,1]*s,-p[:,0]*s+p[:,1]*c,p[:,2]),1); m=h/(z1-z0); w=int(.62*m); im=np.full((h,w),90.); zb=np.full((h,w),1e9)
    t=q[f]; n=np.cross(t[:,1]-t[:,0],t[:,2]-t[:,0]); n/=np.maximum(np.linalg.norm(n,axis=1),1e-12)[:,None]; n*=np.where(n[:,1:2]>0,-1,1); hell=70+180*np.clip(n@np.array([-.45,-.66,.6]),0,1)
    X=w/2+t[...,0]*m; Y=h-(t[...,2]-z0)*m
    for k in range(len(t)):
        x,y=X[k],Y[k]; D=(x[1]-x[0])*(y[2]-y[0])-(x[2]-x[0])*(y[1]-y[0])
        if abs(D)<1e-9: continue
        a,b=int(max(0,np.ceil(x.min()))),int(min(w-1,x.max())); u,o=int(max(0,np.ceil(y.min()))),int(min(h-1,y.max()))
        for yy in range(u,o+1):
            for xx in range(a,b+1):
                U=((xx-x[0])*(y[2]-y[0])-(x[2]-x[0])*(yy-y[0]))/D; V=((x[1]-x[0])*(yy-y[0])-(xx-x[0])*(y[1]-y[0]))/D
                if U<0 or V<0 or U+V>1: continue
                d=t[k,0,1]*(1-U-V)+t[k,1,1]*U+t[k,2,1]*V
                if d<zb[yy,xx]: zb[yy,xx]=d; im[yy,xx]=hell[k]
    return im

P,F=koerper(); ps,fs=[P],[F]; o=len(P)
for s in (-1,1):
    a,b=hose.stiefel(s) if hose.MASS.get('stiefel') else hose.schuh(s); a=np.array(a);b=np.array([t for t in b]); ps.append(a);fs.append(b+o);o+=len(a)
P=np.concatenate(ps);F=np.concatenate(fs); baum=Baum(P,F)
def abst(b,q):
    ort,n,d=(b or baum).nah(np.asarray(q)); return np.where(((ort-q)*n).sum(1)>0,-d,d),n
lage=hose.grundlage(P,F) if hose.MASS.get('grundhuelle') else lambda q:abst(None,q)
s=hose.zuschnitt(); v,f=np.array(s.verbund()),np.array(s.flaechen); p=hemd.vereinige(np.array(s.lage),v); start=p.copy()
rad=np.full(len(p),hose.DICKE/2); rad[v[list(s.doppelt)]]=hose.DICKE
ab=rad+hose.HEMD*np.clip((p[:,2]-hose.MASS['hemdgrenze'])/.060,0,1)
def sag(n,p):
    l,_=abst(None,p); a,b=np.concatenate((f[:,[0,1]],f[:,[1,2]],f[:,[2,0]])).T; fl=np.array(s.flach); so=np.linalg.norm(fl[a]-fl[b],axis=1); z=np.linalg.norm(p[v[a]]-p[v[b]],axis=1)/so-1
    print(n,'innen',int((l<0).sum()),'tiefst mm',round(1000*l.min(),1),'Dehnung P95 %.1f %% max %.0f %%'%(100*np.percentile(z,95),100*z.max()),{k:(int((l[v[s.wege['Saum'+k]]]<0).sum()),round(1000*l[v[s.wege['Saum'+k]]].min(),1)) for k in '+-'},flush=True)
t=time.time(); sag('Aufstellung',p)
q,z=anlegen.anlegen(p,v,f,np.array(s.flach),lage,ab+.0012,time.monotonic()+200,zwang=hose.beinseite(s,v)); sag('Angelegt %.0f s'%(time.time()-t),q)
stand=q
if 'anlegen' not in sys.argv[2:]:
    fe=hose.system(s,v,f); kg,_,_,dt=fe; auf=lambda q: baum.nah(np.asarray(q))[0]; n=1240+round(.45/dt); saum=v[s.wege['Saum+']+s.wege['Saum-']]; ko=ab.copy(); ko[saum]-=fall.RESERVE
    halt=hose.haltepunkte(s,v)
    t=time.time(); fr=time.monotonic()+1500
    for nr,p,te in fall.fall(q,ko,fe,auf,fr,n,halt,hose.beinseite(s,v)):
        if nr%1600==0 or nr==n: sag(f'Schritt {nr}/{n} {time.time()-t:.0f} s',p)
    ko[saum]=ab[saum]-fall.FLAECHENRESERVE; p=fall.flaechenkontakt(p,v[f],ko,auf,fr); ka=[]
    for z in '+-': r=v[s.wege['Saum'+z]]; ka+=list(zip(r,r[1:]))
    p=hose.saumkontakt(p,ka,kg,auf,fr); sag('Saum gelöst',p)

    stand=p
np.savez(Path(sys.argv[1]).with_suffix('.npz'),p=stand,f=v[f],P=P,F=F)
Image.fromarray(np.concatenate([male(stand,v[f],w) for w in (0,np.pi/2,np.pi)],1).astype(np.uint8)).save(sys.argv[1])
