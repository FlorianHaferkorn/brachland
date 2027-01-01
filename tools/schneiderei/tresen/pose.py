"""Haltung neu lösen: Kopf aus Gesichtspunkten, Hände aus Knöchel-, Mittelgelenk- und Kuppenpunkten mit Auflage."""
from kam import *
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation as Ro
d=lade(); k=d['netze']['Kopf']; NA=k['namen']; INV=np.array(k['invers']).reshape(-1,4,4).transpose(0,2,1)
BIND=np.array(k['bind']).reshape(4,4).T
ORT={n:np.linalg.inv(INV[i])[:3,3] for i,n in enumerate(NA)}
V=json.load(open(os.path.dirname(os.path.abspath(__file__))+'/ausgang.json'))['loesung']
D0={n:Ro.from_quat(q) for n,q in V['dreh'].items()}
FI=['index','middle','ring','pinky']
def eltern(n):
    if n=='pelvis': return None
    t={'spine_01':'pelvis','spine_02':'spine_01','spine_03':'spine_02','neck_01':'spine_03','Head':'neck_01'}
    if n in t: return t[n]
    for s in 'rl':
        if n=='clavicle_'+s: return 'spine_03'
        if n=='upperarm_'+s: return 'clavicle_'+s
        if n=='lowerarm_'+s: return 'upperarm_'+s
        if n=='hand_'+s: return 'lowerarm_'+s
        if n=='thigh_'+s: return 'pelvis'
        if n=='calf_'+s: return 'thigh_'+s
        if n=='foot_'+s: return 'calf_'+s
        for f in FI+['thumb']:
            if n==f'{f}_01_{s}': return 'hand_'+s
            if n==f'{f}_02_{s}': return f'{f}_01_{s}'
            if n==f'{f}_03_{s}': return f'{f}_02_{s}'
            if n==f'{f}_04_leaf_{s}': return f'{f}_03_{s}'
    return '?'
KN=[n for n in ['pelvis','spine_01','spine_02','spine_03','neck_01','Head']+[a+s for s in('_r','_l') for a in ['clavicle','upperarm','lowerarm','hand']+[f'{f}_0{i}' for f in FI+['thumb'] for i in(1,2,3)]+[f+'_04_leaf' for f in FI+['thumb']]] if n in ORT]
import re,sys
OFF={}; DEHN={}
def dehnung(r,l,q,h=None,quer=None):
    """Streckung l entlang r, q quer dazu; mit quer eigene Breite entlang dieser Achse."""
    r=r/np.linalg.norm(r); M=q*np.eye(3)+(l-q)*np.outer(r,r)
    if quer is not None: c=quer[1]-(quer[1]@r)*r; c/=np.linalg.norm(c); M+=(quer[0]-q)*np.outer(c,c)
    return M
def strecken(mass):
    for s in 'rl':
        ha=ORT['middle_01_'+s]-ORT['hand_'+s]; qa=ORT['index_01_'+s]-ORT['pinky_01_'+s]
        M=dehnung(ha,mass*94/108,mass*.92,quer=(mass*58/75,qa)); DEHN['hand_'+s]=M; DEHN['lowerarm_'+s]=dehnung(ORT['hand_'+s]-ORT['lowerarm_'+s],1.,.82)
        for f in FI+['thumb']: OFF[f'{f}_01_{s}']=M@(ORT[f'{f}_01_{s}']-ORT['hand_'+s])
        for f,L in dict(index=(42,25,20),middle=(46,29,21),ring=(43,27,21),pinky=(34,20,19),thumb=(0,0,0)).items():
            for i in(1,2,3):
                a,b=gl(f,i,s),gl(f,i+1,s); r=ORT[b]-ORT[a]; n=np.linalg.norm(r)*1000; l=mass*(L[i-1]/n if L[i-1] else .95); DEHN[a]=dehnung(r,l,mass*BREIT); OFF[b]=DEHN[a]@r
