"""Tresenkleid: Hemd, Weste, Kragen, Manschetten und Knöpfe als eigene Lagen in der Haltung. Umrisse aus dem Zielbild (Bildpunkte)."""
from scipy.sparse import coo_matrix
import formen as f; from kam import *
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator, PchipInterpolator as PCH
from scipy.spatial import Delaunay, cKDTree
from scipy.ndimage import gaussian_filter, distance_transform_edt, map_coordinates
from matplotlib.path import Path
NPH,NH=240,180
NT=15.
AL_A=np.array([(575,308),(592,322),(620,337),(645,357),(657,389),(670,424),(682,479),(692,514),(707,569),(725,604),(742,639),(755,674),(760,709),(759,732),(757,760)],float)
AL_I=np.array([(560,300),(585,322),(598,339),(611,374),(623,419),(636,484),(643,524),(647,569),(649,614),(654,659),(665,684),(671,709),(695,742),(700,765)],float)
def spanne(P,nph):
    """Steht der Arm zum Betrachter, bestimmt die Hülle aller Ringe den Umriss, nicht der einzelne Ring."""
    q=P.reshape(-1,3); uv,z=bild(q,True); uv=uv+[0,VERSATZ]; ys=np.arange(300,770,6.); lo,hi=np.full(len(ys),np.nan),np.full(len(ys),np.nan)
    m=P.shape[0]; a=uv.reshape(m,nph,2); k=np.concatenate([np.stack([a,np.roll(a,-1,1)],2).reshape(-1,2,2),np.stack([a[:-1],a[1:]],2).reshape(-1,2,2)])
    for i,y in enumerate(ys):
        d0=k[:,0,1]-y; d1=k[:,1,1]-y; c_=d0*d1<=0; x=(k[c_,0,0]+(k[c_,1,0]-k[c_,0,0])*(d0[c_]/np.where(d0[c_]-d1[c_]==0,1,d0[c_]-d1[c_])))
        if len(x): lo[i],hi[i]=x.min(),x.max()
    g=~np.isnan(lo); sm=lambda v:gaussian_filter(np.interp(ys,ys[g],v[g]),1.5,mode='nearest'); lo,hi=sm(lo),sm(hi); zl,zh=np.interp(ys,AL_I[:,1],AL_I[:,0]),np.interp(ys,AL_A[:,1],AL_A[:,0])
    L,H,ZL,ZH=[np.interp(uv[:,1],ys,v) for v in(lo,hi,zl,zh)]; t=(uv[:,0]-L)/(H-L); uv[:,0]=ZL+t*(ZH-ZL); return f.hz(uv,z).reshape(P.shape)
def kurve(p,d):
    p=np.array(p,float); l=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; n=max(2,int(np.ceil(l[-1]/d))+1); t=np.linspace(0,l[-1],n); return np.stack([PCH(l,p[:,i])(t) for i in range(p.shape[1])],1)
def gerade(p,d):
    p=np.array(p,float); a=[]
    for u,v in zip(p[:-1],p[1:]): n=max(1,int(np.ceil(np.linalg.norm(v-u)/d))); a+=[u+(v-u)*i/n for i in range(n)]
    return np.array(a+[p[-1]])
class Rumpf:
    def __init__(s,G):
        P,I,n=f.rumpf(G,0.,NPH,NH); s.P,s.I,s.n=P,I,n; s.R=P.reshape(NH,NPH,3); s.N=n.reshape(NH,NPH,3); u,z=bild(P,True); u=u+[0,VERSATZ]; s.u=u.reshape(NH,NPH,2)
        b=P-AUGE; vorn=(n*b).sum(1)<-.02*np.linalg.norm(b,axis=1); m=s.R[90]; v=(s.N[90]*(AUGE-m)).sum(1); k0=int(v.argmax()); s.sg=1 if s.u[90,(k0+5)%NPH,0]>s.u[90,k0,0] else -1; s.k0=k0
        k=(np.arange(NPH)-k0)*s.sg; k=(k+NPH//2)%NPH-NPH//2; s.k=k; pa=np.stack(np.broadcast_arrays(k[None]*1.,np.arange(NH)[:,None]*1.),-1).reshape(-1,2)
        s.zu=LinearNDInterpolator(u[vorn],pa[vorn]); s.nah=NearestNDInterpolator(u[vorn],pa[vorn])
        _,zb,ke=zeichne([(P,I,[9,9,9])]); zb=np.where(ke>0,zb,np.nan); o=np.isnan(zb); i=distance_transform_edt(o,return_distances=False,return_indices=True); s.tiefe=gaussian_filter(zb[tuple(i)],2.)
    def param(s,p):
        p=np.asarray(p,float); a=s.zu(p); o=np.isnan(a[:,0]); a[o]=s.nah(p[o]); return a*[2*np.pi/NPH,1.]   # Winkel ab Blickmitte, Zeile
    def punkt(s,a,ab):
        k=(a[:,0]/(2*np.pi/NPH)*s.sg+s.k0)%NPH; z=np.clip(a[:,1],0,NH-1); hol=lambda X:np.stack([map_coordinates(np.concatenate([X[...,j],X[:,:2,j]],1),[z,k],order=1) for j in range(3)],1); n=hol(s.N); n/=np.linalg.norm(n,axis=1,keepdims=True); return hol(s.R)+np.asarray(ab)[...,None]*n if np.ndim(ab) else hol(s.R)+ab*n
    def z(s,p): p=np.asarray(p,float); return map_coordinates(s.tiefe,[p[:,1]-VERSATZ,p[:,0]],order=1,mode='nearest')
def netz(rand,loecher,d,mass,innen=None):
    """Dreiecke in einem ebenen Gebiet: Randpunkte dicht, innen versetztes Gitter. mass: Maßstab der beiden Achsen in m."""
    R=[np.asarray(r)[:-1] for r in [rand]+loecher]; A=np.array(mass); rp=np.concatenate(R)*A; lo,hi=rp.min(0),rp.max(0); g=[]
    y=lo[1]; i=0
    while y<hi[1]: x=np.arange(lo[0]+(i%2)*d/2,hi[0],d); g.append(np.stack([x,np.full(len(x),y)],1)); y+=d*.866; i+=1
    g=np.concatenate(g); pf=Path(np.asarray(rand)*A); lf=[Path(np.asarray(l)*A) for l in loecher]; drin=lambda q:pf.contains_points(q)&~np.any([l.contains_points(q) for l in lf],0) if lf else pf.contains_points(q)
    g=g[drin(g)]; ab,_=cKDTree(rp).query(g); g=g[ab>.55*d]; p=np.concatenate([rp,g]); rng=np.random.default_rng(1); t=Delaunay(p+rng.normal(0,1e-7,p.shape)).simplices; c=p[t].mean(1); t=t[drin(c)]
    ar=np.cross(p[t[:,1]]-p[t[:,0]],p[t[:,2]]-p[t[:,0]]); t=t[abs(ar)>1e-10]; ar=ar[abs(ar)>1e-10]; t[ar<0]=t[ar<0][:,::-1]
    ringe=[]; s=0
    for r in R: ringe.append(np.arange(s,s+len(r))); s+=len(r)
    return p/A,t,ringe
def randkante(P,I,ringe,nach,UV,ein=.0035,aussen=False):
    """Umgeschlagene Kante: je Rand ein Streifen nach innen (nach = Verschiebung je Punkt)."""
    Pl,Il,Ul=[P],[I],[UV]; n=len(P)
    # Der Umschlag zeigt den Stoff der Vorderseite gespiegelt, sonst zieht sich eine einzige Bildzeile über die Kante
    ri_=np.zeros_like(UV); za=np.zeros(len(UV)); mi_=UV[I].mean(1)
    for c_ in range(3): np.add.at(ri_,I[:,c_],mi_); np.add.at(za,I[:,c_],1)
    ri_=ri_/np.maximum(za,1)[:,None]-UV; ri_/=np.maximum(np.linalg.norm(ri_,axis=1,keepdims=True),1e-9)
    for r in ringe:
        b=P[r]+nach[r]; m=len(r); rr=ri_[r]; la=np.linalg.norm(nach[r],axis=1,keepdims=True)
        if aussen: rr=-gaussian_filter(rr,(4,0),mode='wrap'); la=np.minimum(la,.02)  # hohe Seitenwand: eigene Fläche außerhalb, sonst überschreibt sie die Vorderseite
        Pl+=[b]; Ul+=[UV[r]+rr*la]; i=np.arange(m); j=(i+1)%m; Il+=[np.stack([r[i],n+i,r[j]],1),np.stack([r[j],n+i,n+j],1)]; n+=m
    return np.concatenate(Pl),np.concatenate(Il),np.concatenate(Ul)
def richte(P,I,n_):
    """Umlaufsinn nach vorgegebener Außenrichtung"""
    k=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); return I if (k*n_[I[:,0]]).sum()>0 else I[:,::-1]
