"""Nahansicht der Schultern aus mehreren Winkeln: nah.py <ausgabe.jpg>"""
import sys,pickle; from kam import *; import formen as f, kleid as K
T=pickle.load(open('kleid.pkl','rb')); k=lade()['netze']['Kopf']; Q=np.load('kopf_fertig.npy'); H=pickle.load(open('hals.pkl','rb')); G=None
teile=[(v[0],v[1],K.FARBE[n.split('-')[0]]) for n,v in T.items()]+[(Q,k['index'],[110,140,200]),(H['P'],H['I'],[110,140,200])]
def ansicht(g,mitte,z,B=640,Hh=460):
    def proj(q):
        uv,t=f.dreh(G,g)(q); m,_=f.dreh(G,g)(np.array([mitte])); return (uv-m[0])*z+[B/2,Hh/2],t
    return zeichne(teile,B,Hh,proj)[0]
mi=(-.11,1.33,-.02); b=[ansicht(g,mi,1.9) for g in(0,-30,30,-70,70,150,180,210)]
b=[x.astype(np.uint8) for x in b]; cv2.imwrite(sys.argv[1],np.vstack([np.hstack(b[:4]),np.hstack(b[4:])]))
