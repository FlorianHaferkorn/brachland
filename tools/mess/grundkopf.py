"""G-150. MPFB-Grundnetz auf die Brachgängerin anpassen. Nur lokale Quelldaten."""
import json
import sys
from pathlib import Path
import numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

d=Path(sys.argv[1])
v=[];uv=[];fl=[];gruppen={};textur=[]
for zeile in (d/'base.obj').read_text().splitlines():
    p=zeile.split()
    if not p:continue
    if p[0]=='v':v.append(list(map(float,p[1:])))
    if p[0]=='vt':uv.append(list(map(float,p[1:3])))
    if p[0]=='g':gruppe=p[1];gruppen[gruppe]=[]
    if p[0]=='f':
        ids=[int(k.split('/')[0])-1 for k in p[1:]]
        gruppen[gruppe]+=ids
        if gruppe=='body':
            fl.append(ids)
            textur.append([int(k.split('/')[1])-1 for k in p[1:]])
v=np.array(v)
for name,w in [('old',.31),('young',.69)]:
    ziel=np.loadtxt(d/f'caucasian-female-{name}.target.gz')
    v[ziel[:,0].astype(int)]+=w*ziel[:,1:]
v*=100
# Lokales System der Figur in mm, Augenachse auf 1634, Blick nach -Z.
auge=v[gruppen['joint-l-eye']].mean(axis=0)
v-=np.array([0,auge[1],auge[2]])
v[:,[0,2]]*=-1
v+=[0,1634,-46]
fl=np.array(fl)
wahl=(v[fl,1].min(axis=1)>1375)&(np.abs(v[fl,0]).max(axis=1)<140)
fl=fl[wahl]
textur=np.array(textur)[wahl]
uv=np.array(uv)
uv[:,1]=1-uv[:,1]
# Stützstellen der beiden Ansichten. Mundspalt und Augäpfel sind eigene
# anatomische Grenzen. Zwischen ihnen glatte Interpolation im Volumen.
paare=[
 (0,1741,25, 0,1741,30),(0,1711,-55, 0,1706,-57),
 (0,1681,-71, 0,1677,-73),(0,1650,-76, 0,1650,-78.6),
 (0,1635,-77, 0,1634,-78.7),(0,1622,-83, 0,1618,-87.5),
 (0,1606,-94, 0,1599,-105.9),(0,1592,-81, 0,1586,-90.3),
 (0,1580,-82, 0,1570,-91),(0,1573,-74, 0,1563,-85),
 (0,1567,-76, 0,1557,-87.6),(0,1560,-69, 0,1547,-81),
 (0,1547,-69, 0,1535,-84.4),(0,1533,-58, 0,1521,-70),
 (0,1532,-43, 0,1521,-46),(0,1521,-9, 0,1512,-21),
 (0,1470,0, 0,1467,-14),(0,1610,125, 0,1610,118),
 (29,1633,-46, 32.6,1634,-46),(18,1632,-58, 19.2,1632.1,-61.1),
 (28,1637,-61, 32,1639.3,-64.4),(28,1629,-60, 32,1629.8,-64),
 (41,1633,-55, 46.4,1634.2,-56.8),(43,1647,-57, 46,1649,-65),
 (20,1645,-69, 21,1647,-71),(50,1680,-40, 54,1676,-42),
 (65,1640,0, 68,1640,-2),(66,1618,-10, 69,1617,-11),
 (42,1615,-59, 45,1611,-65),(15,1600,-77, 16.4,1591,-89.4),
 (9,1604,-87, 10,1595,-102.3),(60,1581,-3, 65,1576,-5),
 (39,1580,-51, 42,1574,-56),(23,1574,-67, 23.6,1563,-75.5),
 (16,1561,-67, 16.8,1551,-74.7),(54,1560,-5, 60,1556,-7),
 (46,1550,-8, 55,1547,-9),(35,1542,-41, 38.4,1537,-45),
 (19,1540,-60, 19.6,1529,-69.8),(41,1520,30, 47,1517,31),
 (40,1485,28, 45,1480,26),(76,1620,25, 82,1620,33),
 (80,1450,30, 80,1450,30),(120,1440,60, 120,1440,60)]
