"""python3 mittel.py <Spielbild>: je Stoff EIN Faktor (Median Ziel / Median Spiel) in mittel.json. Kein Bildinhalt, nur Mittelwerte."""
from kam import *; import sys,pickle
lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4); les=lambda p:lin(cv2.imread(p)[...,::-1].astype(float)/255)
z=les(C+'docs/bilder/zielbild/haltung-wirt.jpg'); Z=np.zeros((1024,1536,3)); Z[:1010]=z[14:1024]; S=les(sys.argv[1]); T=pickle.load(open('kleid-falten.pkl','rb')); k=lade()['netze']['Kopf']; Q=np.load('kopf_fertig.npy'); na=list(T); HS=pickle.load(open('hals.pkl','rb'))
_,_,ke=zeichne([(v[0],v[1],[9,9,9]) for v in T.values()]+[(Q,k['index'],[9,9,9]),(HS['P'],HS['I'],[9,9,9])]); np.savez('lage2.npz',k=ke); GRU={'weste':0,'hemd':1,'kragen':1,'steg':1,'umschlag':1,'aermel':1,'knopf':2,'tuch':3}; gr=np.full(ke.shape,-1)
for i,n in enumerate(na): gr[ke==i+1]=GRU[n.split('-')[0]]
Y=np.mgrid[:1024,:1536][0]; hk=ke==len(na)+1; M=json.load(open('mittel.json')); D=np.abs(np.where(Z<=.0031308,Z*12.92,1.055*Z**(1/2.4)-.055)-np.where(S<=.0031308,S*12.92,1.055*S**(1/2.4)-.055)).mean(2)*255
for n,m in [(str(g),gr==g) for g in(0,1,2,3)]+[('kopf',hk&(Y>115)&(Y<345)),('hand',hk&(Y>650)),('hals',ke==len(na)+2)]:
    m=cv2.erode(m.astype(np.uint8),np.ones((5,5) if n!='2' else (1,1)))>0; f=np.median(Z[m],0)/np.maximum(np.median(S[m],0),1e-4); M[n]=(np.array(M[n])*np.clip(f,.3,4)**.9).round(4).tolist(); print(n,'Faktor',f.round(2),'Abstand',D[m].mean().round(1))
json.dump(M,open('mittel.json','w')) if 'nur' not in sys.argv else None