# ---------------- Umrisse
WR_I=[(329,315),(337,324),(345,340),(357,362),(367,385),(376,408),(386,425),(405,446),(418,468),(432,492),(446,517),(457,535),(470,555),(482,575),(492,598),(500,625),(507,660),(513,692),(520,725),(529,755),(536,780),(543,810),(548,842)]
WL_I=[(531,311),(540,322),(548,335),(557,352),(566,372),(575,395),(580,415),(583,440),(584,480),(585,520),(587,555),(592,595),(600,630),(609,665),(619,700),(630,740),(638,775),(643,812),(645,842)]
WR_A=[(258,345),(280,343),(299,347),(312,360),(322,375),(332,394),(341,415),(349,440),(355,465),(359,492),(361,520),(362,545),(361,570),(357,594),(350,614),(340,629),(328,637),(316,639),(304,634),(292,620)]
WL_A=[(592,322),(600,334),(608,352),(616,376),(625,405),(633,432),(639,462),(643,492),(646,525),(648,560),(649,590),(650,612)]
KR=[(348,306),(353,304),(364,307),(368,319),(375,340),(386,360),(400,378),(413,397),(405,400),(397,406),(388,417),(380,433),(374,415),(366,388),(358,354),(350,328),(348,306)]
KL=[(503,303),(505,320),(515,340),(528,360),(541,380),(552,397),(565,402),(577,412),(587,421),(580,402),(565,370),(551,341),(540,322),(521,309),(503,303)]
SRk=[(338,315),(349,307),(357,310),(367,332),(380,362),(388,392),(376,394),(366,392),(352,350),(345,335),(338,315)]
SLk=[(501,303),(507,312),(520,338),(540,375),(553,396),(549,406),(541,415),(540,424),(531,402),(528,385),(515,355),(504,328),(501,303)]
UR=[(408,398),(414,396),(424,405),(440,426),(460,450),(478,480),(460,471),(440,460),(418,447),(410,437),(405,421),(408,398)]
UL=[(531,398),(540,424),(548,433),(558,443),(563,456),(560,469),(545,491),(530,509),(519,524),(517,521),(522,495),(527,465),(529,430),(531,398)]
VA=[(352,312),(372,345),(400,383),(424,406),(440,427),(460,451),(478,481),(492,487),(502,500),(517,523),(522,495),(527,465),(529,430),(531,400),(520,370),(508,340),(503,312)]
KNW=[(458,561),(471,596),(482,630),(494,693),(510,769),(523,832)]; KNH=[(487,492),(521,538),(536,610),(561,683),(583,748),(606,810)]; KNM=[(260,852)]
def dach(Q,p,G,eng):
    """Rücken und Schulter schließen zum Nacken hin: obere Reihen waagerecht an den Hals ziehen, nur auf der blickfernen Seite."""
    gb=G['upperarm_l']-G['upperarm_r']; gb[1]=0; gb/=np.linalg.norm(gb); ru=np.cross(gb,[0,1,0]); ru*=np.sign(ru[2]); z=np.clip((p[:,1]-(NH-3-NT-34))/34.,0,1); z=z*z*(1.6-.6*z)
    m=G['neck_01']; v=Q-m; r=np.hypot(v[:,0],v[:,2]); b=np.clip(((v@ru)/np.maximum(r,1e-6)-.15)/.6,0,1); b=b*b*(3-2*b); ziel=np.minimum(r,eng); f_=1-(1-ziel/np.maximum(r,1e-6))*b*z; Q=Q.copy(); Q[:,0]=m[0]+v[:,0]*f_; Q[:,2]=m[2]+v[:,2]*f_; return Q
