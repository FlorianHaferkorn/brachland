"""Haut der linken Hand in der fertigen Haltung, Figurachsen."""
from kam import *
def haut_links(nur=('hand','thumb','index','middle','ring','pinky')):
    d=lade(); k=d['netze']['Kopf']; NA=k.get('namen') or d['namen']; g,w=k['gelenk'].astype(int),k['gewicht']
    m=(w*np.isin(g,[i for i,n in enumerate(NA) if n.endswith('_l') and n.startswith(nur)])).sum(1)>.5
    return np.load('kopf_form.npy')[m]