a=np.array(paare,float)
a=np.vstack([a,a[a[:,0]>0]*[-1,1,1,-1,1,1]])
feld=RBFInterpolator(a[:,:3],a[:,3:]-a[:,:3],smoothing=2.)
ids=np.unique(fl)
v[ids]+=feld(v[ids])
# Auflage des Lidrandes auf der Hornhaut und Tiefe der Nasenflügel.
x,y,z=v.T
g=lambda u:np.exp(-u*u)
a=np.abs(x)
lid=g((a-32)/16)*g((y-1633)/9)*np.clip((-z-36)/18,0,1)
y+=lid*(.36*g((y-1629)/5)-.19*g((y-1639)/4))
z-=1.73*lid
y+=.48*g((a-21)/5)*g((y-1632)/4)*lid+.59*g((a-42)/5)*g((y-1631)/4)*lid
z-=2.2*g((a-27-.37*(y-1500))/6)*g((y-1503)/44)*np.clip((27-z)/27,0,1)
z-=1.45*g((y-1591)/7)*g((a-12)/7)*np.clip((-z-72)/10,0,1)
z+=.4*g((y-1599)/5)*g(a/9)*np.clip((-z-81)/10,0,1)
# Die Stirn setzt über der Nasenwurzel an, das Kinn läuft unter der Lippe aus.
z-=.45*g((y-1648)/6)*g(a/23)*np.clip((-z-56)/12,0,1)
z+=.46*g((y-1548)/4)*g(a/16)*np.clip((-z-65)/9,0,1)
# Stirn und Nasenrücken im Profil. Zu den Augenhöhlen hin ausblenden,
# damit die Lider ihre Auflage behalten.
from scipy.interpolate import PchipInterpolator
profil=PchipInterpolator([1588,1599,1608,1618,1629,1637,1642,1649,1662,1684,1704,1716],
                         [0,0,2.4,6.8,8.5,6.1,6.9,8.4,7.1,5.1,1.3,0])
breite=13+29*np.clip((y-1635)/36,0,1)
z-=profil(np.clip(y,1588,1716))*g(a/breite)*np.clip((-z-41)/21,0,1)
z+=1.2*g((y-1569)/5)*g(a/14)*np.clip((-z-64)/15,0,1)
z+=1.1*g((y-1591)/3)*g((a-10)/3.2)*np.clip((-z-76)/10,0,1)
z-=1.2*g((y-1595)/5)*g((a-13)/4)*np.clip((-z-77)/10,0,1)
# Profil G-150. Die Kuppe runder aufbauen, den Nasensteg unten
# zurücknehmen und den Nasenflügel seitlich vom Steg lösen.
ruecken=np.clip((-z-72)/16,0,1)*g(a/9)
z-=ruecken*(1.72*g((y-1622)/6.7)+1.4*g((y-1611)/8)+2.35*g((y-1601)/5.7))
z+=ruecken*2.7*g((y-1588)/4)
z+=2.1*g((a-10)/4.3)*g((y-1594)/6.8)*np.clip((-z-79)/9,0,1)
y+=.72*g((a-9)/4)*g((y-1591)/3.2)*np.clip((-z-79)/8,0,1)
# Steilere obere Stirn, markanter Jochbogen und weich auslaufende Wangenmulde.
vorne=np.clip((-z-32)/26,0,1)
z-=5.25*g((y-1692)/12.5)*g(a/40)*vorne
# Die Stirn läuft gerundet unter dem Haaransatz weiter.
z-=2.65*g((y-1699)/7.6)*g(a/27)*vorne
z-=2.85*g((a-42)/22)*g((y-1616)/15)*vorne
x+=np.sign(x)*2.1*g((a-54)/15)*g((y-1610)/14)*np.clip((-z+8)/38,0,1)
mulde=g((a-46-.41*(y-1586))/20)*g((y-1586)/21)
z+=2.85*mulde*vorne
x-=np.sign(x)*3.45*g((a-57)/16)*g((y-1583)/22)*np.clip((27-z)/46,0,1)
z-=1.16*g((a-12.6)/4.3)*g((y-1594.7)/4.8)*vorne
z+=1.34*g((a-9.4)/3.2)*g((y-1590.5)/2.05)*vorne
z-=.75*g(a/4.2)*g((y-1589)/4.6)*vorne
# Seitliche Rundung des Nasenflügels, Saum der Öffnung und Übergang zur Wange.
fluegel=g((a-13.6)/4.3)*g((y-1595)/5.5)*np.clip((-z-67)/13,0,1)
x+=np.sign(x)*2.1*fluegel
z-=1.85*fluegel
z+=1.1*g((a-17.8)/3.3)*g((y-1594)/6)*vorne
y+=1.12*g((a-10)/4.6)*g((y-1591)/3.2)*np.clip((-z-76)/10,0,1)
# Die Unterseite des Flügels wölbt sich über die Öffnung.
# Den Steg in der Mitte ausnehmen, seine Kontur stimmt schon.
a=np.abs(x)
seitlich=np.clip((a-5)/6,0,1)
saum=g((z+94)/6.7)*g((y-1590)/6.2)*seitlich
y+=4.25*saum
x+=np.sign(x)*(1.78*g((z+86)/5.5)*g((y-1595)/5.6)-2.9*g((z+97)/5.8)*g((y-1595)/6))*seitlich
z-=.78*g((y-1566)/3.2)*g(a/16)*vorne
z+=.92*g((y-1556)/4.2)*g(a/14)*vorne
z-=.78*g((y-1548)/3.5)*g(a/14)*vorne
# Sanfter Übergang vom inneren Augenwinkel zur oberen Wange.
z-=1.95*g((a-23)/9)*g((y-1607)/14)*vorne
z+=.85*g((y-1539)/4.6)*g(a/19)*vorne
# Die untere Lidkante fällt zur Mitte hin ab. Augenwinkel bleiben geschlossen.
abstand=a-32
y+=lid*(1.15*g((a-44)/4)-1.42*g(abstand/10)*g((y-1629)/5)-.68*g((a-20)/5))
z-=.74*lid*g((y-1629)/4)

