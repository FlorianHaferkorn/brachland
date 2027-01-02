"""Farb- und Formkarte des Tresenkleids ohne Bildinhalt des Zielbilds.
Gewebe: CC0-Scans (rough_linen, poly_wool_herringbone) aus public/figuren/held/schneider. Falten: gesetzte Linien,
verformen das Netz. Schattierung: Verdeckung und Himmelslicht des Fensters, aus der eigenen Form gerechnet. Hals: Haut
aus dem Kopfbild des Wirts. Aus dem Zielbild stammen nur abgelesene Linienlagen und ein Mittelwert je Stoff (mittel.json)."""
from kam import *
import pickle, os, sys, time
from scipy.ndimage import gaussian_filter as gf, distance_transform_edt, map_coordinates as mc
from PIL import Image
B=2048; MM=.00072; t0=time.time()
T=pickle.load(open('kleid.pkl','rb')); d=lade(); kopf=np.load('kopf_fertig.npy'); k=d['netze']['Kopf']; KI=k['index']
srgb=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.maximum(a,1e-9)**(1/2.4)-.055); lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
GRU={'weste':0,'hemd':1,'kragen':1,'steg':1,'umschlag':1,'aermel':1,'knopf':2,'tuch':3}
na=list(T); GR={}
ECKE={}
for n in na: U=T[n][2]/MM; lo=ECKE[n]=U.min(0); T[n]=(T[n][0],T[n][1],U-lo); GR[n]=np.ceil(U.max(0)-lo).astype(int)+1
ORT={}; eb=[]
for n in sorted(na,key=lambda n:-GR[n][1]):
    w,hh=GR[n]; frei=next((e for e in eb if e[0]+w+4<=B and hh<=e[2]),None)
    if frei is None: frei=[4,(eb[-1][1]+eb[-1][2]+6) if eb else 4,hh]; eb.append(frei)
    ORT[n]=(frei[0],frei[1]); frei[0]+=w+6
assert eb[-1][1]+eb[-1][2]<=B
import ctypes
_L=ctypes.CDLL(W+'rast.dylib'); _z=lambda a:a.ctypes.data_as(ctypes.c_void_p); _n=ctypes.c_long
def rast(I,U,E,B,H,aus,ma):
    I,U,E=np.ascontiguousarray(I,np.int64),np.ascontiguousarray(U,float),np.ascontiguousarray(E,float); _L.rast(_z(I),_n(len(I)),_z(U),_z(E),_n(E.shape[1]),_n(B),_n(H),_z(aus),_z(ma))
def vorderseite(I,U):
    """Umgeschlagene Ränder liegen gespiegelt auf dem Stoff der Vorderseite und dürfen sie beim Füllen nicht überschreiben."""
    a=np.cross(U[I[:,1]]-U[I[:,0]],U[I[:,2]]-U[I[:,0]]); return I[a*np.sign(a.sum())>0]
def tiefe(I,P,n,zb):
    I,P=np.ascontiguousarray(I,np.int64),np.ascontiguousarray(P,float); _L.tiefe(_z(I),_n(len(I)),_z(P),_n(n),_z(zb))
# ---- gesetzte Falten in Spielbild-Punkten: Linie, Halbbreite mm, Höhe mm (negativ: Kehle)
F={'aermel-r':[([(172,473),(222,490),(288,457)],9,3.5),([(197,398),(247,432),(297,440)],10,3.5),([(205,323),(255,373),(301,423)],10,3.5),([(262,340),(290,400),(322,470)],9,2.5)],
 'aermel-l':[([(655,400),(690,450),(715,500)],9,3.5),([(650,500),(685,530),(718,545)],9,4),([(655,560),(695,575),(728,577)],9,4.5),([(660,600),(700,615),(742,612)],9,4),([(668,640),(705,650),(748,640)],8,3.5),([(660,345),(680,400),(695,460)],9,2.5)],
 'weste':[([(355,740),(422,761),(486,767)],4,1.6),([(356,753),(422,774),(485,780)],3,-1.2),([(592,540),(645,515)],4,1.5),([(594,552),(646,527)],3,-1.1),([(318,623),(338,707),(355,823)],2.5,-1.),([(607,560),(618,650),(640,760)],2.5,-.9),([(300,690),(345,700),(395,690)],13,2.5),([(305,790),(360,800),(420,830)],14,2.5),([(600,620),(625,690),(640,720)],12,2.5),([(345,330),(355,400),(375,480)],14,1.5)],
 'hemd':[([(504,505),(520,560),(545,650),(570,740),(592,830)],3,-1.),([(470,500),(490,560),(515,650),(540,740),(562,830)],3,-.9),([(445,440),(470,500),(490,545)],8,2.5),([(545,520),(560,600),(590,690)],9,3),([(500,620),(530,640),(570,630)],9,2.),([(520,710),(550,730),(590,715)],9,2.2)]}
