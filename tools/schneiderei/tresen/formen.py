"""Kleidung in der Haltung: Querschnitte aus den Umrissen des Zielbilds. Alle Bildpunkte in Zielbild-Koordinaten."""
from kam import *
from scipy.ndimage import gaussian_filter1d, gaussian_filter
from scipy.interpolate import PchipInterpolator as PCH
def zb(P): return bild(P)+[0,VERSATZ]
def hz(uv,z): return heben(np.asarray(uv,float)-[0,VERSATZ],z)
def gitter(nh,nph,rund=True):
    a=np.arange(nh*nph).reshape(nh,nph); b=np.roll(a,-1,1)
    if not rund: a,b=a[:,:-1],b[:,:-1]
    q=[a[:-1],b[:-1],a[1:],b[1:]]; return np.concatenate([np.stack([q[0],q[2],q[1]],-1).reshape(-1,3),np.stack([q[1],q[2],q[3]],-1).reshape(-1,3)])
LI=np.array([(303,360),(308,346),(315,326),(321,298),(329,276),(338,262),(350,256),(375,262),(420,274),(500,282),(600,280),(657,277),(680,285),(700,295),(722,305),(745,313),(765,317),(800,322),(850,326),(1000,330)],float)
RE=np.array([(303,498),(308,520),(313,548),(318,574),(325,600),(333,618),(345,633),(360,643),(385,650),(450,655),(500,656),(600,656),(650,658),(670,663),(685,667),(725,671),(775,678),(850,683),(1000,686)],float)
GIER=np.radians(24)   # Brust gegen die Blickachse nach Bild rechts
def rumpf(G,plus=0.,nph=200,nh=150):
    """plus: Abstand nach außen in m."""
    hs=np.linspace(.80,1.372,nh); ach=np.array([G[n] for n in('pelvis','spine_01','spine_02','spine_03','neck_01')]); zc=gaussian_filter1d(np.interp(hs,ach[:,1],ach[:,2]),8)+np.interp(hs,[.8,1.1,1.2,1.3,1.38],[.0,.004,.010,.012,.004])
    ph=np.arange(nph)*2*np.pi/nph; aus=np.zeros((nh,nph,3)); li,re=PCH(*LI.T),PCH(*RE.T)
    for i,h in enumerate(hs):
        y=zb(np.array([-.11,h,zc[i]]))[1]; L,R_=li(np.clip(y,303,1000)),re(np.clip(y,303,1000))
        e=2.35; tief=np.interp(y,[303,330,380,470,650,850],[.46,.43,.55,.66,.66,.68]); cx,sx=np.cos(ph),np.sin(ph); eh=np.where(sx>0,np.interp(h,[1.17,1.30],[e,1.55]),e); th=np.where(sx>0,tief*np.interp(h,[1.22,1.33],[1.,.92]),tief); r=(abs(cx)**eh+abs(sx/th)**eh)**(-1/eh); q=np.stack([r*cx,r*sx],1)  # hinten läuft die Schulter rund zum Nacken aus
        mi=hz([(L+R_)/2,y],zc[i]+CZ); rich=np.array([mi[0]-CX,mi[2]+CZ]); w=np.arctan2(rich[0],rich[1])  # Blickrichtung
        g=w+GIER; M=np.array([[np.cos(g),np.sin(g)],[-np.sin(g),np.cos(g)]]); q=q@M.T; quer=np.array([np.cos(w),-np.sin(w)]); c2=np.array([mi[0],zc[i]]); s=.17
        for _ in range(12):
            P=np.stack([c2[0]+s*q[:,0],np.full(nph,h),c2[1]+s*q[:,1]],1); u=zb(P)[:,0]; f=F/(zc[i]+CZ); s*=(R_-L)/(u.max()-u.min()); c2=c2-quer*((L+R_)/2-(u.max()+u.min())/2)/f
        aus[i]=np.stack([c2[0]+s*q[:,0],np.full(nph,h),c2[1]+s*q[:,1]],1)
    aus=np.stack([gaussian_filter(aus[...,j],(1.5,0)) for j in range(3)],-1); I=gitter(nh,nph); n=normalen(aus.reshape(-1,3),I)
    if ((aus.reshape(-1,3)-aus.reshape(-1,3).mean(0))*n).sum(1).mean()<0: I=I[:,[0,2,1]]; n=-n
    return aus.reshape(-1,3)+plus*n,I,n
