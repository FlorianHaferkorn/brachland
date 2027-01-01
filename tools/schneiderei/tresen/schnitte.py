"""Lagen prüfen: schneidende Dreieckspaare und sichtbare Durchstiche (innere Lage bis 12 mm vor der äußeren) aus den Spielwinkeln.
schnitte.py [bild.jpg]"""
from kam import *; import pickle, sys; import formen as f
from scipy.spatial import cKDTree
def strecke(a,b,D):
    """Trifft die Strecke a–b das Dreieck D? Möller–Trumbore, zeilenweise."""
    d=b-a; e1=D[:,1]-D[:,0]; e2=D[:,2]-D[:,0]; h=np.cross(d,e2); n=(e1*h).sum(1); g=np.abs(n)>1e-14; n=np.where(g,n,1); s=a-D[:,0]; u=(s*h).sum(1)/n; q=np.cross(s,e1); v=(d*q).sum(1)/n; t=(e2*q).sum(1)/n
    return g&(u>0)&(v>0)&(u+v<1)&(t>0)&(t<1)
def paare(A,B):
    a,b=A[0][A[1]],B[0][B[1]]; ca,cb=a.mean(1),b.mean(1); ra,rb=[np.linalg.norm(x-c[:,None],axis=2).max(1) for x,c in((a,ca),(b,cb))]
    T=cKDTree(cb); L=T.query_ball_point(ca,ra+rb.max()); i=np.repeat(np.arange(len(a)),[len(x) for x in L]); j=np.fromiter((y for x in L for y in x),int,len(i)); g=np.linalg.norm(ca[i]-cb[j],axis=1)<ra[i]+rb[j]; i,j=i[g],j[g]
    t=np.zeros(len(i),bool)
    for k in range(3): t|=strecke(a[i,k],a[i,(k+1)%3],b[j])|strecke(b[j,k],b[j,(k+1)%3],a[i])
    return i[t],j[t]
if __name__=='__main__':
    K=pickle.load(open('kleid-falten.pkl','rb')); k=lade()['netze']['Kopf']; Q=np.load('kopf_fertig.npy'); H=pickle.load(open('hals.pkl','rb')); K={n:v for n,v in K.items() if 'knopf' not in n}; K['haut']=(Q,k['index']); K['hals']=(H['P'],H['I']); na=list(K); su=0; nur=set()
    hand=np.isin(k['gelenk'].astype(int),[i for i,n in enumerate(k['namen']) if n.startswith(('hand','thumb','index','middle','ring','pinky'))]); K['haut']=(Q,k['index'][((k['gewicht']*hand).sum(1)>.5)[k['index']].all(1)])
    for x in range(len(na)):
        for y in range(x+1,len(na)):
            if {na[x],na[y]}=={'haut','hals'}: continue
            i,j=paare(K[na[x]],K[na[y]])
            if len(i): print(na[x],'×',na[y],len(i),'Mitte',K[na[x]][0][K[na[x]][1][i]].mean((0,1)).round(2)); su+=len(i)
    print('schneidende Paare',su)
    # Außen nach innen: Was weiter hinten steht, darf nicht knapp vor einer früheren Lage liegen.
    AUSSEN={'weste':('hemd','hemd-b','aermel-r','aermel-l','hals','steg-r','steg-l'),'hemd':('hals','haut'),'aermel-r':('haut','hals'),'aermel-l':('haut','hals'),'kragen-r':('hals','hemd','weste','steg-r'),'kragen-l':('hals','hemd','weste','steg-l')}
    mi=np.array([[-.11,1.18,-.02]]); bl=[]
    for g in(0,-30,30):
        def proj(q):
            uv,t=f.dreh(None,g)(q); m,_=f.dreh(None,g)(mi); return (uv-m[0])*1.1+[450,420],t
        E={n:zeichne([(K[n][0],K[n][1],[200,200,200])],900,800,proj)[1] for n in na}; vorn=np.min([E[n] for n in na],0); im=zeichne([(K[n][0],K[n][1],[[150,130,110],[190,150,110],[120,120,160]][i%3]) for i,n in enumerate(na)],900,800,proj)[0]; ges=0
        for a,innen in AUSSEN.items():
            for b in innen:
                m=(E[b]<=vorn+1e-9)&(E[a]<1e8)&(E[a]-E[b]<.012)&(E[a]-E[b]>.0002); c=cv2.connectedComponentsWithStats(m.astype(np.uint8)); gr=[x for x in range(1,c[0]) if c[2][x,4]>=6]
                if gr: z_=max(gr,key=lambda x:c[2][x,4]); print(g,'Grad',b,'vor',a,sum(c[2][x,4] for x in gr),'Bildpunkte, größter Fleck',c[2][z_,4],'bei',c[3][z_].round()); ges+=sum(c[2][x,4] for x in gr); im[m]=(60,60,255)
        print(g,'Grad Durchstich',ges,'von',int((vorn<1e8).sum())); bl.append(im)
    if len(sys.argv)>1: cv2.imwrite(sys.argv[1],np.hstack(bl))