# Begleitfalten: dünner Nebenwurf neben jeder großen Ärmelfalte, dazu Knitter an Armbeuge und Manschette
F['aermel-r']+=[([(300,455),(268,486),(226,506)],6,1.8)]
# Knicke am rechten Ellbogen, Linien in Zielbildpunkten abgelesen: scharfe Kehle, auf der Seite zum Handgelenk ein steiler Grat, der weich ausläuft. Linie, Kehle mm, Grat mm, Breite
KN={'aermel-r':[([(168,540),(186,524),(208,512),(240,516),(272,530),(298,552)],3.5,4.5,1.),([(143,630),(168,615),(200,605),(232,602),(262,608),(288,622)],4.5,5.,1.),([(130,672),(152,658),(178,649),(206,645),(240,643),(268,640)],3.5,4.,.8),
  ([(122,684),(146,675),(180,668),(214,671),(244,686),(264,702)],5.,4.,.8),([(109,716),(128,700),(150,690),(178,684),(206,686)],2.5,3.,.7),([(108,738),(128,724),(152,711),(178,705),(206,703),(232,708),(256,720)],5.5,4.5,.8),
  ([(110,770),(124,752),(146,734),(174,720),(205,714),(236,716),(260,725)],4.5,5.5,.9),([(150,815),(158,792),(170,772),(188,755),(212,742),(240,734),(266,735),(288,748)],2.,4.5,1.),([(228,805),(243,784),(262,767),(284,757),(306,757)],2.5,3.5,.8),
  ([(176,808),(204,804),(233,812)],3.,2.,.6),([(186,836),(212,825),(236,818)],2.5,3.,.7)]}
F['aermel-l']+=[([(742,596),(706,594),(672,580)],6,2.),([(752,655),(722,662),(690,656)],6,1.8)]
MANSCH={'aermel-r':56.,'aermel-l':50.}  # Breite der Manschette in mm, gemessen vom Saum
def linie(P,n=90):
    P=np.array(P,float); t=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; from scipy.interpolate import PchipInterpolator as pi
    return pi(t,P)(np.linspace(0,t[-1],n))
