"""Kleid und Korrekturform aus der Tresenhaltung in den Bindungsraum rechnen (Umkehrung der Hautbindung)."""
from kam import *; import pickle, re
from scipy.spatial.transform import Rotation as Ro
d=json.load(open(W+'stand-neu.json')); alt=lade(); k=alt['netze']['Kopf']; NA=k['namen']; INV=np.array(k['invers']).reshape(-1,4,4).transpose(0,2,1); p=json.load(open(W+'pose.json'))
V=json.load(open(C+'content/lebendig.json'))['bewohner']['dorf-wirt']['handanlage']['vorbild']
ORT={n:np.linalg.inv(INV[i])[:3,3] for i,n in enumerate(NA)}
# Haltung ohne Regung: Drehungen des Vorbilds, Strecken der Bindung, Hände genau auf dem Vorbild
def el(n):
    t={'spine_01':'pelvis','spine_02':'spine_01','spine_03':'spine_02','neck_01':'spine_03','Head':'neck_01'}; s=n[-1]
    if n in t: return t[n]
    for a,b in(('clavicle','spine_03'),('upperarm','clavicle_'+s),('lowerarm','upperarm_'+s),('hand','lowerarm_'+s)):
        if n==a+'_'+s: return b
    f=n.split('_')[0]; i=int(n.split('_')[1]); return 'hand_'+s if i==1 else f'{f}_0{i-1}_{s}'
S={n:np.array(v).reshape(4,4).T for n,v in d['knochen'].items()}   # erster Frame, mit Regung
D={n:Ro.from_quat(q).as_matrix() for n,q in V['dreh'].items()}; o={'pelvis':np.array(V['becken'])}
HM=V.get('handmass',1.); mas=lambda n:HM if re.match('hand|index|middle|ring|pinky|thumb',n) else 1.
for n in V['dreh']:
    if n!='pelvis': e=el(n); o[n]=o[e]+mas(e)*D[e]@(ORT[n]-ORT[e])
G={n:np.r_[np.c_[mas(n)*D[n],o[n]-mas(n)*D[n]@ORT[n]],[[0,0,0,1]]] for n in D}
GS={n:S[n]@INV[NA.index(n)] for n in NA if n in S}
def rel(n,e): return G[e]@np.linalg.inv(GS[e])@GS[n]   # Nebenknochen folgen ihrem Elternknochen wie im Spiel
for n in NA:
    if n in G: continue
    s=n[-1]; e='lowerarm_'+s if n.startswith('unterarm') else n.replace('04_leaf','03') if 'leaf' in n else None
    G[n]=rel(n,e) if e in G else GS.get(n,np.eye(4))
print('Nebenknochen',[n for n in NA if n not in V['dreh']][:30]); print('Hand mm',{s:(1000*(o['hand_'+s]-np.array(p['o']['hand_'+s]))).round(2).tolist() for s in'rl'})
A=np.stack([G[n] for n in NA])
def lbs(g,w): return (A[g]*w[...,None,None]).sum(1)
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def spule(P):
    """Anteile entlang der Wirbel nach Höhe"""
    n=['pelvis','spine_01','spine_02','spine_03']; y=np.array([o[q][1] for q in n]); w=np.zeros((len(P),len(NA))); t=np.interp(P[:,1],y,range(4)); i=np.minimum(t.astype(int),2); f=ss(0,1,t-i); w[np.arange(len(P)),[NA.index(n[j]) for j in i]]=1-f; w[np.arange(len(P)),[NA.index(n[j+1]) for j in i]]+=f; return w
def arm(P,s):
    a,b,c_=[o[q+'_'+s] for q in('upperarm','lowerarm','hand')]; w=spule(P); w0=w.copy(); u=(b-a)/np.linalg.norm(b-a); v=(c_-b)/np.linalg.norm(c_-b); hw=(u+v)/np.linalg.norm(u+v)
    sch=ss(-.03,.11,(P-a)@u); ell=ss(-.05,.05,(P-b)@hw); w=w0*(1-sch)[:,None]; w[:,NA.index('upperarm_'+s)]+=sch*(1-ell); w[:,NA.index('lowerarm_'+s)]+=sch*ell; return w