def baue(G):
    Ru=Rumpf(G); T={}; M=(.165,(1.372-.80)/(NH-1))
    # Weste: ein Stück rund um den Rumpf, vorn offen, zwei Armlöcher
    r=Ru.param(kurve(WR_I,7)); l=Ru.param(kurve(WL_I,7)); oben=NH-3.; print('Träger oben Zeile',r[:4,1].round(1),l[:4,1].round(1),'Winkel',r[:4,0].round(2),l[:4,0].round(2)); r[:,1]=np.minimum(r[:,1],oben); l[:,1]=np.minimum(l[:,1],oben)
    u0=2.; r=np.r_[r,[[r[-1,0],u0]]]; l=np.r_[l,[[l[-1,0],u0]]]; hin=gerade([l[-1],[r[0,0]+2*np.pi,u0]],.05) ; l2=l.copy(); r2=r.copy(); r2[:,0]+=2*np.pi
    wand=lambda a,b,n:np.stack([np.linspace(a[0],b[0],n),np.linspace(a[1],b[1],n)],1)
    nacken=wand(r2[0],l2[0],50); tn=np.linspace(0,1,50); nacken[:,1]-=NT*np.sin(np.pi*np.clip((tn-.17)/.66,0,1))**1.2; rand=np.concatenate([l2,wand(l2[-1],r2[-1],60)[1:],r2[::-1][1:],nacken[1:]])
    def loch(p,hint):
        a=Ru.param(kurve(p,7)); hoch=a[0,1]; mi=(a[0,1]+a[-1,1])/2; t=np.linspace(0,np.pi,26)[1:-1]; b=np.stack([np.interp(t/np.pi,[0,1],[a[-1,0],a[0,0]])+hint*np.sin(t),np.interp(t/np.pi,[0,1],[a[-1,1],a[0,1]])],1); return np.concatenate([a,b,a[:1]])
    aR=loch(WR_A,-.75); aR[:,0]+=2*np.pi; aL=loch(WL_A,.75)
    p,t,ri=netz(rand,[aR,aL],.0128,M); Q=dach(Ru.punkt(p,.0062),p,G,.100); n_=Ru.punkt(p,1.)-Ru.punkt(p,0.); t=richte(Q,t,n_); n_=normalen(Q,t)
    # Rand 4 mm breit etwas dicker (abgesteppte Kante), Kante selbst nach innen
    WN=(len(Q),np.setdiff1d(np.arange(len(Q)),np.concatenate(ri)),np.concatenate(ri)); WP=(rand,[aR,aL]); T['weste']=(*randkante(Q,t,ri,-n_*.0055,p*[M[0],M[1]]),)
    # Hemd: Vorderteil unter der Weste, großer Ausschnitt; dazu Füllstück im Armloch über den ganzen Umfang
    v=Ru.param(kurve(VA,6)); ob=NH-3.; v[0,1]=v[-1,1]=ob; hint_=NH-9.; nk=lambda w_:np.interp(w_,nacken[::-1,0],nacken[::-1,1])-3.+8.*np.clip((.5-abs((w_-l2[0,0])/(r2[0,0]-l2[0,0])-.5))/.15,0,1)  # Hemd rundum, oben 12 mm über dem Nackenausschnitt der Weste, den Rest deckt der Kragen
    li=np.linspace(max(l2[0,0],v[-1,0]+.1),np.pi,24); re_=np.linspace(-np.pi,min(r2[0,0]-2*np.pi,v[0,0]-.1),24); oli=np.stack([li,np.minimum(nk(li),ob)],1); ore=np.stack([re_,np.minimum(nk(re_+2*np.pi),ob)],1)
    rand=np.concatenate([gerade([oli[-1],[np.pi,u0]],.09)[::-1],oli[::-1][1:],v[::-1],ore[::-1],gerade([ore[0],[-np.pi,u0]],.09)[1:]]); rand=np.concatenate([gerade([[-np.pi,u0],[np.pi,u0]],.09),rand[1:]])
    p,t,ri=netz(rand,[],.014,M); Q=dach(Ru.punkt(p,.0008),p,G,.094); n_=Ru.punkt(p,1.)-Ru.punkt(p,0.); t=richte(Q,t,n_)
    # Verdecktes Hemd unter der Weste weglassen, 2,5 cm Überstand bleiben
    def unter(q):
        a=np.zeros(len(q),bool)
        for v_ in(0,2*np.pi):
            x=(q+[v_,0])*M; r_=np.concatenate([np.asarray(WP[0])]+[np.asarray(l_) for l_ in WP[1]])*M; i_=Path(np.asarray(WP[0])*M).contains_points(x)
            for l_ in WP[1]: i_&=~Path(np.asarray(l_)*M).contains_points(x)
            a|=i_&(cKDTree(r_).query(x)[0]>.025)
        return a
    t=t[~unter(p)[t].all(1)]; b_=np.unique(t); ne=np.zeros(len(p),int); ne[b_]=np.arange(len(b_)); T['hemd']=(Q[b_],ne[t],(p*[M[0],M[1]])[b_]); print('Hemd',len(t),'Dreiecke')
    # Lagen aus Bildumrissen: auf die Tiefe des Rumpfs gehoben
    px=.00092
    def blatt(name,p,ab,dick,d=5.):
        r=gerade(p,4.); q,t,ri=netz(r,[],d,(1,1)); z=Ru.z(q); a=ab(q) if callable(ab) else np.full(len(q),ab); P=f.hz(q,z-a); hi=f.hz(q,z-a+dick); nn=AUGE-P; T[name]=randkante(P,richte(P,t,nn),ri,hi-P,q*px)
    ab_=lambda p,a,b:(lambda q:np.interp(np.clip(((q-p[0])@(np.array(p[1])-p[0]))/np.sum((np.array(p[1])-p[0])**2.),0,1),[0,.5,1],[a[0],a[1],a[2]]) )
    blatt('kragen-r',KR,ab_(((390,365),(372,420)),(.016,.021,.0135),0),.0028); blatt('kragen-l',KL,ab_(((530,358),(580,412)),(.013,.02,.0135),0),.0028)
    blatt('steg-r',SRk,.0108,.002); blatt('steg-l',SLk,.0075,.002); blatt('umschlag-r',UR,.0068,.0022); blatt('umschlag-l',UL,.0068,.0022)
    # Ärmel
    for s,S,TT in(('r',f.SR,f.TR),('l',f.SL,f.TL)):
        nph,je=(66,7) if s=='r' else (56,5); P,I,n,mi=f.aermel(S,TT,np.r_[np.full(len(S)-3,.94),[.85,.66,.5]] if s=='r' else .94,je,nph); m=P.shape[0]
        if s=='l': P=spanne(P,nph); mi=P.mean(1); n=normalen(P.reshape(-1,3),I); n*=np.sign(((P.reshape(-1,3)-np.repeat(mi,nph,0))*n).sum(1).mean())
        n=n.reshape(m,nph,3); uh=np.linalg.norm(P-mi[:,None],axis=2).mean(); la=np.r_[0,np.cumsum(np.linalg.norm(np.diff(mi,axis=0),axis=1))]
        # Manschette: die letzten zwei Stationen eine Lage höher, mit Stufe; Wurzel unter die Weste ziehen
        man=m-(round(2.2*je) if s=='r' else 9); P[man:]+=.0022*n[man:]; w=np.clip(1-la/.05,0,1)[:,None,None]; P-=n*w*.012
        SAUM[s]=P[-1].copy(); ACHSE[s]=mi[-1]-mi[-1-round(.6*je)]; innen=P[-1]-.0028*n[-1]; zurueck=mi[-1-round(.4*je)]-mi[-1]; tief=innen+zurueck*1.6
        ring=np.concatenate([P[-1],innen,innen,tief]); k=m*nph; i=np.arange(nph); j=(i+1)%nph
        Q=np.concatenate([P.reshape(-1,3),ring]); st=lambda a,b:np.concatenate([np.stack([a+i,b+i,a+j],1),np.stack([a+j,b+i,b+j],1)]); E=np.concatenate([st(k,k+nph),st(k+2*nph,k+3*nph)])
        # Umlaufsinn wie Fläche davor
        if (I[0]==[0,nph,1]).all(): pass
        else: E=E[:,::-1]
        # UV: Umfang aufgeschnitten auf der blickfernen Seite -> Naht verdoppeln
        a0=np.arange(nph)/nph; kt=int(((P.mean(0)-mi.mean(0))*(AUGE-mi.mean(0))).sum(1).argmax()); a0=((np.arange(nph)-kt)/nph+.5)%1; 
        U=np.stack([np.tile(a0,m),np.repeat(la,nph)],1)*[uh*2*np.pi,1]; U=np.concatenate([U]+[np.stack([a0*uh*2*np.pi,np.full(nph,x)],1) for x in(la[-1],la[-1],la[-1]+.006,la[-1]+.036)])
        F_=np.concatenate([I,E]); w_=uh*2*np.pi; x=U[F_][...,0]; br=x.max(1)-x.min(1)>w_/2; Fb=F_[br]; neu={}; Q=list(Q); U=list(U)
        for tt in range(len(Fb)):
            for c_ in range(3):
                v_=Fb[tt,c_]
                if U[v_][0]<w_/2:
                    if v_ not in neu: neu[v_]=len(Q); Q.append(Q[v_]); U.append(U[v_]+[w_,0])
                    Fb[tt,c_]=neu[v_]
        F_[br]=Fb; Q=np.array(Q); U=np.array(U); Q[:,1]=np.where((Q[:,2]<-.285),np.maximum(Q[:,1],Y0+.0012),Q[:,1]); T['aermel-'+s]=(Q,F_,U)
    # Knöpfe: flache Scheibe mit Randwulst
    for na,li,rad,lage in(('weste',KNW,6.2,.0062),('hemd',KNH,5.0,.0015),('mansch',KNM,5.0,None)):
        for i_,(x,y) in enumerate(li):
            c=np.array([[x,y]],float); rad_=rad*(1 if na!='mansch' else 1.05)
            if lage is None:
                Q,F_,U=T['aermel-r']; u,z=bild(Q,True); ds=np.hypot(*(u+[0,VERSATZ]-c[0]).T); vz=z+(ds>7)*9; j=vz.argmin(); nn=normalen(Q,F_)[j]; nn=nn*np.sign(nn@(AUGE-Q[j])); P0=Q[j]+nn*.0034  # liegt auf der aufgesetzten Manschettenlage
            else:
                a=Ru.param(c); P0=Ru.punkt(a,lage)[0]; nn=(Ru.punkt(a,1.)-Ru.punkt(a,0.))[0]
            s_=rad_*(P0[2]+CZ)/F; e1=np.cross(nn,[0,1,0]); e1/=np.linalg.norm(e1); e2=np.cross(nn,e1); w=np.arange(14)*2*np.pi/14; kr=lambda r_,h_:P0+nn*h_+r_*s_*(np.cos(w)[:,None]*e1+np.sin(w)[:,None]*e2)
            R_=[kr(1,.0),kr(1,.0016),kr(.8,.0024),kr(.55,.0017)]; Q=np.concatenate(R_+[[P0+nn*.0016]]); i=np.arange(14); j=(i+1)%14; F_=np.concatenate([np.concatenate([np.stack([14*a_+i,14*a_+14+i,14*a_+j],1),np.stack([14*a_+j,14*a_+14+i,14*a_+14+j],1)]) for a_ in range(3)]+[np.stack([42+i,np.full(14,56),42+j],1)]); T[f'knopf-{na}-{i_}']=(Q,richte(Q,F_,np.repeat(nn[None],len(Q),0)),(f.zb(Q))*px)
    # Rechte Schulter: Der Rücken der Weste stand 20 Bildpunkte über der Kontur des Zielbilds
    for n in('weste','hemd'):
        Q,F_,U=T[n]; uv,z=bild(Q,True); uv=uv+[0,VERSATZ]; C_=np.interp(uv[:,0],[200,240,254,275,295,345,356],[386,359,345,330,318,309,284]); we_=30.; C_=C_+(0 if n=='weste' else 3); m_=(uv[:,0]<352)&(uv[:,1]<C_+we_)&(z<1.2); rs=np.clip((352-uv[:,0])/14,0,1); uv[m_,1]+=(rs*(C_+we_*np.exp(-np.maximum(0,C_+we_-uv[:,1])/we_)-uv[:,1]))[m_]; Q=Q.copy(); Q[m_]=f.hz(uv[m_],z[m_]); T[n]=(Q,F_,U); print('Schulter gesenkt',n,int(m_.sum()))
    # Rechter Ärmel verschwindet hinter der Armlochkante der Weste
    Q,F_,U=T['aermel-r']; uv,z=bild(Q,True); uv=uv+[0,VERSATZ]; ka=np.array([(236,352)]+WR_A[:17]+[(440,637),(440,285),(236,285)],np.float32).reshape(-1,1,2); ein=np.array([cv2.pointPolygonTest(ka,(float(a),float(b)),True) for a,b in uv]); zt=z+np.maximum(0,Ru.z(uv)+.005-z)*np.clip((ein+16)/10,0,1); m_=zt>z; Q=Q.copy(); Q[m_]=f.hz(uv[m_],zt[m_]); T['aermel-r']=(Q,F_,U); print('Ärmel hinter Weste',int(m_.sum()))
    # Ärmelansatz: was die Weste bedeckt, liegt aus jedem Winkel 4 mm unter ihr
    Qw,Fw=T['weste'][:2]; nw=normalen(Qw,Fw); _,gw_=np.unique((Qw*2e4).round().astype(int),axis=0,return_inverse=True); gw_=gw_.ravel(); nz=np.stack([np.bincount(gw_,nw[:,j]) for j in range(3)],1)[gw_]; nz/=np.maximum(np.linalg.norm(nz,axis=1,keepdims=True),1e-9); inn=np.arange(WN[0])[WN[1]]; bw=cKDTree(Qw[inn]); rb=cKDTree(Qw[WN[2]])
    for n in('aermel-r','aermel-l'):
        Q,F_,U=T[n]; Q=Q.copy(); da,jx=bw.query(Q,k=6); ge=1/np.maximum(da,1e-4)**2; ge/=ge.sum(1,keepdims=True); ho_=(((Q[:,None]-Qw[inn][jx])*nz[inn][jx]).sum(2)*ge).sum(1); nn_=(nz[inn][jx]*ge[...,None]).sum(1); nn_/=np.linalg.norm(nn_,axis=1,keepdims=True); rd,_=rb.query(Q); m_=(da[:,0]<.055)&(ho_>-.007)&(da[:,0]<rd*1.02)&(U[:,1]<.17); an_=np.clip((rd-.002)/.010,0,1); Q-=nn_*(np.where(m_,ho_+.007,0)*an_)[:,None]; T[n]=(Q,F_,U); print('Ansatz unter Weste',n,int(m_.sum()),'bis mm',(1000*(ho_+.004)[m_].max()).round(1) if m_.any() else 0)
    # Kragen hinten um den Hals, schliesst die Lücken neben dem Kinn
    t=np.linspace(0,1,25); h=np.linspace(0,1,7); x=345+(506-345)*t; zl=Ru.z([(352,308)])[0]-.012; zr=Ru.z([(505,308)])[0]-.010; tief=(zl+(zr-zl)*t)+.125*np.sin(np.pi*t)**.6; Q=np.stack([f.hz(np.stack([x+(0.5-t)*-6*(1-q),292+52*q+(1-q)*14*abs(2*t-1)**4],1),tief+.004*q) for q in h]).reshape(-1,3); i=np.arange(24); F_=np.concatenate([np.concatenate([np.stack([25*a+i,25*a+25+i,25*a+i+1],1),np.stack([25*a+i+1,25*a+25+i,25*a+26+i],1)]) for a in range(6)]); T['steg-h']=(Q,richte(Q,F_,AUGE-Q),np.stack([np.tile(x,7),np.repeat(h*52,25)],1)*px)
    # Hemd für die Stoffkarte in Vorder- und Rückenbahn teilen, sonst passt es nicht in 2048 Bildpunkte
    Q,F_,U=T['hemd']; ga=U[F_][...,0].mean(1)/M[0]; vo=(ga>-.99)&(ga<2.28); F_=F_[vo|(U[F_][...,1].mean(1)>60*M[1])]; ga=U[F_][...,0].mean(1)/M[0]; vo=(ga>-.99)&(ga<2.28); rb_=np.unique(F_[~vo]); ne=np.zeros(len(Q),int); ne[rb_]=np.arange(len(rb_)); Ub=U[rb_].copy(); Ub[:,0]+=np.where(Ub[:,0]<.5*M[0],2*np.pi*M[0],0); vb_=np.unique(F_[vo]); nv_=np.zeros(len(Q),int); nv_[vb_]=np.arange(len(vb_)); T['hemd']=(Q[vb_],nv_[F_[vo]],U[vb_]); T['hemd-b']=(Q[rb_],ne[F_[~vo]],Ub)
    del T['steg-h']; T['tuch'],T['tuch-aussen'],T['tuch-innen']=lappen(px); return T,Ru