def kartenraum(n): return T[n][2]+np.array(ORT[n])
HO=np.zeros((B,B)); rng=np.random.default_rng(1844)
HANDORT=[kopf[(k['gewicht']*(k['gelenk'].astype(int)==k['namen'].index('hand_'+x))).sum(1)>.7].mean(0) for x in 'rl']
for n,li in F.items():
    P,I,_=T[n]; U=kartenraum(n); aus=np.zeros((B,B,6)); ma=np.zeros((B,B),bool); nn=normalen(P,I); rast(vorderseite(I,U),U.astype(float),np.c_[P,nn],B,B,aus,ma); yy,xx=np.nonzero(ma); p=aus[yy,xx,:3]; q=aus[yy,xx,3:]; u=bild(p); vorn=((AUGE-p)*q).sum(1)>0; from scipy.spatial import cKDTree
    ba=cKDTree(u[vorn]); yv,xv=yy[vorn],xx[vorn]; h=np.zeros((B,B))
    for L,b_,a_ in li:
        di,ix=ba.query(linie(L)); g=di<4; K=np.stack([xv[ix],yv[ix]],1)[g].astype(float)
        if len(K)<4: print('Linie ohne Fläche',n,L); continue
        K=np.stack([gf(K[:,i],3,mode='nearest') for i in(0,1)],1)
        x0,y0=np.maximum(K.min(0)-60,0).astype(int); x1,y1=np.minimum(K.max(0)+60,B-1).astype(int); X,Y=np.meshgrid(np.arange(x0,x1),np.arange(y0,y1)); D,j=cKDTree(K).query(np.stack([X,Y],-1)); D*=MM*1000; s_=j/(len(K)-1); taille=np.clip(np.minimum(s_,1-s_)/.28,0,1); taille=taille*taille*(3-2*taille)
        a_=a_*(1.55 if abs(a_)>=2 and n=='weste' else 1.35 if 'aermel' in n else 1.); welle=1+.25*np.sin(s_*7+rng.uniform(0,6)); bs=b_*(.85 if 'aermel' in n else 1.); prof=np.exp(-(D/bs)**2)-(.5*np.exp(-((D-1.9*bs)/(bs*.8))**2) if a_>2 else 0); h[y0:y1,x0:x1]+=a_*.001*prof*(taille*welle if abs(a_)>=2 else np.minimum(1,taille*3))
    for L,v_,r_,br in KN.get(n,[]):
        L=np.array(L,float)-[0,14]; di,ix=ba.query(linie(L)); g=di<4; K=np.stack([xv[ix],yv[ix]],1)[g].astype(float)
        if len(K)<8: print('Knick ohne Fläche',n,L[0]); continue
        from scipy.ndimage import median_filter as mf; K=np.stack([gf(mf(K[:,i],13,mode='nearest'),4,mode='nearest') for i in(0,1)],1); ri=K[0]-K[6]; ri/=np.linalg.norm(ri)+1e-9; vor=34; K=np.concatenate([K[0]+ri*np.arange(vor,0,-1)[:,None]*1.,K]); x0,y0=np.maximum(K.min(0)-60,0).astype(int); x1,y1=np.minimum(K.max(0)+60,B-1).astype(int); X,Y=np.meshgrid(np.arange(x0,x1),np.arange(y0,y1)); D,j=cKDTree(K).query(np.stack([X,Y],-1)); tg=np.gradient(K,axis=0); nr_=np.stack([-tg[:,1],tg[:,0]],1); nr_/=np.linalg.norm(nr_,axis=1,keepdims=True)+1e-9; nr_*=np.where(nr_[:,1:]<0,-1,1)
        x=((np.stack([X,Y],-1)-K[j])*nr_[j]).sum(-1); x=np.sign(x)*D*MM*1000/br; s_=j/(len(K)-1); ta=np.clip(np.minimum(s_/.10,(1-s_)/.25),0,1); ta=ta*ta*(3-2*ta); un=1+.22*np.sin(s_*9+rng.uniform(0,6))+.12*np.sin(s_*23+rng.uniform(0,6))
        prof=np.where(x>0,-1.5*v_*np.exp(-(x/2.8)**2)+2.1*r_*(1-np.exp(-(x/3.4)**2))*np.exp(-(x/12.)**1.6),-1.5*v_*np.exp(-(np.abs(x)/5.)**1.5)+.4*r_*np.exp(-((x+12)/6.)**2)); h[y0:y1,x0:x1]+=gf(.001*prof*ta*un,1.6)
    # Unruhe des getragenen Stoffs, keine Falte ist gerade
    if n!='hals': r=rng.normal(size=(B,B)); r=gf(r,(9,16)); h+=r/r.std()*(.0006 if 'aermel' in n else .00035)
    if n in MANSCH:  # Die Manschette liegt als doppelte Lage auf dem eingereihten Ärmel: glatt, mit Kante, Steppnaht und kleinen Reihfalten davor
        UT=T[n][2]; ax=int(np.argmax(np.abs(np.corrcoef(np.c_[UT,np.linalg.norm(P-HANDORT[0 if n[-1]=='r' else 1],axis=1)].T)[2,:2]))); hw=HANDORT[0 if n[-1]=='r' else 1]; en=UT[np.argsort(np.linalg.norm(P-hw,axis=1))[:40],ax].mean(); ende=UT[:,ax].max() if en>UT[:,ax].mean() else UT[:,ax].min()
        lg=np.abs((xx if ax==0 else yy)-ORT[n][ax]-ende)*MM*1000; qu=(yy if ax==0 else xx)*MM*1000; w_=MANSCH[n]; auf=1/(1+np.exp((lg-w_)/.5)); reih=.0007*np.clip(np.sin(qu*.30+1.7*np.sin(qu*.11))-.45,0,1)*np.exp(-np.maximum(0,lg-w_)/16.)*(1-auf); stich=np.exp(-((lg-w_+4.)/.5)**2)+np.exp(-((lg-4.)/.5)**2)
        v_=h[yy,xx]; h[yy,xx]=v_*(1-.85*auf)+.0024*auf+reih-.0008*stich; print('Manschette',n,'Achse',ax,'Anteil',auf.mean().round(2))
    HO[ma]=h[ma]