BREIT=.95
MASS=float(sys.argv[1]) if len(sys.argv)>1 else .86
def fk(D,p,hm=True):
    o={'pelvis':np.asarray(p,float)}
    for n in KN[1:]:
        e=eltern(n); D.setdefault(n,D[e]); o[n]=o[e]+D[e].apply(OFF[n] if hm and n in OFF else ORT[n]-ORT[e])
    return o
if __name__=='__main__' and False: pass
O0=fk(dict(D0),V['becken'],False)
GW={n:np.array(v).reshape(4,4).T[:3,3] for n,v in d['knochen'].items()}
print('FK gegen Spiel mm',{n:round(1000*np.linalg.norm(O0[n]-GW[n]),1) for n in('pelvis','spine_03','Head','upperarm_r','lowerarm_r','hand_r','middle_02_r','hand_l','middle_02_l')})
def ruecken(s):
    f=ORT['middle_01_'+s]-ORT['hand_'+s]; q=ORT['index_01_'+s]-ORT['pinky_01_'+s]; h=np.cross(f,q)*(1 if s=='r' else -1); return h/np.linalg.norm(h)
H={s:ruecken(s) for s in 'rl'}
def gl(f,i,s): return f'{f}_04_leaf_{s}' if i==4 else f'{f}_0{i}_{s}'
strecken(MASS)
BD={}  # Beugeachse und Ruhebeugung je Finger in der Bindung
for s in 'rl':
    for f in FI:
        r=[ORT[gl(f,i+1,s)]-ORT[gl(f,i,s)] for i in(1,2,3)]; BD[f,s]=np.cross(H[s],r[0]); BD[f,s]/=np.linalg.norm(BD[f,s])
        if (f,s) in(('index','r'),('middle','r')): print(f,s,'Glieder mm',[round(1000*np.linalg.norm(x)) for x in r],'Hand',round(1000*np.linalg.norm(ORT['middle_01_r']-ORT['hand_r'])),'Breite',round(1000*np.linalg.norm(ORT['index_01_r']-ORT['pinky_01_r'])))
# Ziel: Gesicht
lage=np.load('kopflage.npy'); HK=Ro.from_matrix((np.array(d['knochen']['Head']).reshape(4,4).T@INV[NA.index('Head')])[:3,:3]); KOPFD=Ro.from_rotvec(np.radians([-8.9,3.0,-6.9]))*HK; KOPFO=GW['Head']+[.029,.011,.07]
ZR={'index':((478,848),(512,889),(517,944)),'middle':((458,855),(486,909),(483,949)),'ring':((432,868),(456,917),(456,949)),'pinky':((409,886),(425,922),(431,943))}
ZL={'index':((729,747),(730,779),(724,822)),'middle':((757,749),(757,785),(738,832)),'ring':((778,764),(778,792),(754,834)),'pinky':((795,777),(796,798),(777,827))}
HR={'index':.046,'middle':.043,'ring':.036,'pinky':.027}; HL={'index':.070,'middle':.070,'ring':.064,'pinky':.055}
par=[]; 
def P(n,w,v0=0.): par.append((n,w,v0))
for a in 'xyz': P('t'+a,.08)
for a in 'xyz': P('sp'+a,np.radians(5))
for i_ in(1,2,3): P(f'vb{i_}',np.radians(9)); P(f'vs{i_}',np.radians(6))
P('nk',np.radians(10)); P('pz',.10)
for s in 'rl':
    for a in 'xyz': P(f'cl{a}_{s}',np.radians(5))
    for a in 'xyz': P(f'ob{a}_{s}',np.radians(50))
    for a in 'xyz': P(f'un{a}_{s}',np.radians(50))
    for a in 'xyz': P(f'ha{a}_{s}',np.radians(60))
    for f in FI:
        P(f'm_{f}_{s}',np.radians(22),np.radians(25)); P(f's_{f}_{s}',np.radians(7)); P(f'q_{f}_{s}',np.radians(14),np.radians(45)); P(f'e_{f}_{s}',np.radians(7),np.radians(25))
