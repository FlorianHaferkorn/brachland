"""Hände und Gesicht im Bild auf die Umrisse des Zielbilds ziehen (Korrekturform in der Pose). Tiefe bleibt, Auflage bleibt."""
from kam import *
d=lade(); k=d['netze']['Kopf']; NA=k['namen']; I=k['index']; Q=np.load('kopf_neu.npy'); J=json.load(open('pose.json')); o={n:np.array(v) for n,v in J['o'].items()}
g,w=k['gelenk'].astype(int),k['gewicht']; an=lambda f:(w*np.isin(g,[i for i,n in enumerate(NA) if f(n)])).sum(1)
ob={'r':[(316,782),(335,783),(360,785),(380,791),(400,798),(420,811),(440,821),(460,832),(480,841),(487,850),(495,862),(505,873),(514,882),(519,893),(521,905),(524,922),(524,940),(521,950),(516,954),(482,958),(455,958),(433,955),(424,950),(415,935),(410,920),(402,908),(392,902),(380,895),(368,885),(360,872),(355,862),(345,861),(320,861),(300,862),(285,862)],
 'l':[(675,790),(680,775),(690,765),(700,752),(703,747),(698,735),(697,725),(701,712),(704,700),(750,700),(754,712),(757,725),(760,740),(768,750),(780,755),(787,766),(797,772),(800,785),(801,800),(795,815),(782,832),(775,834),(754,839),(739,837),(730,829),(722,827),(716,820)]}
# Knöchel an der Oberfläche: nächster Hautpunkt zur Blickseite
PA={'r':{'index':((478,848),(512,889),(516,944)),'middle':((458,855),(486,909),(483,949)),'ring':((432,868),(456,917),(456,949)),'pinky':((409,886),(425,922),(431,945))},
    'l':{'index':((729,747),(730,779),(724,820)),'middle':((757,749),(757,785),(738,830)),'ring':((778,764),(778,792),(754,832)),'pinky':((795,777),(796,798),(777,827))}}
FK={'r':{'index':([(475,870),(487,885),(497,900),(503,925),(506,942),(512,952)],[(487,850),(495,862),(505,873),(514,882),(519,893),(521,905),(524,922),(524,940),(521,950)]),
 'middle':([(447,878),(456,890),(465,908),(470,930),(471,948)],[(476,868),(485,885),(493,900),(496,920),(494,942),(488,954)]),'ring':([(425,888),(433,905),(441,922),(445,945),(450,955)],[(448,882),(458,895),(465,912),(467,932),(465,950)]),
 'pinky':([(402,908),(410,920),(415,935),(424,950)],[(420,888),(428,905),(434,925),(438,942),(436,953)])},
 'l':{'index':([(712,768),(717,785),(716,805),(715,818),(722,827)],[(741,760),(742,780),(737,805),(731,822)]),'middle':([(743,768),(743,785),(737,805),(729,825)],[(766,765),(766,787),(760,805),(745,833)]),
 'ring':([(767,775),(766,790),(757,812),(746,830)],[(784,768),(786,787),(780,808),(763,833)]),'pinky':([(787,778),(787,792),(780,810),(767,826)],[(797,772),(800,785),(801,800),(795,815),(782,832)])}}
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
def stuecke():
    # Nahtpunkte zusammenfassen: gleiche Lage = ein Punkt
    _,u=np.unique(np.load('kopf_neu.npy').round(5),axis=0,return_inverse=True); u=u.ravel(); e=np.concatenate([I[:,[0,1]],I[:,[1,2]]]); n=u.max()+1
    return connected_components(coo_matrix((np.ones(len(e)),(u[e[:,0]],u[e[:,1]])),shape=(n,n)),directed=False)[1][u],u