T=pickle.load(open('kleid-falten.pkl','rb')); U=pickle.load(open('uva.pkl','rb')); PP,NN,UU,II,GG,WW=[],[],[],[],[],[]; off=0; mx=0
for n,(P,I,_) in T.items():
    s=n.split('-')
    w=np.eye(len(NA))[np.full(len(P),NA.index('root'))] if n=='tuch' else arm(P,s[1]) if s[0]=='aermel' else arm(P,'r') if n.startswith('knopf-mansch') else spule(P)
    g=np.argsort(-w,1)[:,:4]; ww=np.take_along_axis(w,g,1); ww=np.round(ww/ww.sum(1,keepdims=True)*255); ww[:,0]+=255-ww.sum(1); ww/=255
    M=lbs(g,ww); Mi=np.linalg.inv(M); nn=normalen(P,I); B=np.einsum('nij,nj->ni',Mi,np.c_[P,np.ones(len(P))])[:,:3]; nb=np.einsum('nij,nj->ni',Mi[:,:3,:3],nn); nb/=np.maximum(np.linalg.norm(nb,axis=1,keepdims=True),1e-9); mx=max(mx,np.linalg.cond(M[:,:3,:3]).max())
    PP.append(B);NN.append(nb);UU.append(U[n]);II.append(I+off);GG.append(g);WW.append(ww*255); off+=len(P)
HA=pickle.load(open('hals.pkl','rb')); print('Kondition',mx,'Ecken',off,'Dreiecke',sum(map(len,II)))
# ---- Kopfnetz: Korrekturform
Z=np.load('kopf_fertig.npy'); g,w=k['gelenk'].astype(int),k['gewicht']; gs=np.stack([GS.get(n,np.eye(4)) for n in NA])
# Bindung aus der alten Aufnahme (stand.json) zurückrechnen: dort stehen dieselben Ecken in alter Haltung
al=np.stack([np.array(alt['knochen'][n]).reshape(4,4).T@INV[i] if n in alt['knochen'] else np.eye(4) for i,n in enumerate(NA)]); eins=np.ones((k['n'],1))
B=np.einsum('nij,nj->ni',np.linalg.inv((al[g]*w[...,None,None]).sum(1)),np.c_[k['punkte'],eins])[:,:3]
M=lbs(g,w); ist=np.einsum('nij,nj->ni',M,np.c_[B,eins])[:,:3]; Mi=np.linalg.inv(M); ZB=np.einsum('nij,nj->ni',Mi,np.c_[Z,eins])[:,:3]; dl=ZB-B; ab=np.linalg.norm(dl,axis=1)
kopfanteil=(w*(g==NA.index('Head'))).sum(1); print('Gesicht max mm',1000*ab[kopfanteil>.95].max(),'Hals/Hand max mm',1000*ab[kopfanteil<=.95].max()); dl*=np.where(ab<.008,1-ss(.6,.95,kopfanteil),1.)[:,None]
# Normalen über deckungsgleiche Ecken gemittelt (sonst Naht am Handgelenk)
I=k['index']; _,gr=np.unique((B*2e4).round().astype(int),axis=0,return_inverse=True); gr=gr.ravel()
def nv(P):
    f=np.cross(P[I[:,1]]-P[I[:,0]],P[I[:,2]]-P[I[:,0]]); n=np.zeros((gr.max()+1,3)); [np.add.at(n,gr[I[:,j]],f) for j in range(3)]; n=n[gr]; return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
