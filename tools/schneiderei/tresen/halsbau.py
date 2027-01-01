"""Hals und Brust als eine Fläche, angesetzt am offenen Rand des Gesichtsnetzes. Hautbild läuft an der Naht gespiegelt weiter,
damit Ton, Poren und Material des Gesichts ohne Kante in den Hals übergehen. Maße: Halsumfang rund 40 cm."""
import formen as f; from kam import *
from scipy.ndimage import gaussian_filter1d, gaussian_filter
BILD=2048
def gesichtskarte(k): return (k['uv'][k['index']][...,0]*BILD<1060).all(1)
def rumpfhaut(k,ru): u=k['uv']*BILD; return ru&(u[:,0]>1060)&(u[:,0]<1545)&(u[:,1]<300)
def ring(Q,k):
    """Randpunkte in Umlaufrichtung: Ecke des Gesichtsnetzes je Ringpunkt."""
    I=k['index']; ge=gesichtskarte(k); _,gl=np.unique((Q*1e5).round().astype(int),axis=0,return_inverse=True); gl=gl.ravel(); T=I[ge]; e=gl[T][:,[[0,1],[1,2],[2,0]]].reshape(-1,2); s=np.sort(e,1); _,ix,za=np.unique(s,axis=0,return_index=True,return_counts=True); nb={}
    for a,b in e[ix[za==1]]: nb.setdefault(a,[]).append(b); nb.setdefault(b,[]).append(a)
    ecke={gl[v]:v for v in np.unique(T)}; frei=set(nb); best=[]
    while frei:
        K=[min(frei)]; frei.discard(K[0])
        while True:
            n=[x for x in nb[K[-1]] if x in frei]
            if not n: break
            K.append(n[0]); frei.discard(n[0])
        v=np.array([ecke[x] for x in K]); u=k['uv'][v]*BILD
        if np.ptp(Q[v,2])>.09 and len(v)>40: best=v
    return best