FARBE={'weste':[95,120,130],'hemd':[130,95,80],'kragen':[190,140,110],'steg':[150,105,80],'umschlag':[170,125,100],'aermel':[165,115,85],'knopf':[40,40,45],'tuch':[150,165,175],'hals':[110,140,200]}
def gelenk(Q,T,k):
    """Haut in der Manschette: schrumpft unter den Stoff, damit sie nicht durch den Saum sticht."""
    NA=k['namen']; g,w=k['gelenk'].astype(int),k['gewicht']; Q=Q.copy()
    for s,m0 in(('r',None),('l',None)):
        an=(w*np.isin(g,[i for i,n in enumerate(NA) if n.endswith('_'+s) and n.startswith(('hand','lowerarm','unterarm','thumb_01','index_01','middle_01','ring_01','pinky_01'))])).sum(1)>.5
        R=SAUM[s]; mi=R.mean(0); ax=ACHSE[s]/np.linalg.norm(ACHSE[s]); t=(Q-mi)@ax; q=Q-mi-t[:,None]*ax; r=np.linalg.norm(q,axis=1); a=R-mi; a=a-(a@ax)[:,None]*ax
        e1=a[0]/np.linalg.norm(a[0]); e2=np.cross(ax,e1); wi=np.arctan2(a@e2,a@e1); o=wi.argsort(); rad=np.linalg.norm(a,axis=1); wq=np.arctan2(q@e2,q@e1); Rw=np.interp(wq,wi[o],rad[o],period=2*np.pi)
        an&=(t<.012)&(t>-.12); z=np.clip((.012-t)/.014,0,1); ziel=np.minimum(r,Rw-.0045-.006*np.clip(-t/.03,0,1)); f_=1+(ziel/np.maximum(r,1e-6)-1)*z; n_=an&(f_<.999); print('Handgelenk',s,int(n_.sum()),'Ecken, höchstens mm',round(float(1000*(r*(1-f_))[an].max()),1)); Q[an]=(mi+t[:,None]*ax+q*f_[:,None])[an]
    return Q
SAUM,ACHSE={},{}
# Lappen: Auflagelinie vorn, Oberkante hinten, Kante der obersten Lage
TU_A=[(603,847),(606,862),(612,873),(625,878),(650,877),(668,881),(690,888),(712,889),(722,893),(737,898),(746,893),(752,883),(770,872),(795,862),(812,848),(818,835)]
TU_B=[(818,835),(812,820),(803,811),(797,803),(770,792),(740,784),(715,779),(695,782),(675,791),(655,802),(630,815),(612,826),(606,836),(603,847)]
# Vorderkante der Oberlage (Mittellinie), dann die zwei Lagen der Stirnseite: außen herumgeschlagen, innen gefaltet
TU_V=[(606,839),(612,829),(624,823),(640,828),(656,842),(676,856),(698,868),(718,879),(737,890),(746,892)]
TU_L1=[(722,887),(700,884),(680,879),(660,875),(640,873),(622,870),(611,862),(607,850),(608,838),(614,829),(625,825),(640,830),(656,844),(676,858),(698,870),(718,881),(738,891)]
TU_L2=[(700,880),(680,871),(660,860),(645,850),(634,843),(623,843),(616,850),(619,859),(630,862),(645,864),(664,870),(692,882)]
def lage(K,zv,dicke,zurueck,tief,px):
    """Eine Stofflage als Band: Mittellinie K im Bild an der Stirnseite, runde Kante nach vorn, nach hinten tief m weit gezogen."""
    K=kurve(K,3.); z=zv(K[:,0]); M_=f.hz(K,z); M_[:,2]+=zurueck; M_=np.stack([gaussian_filter(M_[:,j],1.,mode='nearest') for j in range(3)],1); t=np.gradient(M_,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); h=np.cross([0,1.,0],np.array([M_[-1]-M_[0]])[0]*[1,0,1]); h/=np.linalg.norm(h); h*=np.sign(h[2]); n=np.cross(t,h); n/=np.linalg.norm(n,axis=1,keepdims=True)
    w=np.linspace(-np.pi/2,np.pi/2,7); pr=[(tief,-1.)]+[(dicke/2*(1-np.cos(a)),np.sin(a)) for a in w]+[(tief,1.)]; m=len(K); l_=np.r_[0,np.cumsum(np.linalg.norm(np.diff(M_,axis=0),axis=1))]; ta=np.clip(np.minimum(l_,l_[-1]-l_)/.045,.12,1)[:,None]; X=np.stack([M_+h*(a*ta if a==tief else a)+n*b*dicke/2 for a,b in pr],0); X[...,1]=np.maximum(X[...,1],Y0+.0005); aus=np.stack([n*b-h*max(0,np.cos(np.pi/2*b))*(0 if q in(0,len(pr)-1) else 1) for q,(a,b) in enumerate(pr)],0)
    i=np.arange(m-1); F_=np.concatenate([np.concatenate([np.stack([a*m+i,a*m+m+i,a*m+i+1],1),np.stack([a*m+i+1,a*m+m+i,a*m+m+i+1],1)]) for a in range(len(pr)-1)]); P=X.reshape(-1,3); la=np.r_[0,np.cumsum(np.linalg.norm(np.diff(M_,axis=0),axis=1))]; qu=np.r_[0,np.cumsum([max(.0012,min(.014,np.hypot(pr[k+1][0]-pr[k][0],(pr[k+1][1]-pr[k][1])*dicke/2))) for k in range(len(pr)-1)])]
    return P,richte(P,F_,aus.reshape(-1,3)),np.stack([np.tile(la,len(pr)),np.repeat(qu,m)],1)
