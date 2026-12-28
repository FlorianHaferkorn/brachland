/** D1338 · Lenker. Ein eigenes, hohles Netz in Griffkoordinaten.
 * +Y zum Knauf, +Z zum Gürtel, X quer über die Schneide. */
import * as T from 'three';
import { FIGUR } from '../figur/werte.js';

type Punkt = [number, number, number];

export function baueScheide(stufe = 0) {
  // Werkstattmaße in mm. Lineares Lederbraun wie mat_leder in
  // tools/waffenentwurf.py, Schnittkante dunkler, gewachster Faden heller.
  const w = FIGUR.kimodo.scheide;
  const d = 1000*w.leder, spiel = 1000*w.spiel, halb = 500*w.riemen;
  const ecken: number[] = [], farben: number[] = [];
  function dreieck(a: Punkt, b: Punkt, c: Punkt, licht: number) {
    for (const [x,y,z] of [a,b,c]) {
      ecken.push(x/1000,y/1000,z/1000);
      farben.push(.10*licht,.05*licht,.028*licht);
    }
  }
  function mantel(a: Punkt[], b: Punkt[], licht: number) {
    for (let i=0; i<a.length; ++i) {
      const j = (i+1)%a.length;
      dreieck(a[i],a[j],b[j],licht);
      dreieck(a[i],b[j],b[i],licht);
    }
  }
  function deckel(ring: Punkt[], licht: number) {
    for (let i=2; i<ring.length; ++i) dreieck(ring[0],ring[i-1],ring[i],licht);
  }

  // Hüllkurve des ausgezogenen Blatts aus klinge_d in waffenentwurf.py
  // einschließlich der Rundung zwischen den Stützstellen. Erst unterhalb
  // der breitesten Stelle verjüngen, sonst klemmt die Schneide im Mund.
  const kontur = [[83,-29.3,21.6],[640,-29.3,21.6],[684,-26,21.6],
    [717,-17,20],[745,-5,17],[765,6,14],[769,7,13]];
  const tiefe = (y:number) => stufe>=3 && y>100 ? 100+(y-100)*751/665 : y;
  const dicke = 2.3+spiel;
  function ring(y:number, links:number, rechts:number, auftrag:number): Punkt[] {
    const a=links-spiel-auftrag, b=rechts+spiel+auftrag, h=dicke+auftrag;
    const fase = .6+auftrag*(2-Math.SQRT2);
    return [[a+fase,y,-h],[b-fase,y,-h],[b,y,-h+fase],[b,y,h-fase],
      [b-fase,y,h],[a+fase,y,h],[a,y,h-fase],[a,y,-h+fase]];
  }
  let aussen: Punkt[] = [], innen: Punkt[] = [];
  let naht = 90;
  for (const [i,[s,l,r]] of kontur.entries()) {
    const y = tiefe(s);
    const a = ring(-y-(i===kontur.length-1 ? d : 0),l,r,d);
    const b = ring(-y,l,r,0);
    if (!i) mantel(b,a,.75);
    else {
      mantel(aussen,a,1);
      mantel(b,innen,.48);
      // Sattlernaht auf der Außenseite. Jeder Stich ist ein kleiner
      // erhabener Faden mit beiden Enden im Leder.
      const von = aussen[0], bis = a[0], z = -dicke-d;
      const x = (t:number) => T.MathUtils.mapLinear(-t,von[1],bis[1],von[0],bis[0])+1;
      for (; naht < -bis[1]-4; naht+=1000*w.stich) {
        const faden = (t:number): Punkt[] => [[x(t)-.6,-t,z+.2],[x(t),-t,z-.9],[x(t)+.6,-t,z+.2]];
        const anfang = faden(naht-3), ende = faden(naht+3);
        mantel(anfang,ende,2.4);
        for (let k=0;k<3;++k) {
          const j=(k+1)%3;
          dreieck(anfang[j],anfang[k],[x(naht-4),4-naht,z+.3],2.4);
          dreieck(ende[k],ende[j],[x(naht+4),-4-naht,z+.3],2.4);
        }
      }
    }
    aussen=a; innen=b;
  }
  deckel(aussen,.8);
  deckel(innen.reverse(),.48);

  // Zwei gefaltete Riemen neben den Griffschrauben. Die Rückläufe
  // treffen unten wieder auf das angenähte Leder am Scheidenmund.
  const z = dicke+d-.3;
  const profil = [[-131,z],[-83,z],[-74,11],[-48,15],[-32,15],[-27,20],[-27,21],
    [-32,26],[-79,26],[-94,z+2*d],[-131,z+2*d]]
    .map(([y,z])=>new T.Vector2(y,z));
  const schlitz = [[-93,z+d],[-78,26-d],[-33,26-d],[-27-d,21],[-27-d,20],
    [-33,15+d],[-48,15+d],[-74,11+d],[-84,z+d]]
    .map(([y,z])=>new T.Vector2(y,z));
  const schnitt = T.ShapeUtils.triangulateShape(profil,[schlitz]);
  for (const mitte of [-22,22]) {
    const seite = (x:number) => [...profil,...schlitz].map<Punkt>(p=>[mitte+x,p.x,p.y]);
    const links=seite(-halb), rechts=seite(halb);
    mantel(links.slice(0,profil.length),rechts.slice(0,profil.length),.88);
    mantel(links.slice(profil.length),rechts.slice(profil.length),.65);
    for (const [a,b,c] of schnitt) {
      dreieck(links[c],links[b],links[a],.7);
      dreieck(rechts[a],rechts[b],rechts[c],.7);
    }
  }
  const netz = new T.BufferGeometry();
  netz.setAttribute('position',new T.Float32BufferAttribute(ecken,3));
  netz.setAttribute('color',new T.Float32BufferAttribute(farben,3));
  netz.computeVertexNormals();
  const scheide = new T.Mesh(netz,new T.MeshStandardMaterial({vertexColors:true, roughness:.79}));
  scheide.name='Kim_Scheide';
  scheide.castShadow=scheide.receiveShadow=true;
  return scheide;
}