def baue(Q,Ru,k,G):
    K=ring(Q,k); R=Q[K]; uv=k['uv'][K]*BILD; mi=R.mean(0); ph=np.unwrap(np.arctan2(R[:,0]-mi[0],-(R[:,2]-mi[2])))
    if ph[-1]<ph[0]: K,R,uv,ph=K[::-1],R[::-1],uv[::-1],ph[::-1]
    # Nahtstelle des Hautbilds (v springt) an den Anfang
    sp=np.abs(np.diff(np.r_[uv[:,1],uv[0,1]])); j=(int(sp.argmax())+1)%len(K); K=np.roll(K,-j); R=np.roll(R,-j,0); uv=np.roll(uv,-j,0); ph=np.unwrap(np.arctan2(R[:,0]-mi[0],-(R[:,2]-mi[2])))
    # Ring schliessen; das Ende bekommt die v-Lage jenseits der Naht
    dv=np.sign(uv[-1,1]-uv[0,1]); K=np.r_[K,K[0]]; R=np.r_[R,R[:1]]; uv=np.r_[uv,[[uv[0,0],uv[0,1]+dv*BILD]]]; ph=np.r_[ph,ph[0]+np.sign(ph[-1]-ph[0])*2*np.pi]
    # Zwischenspalten halbieren, damit Sehnen und Kehlkopf Platz haben
    nu=2*len(K)-1; t=np.arange(nu)/2; fein=lambda a:np.stack([np.interp(t,np.arange(len(K)),a[:,i]) for i in range(a.shape[1])],1); R2,U2=fein(R),fein(uv); ph=np.interp(t,np.arange(len(K)),ph)
    ph=np.r_[ph[0],gaussian_filter1d(ph,1.5)[1:-1],ph[-1]]
    vb=G['spine_03']; gb=G['upperarm_l']-G['upperarm_r']; gb[1]=0; gb/=np.linalg.norm(gb); brust=np.cross(gb,[0,1,0]); brust*=-np.sign(brust[2]); ph_b=np.arctan2(brust[0],-brust[2])*.8   # Brustmitte, vom Brustbein im Bild gegengeprüft
    # Brustmitte an der Ausschnittspitze des Zielbilds ausrichten (Linienlage)
    sp_=Ru.punkt(Ru.param(np.array([[521.,500.]])),0.)[0]; gr=Ru.punkt(Ru.param(np.array([[468.,425.]])),0.)[0]
    hoehe=np.linspace(0,1,40); ho=lambda h:np.interp(h,[gr[1]-.09,gr[1],mi[1]],[0,1,2.])
    nk=G['neck_01']; hR=Ru.R[:,:,1].mean(1); cT=Ru.R.mean(1)
    def mitte(h):
        a=ho(h); ct=np.array([np.interp(h,hR,cT[:,0]),np.interp(h,hR,cT[:,2])]); n=np.array([nk[0],nk[2]-.012]); o=np.array([mi[0],mi[2]])
        return ct*.55+n*.45 if a<=0 else (ct*.55+n*.45)*(1-a)+n*a if a<=1 else n*(2-a)+o*(a-1)
    ab=mi[1]; tief=np.where(np.abs((ph-np.median(ph)+np.pi)%(2*np.pi)-np.pi)<9,0,0)
    vorn=lambda p,c_:np.cos(p-c_)
    phF=np.arctan2(gr[0]-mitte(gr[1])[0],-(gr[2]-mitte(gr[1])[1])); phS=np.arctan2(sp_[0]-mitte(sp_[1])[0],-(sp_[2]-mitte(sp_[1])[1])); kopfv=np.arctan2(*( (lambda v:(v[0],-v[2]))(Q[np.argmin(np.abs(bild(Q)+[0,VERSATZ]-[462,270]).sum(1))]-mi)))
    print('Halsmitte Grad: Kopf',round(np.degrees(kopfv)),'Drosselgrube',round(np.degrees(phF)),'Ausschnitt',round(np.degrees(phS)),'Grube',gr.round(3),'Spitze',sp_.round(3))
    wd=lambda a:(a+np.pi)%(2*np.pi)-np.pi
    nr=30; P=np.zeros((nr,nu,3)); s=np.r_[np.linspace(0,1,nr)]
    dF=wd(ph-phF); unten=np.where(np.cos(dF)>0,(sp_[1]-.035)+(1-np.cos(dF))*.07,0); unten=(sp_[1]-.035)+np.clip(1-np.cos(dF),0,1)*(gr[1]-.035-(sp_[1]-.035))+.0
    halsr=lambda p,h:1/np.sqrt((np.sin(wd(p-phF))/(.0585+.010*np.clip((gr[1]+.02-h)/.05,0,1)))**2+(np.cos(wd(p-phF))/(.0615+.006*np.clip((gr[1]+.02-h)/.05,0,1)))**2)
    def rumpfr(p,h,m):
        i=np.clip(np.interp(h,hR,np.arange(len(hR))),0,len(hR)-1.001); a=int(i); S=Ru.R[a]*(1-i+a)+Ru.R[a+1]*(i-a); w=np.arctan2(S[:,0]-m[0],-(S[:,2]-m[1])); r=np.hypot(S[:,0]-m[0],S[:,2]-m[1]); o=w.argsort(); return np.interp(wd(p),w[o],r[o],period=2*np.pi)
    ein=lambda h:np.interp(h,[gr[1]-.06,gr[1]-.02,gr[1]+.01,gr[1]+.04,gr[1]+.07],[.003,.006,.022,.05,.09])
    H=np.zeros((nr,nu)); RO=np.zeros((nr,nu))
    for c_ in range(nu):
        for z_ in range(nr):
            h=R2[c_,1]+(unten[c_]-R2[c_,1])*s[z_]**1.05; H[z_,c_]=h; m=mitte(h); a,b=halsr(ph[c_],h),rumpfr(ph[c_],h,m)-ein(h); kk=.022; q=np.clip(.5+.5*(b-a)/kk,0,1); RO[z_,c_]=a*(1-q)+b*q+kk*q*(1-q)
    # Form: Halswender, Kehlkopf, Drosselgrube, Schlüsselbeine, Querfalten, Hautstränge
    gl=lambda x,b:np.exp(-(x/b)**2); hg=gr[1]; hk=mi[1]-.012; q_=np.clip((H-hg)/(hk-hg),-.5,1.3); pm=phF+(kopfv-phF)*np.clip(q_,0,1); dp=wd(ph[None]-pm)
    D=sum(.0052*gl(dp-v_*(.16+1.15*np.clip(q_,0,1)**1.15),.17+.06*np.clip(q_,0,1))*np.clip((q_+.12)/.2,0,1)*np.clip((1.12-q_)/.3,0,1) for v_ in(-1,1))
    D-=sum(.0022*gl(dp-v_*(.16+1.15*np.clip(q_,0,1)**1.15-.30),.14)*np.clip(q_/.2,0,1)*np.clip((1-q_)/.3,0,1) for v_ in(-1,1))
    D+=.0065*gl(dp,.20)*gl(q_-.50,.17)+.0022*gl(dp,.30)*gl(q_-.30,.10)
    D-=.0075*gl(dp,.20)*gl((H-hg)/.011,1)
    D+=sum(.0042*gl(dp-v_*.62,.40)*gl((H-(hg-.008+.026*np.abs(dp)-.010*dp*dp))/.0105,1) for v_ in(-1,1))*(abs(dp)>.08)
    for q0,a_,st in((.80,.0019,.10),(.60,.0023,-.06),(.24,.0017,.08)): D-=a_*gl((q_-q0-st*dp-.02*np.sin(3*dp))*(hk-hg)/.0030,1)*gl(dp,1.1)
    D+=sum(.0014*gl(dp-v_*(.33+.1*q_),.07)*gl(q_-.45,.35) for v_ in(-1,1))
    RO+=D*np.clip(s/.14,0,1)[:,None]**1.0
    for c_ in range(nu):
        m0=mitte(R2[c_,1]); r0=np.hypot(R2[c_,0]-m0[0],R2[c_,2]-m0[1]); p0=np.arctan2(R2[c_,0]-m0[0],-(R2[c_,2]-m0[1]))
        for z_ in range(nr):
            weg=max(0,R2[c_,1]-H[z_,c_]); a=np.clip(1-weg/.045,0,1); a=a*a*(3-2*a); m=mitte(H[z_,c_]); r=RO[z_,c_]+(r0-RO[0,c_])*a; p=ph[c_]+wd(p0-ph[c_])*a; P[z_,c_]=[m[0]+r*np.sin(p),H[z_,c_],m[1]-r*np.cos(p)]
    for j_ in(0,2): x=np.concatenate([P[:,-7:-1,j_],P[...,j_],P[:,1:7,j_]],1); P[2:,:,j_]=gaussian_filter(x,(.6,.7))[2:,6:-6]
    P[0]=R2; P[:,-1]=P[:,0]
    lauf=np.cumsum(np.r_[np.zeros((1,nu)),np.linalg.norm(np.diff(P,axis=0),axis=2)],0)*1000*2.6   # Bildpunkte entlang des Halses
    hub=np.minimum(95.,np.maximum(40,U2[:,0]-800))[None]; dr=lauf%(2*hub); x=U2[None,:,0]-np.where(dr<hub,dr,2*hub-dr); U=np.stack([x,np.repeat(U2[None,:,1],nr,0)],-1)/BILD
    Pf=P.reshape(-1,3); i=np.arange(nu-1); F_=np.concatenate([np.concatenate([np.stack([nu*z_+i,nu*z_+nu+i,nu*z_+i+1],1),np.stack([nu*z_+i+1,nu*z_+nu+i,nu*z_+nu+i+1],1)]) for z_ in range(nr-1)])
    aus=Pf-np.array([[mitte(h)[0],h,mitte(h)[1]] for h in Pf[:,1]]); kn=np.cross(Pf[F_[:,1]]-Pf[F_[:,0]],Pf[F_[:,2]]-Pf[F_[:,0]]); F_=F_ if (kn*aus[F_[:,0]]).sum()>0 else F_[:,::-1]
    # Unter dem Hemd reicht ein schmaler Streifen: verdeckte Dreiecke weglassen
    weit=(np.abs(wd(np.tile(ph,nr)-phS))>1.15)&(Pf[:,1]<gr[1]+.012); F_=F_[~weit[F_].all(1)]; br=np.unique(F_); neu=np.full(len(Pf),-1); fest=np.union1d(br,np.arange(nu)); neu[fest]=np.arange(len(fest)); F_=neu[F_]; G_=P; Pf=Pf[fest]; U=U.reshape(-1,2)[fest]
    print('Hals',Pf.shape[0],'Ecken',len(F_),'Dreiecke, Umfang Mitte mm',round(1000*np.linalg.norm(np.diff(P[nr//3],axis=0),axis=1).sum())); return {'P':Pf,'I':F_,'U':U.reshape(-1,2),'K':K,'nu':nu,'nr':nr,'mitte':np.array([nk[0],nk[1]+.02,nk[2]-.01]),'gitter':G_,'ph':ph,'phF':phF,'ho':ho,'mi':mitte}
if __name__=='__main__':
    import pickle, kleid as kl
    d=lade(); k=d['netze']['Kopf']; J=json.load(open('pose.json')); G={n:np.array(v) for n,v in J['o'].items()}; Q=np.load('kopf_form.npy'); Ru=kl.Rumpf(G); E=baue(Q,Ru,k,G); I=k['index'][gesichtskarte(k)]
    te=[(Q,I,licht(Q,I,np.full((len(Q),3),[120,150,210.]))),(E['P'],E['I'],licht(E['P'],E['I'],np.full((len(E['P']),3),[120,150,210.])))]
    cv2.imwrite('g.jpg',np.hstack([cv2.resize(zeichne(te,B=1100,proj=f.dreh(G,a_))[0][60:620,330:830],None,fx=1.1,fy=1.1) for a_ in(-90,-30,0,30)]))