def lappen(px):
    """Zweimal gefaltetes Frotteetuch: Oberlage mit weicher Rolle links vorn, darin die innere Falte, Stirnseite offen. Umrisse am Zielbild abgelesen, Form aus Lagen."""
    A,B=[kurve(p,4.) for p in(TU_A,TU_B)]; hz1=lambda q:f.hz(q,np.ones(len(q))); strahl=lambda q,h:((Y0+h-AUGE[1])/(hz1(q)[:,1]-AUGE[1])); zA=strahl(A,.0006); zv=lambda x:np.interp(x,*zip(*sorted(zip(A[:,0],zA))))
    V=kurve(TU_V,4.); R_=np.array([p for p in A if p[0]>742 and p[1]<894]); d_=hz1(B)-AUGE; s_=(-.312-AUGE[2])/d_[:,2]; frei=AUGE[1]+s_*d_[:,1]-Y0
    hB=np.maximum(np.interp(B[:,0],[603,612,640,715,770,803,818],[.016,.034,.040,.036,.026,.016,.009]),gaussian_filter(frei,1.)+.001); B_=B[B[:,0]>=V[0,0]]; zB=strahl(B,hB)[B[:,0]>=V[0,0]]; zV=zv(V[:,0]); zR=strahl(R_,.0045); zB[-3:]=np.minimum(zB[-3:],zv(B_[-3:,0]))
    m=np.concatenate([V,R_,B_]); zz=np.r_[zV,zR,zB]; li,na_=LinearNDInterpolator(m,zz),NearestNDInterpolator(m,zz); gx,gy=np.meshgrid(np.arange(595,826.),np.arange(770,906.)); g=np.stack([gx,gy],-1).reshape(-1,2); Z=li(g); o=np.isnan(Z); Z[o]=na_(g[o]); Z=Z.reshape(gx.shape); fe=np.ones(Z.shape,np.uint8); cv2.fillPoly(fe,[np.round(m-[595,770]).astype(np.int32)],0); fe=cv2.dilate(fe,np.ones((3,3),np.uint8))>0
    for _ in range(4000): Z=np.where(fe,Z,(np.roll(Z,1,0)+np.roll(Z,-1,0)+np.roll(Z,1,1)+np.roll(Z,-1,1))/4)
    Z=gaussian_filter(Z,1.)
    R=np.concatenate([V,R_,B_]); R=np.concatenate([R,R[:1]]); q,t,ri=netz(R,[],3.1,(1,1)); P=f.hz(q,map_coordinates(Z,[q[:,1]-770,q[:,0]-595],order=1,mode='nearest')); P[:,1]=np.maximum(P[:,1],Y0+.001); flach=P; P=druck(P,ri)
    vorn=(cKDTree(V).query(q)[0]<2.5)|(q[:,0]<636); nach=np.zeros_like(P); nach[:,1]=Y0+.0003-P[:,1]; nach[:,2]=.004; nach[vorn]=[0,-.005,.004]; P_,I_,U_=randkante(P,richte(P,t,AUGE-P),ri,nach,laengen(q*px,t,flach,P),aussen=True)
    a=lambda K,di,zu,ti:(lambda p,f_,u:(p,f_,u*1.5))(*lage(K,zv,di,zu,ti,px)); return (P_,I_,U_*1.9),a(TU_L1,.0074,0.,.050),a(TU_L2,.0062,.004,.045)
def laengen(U,t,alt,neu):
    """Karte des angehobenen Stoffs so weit strecken, wie der Stoff dort länger geworden ist, sonst zieht sich das Frottee an der steilen Stelle zu Strichen."""
    k=np.unique(np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1),axis=0); a,b=k.T; l=lambda X:np.linalg.norm(X[a]-X[b],axis=1); dehn=np.clip(l(neu)/np.maximum(l(alt),1e-6),1,2.6)**.6; soll=l(U)*dehn; V=U.copy(); n=np.bincount(k.ravel(),minlength=len(U))[:,None]
    for _ in range(1500):
        d=V[a]-V[b]; r=np.linalg.norm(d,axis=1); z=d*(.5*(1-soll/np.maximum(r,1e-9)))[:,None]; g=np.zeros_like(V); np.add.at(g,a,-z); np.add.at(g,b,z); V+=1.2*g/n+.002*(U-V)
    f_=lambda X:np.cross(X[t[:,1]]-X[t[:,0]],X[t[:,2]]-X[t[:,0]]); print('Lappenkarte gestreckt bis',dehn.max().round(2),'Restfehler',np.percentile(abs(l(V)/soll-1),[50,95]).round(2),'umgeklappt',int((f_(V)*np.sign(np.median(f_(U)))<=0).sum())); return V
def druck(P,ri):
    """Der Lappen liegt zusammengeschoben unter der Hand: Er reicht bis an die Fingerkuppen, gibt unter jedem Finger nach und fällt daneben mit 40 Grad ab."""
    from stand import haut_links
    K_=haut_links(tuple(f'{a}_{b}' for a in('index','middle','ring','pinky') for b in('03','04'))); t=cKDTree(K_[:,[0,2]]); K_=K_[[K_[l,1].min()>=K_[i,1]-.0005 for i,l in enumerate(t.query_ball_point(K_[:,[0,2]],.004))]]
    w_=np.hypot(P[:,None,0]-K_[None,:,0],P[:,None,2]-K_[None,:,2]); nb=cKDTree(P[:,[0,2]]).query_ball_point(P[:,[0,2]],.0045); P=P.copy()
    # Gespannte Haut: Der Rand liegt, die Kuppen tragen, dazwischen stellt sich der Stoff von selbst ein (Laplace). Die Kehlen bleiben als Form darin.
    fest=np.zeros(len(P),bool); fest[np.concatenate(ri)]=True; nah_=w_.argmin(1); trag=(w_.min(1)<.005)&~fest; soll=np.where(trag,np.maximum(K_[nah_,1]-P[:,1],0),0); hub=soll.copy()
    M_=coo_matrix((np.concatenate([np.full(len(l),1/len(l)) for l in nb]),(np.repeat(np.arange(len(P)),[len(l) for l in nb]),np.concatenate([np.array(l) for l in nb]))),shape=(len(P),)*2).tocsr()
    for _ in range(600): hub=np.where(fest,0,np.where(trag,soll,M_@hub))
    P[:,1]+=hub; print('Lappen angehoben bis mm',round(1000*hub.max(),1))
    H=haut_links(); e_=np.full(len(P),9.); b=cKDTree(H[:,[0,2]])
    for i,l in enumerate(b.query_ball_point(P[:,[0,2]],.03)):
        if l: q=H[l]; w_=np.hypot(q[:,0]-P[i,0],q[:,2]-P[i,2]); e_[i]=(q[:,1]+.84*np.maximum(0,w_-.003)).min()
    ein=P[:,1]-e_; print('Druckmulde bis mm',(1000*ein.max()).round(1),'Ecken',int((ein>0).sum())); y=np.minimum(P[:,1],e_)
    for _ in range(14): y=np.where(fest,y,.4*y+.6*(M_@y))   # Der Übergang von der Mulde zur freien Fläche ist weich, kein Grat
    P[:,1]=np.maximum(np.minimum(y,e_+.0012),Y0+.0015); return P
def achsel(P,I,U):
    """Rechter Ärmel unter der Achsel: zwei Zacken des verdeckten Ansatzes auf die Ärmelkante zurücknehmen."""
    u,z=bild(P,True); u=u+[0,VERSATZ]; g=np.interp(u[:,1],[484,492,505,520,535,553,560],[362,357,353.5,351,347,339,336]); m=(u[:,1]>484)&(u[:,1]<560)&(u[:,0]>g)&(u[:,0]<g+30); u[m,0]=g[m]-.06*(u[m,0]-g[m]); Q=P.copy(); Q[m]=f.hz(u[m],z[m]); print('Achsel geglättet',int(m.sum())); return Q,I,U
def nachbarn(P,I):
    _,g=np.unique((P*2e4).round().astype(int),axis=0,return_inverse=True); g=g.ravel(); n=g.max()+1; k=np.unique(np.sort(np.concatenate([g[I[:,[0,1]]],g[I[:,[1,2]]],g[I[:,[2,0]]]]),1),axis=0); k=k[k[:,0]!=k[:,1]]; M_=coo_matrix((np.ones(2*len(k)),(np.r_[k[:,0],k[:,1]],np.r_[k[:,1],k[:,0]])),shape=(n,n)).tocsr(); gr=np.maximum(np.asarray(M_.sum(1)).ravel(),1); return g,M_,gr
def glaetten(P,I,w,runden):
    """Ecken nach Gewicht w (0 bis 1) auf das Mittel ihrer Nachbarn ziehen, doppelte Ecken an Nähten gemeinsam."""
    g,M_,gr=nachbarn(P,I); z=np.bincount(g).astype(float); X=np.stack([np.bincount(g,P[:,j])/z for j in range(3)],1); wg=(np.bincount(g,w)/z)[:,None]
    for _ in range(runden): X+=wg*.6*((M_@X)/gr[:,None]-X)
    return X[g]
def achselfeld(P):
    """Gewicht rund um die rechte Achsel im Bild, außen weich auslaufend."""
    u=bild(P)+[0,VERSATZ]; return np.clip(1.6-np.hypot((u[:,0]-350)/30,(u[:,1]-510)/75),0,1)
