"""D1852: nimmt Verlauf und Breite von Asphaltrissen aus zwei Aufnahmen ab.
Aufruf: python3 tools/strassenrisse.py <asphalt_02_diff_2k.jpg> <Worn_cracked_asphalt_pavement.jpg> content/strassenrisse.json
Ergebnis in Metern: `lang` sind einzelne Risse [Länge, Ausschlag, halbe Breite], `netz` ein zusammenhängendes Feld [x, y, halbe Breite].
"""
import json, sys, numpy as np, cv2
from scipy import ndimage as nd
cv2.setNumThreads(2)
MPP=.0015
def duenn(b):
    """Zhang-Suen auf der Liste der gesetzten Punkte."""
    b=np.pad(b.astype(np.uint8),1)
    while True:
        weg=0
        for s in (0,1):
            y,x=np.nonzero(b); p=[b[y+a,x+c] for a,c in [(-1,0),(-1,1),(0,1),(1,1),(1,0),(1,-1),(0,-1),(-1,-1)]]
            n=sum(q.astype(int) for q in p); w=sum(((p[i]==0)&(p[(i+1)%8]==1)).astype(int) for i in range(8)); N,O,S,W=p[0],p[2],p[4],p[6]
            c=(N*O*S==0)&(O*S*W==0) if s==0 else (N*O*W==0)&(N*S*W==0)
            m=(n>=2)&(n<=6)&(w==1)&c; b[y[m],x[m]]=0; weg+=m.sum()
        if not weg: return b[1:-1,1:-1].astype(bool)
def linienfilter(g,breite,lang,n=16):
    """Dunkle Linie gegen beide Nachbarstreifen, je Richtung; das Maximum zählt."""
    r=int(lang*1.5); y,x=np.mgrid[-r:r+1,-r:r+1].astype(np.float32); best=None
    for k in range(n):
        a=np.pi*k/n; u=x*np.cos(a)+y*np.sin(a); v=-x*np.sin(a)+y*np.cos(a)
        kern=np.exp(-.5*(u/(lang/2))**2)*((v/breite)**2-1)*np.exp(-.5*(v/breite)**2); kern-=kern.mean(); kern/=np.sqrt((kern**2).sum())
        f=cv2.filter2D(g,-1,kern,borderType=cv2.BORDER_REFLECT); best=f if best is None else np.maximum(best,f)
    return best
def zuege(sk,hb,sporn):
    for runde in range(4):
        pkt=set(map(tuple,np.argwhere(sk)))
        # Schräge Nachbarn zählen nur, wenn kein gerader dazwischenliegt; sonst wäre jede Ecke eine Gabel.
        def nb(p):
            y,x=p; return [(y+a,x+c) for a,c in [(-1,0),(0,1),(1,0),(0,-1)] if (y+a,x+c) in pkt]+[(y+a,x+c) for a,c in [(-1,1),(1,1),(1,-1),(-1,-1)] if (y+a,x+c) in pkt and (y+a,x) not in pkt and (y,x+c) not in pkt]
        grad={p:len(nb(p)) for p in pkt}; knoten=[p for p in pkt if grad[p]!=2]; ks=set(knoten); weg=set(); roh=[]
        for k in knoten:
            for q in nb(k):
                if (k,q) in weg: continue
                z=[k,q]; weg|={(k,q),(q,k)}
                while z[-1] not in ks:
                    f=[r for r in nb(z[-1]) if r!=z[-2] and (z[-1],r) not in weg]
                    if not f: break
                    weg|={(z[-1],f[0]),(f[0],z[-1])}; z.append(f[0])
                roh.append(z)
        # Kurze Sporne an Gabeln sind Splittkörner am Riss, keine Äste.
        kurz=[z for z in roh if len(z)<sporn and (grad[z[0]]==1)!=(grad[z[-1]]==1)]
        if not kurz or runde==3: break
        for z in kurz:
            for p in z:
                if grad[p]<=2: sk[p]=False
        sk=duenn(sk)
    aus=[]
    for z in roh:
        if len(z)<4: continue
        a=np.array(z,float); h=np.array([hb[p] for p in z]); a=nd.gaussian_filter1d(a,2,axis=0,mode='nearest'); h=nd.gaussian_filter1d(h,5,mode='nearest')
        i=np.unique(np.r_[np.arange(0,len(z),8),len(z)-1]); aus.append(np.c_[a[i][:,1]*MPP,a[i][:,0]*MPP,h[i]])
    return aus