# Abgesteppte Kanten: Weste und Kragen
def naht(n,breit,hoch,fest=None):
    U=kartenraum(n); ma=np.zeros((B,B),bool); aus=np.zeros((B,B,1)); rast(vorderseite(T[n][1],U),U.astype(float),np.zeros((len(U),1)),B,B,aus,ma); D=distance_transform_edt(ma)*MM*1000; stufe=1/(1+np.exp((D-breit)/.35)); stich=np.exp(-((D-breit+1.2)/.5)**2)*.5; HO[ma]+=((stufe-stich)*hoch*.001)[ma]
for n in('weste','kragen-r','kragen-l','umschlag-r','umschlag-l'): naht(n,5. if n=='weste' else 4.,.7 if n=='weste' else .22)
# ---- Falten verformen das Netz
for n in F:
    P,I,U0=T[n]; U=kartenraum(n); nn=normalen(P,I); _,gl=np.unique((P*2e4).round().astype(int),axis=0,return_inverse=True); gl=gl.ravel(); nz=np.stack([np.bincount(gl,nn[:,j]) for j in range(3)],1)[gl]; nz/=np.maximum(np.linalg.norm(nz,axis=1,keepdims=True),1e-9)
    nz*=np.sign((nz*(P-P.mean(0))).sum(1).mean()) if 'aermel' in n else 1; h=mc(gf(HO,4.6)*1.45 if n=='aermel-r' else gf(HO,5.),[U[:,1],U[:,0]],order=1); h=(np.bincount(gl,h)/np.bincount(gl))[gl]; h*=~np.isin((P*2e4).round().astype(int)@[1,100003,1000003],np.concatenate([(T[x][0]*2e4).round().astype(int)@[1,100003,1000003] for x in na if x!=n])); Q=P+nz*h[:,None]; Q[:,1]=np.maximum(Q[:,1],np.minimum(P[:,1],Y0+.0012)); T[n]=(Q,I,U0); print('Falten',n,'mm',round(1000*h.min(),1),round(1000*h.max(),1))
