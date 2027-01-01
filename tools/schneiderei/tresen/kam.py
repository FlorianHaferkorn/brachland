"""Kamera des Zielbilds, Einlesen des Stands und ein kleiner z-Puffer-Zeichner. Grundlage aller Schritte in diesem Ordner."""
import json, os, numpy as np, cv2, math
C=os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../..'))+'/'; W=os.environ.get('TRESEN_ARBEIT',C+'.cache/tresen')+'/'
CX,CY,CZ=-.38805,1.225133,1.139274; NICK=math.atan2(1.150447-CY,CZ); F=1024*CZ/math.cos(NICK)/1.020963; VERSATZ=14; Y0=.94
c,s=math.cos(NICK),math.sin(NICK); R=np.array([[1,0,0],[0,c,-s],[0,s,c]])
AUGE=np.array([CX,CY,-CZ])
def sicht(P):  # Kameraraum: x rechts, y oben, z Tiefe
    P=np.asarray(P,float); v=np.stack([-(P[...,0]-CX),P[...,1]-CY,P[...,2]+CZ],-1); return v@R.T
def bild(P,mit=False):
    v=sicht(P); uv=np.stack([768+F*v[...,0]/v[...,2],512-F*v[...,1]/v[...,2]],-1); return (uv,v[...,2]) if mit else uv
def heben(uv,z):  # Bildpunkt + Tiefe -> Figurachsen
    uv=np.asarray(uv,float); z=np.asarray(z,float); v=np.stack([(uv[...,0]-768)/F*z,-(uv[...,1]-512)/F*z,z],-1)@R; return np.stack([-v[...,0]+CX,v[...,1]+CY,v[...,2]-CZ],-1)
def lade():
    d=json.load(open(W+'stand.json')); b=open(W+'stand.bin','rb').read(); f=lambda o,t=3:np.frombuffer(b,'<f4' if o[2]=='f' else '<i4',o[1],o[0])
    for n in d['netze'].values():
        for k in ('punkte','index'): n[k]=f(n[k]).reshape(-1,3).astype(float if k=='punkte' else int)
        for k in ('uv','farbe','gelenk','gewicht'):
            if n.get(k): n[k]=f(n[k]).reshape(n['n'],-1)
    return d
def koerper():
    p=C+'.cache/bilder/D1844/r6/'; d=json.load(open(p+'schnitt.json')); f=np.fromfile(p+'wechsel.bin','<f4').reshape(d['schritte']+1,-1,3); return f[-1,d['wirt']:].astype(float),np.array(d['koerper']).reshape(-1,3)
def normalen(P,I):
    n=np.zeros_like(P); k=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]])
    for j in range(3): np.add.at(n,I[:,j],k)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
def zeichne(teile,B=1536,H=1024,proj=None,grund=None):
    """teile: (P,I,Farbe je Punkt 0..255). z-Puffer, glatte Schattierung."""
    im=np.full((H,B,3),40.,float) if grund is None else grund.astype(float).copy(); zb=np.full((H,B),1e9); kenn=np.zeros((H,B),int)
    for nr,(P,I,F_) in enumerate(teile,1):
        uv,z=(proj or (lambda q:bild(q,True)))(P); F_=np.broadcast_to(np.asarray(F_,float),(len(P),3))
        T=uv[I]; lo=np.floor(T.min(1)).astype(int); hi=np.ceil(T.max(1)).astype(int); ok=(hi[:,0]>=0)&(lo[:,0]<B)&(hi[:,1]>=0)&(lo[:,1]<H)&(z[I].min(1)>.02)
        for t in np.flatnonzero(ok):
            a,b,c_=T[t]; d=(b[0]-a[0])*(c_[1]-a[1])-(c_[0]-a[0])*(b[1]-a[1])
            if abs(d)<1e-9: continue
            x0,y0=np.maximum(lo[t],0); x1,y1=min(hi[t][0],B-1),min(hi[t][1],H-1); X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1))
            w1=((X-a[0])*(c_[1]-a[1])-(c_[0]-a[0])*(Y-a[1]))/d; w2=((b[0]-a[0])*(Y-a[1])-(X-a[0])*(b[1]-a[1]))/d; w0=1-w1-w2; m=(w0>=-1e-6)&(w1>=-1e-6)&(w2>=-1e-6)
            if not m.any(): continue
            i=I[t]; zz=w0*z[i[0]]+w1*z[i[1]]+w2*z[i[2]]; S=zb[y0:y1+1,x0:x1+1]; m&=zz<S
            S[m]=zz[m]; im[y0:y1+1,x0:x1+1][m]=(w0[...,None]*F_[i[0]]+w1[...,None]*F_[i[1]]+w2[...,None]*F_[i[2]])[m]; kenn[y0:y1+1,x0:x1+1][m]=nr
    return im.clip(0,255).astype(np.uint8),zb,kenn
def licht(P,I,farbe):
    n=normalen(P,I); l=np.array([.75,.42,-.57]); l/=np.linalg.norm(l); return np.asarray(farbe)*(.3+.7*np.maximum(0,n@l))[:,None]