for s in 'rl':
    for a in 'xyz': P(f'da{a}_{s}',np.radians(22))
    P(f'dq_{s}',np.radians(20))
NP=[p[0] for p in par]; WE=np.array([p[1] for p in par]); X0=np.array([p[2] for p in par])
QUER=D0['spine_03'].apply([1.,0,0]); QUER[1]=0; QUER/=np.linalg.norm(QUER); VORN=np.cross(QUER,[0,1,0]); VORN*=np.sign(VORN@D0['spine_03'].apply([0,0,-1.]))
if (Ro.from_rotvec(QUER*.1).apply([0,1.,0])@VORN)<0: QUER=-QUER   # positiv: nach vorn beugen
NEIG=[('pelvis','spine_01',20.),('spine_01','spine_02',15.),('spine_02','spine_03',14.),('spine_03','neck_01',2.),('neck_01','Head',38.)]
def neigung(o,a,b): e=o[b]-o[a]; return np.degrees(np.arctan2(e@VORN,e[1]))
def schluessel(D):
    i=D['spine_03'].inv(); return {s:(i*D['clavicle_'+s]).as_euler('YXZ',degrees=True) for s in 'rl'}
def stelle(x):
    v=dict(zip(NP,x)); r=lambda k,s='': Ro.from_rotvec([v[f'{k}{a}{s}'] for a in 'xyz']); D={}
    D['pelvis']=D0['pelvis']
    D['pelvis']=Ro.from_rotvec(QUER*v['vb1']*.5)*D0['pelvis']
    for i,n in enumerate(['spine_01','spine_02','spine_03'],1): D[n]=Ro.from_rotvec(r('sp').as_rotvec()*i/3+QUER*v[f'vb{i}']+VORN*v[f'vs{i}'])*D0[n]
    D['Head']=KOPFD; D['neck_01']=Ro.from_rotvec(QUER*v['nk'])*Ro.from_rotvec((KOPFD*D['spine_03'].inv()).as_rotvec()*.5)*D['spine_03']
    S=D['spine_03']*D0['spine_03'].inv()
    for s in 'rl':
        D['clavicle_'+s]=r('cl','_'+s)*S*D0['clavicle_'+s]; D['upperarm_'+s]=r('ob','_'+s)*D0['upperarm_'+s]; D['lowerarm_'+s]=r('un','_'+s)*D0['lowerarm_'+s]; D['hand_'+s]=r('ha','_'+s)*D0['hand_'+s]
        for f in FI:
            q=D['hand_'+s]*Ro.from_rotvec(H[s]*v[f's_{f}_{s}']); w=0
            for i,kk in enumerate('mqe',1): w+=v[f'{kk}_{f}_{s}']; D[gl(f,i,s)]=q*Ro.from_rotvec(-VZ*BD[f,s]*w)
        da=r('da','_'+s); B=D['hand_'+s]*D0['hand_'+s].inv()
        for i in(1,2,3): D[gl('thumb',i,s)]=B*Ro.from_rotvec(D0['hand_'+s].apply(da.as_rotvec()))*D0[gl('thumb',i,s)]
    return D,fk(D,np.array(V['becken'])+[v['tx'],v['ty'],v['tz']+v['pz']])
