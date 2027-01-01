from kam import *
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Ro
d=lade(); k=d['netze']['Kopf']; P,I=k['punkte'],k['index']; na=k['namen']; inv=np.array(k['invers']).reshape(-1,4,4).transpose(0,2,1)
K={n:np.array(v).reshape(4,4).T for n,v in d['knochen'].items()}
# Kopfraum = Bindung: Punkte, die ganz am Kopf hängen
h=na.index('Head'); M=K['Head']@inv[h]; B=(np.c_[P,np.ones(len(P))]@np.linalg.inv(M).T)[:,:3]
w=(k['gewicht']*(k['gelenk'].astype(int)==h)).sum(1); print('Kopfpunkte',(w>.99).sum(),B[w>.99].min(0),B[w>.99].max(0))
u,z=bild(P,True); u=u+[0,VERSATZ]
_,zb,_=zeichne([(P,I,[255,255,255])])
sicht_=np.array([0<=int(round(a[0]))<1536 and 0<=int(round(a[1]-VERSATZ))<1024 and q<zb[int(round(a[1]-VERSATZ)),int(round(a[0]))]+.012 for a,q in zip(u,z)])
def pick(x,y):
    a=np.where(sicht_&(w>.9),np.hypot(u[:,0]-x,u[:,1]-y),1e9); return a.argmin()
def spiegel(i):
    q=B[i]*[-1,1,1]; a=np.where(w>.9,np.linalg.norm(B-q,axis=1),9); return a.argmin()
ra,ri,mu,fl=pick(384,197),pick(415,191),pick(422,290),pick(428,236)
paare=[('Auge r außen',ra,(369,225),1),('Auge r innen',ri,(404,214),1),('Auge l innen',spiegel(ri),(440,206),1),('Auge l außen',spiegel(ra),(480,193),1),
 ('Nasenflügel r',fl,(413,251),1),('Nasenflügel l',spiegel(fl),(464,240),1),('Mund r',mu,(419,296),1),('Mund l',spiegel(mu),(484,276),1),('Nasensteg',pick(444,234),(437,256),1),
 ('Ohr r oben',pick(320,214),(306,239),.5),('Ohr r unten',pick(353,295),(341,305),.5),('Kinn',pick(436,345),(445,338),.6)]
idx=np.array([p[1] for p in paare]); Z=np.array([p[2] for p in paare],float); g=np.array([p[3] for p in paare])
H0=K['Head'][:3,3]; q0=B[idx]; c=inv[h]; kopfort=np.linalg.inv(c)[:3,3]
D0=Ro.from_matrix(M[:3,:3])
def f(x,s=1):
    D=Ro.from_rotvec(x[:3])*D0; return (q0-kopfort)*x[6]@D.as_matrix().T+H0+x[3:6]
def rest(x): return np.r_[((bild(f(x))+[0,VERSATZ]-Z)*g[:,None]).ravel(),x[3:6]/.02*1.,(x[6]-1)/.004]
for frei in (False,True):
    r=least_squares(lambda y:rest(np.r_[y,1.]) if not frei else rest(y),np.zeros(6) if not frei else np.r_[np.zeros(6),1],loss='soft_l1',f_scale=6)
    x=r.x if frei else np.r_[r.x,1.]; e=bild(f(x))+[0,VERSATZ]-Z
    print('Drehung Grad',np.degrees(np.linalg.norm(x[:3])).round(1),np.degrees(x[:3]).round(1),'Versatz mm',(x[3:6]*1000).round(1),'Maß',x[6].round(3))
    for p,a in zip(paare,e): print('  ',p[0],a.round(1))
np.save('kopflage.npy',x); D=Ro.from_rotvec(x[:3])*D0; Mn=np.eye(4); Mn[:3,:3]=D.as_matrix(); Mn[:3,3]=H0+x[3:6]-D.as_matrix()@kopfort
Q=P.copy(); mm=w>.0; neu=(np.c_[B,np.ones(len(B))]@Mn.T)[:,:3]; Q=P+(neu-P)*w[:,None]
im,_,ke=zeichne([(Q,I,licht(Q,I,[150,175,215]))]); zi=cv2.imread(C+'docs/bilder/zielbild/haltung-wirt.jpg'); zz=np.zeros_like(zi); zz[:1024-VERSATZ]=zi[VERSATZ:]
mi=np.where((ke>0)[...,None],zz*.5+im*.5,zz).astype(np.uint8); o=np.hstack([a[40:350,250:560] for a in (zz,mi,im)]); cv2.imwrite('kopflage.jpg',cv2.resize(o,None,fx=2.4,fy=2.4,interpolation=cv2.INTER_CUBIC))
print('--- Tiefe fest')
for dz in (.05,.07,.09,.11):
    for ms in (1.,.97,.94):
        g1=lambda y:np.r_[((bild(f(np.r_[y[:5],dz,ms]))+[0,VERSATZ]-Z)*g[:,None]).ravel(),y[3:5]/.05]
        r=least_squares(g1,np.zeros(5),loss='soft_l1',f_scale=6); e=bild(f(np.r_[r.x,dz,ms]))+[0,VERSATZ]-Z
        print(dz,ms,'mittl. Fehler px',np.hypot(*e.T).mean().round(1),'Drehung',np.degrees(r.x[:3]).round(1),'xy mm',(r.x[3:5]*1000).round(0))