orig=pickle.load(open('kleid.pkl','rb')); pickle.dump({n:(T[n][0],T[n][1],orig[n][2]) for n in na},open('kleid-falten.pkl','wb'))
# ---- Himmelslicht: Sicht in 96 Richtungen, Fenster links vorn heller
HS=pickle.load(open('hals.pkl','rb')); allP=[kopf]+[T[n][0] for n in na]+[HS['P']]; allI=[KI]+[T[n][1] for n in na]+[HS['I']]; off=np.cumsum([0]+[len(p) for p in allP]); PP=np.concatenate(allP); NN=np.concatenate([normalen(p,i) for p,i in zip(allP,allI)]); II=np.concatenate([i+o for i,o in zip(allI,off)])
_,gl=np.unique((PP*2e4).round().astype(int),axis=0,return_inverse=True); gl=gl.ravel(); PL=np.array([[-1.5,Y0,-.62],[1.5,Y0,-.62],[1.5,Y0,-.28],[-1.5,Y0,-.28]]); PA=np.concatenate([PP,PL]); IA=np.concatenate([II,np.array([[0,1,2],[0,2,3]])+len(PP)])
m=96; i=np.arange(m)+.5; ph=np.pi*(1+5**.5)*i; cz=1-2*i/m; R_=np.stack([np.cos(ph)*np.sqrt(1-cz**2),cz,np.sin(ph)*np.sqrt(1-cz**2)],1); R_=R_[R_[:,1]>-.35]; FE=np.array([.70,.38,-.60]); FE/=np.linalg.norm(FE); E=np.zeros(len(PP)); G=0; n_=640; mi=PP.mean(0)
for r in R_:
    a=np.cross(r,[0,1,0] if abs(r[1])<.9 else [1,0,0]); a/=np.linalg.norm(a); b=np.cross(r,a); q=PA-mi; v=np.stack([(q@a)*n_/1.5+n_/2,(q@b)*n_/1.5+n_/2,-(q@r)],1); zb=np.full((n_,n_),1e9); tiefe(IA,v,n_,zb)
    c_=(NN@r); w=.35+1.9*max(0,r@FE)**2; x=np.clip(v[:len(PP),0].round().astype(int),0,n_-1); y=np.clip(v[:len(PP),1].round().astype(int),0,n_-1); fr=1/(1+np.exp((v[:len(PP),2]-zb[y,x]-.006)/.0015)); E+=w*fr*np.maximum(c_,0); G+=w
Em=np.zeros(gl.max()+1); np.maximum.at(Em,gl,E); E=Em[gl]/G*4; np.save('himmel.npy',E[:len(kopf)]); np.save('himmel-hals.npy',E[len(PP)-len(HS['P']):]); print('Himmel',np.percentile(E,[5,50,95]).round(2),'s',round(time.time()-t0,1))
# ---- Karte füllen
FA=np.zeros((B,B,3)); N=np.zeros((B,B,3)); N[...,2]=1; MA=np.zeros((B,B),bool); ZU=np.zeros((B,B),np.uint8); EK=np.ones((B,B)); PX=np.full((B,B,2),-1.); TEIL=np.full((B,B),-1); INNEN=np.zeros((B,B),bool)
def scan(n,cm):
    a=np.array(Image.open(C+f'public/figuren/held/schneider/{n}.webp').convert('RGBA').resize((int(cm*10/(MM*1000)),)*2,Image.LANCZOS)).astype(float); return a[...,0]/128,(a[...,1]-128)/127,(a[...,2]-128)/127
LE,WO=scan('leinen',27.1),scan('wollkoeper',27.3)
def hautkachel(n=256):
    a=lin(cv2.imread('kopfbild.png')[1420:1700,720:880,::-1].astype(float)/255); l=a@[.2126,.7152,.0722]; f_=l/gf(l,14)-1; h,b=f_.shape; X=np.zeros((n,n)); hh=min(h,n); X[:hh,:b]=(f_[:hh]-f_.mean())*np.hanning(hh)[:,None]*np.hanning(b)[None]; r=np.random.default_rng(4).normal(size=(n,n)); Y=np.real(np.fft.ifft2(np.fft.fft2(X)*np.exp(1j*np.angle(np.fft.fft2(r))))); return 1+Y/Y.std()*min(f_.std(),.06)
