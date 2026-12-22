"""Teilfläche des Fisher-S-Scans „Human“, thunk3d.scanner, CC BY 4.0.
Quelle und Bearbeitung in assets/HERKUNFT.md. Koordinaten in Millimetern.
"""
import hashlib
import json
import struct

import numpy as np
from mathutils.bvhtree import BVHTree


def fisher(pfad):
    # Nur der geprüfte Objaverse-Export, keine Fremdskripte oder Materialien.
    daten = pfad.read_bytes()
    if hashlib.sha256(daten).hexdigest() != 'ae9eef7266e1c3bf21bcf0bbd282c674ca311abd2f53492a8ec06cb7c592f54a':
        raise ValueError('Fisher-S-Export und Ausrichtung überprüfen')
    ende = 20 + struct.unpack_from('<I', daten, 12)[0]
    glb = json.loads(daten[20:ende])

    def feld(nr):
        a = glb['accessors'][nr]
        b = glb['bufferViews'][a['bufferView']]
        typ = {5123:'<u2', 5125:'<u4', 5126:'<f4'}[a['componentType']]
        start = ende+8+b.get('byteOffset', 0)+a.get('byteOffset', 0)
        zahl = a['count']*(3 if a['type']=='VEC3' else 1)
        return np.frombuffer(daten, typ, zahl, start).reshape(-1, 3)

    v, f, start = [], [], 0
    for m in glb['meshes']:
        p = m['primitives'][0]
        v.append(feld(p['attributes']['POSITION']))
        f.append(feld(p['indices']).astype(np.int32)+start)
        start += len(v[-1])
    mat = np.array(glb['nodes'][0]['matrix']).reshape(4,4)
    x, y, z = (np.vstack(v)@mat[:3,:3]+mat[3,:3]).T
    # Nasenspitze, Mundmitte und Augenachse auf den G-150-Kopf ausrichten.
    v = np.c_[29-x-.055*(y-13), y-13.1+1597, -z-593.76]
    f = np.vstack(f)
    innen = (abs(v[:,0])<73)&(abs(v[:,1]-1602)<92)&(v[:,2]<-22)
    f = f[innen[f].all(axis=1)]
    ids, index = np.unique(f, return_inverse=True)
    return v[ids], index.reshape(-1,3)


def weich(t):
    u = np.clip(t, 0, 1)
    return u*u*(3-2*u)


def glatte(a, breite):
    # Separierbarer Tiefpass mit festem Maßstab von drei Abtastungen je mm.
    r = int(breite*9)
    k = np.exp(-.5*(np.arange(-r,r+1)/(breite*3))**2)
    for achse in [0,1]:
        a = np.apply_along_axis(np.convolve, achse, a, k/k.sum(), 'same')
    return a


def tiefe(v, f, x, y):
    baum = BVHTree.FromPolygons(v.tolist(), f.tolist(), all_triangles=True)
    def strahl(i, j):
        p = baum.ray_cast((i,j,-150), (0,0,1), 143)[0]
        return -p.z if p else 0
    return np.fromiter((strahl(i,j) for i,j in zip(x.flat,y.flat)), float).reshape(x.shape)


def vorform(v):
    # Die Kuppe geht im Modellblatt seitlich in zwei tiefer sitzende
    # Nasenflügel über. Vor der Nahpunktprojektion die Leitpunkte versetzen,
    # sonst gleitet das Netz nur an den steilen Seitenflächen entlang.
    x,y,z = v.T
    a,h = abs(x),y-1597
    def g(t):
        return np.exp(-t*t)
    mitte = g(a/10.5)*g((h-.7)/8)*weich((-z-77)/16)
    fluegel = g((a-14)/6)*g((h+3)/6.7)*weich((-z-70)/13)
    # Den Rand der Nasenlöcher mitnehmen, die Mundpartie bleibt fest.
    breite = 1.46*g((a-7)/5.2)*g((h-2.1)/7.6)*weich((-z-77)/14)*weich(a/4)
    seite = np.sign(x)
    wange = g((a-51)/14)*g((h+16)/15)*weich((-z+5)/37)
    # Übergang zwischen Flügel und Spitze als Mulde erhalten.
    saum = g((z+96)/5.1)*g((h+2)/6.7)*weich((a-6)/6)
    rundung = g((z+85)/5.3)*g((h+3)/5.8)*weich((a-10)/5)
    return np.c_[x+seite*(breite+1.35*rundung-1.36*saum-1.65*wange),
                 y-1.17*mitte-1.96*fluegel+.34*saum,
                 z-1.1*fluegel+1.12*g((a-19)/3.3)*g((h+1)/6)*weich((-z-56)/16)
                 +.56*g((h-13)/4)*g(a/9)*weich((-z-76)/13)]