# Vorzeichen: Beugung führt die Kuppe zur Handfläche
VZ=1; _t=Ro.from_rotvec(-BD['middle','r']*.5).apply(ORT['middle_02_r']-ORT['middle_01_r'])@H['r']; VZ=1 if _t<0 else -1
zb=lambda q:bild(q)+[0,VERSATZ]
def rest(x,mit=False):
    D,o=stelle(x); a=[]
    def add(n,w,e): a.append((n,w,np.atleast_1d(np.asarray(e,float))))
    add('Kopf mm',1/2.5,1000*(o['Head']-KOPFO))
    for a_,b_,z_ in NEIG: add(f'Neigung {a_}',1/4,neigung(o,a_,b_)-z_)
    for s,w_ in schluessel(D).items(): add('Schlüsselbein '+s,8.,[max(0,abs(w_[0])-9.7),max(0,abs(w_[2])-4.7)])
    for s,Z,hh in(('r',ZR,HR),('l',ZL,HL)):
        h=D['hand_'+s].apply(H[s])
        for f in FI:
            add(f'MCP {f} {s}',1/4,zb(o[gl(f,1,s)]+.011*MASS*h)-Z[f][0]); add(f'PIP {f} {s}',1/4,zb(o[gl(f,2,s)]+.008*MASS*D[gl(f,1,s)].apply(H[s]))-Z[f][1]); add(f'Kuppe {f} {s}',1/4,zb(o[gl(f,4,s)])-Z[f][2])
            add(f'Höhe MCP {f} {s} mm',1/4,1000*(o[gl(f,1,s)][1]-Y0-hh[f]))
        for f in FI:
            if s=='r': add(f'Auflage {f} r mm',1/1.5,1000*(o[gl(f,4,s)][1]-Y0-.008))
            else: add(f'Auflage {f} l mm',1/4,1000*(o[gl(f,4,s)][1]-Y0-.030))
    for n in('thumb_03_r','thumb_04_leaf_r'): add(n+' verdeckt',1/5,np.maximum(0,zb(o[n])-zb(o['index_02_r'])+[16,-4])); add(n+' Tiefe mm',1/4,1000*min(0,o[n][1]-Y0-.011))
    add('Daumen quer mm',1/8,1000*np.maximum(0,.022-np.linalg.norm(o['thumb_04_leaf_r']-o['index_03_r'])))
    add('Daumen l',1/4,zb(o['thumb_04_leaf_l'])-(684,800)); add('Daumen l Knöchel',1/5,zb(o['thumb_03_l'])-(688,778)); add('Daumen l Höhe mm',1/8,1000*(o['thumb_04_leaf_l'][1]-Y0-.028))
    add('Handgelenk r',1/6,zb(o['hand_r'])-(338,824)); add('Handgelenk r Höhe mm',1/5,1000*(o['hand_r'][1]-Y0-.034))
    add('Handgelenk l',1/6,zb(o['hand_l'])-(729,722)); add('Ellbogen r',1/10,zb(o['lowerarm_r'])-(165,760)); add('Ellbogen r Höhe mm',1/8,1000*(o['lowerarm_r'][1]-Y0-.052))
    add('Ellbogen l',1/12,zb(o['lowerarm_l'])-(700,632)); add('Schulter r',1/14,zb(o['upperarm_r'])-(268,395)); add('Schulter l',1/8,zb(o['upperarm_l'])-(612,392))
    return a if mit else np.r_[np.concatenate([w*e for _,w,e in a]),(x-X0)/WE]