def schluss(Q,s,sel,arm):
    """Offenes Ende des Handnetzes entlang des Unterarms bis unter die Manschette ziehen, danach das Band glätten (Nahtpunkte gemeinsam)."""
    nr,u=stuecke(); n=u.max()+1; e=np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]); e=np.concatenate([e,e[:,::-1]]); A=coo_matrix((np.ones(len(e)),(u[e[:,0]],u[e[:,1]])),shape=(n,n)).tocsr(); A.data[:]=1; g_=np.asarray(A.sum(1)).ravel()
    X=np.zeros((n,3)); X[u]=Q; S=np.zeros(n); S[u]=sel+arm; a=o['lowerarm_'+s]-o['hand_'+s]; a/=np.linalg.norm(a); t=(X-o['hand_'+s])@a; S=S>.5
    rand=np.percentile(t[S],99.5); ke=np.sort(u[I][:,[[0,1],[1,2],[2,0]]].reshape(-1,2),1); ee,za=np.unique(ke,axis=0,return_counts=True); offen=np.zeros(n,bool); offen[ee[za==1].ravel()]=True; offen&=S&(t>rand-.03); print(s,'Randpunkte',offen.sum(),'Ende bei mm',(1000*rand).round(1))
    c=np.clip((t-(rand-.05))/.05,0,1)*S; c=c*c*(3-2*c); weg=.062 if s=='r' else .045; X+=(weg*c)[:,None]*a; X[offen]+=((rand+weg)-((X[offen]-o['hand_'+s])@a))[:,None]*a*.8
    b=(c>.02)&~offen
    for _ in range(25):
        M=(A@X)/np.maximum(g_,1)[:,None]; X[b]+=.5*(M-X)[b]
    return X[u]
def dicht(p,n=6):
    p=np.array(p,float); a=[]; 
    for u,v in zip(p[:-1],p[1:]): a+=[u+(v-u)*t for t in np.arange(0,1,n/max(np.linalg.norm(v-u),n))]
    return np.array(a+[p[-1]])
def warp(Q,sel,quelle,ver,sig,reg=.15):
    """glatte Verschiebung im Bild aus Stützpunkten (Gauß-Kern, kleinste Quadrate)"""
    uv,z=bild(Q,True); K=lambda a,b:np.exp(-((a[:,None]-b[None])**2).sum(-1)/(2*sig*sig)); A=K(quelle,quelle); c=np.linalg.solve(A+reg*np.eye(len(A)),ver); dv=K(uv,quelle)@c
    return heben(uv+dv*sel[:,None],z)
def maske(Q,teil):
    _,zb,ke=zeichne([(Q,I[teil],[255,255,255])]); return (ke>0).astype(np.uint8)
def pruef(): 
    zi=cv2.imread(C+'docs/bilder/zielbild/haltung-wirt.jpg'); zz=np.zeros_like(zi); zz[:1024-VERSATZ]=zi[VERSATZ:]; return zz