def ausrichten(scan, v, f):
    # Frontal sichtbare Fläche neu abtasten. Den verdeckten Nasenboden,
    # Augäpfel und Mundinnenraum von der Projektion ausschließen.
    x,y = np.meshgrid(np.arange(-207,208)/3,1597+np.arange(-231,265)/3)
    a, h = abs(x), y-1597
    roh = tiefe(*fisher(scan), x, y)
    alt = tiefe(v, f, x, y)
    ok = (roh>23)&(alt>26)
    lid = weich((23-abs(a-32))/6)*weich((13-abs(h-37))/5)
    mund = weich((31-a)/7)*weich((8-abs(h+34))/5)
    unten = weich((21-a)/5)*weich((-h-2)/4)*weich((h+18)/6)
    rand = weich((65-a)/15)*weich((h+68)/16)*weich((81-h)/15)
    gewicht = ok*(1-lid)*(1-mund)*(1-unten)*rand
    # Breiten- und Tiefenunterschiede beider Schädel herausrechnen.
    # Die regionale Krümmung und die Asymmetrie des Scans bleiben erhalten.
    delta = glatte(roh,.43)-alt
    feld = glatte(delta*gewicht,9)/np.maximum(.05,glatte(gewicht,9))
    rest = glatte((delta-feld)*gewicht, .74)
    def g(t):
        return np.exp(-t*t)
    # Jochbogen etwas tiefer, darunter nach innen. Die Kuppe erhält
    # mehr Volumen neben der Mittellinie, der Nasensteg bleibt stehen.
    wange = 2.15*g((a-41)/19)*g((h-1)/12)-1.65*g((a-42)/17)*g((h-18)/11)
    mulde = -3.1*g((a-46-.34*(h+17))/17)*g((h+17)/16)
    # Der Scan hat einen flacheren Nasenrücken. In der Mitte die
    # bestehende Profillinie führen, zur Seite rund in die Kuppe auslaufen.
    spitze = (-.61+2.16*g((a-7)/5.2))*g(a/14)*g((h-1)/6.4)
    fluegel = 1.12*g((a-15)/4)*g((h+4)/6)
    rinne = -1.01*g((a-12)/3.6)*g((h-3)/6)
    mitte = weich((a-2)/16)
    scanform = 2.85*np.tanh(rest/3.6)*(.05+.95*mitte)
    versatz = gewicht*(scanform+wange+mulde+spitze+fluegel+rinne)
    neu = alt+versatz
    ids = np.arange(x.size).reshape(x.shape)
    p = ids[:-1,:-1].ravel()
    q = p+x.shape[1]
    fl = np.vstack((np.c_[p,q,p+1],np.c_[q,q+1,p+1]))
    fl = fl[ok.ravel()[fl].all(axis=1)]
    quelle = np.c_[x.ravel(),y.ravel(),-neu.ravel()]
    def verschiebung(p):
        u = np.clip((p[:,0]+69)*3,0,x.shape[1]-1.001)
        t = np.clip((p[:,1]-1520)*3,0,x.shape[0]-1.001)
        i,j = u.astype(int),t.astype(int)
        def wert(m):
            return ((1-t+j)*((1-u+i)*m[j,i]+(u-i)*m[j,i+1])+
                    (t-j)*((1-u+i)*m[j+1,i]+(u-i)*m[j+1,i+1]))
        return wert(versatz)*weich((1.65-abs(wert(alt)+p[:,2]))/1.1)
    return quelle,fl,verschiebung