def aermel(stationen,tiefen,ratio=.95,je=5,nph=72,fort=None):
    """stationen: (Außenpunkt, Innenpunkt) im Bild, tiefen: Tiefe der Mitte ab Auge in m."""
    O,N=np.array([s[0] for s in stationen],float),np.array([s[1] for s in stationen],float); n=len(O); t=np.arange(n); tt=np.linspace(0,n-1,(n-1)*je+1)
    gl=lambda a:np.stack([PCH(t,a[:,k])(tt) for k in range(a.shape[1])],1); O,N=gl(O),gl(N); z=PCH(t,np.asarray(tiefen,float))(tt); mi=hz((O+N)/2,z); a=(hz(O,z)-hz(N,z))/2
    for k in range(3): mi[:,k]=gaussian_filter1d(mi[:,k],1.2)
    tan=np.gradient(mi,axis=0); hal=np.linalg.norm(a,axis=1); e1=a/hal[:,None]; e2=np.cross(tan,e1); e2/=np.linalg.norm(e2,axis=1)[:,None]
    blick=mi-AUGE; e2*=np.sign((e2*blick).sum(1))[:,None]  # e2 vom Betrachter weg
    ratio=np.interp(tt,np.arange(n),np.broadcast_to(ratio,n))[:,None]; ph=np.arange(nph)*2*np.pi/nph; P=mi[:,None]+e1[:,None]*(hal[:,None]*np.cos(ph))[...,None]+e2[:,None]*(ratio*hal[:,None]*np.sin(ph))[...,None]
    # Ringe im Bild genau zwischen Außen- und Innenkante spannen (Schräglage verbreitert sie sonst)
    for _ in range(2):
        uv,zz_=bild(P,True); uv=uv+[0,VERSATZ]; r=O-N; L_=np.linalg.norm(r,axis=1); r/=L_[:,None]; s_=((uv-N[:,None])*r[:,None]).sum(-1); lo,hi=s_.min(1,keepdims=True),s_.max(1,keepdims=True); neu=(s_-lo)/(hi-lo)*L_[:,None]; P=hz(uv+(neu-s_)[...,None]*r[:,None],zz_)
    mi=P.mean(1)
    I=gitter(len(tt),nph); Q=P.reshape(-1,3); nn=normalen(Q,I)
    if ((Q-np.repeat(mi,nph,0))*nn).sum(1).mean()<0: I=I[:,[0,2,1]]; nn=-nn
    return P,I,nn,mi
SR=[((290,322),(352,420)),((262,336),(356,470)),((240,357),(350,515)),((216,384),(338,552)),((196,425),(322,580)),((181,470),(305,603)),((170,512),(296,622)),((158,553),(292,638)),((147,600),(284,652)),((137,643),(274,667)),((122,680),(266,686)),((110,716),(260,704)),((106,757),(257,719)),((110,803),(270,734)),((138,842),(287,749)),((186,853),(301,760)),((232,862),(334,766)),((280,875),(365,783))]
TR=[1.04,1.02,.995,.97,.945,.925,.91,.895,.885,.875,.862,.845,.825,.797,.768,.742,.718,.694]
SL=[((604,324),(590,420)),((625,333),(600,470)),((644,352),(615,520)),((657,385),(630,560)),((668,420),(640,595)),((680,455),(646,620)),((691,495),(651,640)),((703,535),(654,655)),((718,575),(658,670)),((736,612),(664,684)),((747,645),(670,700)),((756,672),(678,714)),((760,702),(690,733)),((759,733),(695,748))]
TL=[1.335,1.31,1.285,1.262,1.238,1.215,1.19,1.165,1.14,1.1,1.05,.995,.95,.925]
def dreh(G,g):
    a=np.radians(g); M=np.array([[np.cos(a),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]]); m=np.array([0,0,0.]); return lambda q:bild((q-m)@M.T+m,True)
if __name__=='__main__':
    d=lade(); G={k:np.array(v).reshape(4,4).T[:3,3] for k,v in d['knochen'].items()}; P,I,n=rumpf(G); A,AI,_,_=aermel(SR,TR); B,BI,_,_=aermel(SL,TL); k=d['netze']['Kopf']
    teile=[(P,I,licht(P,I,[150,170,190])),(A.reshape(-1,3),AI,licht(A.reshape(-1,3),AI,[200,160,120])),(B.reshape(-1,3),BI,licht(B.reshape(-1,3),BI,[200,160,120])),(k['punkte'],k['index'],licht(k['punkte'],k['index'],[120,150,210]))]
    z=cv2.imread(C+'docs/bilder/zielbild/haltung-wirt.jpg'); zz=np.zeros_like(z); zz[:1024-VERSATZ]=z[VERSATZ:]
    im,zbuf,ke=zeichne(teile); a=np.where((ke>0)[...,None],(zz*.4+im*.6),zz).astype(np.uint8)[:,:900]
    cv2.imwrite('formen.jpg',np.hstack([a]+[zeichne(teile,B=1100,proj=dreh(G,g))[0] for g in(-30,30)]))