def nimm(bild,breit_m,fein,lang,hoch,tief,mind,sporn):
    g=cv2.cvtColor(cv2.imread(bild),cv2.COLOR_BGR2GRAY); b=round(breit_m/MPP); g=cv2.resize(g,(b,round(b*g.shape[0]/g.shape[1])),interpolation=cv2.INTER_AREA).astype(np.float32)
    fern=cv2.GaussianBlur(g,(0,0),40); streu=np.sqrt(cv2.GaussianBlur((g-fern)**2,(0,0),60)); streu=np.maximum(np.minimum(streu,np.median(streu)*1.15),1); d=(g-fern)/streu
    f=np.maximum.reduce([linienfilter(d,w,lang) for w in fein]); f/=1.4826*np.median(np.abs(f-np.median(f))); f-=np.median(f)
    l,_=nd.label(f>tief,np.ones((3,3))); gut=np.unique(l[f>hoch]); m=np.isin(l,gut[gut>0])
    l,n=nd.label(m,np.ones((3,3))); o=nd.find_objects(l); m=np.isin(l,[i+1 for i,q in enumerate(o) if np.hypot(q[0].stop-q[0].start,q[1].stop-q[1].start)*MPP>mind])
    loch,_=nd.label(~m); gr=np.bincount(loch.ravel()); m|=(gr<160)[loch]
    dunkel=cv2.GaussianBlur(-d,(0,0),1.2)>.75; hb=nd.maximum_filter(nd.distance_transform_edt(dunkel),5)*MPP
    return g,zuege(duenn(m),np.clip(hb,.0008,.024),sporn)
def graph(z,fang):
    kn=[]; 
    def k(p):
        for i,q in enumerate(kn):
            if np.hypot(p[0]-q[0],p[1]-q[1])<fang: return i
        kn.append(p); return len(kn)-1
    return [(k(q[0]),k(q[-1]),i,sum(np.hypot(*np.diff(np.array(q)[:,:2],axis=0).T))) for i,q in enumerate(z)],kn
def gruppen(e):
    g={}
    def f(x):
        while g.setdefault(x,x)!=x: x=g[x]
        return x
    for u,v,_,_ in e: g[f(u)]=f(v)
    aus={}
    for k in e: aus.setdefault(f(k[0]),[]).append(k)
    return list(aus.values())
def weiteste(e,start):
    adj={}
    for u,v,i,l in e: adj.setdefault(u,[]).append((v,i,l,1)); adj.setdefault(v,[]).append((u,i,l,-1))
    d={start:(0,[])}; off=[start]
    while off:
        u=min(off,key=lambda x:d[x][0]); off.remove(u)
        for v,i,l,r in adj[u]:
            if v not in d or d[v][0]>d[u][0]+l+1e-9: d[v]=(d[u][0]+l,d[u][1]+[(i,r)]); off.append(v) if v not in off else None
    b=max(d,key=lambda x:d[x][0]); return b,d[b]
a={}
for name,bild,breit_m,fein,laenge,hoch,tief,mind,sporn in [('lang',sys.argv[1],3,(2,4,9),26,5,2.2,.22,48),('netz',sys.argv[2],2.2,(1.3,2),15,4,1.9,.13,24)]:
    a[name]=[q.round(4).tolist() for q in nimm(bild,breit_m,fein,laenge,hoch,tief,mind,sporn)[1]]
lang=[]; e,_=graph(a['lang'],.02)
for g in gruppen(e):
    s,_w=weiteste(g,g[0][0]); _,(l,w)=weiteste(g,s); p=[]
    for i,r in w: q=a['lang'][i][::r]; p+=q[1:] if p else q
    # Waagerechte Haken an den Enden stammen vom Ausdünnen.
    p=np.array(p); p=p if p[0,1]<p[-1,1] else p[::-1]; o=[0]
    for i in range(1,len(p)):
        if p[i,1]>p[o[-1],1]+.004: o.append(i)
    p=p[o]; p=p[1:-1] if len(p)>6 else p
    if l>.25: lang.append(np.c_[p[:,1]-p[0,1],p[:,0]-p[0,0],p[:,2]].round(3).tolist())
lang.sort(key=lambda p:-p[-1][0]); e,_=graph(a['netz'],.02)
netz=max(gruppen(e),key=lambda g:sum(k[3] for k in g)); alle=[g for g in gruppen(e) if sum(k[3] for k in g)>.25]
pk=np.array([p[:2] for k in netz for p in a['netz'][k[2]]]); m=pk.mean(0); stuecke=[]
for g in alle:
    for k in g:
        q=np.array(a['netz'][k[2]]); 
        if np.hypot(*(q[:,:2].mean(0)-m))<.85: stuecke.append(np.c_[q[:,0]-m[0],q[:,1]-m[1],q[:,2]].round(3).tolist())
json.dump({'lang':lang,'netz':stuecke},open(sys.argv[3],'w',encoding='utf8'),separators=(',',':'))
print('lange Züge',[round(p[-1][0],2) for p in lang],'Netzzüge',len(stuecke))