Nz=np.einsum('nij,nj->ni',Mi[:,:3,:3],nv(ist+np.einsum('nij,nj->ni',M[:,:3,:3],dl))); Nz/=np.linalg.norm(Nz,axis=1,keepdims=True); nr=np.flatnonzero(np.linalg.norm(dl,axis=1)>2e-4); print('Korrekturecken',len(nr))
# Hände: Normalen über drei Nachbarschaften glätten, sonst stehen die groben Dreiecke der Kuppen als Kanten da
from scipy.sparse import coo_matrix
hw=(w*np.isin(g,[i for i,n in enumerate(NA) if n.startswith(('hand','thumb','index','middle','ring','pinky'))])).sum(1)>.5; ng=gr.max()+1; e=gr[I[:,[[0,1],[1,2],[2,0]]].reshape(-1,2)]; e=e[e[:,0]!=e[:,1]]; AD=coo_matrix((np.ones(2*len(e)),(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),shape=(ng,ng)).tocsr(); AD.data[:]=1
Nw=nv(ist+np.einsum('nij,nj->ni',M[:,:3,:3],dl)); X=np.zeros((ng,3)); X[gr]=Nw
for _ in range(3): X=X+.8*(AD@X)/np.maximum(np.asarray(AD.sum(1)),1); X/=np.maximum(np.linalg.norm(X,axis=1,keepdims=True),1e-9)
Nw=np.where(hw[:,None],X[gr],Nw)
# ---- Hals: oberer Ring genau auf dem Gesichtsrand, gleiche Normalen auf beiden Seiten der Naht
HP=HA['P'].copy(); nu=HA['nu']; fertig=ist+np.einsum('nij,nj->ni',M[:,:3,:3],dl); KR_=HA['K']; t_=np.arange(nu)/2; i0=np.floor(t_).astype(int); i1=np.minimum(i0+1,len(KR_)-1); fr=(t_-i0)[:,None]; HP[:nu]=fertig[KR_[i0]]*(1-fr)+fertig[KR_[i1]]*fr
hn=normalen(HP,HA['I']); _,gh=np.unique((HP*2e4).round().astype(int),axis=0,return_inverse=True); gh=gh.ravel(); hn=np.stack([np.bincount(gh,hn[:,j]) for j in range(3)],1)[gh]; hn/=np.linalg.norm(hn,axis=1,keepdims=True)
na_=Nw[KR_]; na_=na_/np.linalg.norm(na_,axis=1,keepdims=True); rn=hn[:nu:2]+na_; rn/=np.linalg.norm(rn,axis=1,keepdims=True); hn[:nu]=rn[i0]*(1-fr)+rn[i1]*fr; hn[:nu]/=np.linalg.norm(hn[:nu],axis=1,keepdims=True)
for q_,v_ in zip(KR_,rn): Nw[gr==gr[q_]]=v_
Nz=np.einsum('nij,nj->ni',Mi[:,:3,:3],Nw); Nz/=np.linalg.norm(Nz,axis=1,keepdims=True); nr=np.flatnonzero((np.linalg.norm(dl,axis=1)>2e-4)|hw|np.isin(gr,gr[KR_])); print('Korrekturecken mit Händen und Naht',len(nr))
W0=np.zeros((k['n'],len(NA))); np.add.at(W0,(np.arange(k['n'])[:,None],g),w); WR=W0[KR_[i0]]*(1-fr)+W0[KR_[i1]]*fr; ob_=np.array([np.linalg.norm(HP[:nu]-p_,axis=1).argmin() for p_ in HP]); weg=np.linalg.norm(HP-HP[ob_],axis=1); a_=ss(0,.06,weg)[:,None]; wh=WR[ob_]*(1-a_)+spule(HP)*a_
gg=np.argsort(-wh,1)[:,:4]; ww=np.take_along_axis(wh,gg,1); ww=np.round(ww/ww.sum(1,keepdims=True)*255); ww[:,0]+=255-ww.sum(1); ww/=255; Mh=lbs(gg,ww); Mhi=np.linalg.inv(Mh); hb=np.einsum('nij,nj->ni',Mhi,np.c_[HP,np.ones(len(HP))])[:,:3]; hnb=np.einsum('nij,nj->ni',Mhi[:,:3,:3],hn); hnb/=np.linalg.norm(hnb,axis=1,keepdims=True)
eh=np.load('himmel-hals.npy'); eh=np.clip(eh/np.percentile(eh[HP[:,1]>np.percentile(HP[:,1],30)],85),.12,1.); ao=np.stack([eh**.55,eh**.66,eh**.70],1); fk=k['farbe'][KR_]; fk=fk[i0]*(1-fr)+fk[i1]*fr; c_=ss(0,.02,weg)[:,None]; mh=np.array(json.load(open('mittel.json'))['hals']); c2=ss(0,.05,weg)[:,None]; hf=np.c_[(fk[ob_][:,:3]*(1-c_)+ao*c_)*(1-c2+c2*mh),np.ones(len(HP))]  # Halston: ein Mittelwert, über 5 cm eingeblendet
aus={'hP':hb,'hN':hnb,'hU':HA['U'],'hI':HA['I'],'hG':gg,'hW':ww*255,'hF':hf,'P':np.concatenate(PP),'N':np.concatenate(NN),'U':np.concatenate(UU),'I':np.concatenate(II),'G':np.concatenate(GG),'W':np.concatenate(WW),'nr':nr,'kb':B[nr],'kd':dl[nr],'kn':Nz[nr]}
js={'namen':NA,'kopfecken':k['n'],'felder':{}}; b=b''
for n,a in aus.items(): a=np.asarray(a,'<i4' if n in('I','G','W','nr','hI','hG','hW') else '<f4'); js['felder'][n]=[len(b),a.size,'i' if a.dtype.kind=='i' else 'f']; b+=a.tobytes()
open('binde.bin','wb').write(b); json.dump(js,open('binde.json','w')); np.save('A.npy',A)