SCHULTERPUNKT=np.array([.070,1.338,-.008])   # höchster Punkt der rechten Schulter hinten
def weste_ruhig(T):
    """Die Rückenpasse stand an der rechten Schulter als Höcker über der Naht: auf den Verlauf der Nachbarn ziehen."""
    P,I,U=T['weste']; w=np.clip(1.5-np.linalg.norm((P-SCHULTERPUNKT)*[1,1,.8],axis=1)/.042,0,1)*np.clip((P[:,2]+.045)/.03,0,1); Q=glaetten(P,I,w,45); print('Weste Schulter bis mm',round(1000*np.linalg.norm(Q-P,axis=1).max(),1)); T['weste']=(Q,I,U)
def ansatz_kuerzen(T):
    """Der Ärmelansatz ragte hinter dem Arm als waagerechte Zunge heraus. Von der Seite gesehen endet er jetzt an der Rückseite des Arms; im Spielbild ändert sich nichts."""
    pr=lambda q:(lambda u:(u[0] if isinstance(u,tuple) else u)+[0,VERSATZ])(f.dreh(None,80)(q)); P,I,U=T['aermel-r']; u=pr(P); m=pr(SCHULTERPUNKT[None])[0]; r=np.array([0,0,1.]); fx=(pr(P+r*.001)-u)[:,0]/.001; gr=m[0]+78.; tiefer=u[:,1]-m[1]; w=np.clip((52-tiefer)/14,0,1); x=u[:,0]; weg=(x<gr)&(tiefer<44); F_=I[~weg[I].all(1)]; s_=np.where(weg,gr-x,0)/fx; Q=P+r*s_[:,None]; b=np.unique(F_); ne=np.zeros(len(P),int); ne[b]=np.arange(len(b)); Q,F_,U=Q[b],ne[F_],U[b]; v=pr(Q); w=np.clip(1.5-np.abs(v[:,0]-gr)/22,0,1)*np.clip((52-(v[:,1]-m[1]))/14,0,1); Q=glaetten(Q,F_,w,25); Q[:,1]-=.009*np.clip(1-(v[:,0]-gr)/14,0,1)*np.clip((44-(v[:,1]-m[1]))/10,0,1); print('Ansatz gekürzt, Dreiecke weg',len(I)-len(F_)); T['aermel-r']=(Q,F_,U)
def schulter_runden(T):
    """Rechte Schulter hinten: Die Hemdwand stand senkrecht, die Weste saß als Deckel 5 mm außerhalb darauf. Alle Lagen neigen sich gemeinsam zur Schulter, danach liegt die Westenkante 4 mm über dem Hemd, und das Hemd bleibt unter ihr."""
    st=lambda a:(lambda t:t*t*(3-2*t))(np.clip(a,0,1))
    gw=lambda P:st((P[:,2]+.115)/.045)*st((.085-P[:,2])/.06)*st((P[:,0]-.015)/.055)
    for n in('weste','hemd','hemd-b','aermel-r'):
        P,I,U=T[n]; P=P.copy(); P[:,0]-=.024*gw(P)*np.clip((P[:,1]-1.235)/.100,0,1.1)**2; T[n]=(P,I,U)
    P,I,U=T['weste']; H=np.concatenate([T[n][0][T[n][1]].mean(1) for n in('hemd','hemd-b')]+[T[n][0] for n in('hemd','hemd-b')]); N=normalen(P,I); d,j=cKDTree(H).query(P,k=4); ho=((P[:,None]-H[j])*N[:,None]).sum(2).mean(1)
    k=np.sort(np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]),1); q,c=np.unique(k,axis=0,return_counts=True); ra=np.unique(q[c==1]); rd,_=cKDTree(P[ra]).query(P)
    w=gw(P)*st((P[:,1]-1.27)/.03)*st((.030-rd)/.022)*(d[:,0]<.03); s_=np.clip(ho-.004,0,.007)*w; Q=P-N*s_[:,None]; T['weste']=(Q,I,U); N=normalen(Q,I); inn=np.setdiff1d(np.unique(I),ra); b=cKDTree(Q[inn]); rb=cKDTree(Q[ra])
    for n in('hemd','hemd-b','aermel-r'):
        X,F_,V=T[n]; X=X.copy()
        for _ in range(3):
            a,i=b.query(X,k=4); g=1/np.maximum(a,1e-4)**2; g/=g.sum(1,keepdims=True); nn=(N[inn][i]*g[...,None]).sum(1); nn/=np.linalg.norm(nn,axis=1,keepdims=True); h=(((X[:,None]-Q[inn][i])*N[inn][i]).sum(2)*g).sum(1); r_,_=rb.query(X); tief=(h+.0035)*gw(X)*(X[:,1]>1.285)*(a[:,0]<.022)*(h>-.0035)*np.clip((r_-a[:,0])/.004+1,0,1); X-=nn*np.clip(tief,0,.02)[:,None]
        print('unter Weste',n,int((tief>0).sum()),'bis mm',(1000*np.linalg.norm(X-T[n][0],axis=1).max()).round(1)); T[n]=(X,F_,V)
    m=w>.5; print('Schulter gerundet, Westenkante über Hemd mm vorher',(1000*np.median(ho[m])).round(1),'angelegt bis',(1000*s_.max()).round(1))
def hand_glatt(Q,k):
    """Rechte Hand: eckigen Umriss des Handrückens runden, ohne dass sie dünner wird (Taubin)."""
    NA=k['namen']; g,w=k['gelenk'].astype(int),k['gewicht']; an=lambda v:(w*np.isin(g,[i for i,n in enumerate(NA) if n.endswith('_r') and n.startswith(v)])).sum(1); W_=np.clip(an(('hand',))*1.+.55*an(('index','middle','ring','pinky','thumb')),0,1); I=k['index']; gg,M_,gr=nachbarn(Q,I); z=np.bincount(gg).astype(float); X=np.stack([np.bincount(gg,Q[:,j])/z for j in range(3)],1); wg=(np.bincount(gg,W_)/z)[:,None]; X0=X.copy()
    for _ in range(5):
        for l_ in(.55,-.50): X=X+wg*l_*((M_@X)/gr[:,None]-X)
    fest=X0[:,1]<Y0+.006; X[fest]=X0[fest]; P=X[gg]; P[:,1]=np.maximum(P[:,1],np.minimum(Q[:,1],Y0+.0012)); print('Hand rechts gerundet bis mm',round(1000*np.linalg.norm(P-Q,axis=1).max(),1)); return P
def ohne_durchstich(T,G):
    """Hemd und Ärmel dort weglassen, wo sie oben auf der Schulter über der Weste lägen: Im Grundriss liegt die Weste darunter. Es ist immer der verdeckte Stoff."""
    P,I,_=T['weste']; N=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12); o=(abs(N[:,1])>.45)&(P[I][...,1].mean(1)>1.25); D=P[I[o]]; A=D[:,0][:,[0,2]]; e1=D[:,1][:,[0,2]]-A; e2=D[:,2][:,[0,2]]-A; n_=e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0]
    b_=cKDTree(P[:,[0,2]]); hm_=(G['neck_01']+G['Head'])/2
    def hoehe(q):
        v=q[:,None,[0,2]]-A[None]; a=(v[...,0]*e2[:,1]-v[...,1]*e2[:,0])/n_; b=(e1[:,0]*v[...,1]-e1[:,1]*v[...,0])/n_; m=(a>=0)&(b>=0)&(a+b<=1); h=D[:,0,1]+a*(D[:,1,1]-D[:,0,1])+b*(D[:,2,1]-D[:,0,1]); return np.where(m,h,-9).max(1)
    for n in('hemd','hemd-b','aermel-r','aermel-l'):
        Q,F_,U=T[n]; h=hoehe(Q); m=(h>0)&(Q[:,1]>h-.003); hoch=np.array([P[l,1].max() if l else 9. for l in b_.query_ball_point(Q[:,[0,2]],.05)]); m|=(Q[:,1]>np.minimum(hoch,1.352)-.002)&(np.hypot(Q[:,0]-hm_[0],Q[:,2]-hm_[2])>.075)&(Q[:,2]>-.05)&(Q[:,1]>1.335)&(Q[:,0]>hm_[0])&(n[0]=='h'); t=m[F_].any(1); X=Q[F_]; L=np.linalg.norm(X-X[:,[1,2,0]],axis=2).max(1); fl=np.linalg.norm(np.cross(X[:,1]-X[:,0],X[:,2]-X[:,0]),axis=1); nadel=(X[...,1].max(1)>1.33)&(X[...,0].mean(1)>-.14)&(L>.018)&((fl<.16*L*L)|((L>.03)&(X[...,1].max(1)>1.345))) if n[0]=='h' else np.zeros(len(F_),bool)
        print('Durchstich weg',n,int(t.sum()),'Nadeln',int(nadel.sum())); g=~(t|nadel); r=np.unique(F_[g]); ne=np.zeros(len(Q),int); ne[r]=np.arange(len(r)); T[n]=(Q[r],ne[F_[g]],U[r])
    return T