# Äußerer Augenwinkel folgt der Krümmung des Augapfels nach hinten.
a=np.abs(x)
rand=g((y-1634)/10)*np.clip((-z-32)/16,0,1)
z+=3.54*g((a-48)/9)*rand
x+=np.sign(x)*1.25*g((a-46)/7)*rand
y+=rand*(.73*g((a-34)/11)+1.46*g((a-43)/6)*g((y-1637)/4)-.62*g((a-32)/9)*g((y-1639)/4))
# Die Lidspalte läuft außen flach aus, innen sinkt der Tränenwinkel ab.
y+=rand*(.32*g((a-43)/5)*g((y-1631)/4)-.24*g((a-20)/4)-.54*g((a-46)/4))
z-=.62*rand*g((a-44)/5)
# Vorderer Hals mit schrägem Muskelzug vom Ohr zum Brustbein.
f=np.clip((1510-y)/66,0,1)
x*=1-.32*f*f
z[:]=24+(z-24)*(1-.24*f*f)
brust=np.clip((1510-y)/100,0,1)
vorderseite=np.clip((40-z)/46,0,1)*np.clip((101-np.abs(x))/36,0,1)
z-=vorderseite*(17*np.sin(np.pi*brust)**2-17*np.clip((1439-y)/25,0,1))

# Eine Catmull-Clark-Stufe, für UV-Inseln getrennt. Randpunkte bleiben fest.
def glattes_netz(punkte,f):
    mitte=punkte[f].mean(axis=1)
    kanten=np.stack([f,np.roll(f,-1,axis=1)],axis=2).reshape(-1,2)
    paar,index,grad=np.unique(np.sort(kanten,axis=1),axis=0,return_inverse=True,return_counts=True)
    index=index.reshape(-1,4)
    rand=punkte[paar].mean(axis=1)
    zwischen=rand*2
    np.add.at(zwischen,index,mitte[:,None,:])
    zwischen=np.where((grad==2)[:,None],zwischen/4,rand)
    neu=np.zeros_like(punkte)
    np.add.at(neu,f,mitte[:,None,:]+2*rand[index])
    zahl=np.maximum(1,np.bincount(f.ravel(),minlength=len(punkte)))[:,None]
    neu=(neu/zahl+(zahl-3)*punkte)/zahl
    neu[paar[grad!=2]]=punkte[paar[grad!=2]]
    e=index+len(punkte)
    c=np.arange(len(f))[:,None]+len(punkte)+len(paar)
    return np.vstack([neu,zwischen,mitte]),np.stack([f,e,c+np.zeros_like(e),np.roll(e,1,axis=1)],axis=2).reshape(-1,4)
v,fl=glattes_netz(v,fl)
uv,textur=glattes_netz(uv,textur)
# Lippe anhand der verbundenen Flächen schließen, ohne den Spalt
# zu verschweißen. Die Innenkanten bleiben beim Sprechen trennbar.
x,y,z=v.T
a=np.abs(x)
hals=np.clip((1527-y)/14,0,1)*np.clip((y-1420)/29,0,1)*np.clip((35-z)/38,0,1)
zug=a-15-.435*(y-1450)
z-=hals*(4.4*g(zug/8)-1.9*g((zug-11)/6)+2.4*g(x/10)*g((y-1497)/14))
z+=hals*(1.4*g(x/11)*g((y-1451)/10)-3.4*g((y-1441-.22*a)/6)*g((a-36)/27))
lip=(np.abs(x)<22.5)&(np.abs(y-1563)<11)&(z<-73)
u,b=fl.ravel(),np.roll(fl,-1,axis=1).ravel()
gut=lip[u]&lip[b]
graph=coo_matrix((np.ones(gut.sum()),(u[gut],b[gut])),shape=(len(v),len(v)))
_,teil=connected_components(graph,directed=False)
for nr in np.unique(teil[lip]):
    gruppe=teil==nr
    unten=y[gruppe].mean()<1563
    y[gruppe]+=(.85 if unten else -.65)*g((y[gruppe]-1563)/5)*np.clip((22.5-np.abs(x[gruppe]))/3,0,1)*np.clip((-z[gruppe]-73)/3,0,1)
dreieck=fl[:,[0,1,2,0,2,3]].reshape(-1,3)
normalen=np.zeros_like(v)
p,q,r=v[dreieck].transpose(1,0,2)
np.add.at(normalen,dreieck,np.cross(q-p,r-p)[:,None,:])
normalen/=np.maximum(1e-10,np.linalg.norm(normalen,axis=1)[:,None])
ecken,indizes=np.unique(np.stack([dreieck.ravel(),textur[:,[0,1,2,0,2,3]].ravel()],axis=1),axis=0,return_inverse=True)
i,j=ecken.T
with Path(sys.argv[2]).open('x') as aus:
    json.dump(dict(xyz=v[i].round(5).tolist(),n=normalen[i].round(6).tolist(),uv=uv[j].round(7).tolist(),index=indizes.ravel().tolist()),aus,separators=(',',':'))