MI=json.load(open('mittel.json'))
for n,o in zip(na,off[1:]):
    P,I,_=T[n]; U=kartenraum(n); aus=np.zeros((B,B,4)); ma=np.zeros((B,B),bool); rast(vorderseite(I,U),U.astype(float),np.c_[P,E[o:o+len(P)]],B,B,aus,ma); yy,xx=np.nonzero(ma); g=GRU[n.split('-')[0]]; MA|=ma; ZU[ma]=g+1; TEIL[ma]=na.index(n); INNEN[yy,xx]=('aermel' in n)&(yy>U[:,1].max()-.031/MM); PX[yy,xx]=bild(aus[yy,xx,:3]); u=PX[yy,xx]; EK[yy,xx]=aus[yy,xx,3]
    f=np.ones(len(yy)); nx=np.zeros(len(yy)); ny=np.zeros(len(yy)); ton=np.ones((len(yy),3)); mx,my=xx*MM*1000,yy*MM*1000
    if g in(0,1):
        s=WO if g==0 else LE; h_=s[0].shape[0]; a_=(yy%h_,xx%h_); f=1+(s[0][a_]-1)*(1.3 if g==0 else 1.6); nx,ny=s[1][a_]*.8,-s[2][a_]*.8
    if g==1:  # dichtes Fadenkaro, 3,8 mm, garngefärbt mit ungleich dicken Fäden
        fd=gf(np.random.default_rng(3).normal(size=(B,B)),(9,.7)); fd/=fd.std(); fq=gf(np.random.default_rng(4).normal(size=(B,B)),(.7,9)); fq/=fq.std(); fd,fq=fd[yy,xx],fq[yy,xx]; kx,ky=[np.cos(2*np.pi*(q+.1*np.sin(q*.31))/3.4) for q in(mx,my)]
        f*=(1+.115*kx*(1+.3*fd)+.025*fd)*(1+.10*ky*(1+.3*fq)+.025*fq); ton+=np.array([-.04,0,.06])*(kx+ky)[:,None]*.3
    if g==2: f*=.9
    if g==3:
        # Frottee als räumliches Korn: Es bleibt an der steilen Stelle unter den Fingern gleich fein, statt sich mit der Karte zu Strichen zu ziehen
        X=aus[yy,xx,:3]; lo_=X.min(0); dx=.0004; vol=gf(np.random.default_rng(9).normal(size=tuple(np.ceil((X.max(0)-lo_)/dx).astype(int)+3)).astype(np.float32),1.1); vol/=vol.std(); sch=np.zeros((B,B)); sch[yy,xx]=mc(vol,((X-lo_)/dx+1).T,order=1); fl=sch[yy,xx]; gy,gx=np.gradient(np.where(ma,sch,0)); gx,gy=np.clip(gx,-1,1),np.clip(gy,-1,1); f=1+.22*fl; nx,ny=-gx[yy,xx]*.6,-gy[yy,xx]*.6
        # Zwei gewebte Streifen, im Grundriss gerade: Sie laufen über die Kante weiter, statt auf der Karte zu verschwimmen
        band=np.zeros(len(yy)); ub=PX[yy,xx]+[0,VERSATZ]; fuss=lambda p:X[np.hypot(*(ub-p).T).argmin()][[0,2]]
        for p0,p1,hb in(((686,866),(722,808),5.),((712,878),(752,826),3.2)):
            a_,b_=fuss(p0),fuss(p1); r_=(b_-a_)/np.linalg.norm(b_-a_); D=np.abs((X[:,0]-a_[0])*r_[1]-(X[:,2]-a_[1])*r_[0])*1000; band=np.maximum(band,np.clip((hb-D+fl*.35)/.9,0,1)*.9)
        w=band[:,None]; ton=ton*(1-w)+np.array([.42,.58,.95])*w; ke=1.
        f=f*ke; f=f*.5+.5*np.minimum(f,1.15)
    fe=HO-gf(HO,6.); gy,gx=np.gradient(fe*(.72 if n=='aermel-r' else 1.)/MM/1000*1000); gx,gy=np.clip(gx,-.8,.8),np.clip(gy,-.8,.8); N[yy,xx,0]=nx-gx[yy,xx]; N[yy,xx,1]=ny-gy[yy,xx]
    FA[yy,xx]=np.array(MI[str(g)])*f[:,None]*ton