if __name__=='__main__':
    for s in 'rl':
        sel=an(lambda n:n.endswith('_'+s) and n.split('_')[0] in('hand','index','middle','ring','pinky','thumb')); arm=an(lambda n:n=='lowerarm_'+s or (n.startswith('unterarm') and n.endswith('_'+s)))
        voll=np.clip(sel+arm,0,1); teil=(voll[I]>.5).all(1); ziel=dicht(ob[s])-[0,VERSATZ]
        if s=='r': t_=an(lambda n:n.startswith('thumb') and n.endswith('_r')); uv,z_=bild(Q,True); Q=heben(uv+np.array([-12,20])*t_[:,None],z_)
        Q=schluss(Q,s,sel,arm)
        for lauf in range(7):
            m=maske(Q,teil); ko=max(cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0],key=len)[:,0].astype(float)
            uv=bild(Q); nah=((ziel[:,None]-ko[None])**2).sum(-1); q=ko[nah.argmin(1)]; ab=np.sqrt(nah.min(1)); ok=ab<45
            if lauf in(0,6): print(s,'Umriss px mittel',ab.mean().round(1),'max',ab.max().round(1))
            qs,vs=[q[ok]],[(ziel-q)[ok]*.6]
            if lauf<4:
                for f,(a,b,c_) in PA[s].items():
                    for i,t in((2,b),(4,c_)):
                        n=f'{f}_04_leaf_{s}' if i==4 else f'{f}_0{i}_{s}'; P0=np.load('kopf_neu.npy'); 
                        w1=np.linalg.norm(P0-o[n],axis=1); kn=np.argsort(w1)[:12]; p=uv[kn].mean(0); qs.append(p[None]); vs.append((np.array(t)-[0,VERSATZ]-p)[None]*.6)
            Q=warp(Q,np.clip(voll*1.0,0,1),np.concatenate(qs),np.concatenate(vs),[34,28,24,20,17,15,13][lauf],.3)
        fg=['index','middle','ring','pinky']; fw={f:an(lambda n:n.startswith(f) and n.endswith('_'+s)) for f in fg}; dom=np.stack([fw[f][I].mean(1) for f in fg]).argmax(0)
        for lauf in range(5):
            _,_,ke=zeichne([(Q,I[teil&((dom!=i)|(fw[f][I].mean(1)<.5))],[9,9,9]) for i,f in enumerate(fg[:1])][:0]+[(Q,I[teil&(np.max([fw[f][I].mean(1) for f in fg],0)<.5)],[9,9,9])]+[(Q,I[teil&(dom==i)&(fw[f][I].mean(1)>=.5)],[9,9,9]) for i,f in enumerate(fg)])
            for i,f in enumerate(fg):
                c_=cv2.findContours((ke==i+2).astype(np.uint8),cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_NONE)[0]
                if not c_: continue
                ko=max(c_,key=len)[:,0].astype(float); xm=ko[:,0]; qs,vs=[],[]
                for seite,l_ in enumerate(FK[s][f]):
                    t=dicht(l_)-[0,VERSATZ]; zeile=[ko[abs(ko[:,1]-y)<1.5] for y in t[:,1]]; hat=[len(r_)>0 for r_ in zeile]
                    q=np.array([r_[r_[:,0].argmin() if seite==0 else r_[:,0].argmax()] for r_ in zeile if len(r_)]) if any(hat) else np.zeros((0,2)); v=t[hat]-q if len(q) else q; v=v*[1,0]; gu=np.abs(v[:,0])<22 if len(q) else []
                    if len(q): qs.append(q[gu]); vs.append(v[gu]*.6)
                if qs and sum(map(len,qs)): Q=warp(Q,np.clip(fw[f],0,1),np.concatenate(qs),np.concatenate(vs),9,.4)
                if lauf==4: print(s,f,'Fingerkanten px',np.abs(np.concatenate(vs)/.6).mean().round(1))
        print('tiefster Punkt über Platte mm',s,(1000*(Q[sel>.5][:,1].min()-Y0)).round(1))
    r=an(lambda n:n.endswith('_r') and n.split('_')[0] in('hand','index','middle','ring','pinky','thumb','lowerarm','unterarm'))>.5
    Q[r,1]=np.maximum(Q[r,1],Y0+.0012+.15*np.maximum(0,Q[r,1]-Y0-.0012)*0)
    np.save('kopf_form.npy',Q); zz=pruef(); im,_,ke=zeichne([(Q,I,licht(Q,I,[150,175,215]))]); mi=np.where((ke>0)[...,None],zz*.5+im*.5,zz).astype(np.uint8)
    t=lambda a,x0,y0,x1,y1,s: cv2.resize(a[y0:y1,x0:x1],None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC)
    o1=np.hstack([t(a,270,755,540,955,3.1) for a in(zz,mi,im)]); o2=np.hstack([t(a,640,670,840,870,3.1) for a in(zz,mi,im)]); B=max(q.shape[1] for q in(o1,o2)); cv2.imwrite('form.jpg',np.vstack([np.pad(q,((0,0),(0,B-q.shape[1]),(0,0))) for q in(o1,o2)]))