def unter_stoff(Q,T,k):
    """Letzter Griff: Handgelenkshaut, die noch außen am Ärmel steht, 2 mm unter den Stoff legen."""
    NA=k['namen']; g,w=k['gelenk'].astype(int),k['gewicht']; Q=Q.copy()
    for s in 'rl':
        an=(w*np.isin(g,[i for i,n in enumerate(NA) if n.endswith('_'+s) and n.startswith(('hand','lowerarm','unterarm'))])).sum(1)>.5; mi=SAUM[s].mean(0); ax=ACHSE[s]/np.linalg.norm(ACHSE[s]); P,I,_=T['aermel-'+s]
        for _ in range(4):
            M=P[I].mean(1); N=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-12); r=M-mi; r-=(r@ax)[:,None]*ax; N*=np.sign((N*r).sum(1))[:,None]
            c=np.flatnonzero(an&((Q-mi)@ax<-.002)&((Q-mi)@ax>-.09)); d,i=cKDTree(M).query(Q[c]); h=((Q[c]-M[i])*N[i]).sum(1); m=(d<.03)&(h>-.002); Q[c[m]]-=N[i[m]]*(h[m]+.0025)[:,None]
        print('Haut unter Ärmel',s,int(m.sum()),'übrig')
    return Q
def manschette(Q,T,k):
    """Linkes Handgelenk: im Bild innerhalb des Ärmels, also hinter dessen Stoff."""
    NA=k['namen']; g,w=k['gelenk'].astype(int),k['gewicht']; an=(w*np.isin(g,[i for i,n in enumerate(NA) if n.endswith('_l') and n.startswith(('hand','lowerarm','unterarm','thumb_01'))])).sum(1)>.5
    P,I,_=T['aermel-l']; _,zb,ke=zeichne([(P,I,[9,9,9])]); zb=np.where(ke>0,zb,np.nan); i=distance_transform_edt(np.isnan(zb),return_distances=False,return_indices=True); zb=gaussian_filter(zb[tuple(i)],1.5)
    u,z=bild(Q,True); u=u+[0,VERSATZ]; kx=[680,695,700,710,725,740,752,760,775]; ky=[750,742,725,709,702,703,712,730,745]; tiefer=np.interp(u[:,0],kx,ky)-u[:,1]; a=np.clip((tiefer+2)/5,0,1)*an*(u[:,1]>600); zt=map_coordinates(zb,[u[:,1]-VERSATZ,u[:,0]],order=1,mode='nearest')+.005; z2=z+np.maximum(0,zt-z)*a; print('Manschette links',int((z2>z+1e-4).sum()),'bis mm',round(1000*(z2-z).max(),1)); return f.hz(u,z2)
HA=[(386,374),(400,383),(424,406),(440,427),(460,451),(478,481),(495,492),(507,510),(519,528),(524,495),(529,465),(531,430),(531,400),(514,368),(488,360),(446,363),(404,361),(386,374)]
def hals(Q,Ru,k,G):
    """Runder Hals vom Kiefer bis unter den Kragen, rundum geschlossen; davor das Brustdreieck im Ausschnitt.
    Umfang rund 41 cm. Die alte Halshaut schrumpft in den neuen Hals, Kiefer und Kopf bleiben unberührt."""
    NA=k['namen']; g,w=k['gelenk'].astype(int),k['gewicht']; kopf=(w*(g==NA.index('Head'))).sum(1); arm=(w*np.isin(g,[i for i,n_ in enumerate(NA) if n_.startswith(('hand','lowerarm','unterarm','thumb','index','middle','ring','pinky'))])).sum(1)
    a,b=G['neck_01'],G['Head']; ax=(b-a)/np.linalg.norm(b-a); unten=a-ax*.035+np.array([0,-.01,.004]); oben=b+ax*.018+np.array([0,0,-.012]); L=np.linalg.norm(oben-unten); nr,nu=14,44; t=np.linspace(0,1,nr); mi=unten+(oben-unten)*t[:,None]; vor=np.array([0,0,-1.]); d=(oben-unten)/L; vor-=d*(vor@d); vor/=np.linalg.norm(vor); quer=np.cross(d,vor); ph=np.linspace(np.pi,3*np.pi,nu+1)
    breit=.061+.016*np.clip(1-t/.45,0,1)**2; tief=.064+.008*np.clip(1-t/.4,0,1)**2; c,s_=np.cos(ph),np.sin(ph); P=mi[:,None]+(tief[:,None]*c)[...,None]*vor+(breit[:,None]*s_)[...,None]*quer
    # Kehlkopf und die zwei Halswender, flach
    kn=lambda m_,br:np.exp(-((((ph-m_+np.pi)%(2*np.pi)-np.pi))/br)**2)
    r_=.0045*np.exp(-((t-.52)/.16)**2)[:,None]*kn(0,.22)+.0035*sum(np.exp(-((ph[None]-(v_*(.35+.75*t[:,None])%(2*np.pi)))/.16)**2) for v_ in(1,))+.0035*np.exp(-((ph[None]-(2*np.pi-(.35+.75*t[:,None])))/.16)**2); P=P+r_[...,None]*(c[:,None]*vor+s_[:,None]*quer)
    P=P.reshape(-1,3); n=nu+1; i=np.arange(nu); F_=np.concatenate([np.concatenate([np.stack([n*z_+i,n*z_+n+i,n*z_+i+1],1),np.stack([n*z_+i+1,n*z_+n+i,n*z_+n+i+1],1)]) for z_ in range(nr-1)]); aus=P-np.repeat(mi,n,0); U=np.stack([np.tile(ph*.063,nr),np.repeat(t*L,n)],1); roehre=(P,richte(P,F_,aus),U)
    _,zb,ke=zeichne([(P,roehre[1],[9,9,9])]); zr=np.where(ke>0,zb,np.nan)
    q,tt,ri=netz(kurve(HA,7.),[],7.,(1,1)); z=Ru.z(q)+.004; hv=map_coordinates(np.where(np.isnan(zr),9,zr),[q[:,1]-VERSATZ,q[:,0]],order=0); k_=.026; h_=np.clip(.5+.5*(z-hv)/k_,0,1); z=np.where(hv<5,z*(1-h_)+hv*h_-k_*h_*(1-h_),z)-.0008; B_=f.hz(q,z); brust=(B_,richte(B_,tt,AUGE-B_),q*.00092)
    # alte Haut in die Röhre bzw. hinter die Brust
    v=Q-unten; h=v@d; e_=v-h[:,None]*d; rr=np.linalg.norm(e_,axis=1); m_=(kopf<.6)&(arm<.2)&(h>-.02)&(h<L+.01); so=np.minimum(rr,np.interp(h/L,t,np.minimum(breit,tief))-.010); wg=np.clip((.6-kopf)/.15,0,1)*m_; Q2=Q+e_*((so/np.maximum(rr,1e-6)-1)*wg)[:,None]
    u,zz=bild(Q2,True); u=u+[0,VERSATZ]; tiefer=(kopf<.3)&(arm<.2)&(u[:,1]>365)&(u[:,0]>300)&(u[:,0]<600); Q2[tiefer]=f.hz(u[tiefer],np.maximum(zz[tiefer],Ru.z(u[tiefer])+.022)); print('Hals: Haut in die Röhre',int((wg>0).sum()),'hinter die Brust',int(tiefer.sum()),'Länge mm',round(1000*L)); return {'hals-rund':roehre,'hals-brust':brust},Q2
def kraeftig(Q,k):
    """Finger fülliger: linker Daumen und alle Endglieder, rund um die eigene Gliedachse."""
    NA=k['namen']; g,w=k['gelenk'].astype(int),k['gewicht']; D=np.zeros_like(Q)
    for i,n in enumerate(NA):
        t=n.split('_')
        if t[0] not in('thumb','index','middle','ring','pinky') or len(t)!=3 or t[1] not in('01','02','03'): continue
        wb=(w*(g==i)).sum(1); m=wb>.5; fa={'01':1.06,'02':1.09,'03':1.2}[t[1]] if n[:5]!='thumb' else {'01':1.12,'02':1.28,'03':1.3}[t[1]] if n.endswith('_l') else 1.1
        if m.sum()<6: continue
        c_=Q[m].mean(0); ax=np.linalg.svd(Q[m]-c_,full_matrices=False)[2][0]; v=Q-c_; r=v-(v@ax)[:,None]*ax; D+=r*(wb*(fa-1))[:,None]
    Q=Q+D; rh=(w*np.isin(g,[i for i,n in enumerate(NA) if n.endswith('_r') and n.startswith(('hand','thumb','index','middle','ring','pinky'))])).sum(1)>.5; Q[rh,1]=np.maximum(Q[rh,1],Y0+.0004); print('Finger fülliger, höchstens mm',round(1000*np.linalg.norm(D,axis=1).max(),1)); return Q