if __name__=='__main__':
    best=None; rng=np.random.default_rng(3)
    for lauf in range(1):
        st=X0.copy()
        if lauf:
            for i,n in enumerate(NP):
                if n[:2] in('ob','un','ha'): st[i]+=rng.normal(0,np.radians(22))
        r=least_squares(rest,st,loss='linear',x_scale=WE,max_nfev=60); r=least_squares(rest,r.x,loss='soft_l1',f_scale=3,x_scale=WE,max_nfev=80); print('Lauf',lauf,round(r.cost,1))
        if best is None or r.cost<best.cost: best=r
    x=best.x; np.save('pose.npy',x)
    for n,w,e in rest(x,True):
        if np.abs(e*w).max()>1: print(n,e.round(1))
    v=dict(zip(NP,x))
    for s in 'rl': print(s,{f:[round(np.degrees(v[f'{a}_{f}_{s}'])) for a in 'msqe'] for f in FI})
    print({n:(round(float(v[n]),3) if n[0]=='t' else round(np.degrees(v[n]),1)) for n in NP if n[:2] in('tx','ty','tz','sp','cl','ob','un','ha')})
    D,o=stelle(x); print('Neigung',[(a,round(neigung(o,a,b),1)) for a,b,_ in NEIG],'Schlüsselbein YXZ',{s:w.round(1).tolist() for s,w in schluessel(D).items()},'Becken',o['pelvis'].round(3))
    for n in('spine_03','Head','upperarm_r','lowerarm_r','hand_r','middle_01_r','middle_04_leaf_r','upperarm_l','lowerarm_l','hand_l','middle_01_l','middle_04_leaf_l'): print(n,o[n].round(3),zb(o[n]).round())
    # Netz stellen
    mm=lambda n:MASS if re.match('hand|index|middle|ring|pinky|thumb',n) else 1.
    for s in 'rl':
        ax=ORT['hand_'+s]-ORT['lowerarm_'+s]; ax/=np.linalg.norm(ax); q=(D['lowerarm_'+s].inv()*D['hand_'+s]).as_quat(); tw=2*np.arctan2(q[:3]@ax,q[3]); tw=(tw+np.pi)%(2*np.pi)-np.pi; print('Drall',s,np.degrees(tw).round())
        for n,a in(('unterarm_mitte_'+s,.4),('unterarm_ende_'+s,.8)):
            D[n]=D['lowerarm_'+s]*Ro.from_rotvec(ax*tw*a); M_=DEHN['lowerarm_'+s]; DEHN[n]=M_; o[n]=o['lowerarm_'+s]+D['lowerarm_'+s].apply(ORT[n]-ORT['lowerarm_'+s])
    G=np.stack([np.r_[np.c_[D[n].as_matrix()@DEHN.get(n,np.eye(3)),o[n]-D[n].as_matrix()@DEHN.get(n,np.eye(3))@ORT[n]],[[0,0,0,1]]] if n in D else np.array(d['knochen'][n]).reshape(4,4).T@INV[i] if n in d['knochen'] else np.eye(4) for i,n in enumerate(NA)])
    def stell(netz):
        g,w=netz['gelenk'].astype(int),netz['gewicht']; A=np.array([np.array(d['knochen'][n]).reshape(4,4).T@INV[i] if n in d['knochen'] else np.eye(4) for i,n in enumerate(NA)])
        alt=(A[g]*w[...,None,None]).sum(1); neu=(G[g]*w[...,None,None]).sum(1); Ph=np.c_[netz['punkte'],np.ones(netz['n'])]; B=np.einsum('nij,nj->ni',np.linalg.inv(alt),Ph); return np.einsum('nij,nj->ni',neu,B)[:,:3]
    Q=stell(k); I=k['index']; np.save('kopf_neu.npy',Q); json.dump({'d':{n:D[n].as_quat().tolist() for n in KN},'o':{n:o[n].tolist() for n in KN},'G':{n:G[i].tolist() for i,n in enumerate(NA)}},open('pose.json','w'))
    im,_,ke=zeichne([(Q,I,licht(Q,I,[150,175,215]))]); zi=cv2.imread(C+'docs/bilder/zielbild/haltung-wirt.jpg'); zz=np.zeros_like(zi); zz[:1024-VERSATZ]=zi[VERSATZ:]
    mi=np.where((ke>0)[...,None],zz*.5+im*.5,zz).astype(np.uint8)
    def t(a,x0,y0,x1,y1,s): return cv2.resize(a[y0:y1,x0:x1],None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC)
    o1=np.hstack([t(a,270,755,540,955,3.1) for a in(zz,mi,im)]); o2=np.hstack([t(a,640,670,840,870,3.1) for a in(zz,mi,im)]); o3=np.hstack([t(a,250,60,550,350,1.6) for a in(zz,mi,im)]); w=max(q.shape[1] for q in(o1,o2,o3)); cv2.imwrite('pose.jpg',np.vstack([np.pad(q,((0,0),(0,w-q.shape[1]),(0,0))) for q in(o1,o2,o3)]))