# Verdeckung in Kehlen feiner als das Netz
kehle=np.clip(1-np.maximum(0,gf(HO,6.)-gf(HO,1.))*200,.62,1); vo=(PX[...,0]>0)&(EK>.5); tie=EK/np.median(EK[vo&MA]); print('Licht vorn',np.percentile(EK[vo&MA],[10,50,90]).round(2))
ex=np.where(ZU==2,.4,.85); sch=np.ones((B,B)); [sch.__setitem__(TEIL==na.index(x),v) for x,v in(('aermel-l',.55),('kragen-r',1.7)) if x in na]; sch=np.where((ZU==2)&(TEIL==na.index('hemd'))&(PX[...,0]<374)&(PX[...,1]>440),.5,sch); sch=np.where(INNEN,.3,sch); kehle=kehle*gf(sch,2.); FA*=(np.clip(tie,.42,2.)**ex*kehle)[...,None]  # Hemd: nur ein Teil der Verdeckung steckt in der Farbe, den Rest macht das Licht im Spiel
# Brust und Kragen stehen im warmen Streulicht der Stube und kamen 5 bis 6 % zu rot an: nur den Farbton angleichen, die Helligkeit bleibt
ro=np.isin(TEIL,[j for j,x in enumerate(na) if x.startswith(('hemd','kragen','steg','umschlag'))])&(ZU==2); hell=np.array([.2126,.7152,.0722]); l0=FA[ro]@hell; FA[ro]*=[.955,1.,.965]; FA[ro]*=(l0/np.maximum(FA[ro]@hell,1e-9))[:,None]
i=distance_transform_edt(~MA,return_distances=False,return_indices=True); FA=FA[tuple(i)]; N=N[tuple(i)]; N/=np.linalg.norm(N,axis=-1,keepdims=True)
np.savez('stoff2.npz',ZU=ZU,PX=PX.astype(np.float32)); pickle.dump({n:kartenraum(n)/[B,B] for n in na},open('uva.pkl','wb'))
cv2.imwrite('farbe.png',(255*srgb(FA.clip(0,.9)))[...,::-1].round().astype(np.uint8)); cv2.imwrite('form-n.png',(127.5*(N*[1,-1,1])+127.5)[...,::-1].round().astype(np.uint8))
# ---- Hauttonkarte: ein Faktor für den Kopf, einer für die Hände, dazu dasselbe Himmelslicht
H=1024; aus=np.zeros((H,H,2)); ma=np.zeros((H,H),bool); nam=k['namen']; ha=(k['gewicht']*np.isin(k['gelenk'].astype(int),[j for j,x in enumerate(nam) if x.startswith(('hand','lowerarm','unterarm','thumb','index','middle','ring','pinky'))])).sum(1); rast(KI,(k['uv']*H).astype(float),np.c_[E[:len(kopf)],ha],H,H,aus,ma); e=aus[...,0]; md=np.median(e[ma&(e>.3)]); q=np.clip(e/md,.35,1.7)**.25; h=(aus[...,1]>.5)[...,None]; hk=np.where(h,np.array(MI['hand']),np.array(MI['kopf']))*q[...,None]
# Hände: fleckige Tiefen und Rötungen des eigenen Hautbilds zum mittleren Handton ziehen, Poren und Falten bleiben
at=lin(cv2.resize(cv2.imread('kopfbild.png'),(H,H),interpolation=cv2.INTER_AREA)[...,::-1].astype(float)/255); hm=(ma&h[...,0]); gw=gf(hm.astype(float),6.)+1e-6; we=np.stack([gf(at[...,j]*hm,6.)/gw for j in range(3)],-1); aus_=np.clip(np.median(at[hm],0)/np.maximum(we,1e-3),.55,1.9)**.8; hk=np.where(hm[...,None],hk*aus_,hk); i=distance_transform_edt(~ma,return_distances=False,return_indices=True); hk=np.stack([gf(hk[tuple(i)][...,j],2.) for j in range(3)],-1); cv2.imwrite('haut.png',(255*srgb((hk/4).clip(0,1)))[...,::-1].round().astype(np.uint8)); print('fertig s',round(time.time()-t0,1))