def haut(Q,Ru,k):
    """Hals und Brust der Haut hinter den Hemdstoff legen: Tiefe unter dem Kragen begrenzen."""
    NA=k['namen']; g,w=k['gelenk'].astype(int),k['gewicht']; weg=(w*np.isin(g,[i for i,n in enumerate(NA) if n.startswith(('hand','index','middle','ring','pinky','thumb','Head','lowerarm','unterarm'))])).sum(1)
    u,z=bild(Q,True); u=u+[0,VERSATZ]; t=Ru.z(u); ziel=np.maximum(z,t+.007); drin=(u[:,0]>250)&(u[:,0]<660)&(u[:,1]>296); vi=np.array([cv2.pointPolygonTest(np.array(VA,np.float32).reshape(-1,1,2),(float(x),float(y)),True) for x,y in u]); a=np.clip((1-weg)*3,0,1)*drin*np.clip(1-vi/16,0,1); z2=z+(ziel-z)*a; print('Haut zurückgelegt Punkte',(z2>z+1e-4).sum(),'bis mm',(1000*(z2-z).max()).round(1)); return f.hz(u,z2)
px_=.00092
def kragen_anlegen(T,E,Q,k):
    """Die Innenkante des Kragens liegt am Hals an: oben 3 mm, zur Spitze offen. Die Außenkante bleibt auf der Weste. Im Bild verschiebt sich nichts."""
    _,zb,ke=zeichne([(E['P'],E['I'],[9,9,9])]); zb=np.where(ke>0,zb,np.nan); i=distance_transform_edt(np.isnan(zb),return_distances=False,return_indices=True); zb=gaussian_filter(zb[tuple(i)],1.5)
    for s,K,innen,sg in(('r',KR,[(354,304),(364,307),(368,319),(375,340),(386,360),(400,378),(413,397)],1),('l',KL,[(503,303),(505,320),(515,340),(528,360),(541,380),(552,397)],-1)):
        L=kurve(innen,2.); t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(L,axis=0),axis=1))]; t/=t[-1]; P=T['kragen-'+s][0]; u,z=bild(P,True); u=u+[0,VERSATZ]; zk=np.array([np.median(z[j]) for j in cKDTree(u).query(L,k=3)[1]]); zn=map_coordinates(zb,[L[:,1]-VERSATZ,L[:,0]+4*sg],order=1,mode='nearest')-np.interp(t,[0,.5,1],[.004,.008,.014]); hub=gaussian_filter(np.maximum(0,zn-zk)*np.interp(t,[0,.55,.85,1],[1,.9,.35,0]),4.,mode='nearest'); aussen=np.asarray(K,float); br=np.interp(t,[0,.2,.6,1],[7,13,27,36])
        for n in('kragen-'+s,'steg-'+s,'hemd'):
            P,I,U=T[n]; u,z=bild(P,True); u=u+[0,VERSATZ]; d,j=cKDTree(L).query(u); tg=np.gradient(L,axis=0); nr_=np.stack([tg[:,1],-tg[:,0]],1)*sg; e=((u-L[j])*nr_[j]).sum(1)/np.linalg.norm(nr_[j],axis=1); e=np.where(e<0,-e,0); w=np.clip(1-e/br[j],0,1); w=w*w*(3-2*w); w=w*(1. if n=='hemd' else .38); nah=(d<45)&(z<np.interp(j,np.arange(len(L)),zk)+.05)&(u[:,1]>299); z2=z+np.where(nah,hub[j]*w,0)+(.006 if n=='hemd' else 0)*np.where(nah,w,0)*(hub[j]>.004); T[n]=(np.where(nah[:,None],f.hz(u,z2),P),I,U); print('Kragen angelegt',n,'bis mm',round(1000*(z2-z).max(),1))
def nackenkragen(E,T,px):
    """Umlegekragen hinten: Steg am Hals hoch, Kante umgelegt, außen wieder herab. Enden treffen die vorderen Kragenblätter."""
    Pr,Pl=T['kragen-r'][0],T['kragen-l'][0]; ende=lambda P,x,y:P[np.hypot(*(bild(P)+[0,VERSATZ]-[x,y]).T).argmin()]; A,B=ende(Pr,349,308),ende(Pl,503,304); g_=E['gitter']; ph=E['ph']; mi=E['mi']
    wi=lambda p:np.arctan2(p[0]-mi(p[1])[0],-(p[2]-mi(p[1])[1])); a,b=wi(A),wi(B); hint=E['phF']+np.pi; wd=lambda x:(x+np.pi)%(2*np.pi)-np.pi; a_,b_=hint+wd(a-hint),hint+wd(b-hint); t=np.linspace(0,1,41); w=a_+(b_-a_)*t
    def rad(p,h):
        i=np.abs(wd(ph-p)).argmin(); s=g_[:,i]; o=s[:,1].argsort(); return np.hypot(np.interp(h,s[o,1],s[o,0])-mi(h)[0],np.interp(h,s[o,1],s[o,2])-mi(h)[1])
    hm=E['mitte'][1]+.030; hk=A[1]+(B[1]-A[1])*t; bu=np.sin(np.pi*t)**.5; hk=hk*(1-bu)+hm*bu; pro=[(-.034,.0045),(-.016,.0055),(-.003,.0070),(.0012,.0095),(-.001,.0125),(-.012,.0160),(-.024,.0205),(-.037,.0265)]
    X=np.zeros((len(pro),41,3))
    for j,(dh,dr) in enumerate(pro):
        for i in range(41): h=hk[i]+dh; r=rad(w[i],min(h,hk[i]-.004))+dr; m=mi(h); X[j,i]=[m[0]+r*np.sin(w[i]),h,m[1]-r*np.cos(w[i])]
        X[j]=np.stack([gaussian_filter(X[j,:,q],1.2,mode='nearest') for q in range(3)],1)
    for E_,i0,s_ in((A,0,1),(B,40,-1)):
        v=E_-X[3,i0]; l=np.clip(1-np.arange(41)/9,0,1)[::s_]; X+=(l*l*(3-2*l))[None,:,None]*v
    n=41; i=np.arange(n-1); F_=np.concatenate([np.concatenate([np.stack([n*z+i,n*z+n+i,n*z+i+1],1),np.stack([n*z+i+1,n*z+n+i,n*z+n+i+1],1)]) for z in range(len(pro)-1)]); P=X.reshape(-1,3); aus=np.zeros_like(P); aus[3*n:4*n,1]=1.
    for z in range(5,len(pro)): aus[z*n:(z+1)*n]=np.stack([np.sin(w),0*w,-np.cos(w)],1)
    F_=richte(P,F_,aus); l=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X[3],axis=0),axis=1))]; la=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X[:,20],axis=0),axis=1))]; return P,F_,np.stack([np.tile(l,len(pro)),np.repeat(la,n)],1)
if __name__=='__main__':
    J=json.load(open('pose.json')); G={n:np.array(v) for n,v in J['o'].items()}; T,Ru=baue(G); weste_ruhig(T); T=ohne_durchstich(T,G); a_=T['aermel-r']; T['aermel-r']=(glaetten(a_[0],a_[1],achselfeld(a_[0]),60),a_[1],a_[2]); ansatz_kuerzen(T); schulter_runden(T); print({k:len(v[1]) for k,v in T.items() if 'knopf' not in k},'zusammen',sum(len(v[1]) for v in T.values()))
    import pickle; d=lade(); k=d['netze']['Kopf']; import halsbau; Q=np.load('kopf_form.npy'); E=halsbau.baue(Q,Ru,k,G); NA=k['namen']; am=(k['gewicht']*np.isin(k['gelenk'].astype(int),[i for i,n in enumerate(NA) if n.startswith(('hand','lowerarm','unterarm','thumb','index','middle','ring','pinky'))])).sum(1); alt=halsbau.rumpfhaut(k,am<.2); Q[alt]=E['mitte']; np.save('alte-haut.npy',alt); kragen_anlegen(T,E,Q,k); T['kragen-h']=nackenkragen(E,T,px_); Q=kraeftig(gelenk(manschette(gelenk(Q,T,k),T,k),T,k),k); Q=unter_stoff(hand_glatt(Q,k),T,k); np.save('kopf_fertig.npy',Q); pickle.dump({n:E[n] for n in('P','I','U','K','nu')},open('hals.pkl','wb')); pickle.dump(T,open('kleid.pkl','wb')); print('Rumpftiefe links',Ru.z([(600,340),(620,400),(640,450),(648,560)]).round(3))
    teile=[(v[0],v[1],licht(v[0],v[1],FARBE[n.split('-')[0]])) for n,v in T.items()]+[(E['P'],E['I'],licht(E['P'],E['I'],[120,150,210])),(Q,k['index'],licht(Q,k['index'],[120,150,210]))]
    z=cv2.imread(C+'docs/bilder/zielbild/haltung-wirt.jpg'); zz=np.zeros_like(z); zz[:1024-VERSATZ]=z[VERSATZ:]; im,_,ke=zeichne(teile)
    a=np.where((ke>0)[...,None],im,zz)[:,:900]; cv2.imwrite('kleid.jpg',np.hstack([zz[:,80:820],a[:,80:820]]+[zeichne(teile,B=1100,proj=f.dreh(G,g))[0][:,250:1050] for g in(-30,30)]+[zeichne(teile,B=1500,proj=f.dreh(G,g))[0][:,200:1400] for g in(-75,80,150,210)]))
