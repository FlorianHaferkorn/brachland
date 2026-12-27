/** D1621. Eine profilierte Pfanne für alle Dächer, Maße quer und längs normiert, Höhe in m. */
import * as THREE from 'three';
import { deckeFeld, type Deckfeld, type Pfanne } from '../world/dorfdeckung.js';
import type { Dorfgruppe } from '../world/dorfteil.js';

function pfannengeometrie() {
  const geo=new THREE.BufferGeometry(), punkte:number[]=[], farben:number[]=[], index:number[]=[];
  // Der Aufwurf am Ende trägt die nächste Pfanne. Seitenfalz und Wasserlauf.
  const profil=[[-.5,.008],[-.43,.022],[-.34,.026],[-.23,.009],[.03,0],[.32,.003],[.46,.013],[.5,.009]];
  for(const [x,h] of profil) {
    const i=punkte.length/3, moos=x<-.4;
    punkte.push(x,h+.014,-.5, x,h+.039,.5, x,h+.018,.5);
    farben.push(.39,.38,.34, ...(moos ? [.64,.69,.36] : [1,.99,.95]), .33,.30,.24);
    if(i>0) index.push(i-3,i-2,i, i,i-2,i+1, i-2,i-1,i+1, i+1,i-1,i+2);
  }
  const ende=punkte.length/3-3;
  for(const i of [0,ende]) {
    const j=punkte.length/3;
    punkte.push(punkte[i*3],punkte[i*3+1]-.014,-.5);
    farben.push(.3,.26,.23);
    index.push(i,i+1,i+2,i,i+2,j);
  }
  geo.setAttribute('position',new THREE.Float32BufferAttribute(punkte,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(farben,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** Die geschlossene Haushaut bleibt hinter dem auslaufenden Detail stehen. */
export function blendeFerne(material:THREE.MeshStandardMaterial,von:number,bis:number) {
  const vorher=material.onBeforeCompile, schluessel=material.customProgramCacheKey();
  material.customProgramCacheKey=()=>schluessel+'-dorf-'+von+'-'+bis;
  material.onBeforeCompile=function(shader,r) {
    vorher.call(this,shader,r);
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float deckung = 1.0-smoothstep(${von}.,${bis}.,length(vViewPosition));
      if (deckung <= fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))))) discard;
    `);
  };
}

export function pfannensatz(licht:(m:THREE.MeshStandardMaterial)=>THREE.MeshStandardMaterial) {
  const material=licht(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92,side:THREE.DoubleSide}));
  blendeFerne(material,21,34);
  const netz=new THREE.InstancedMesh(pfannengeometrie(),material,22000);
  netz.receiveShadow=true;
  netz.count=0;
  const cache=new WeakMap<Deckfeld,Pfanne[]>(), m=new THREE.Matrix4(), farbe=new THREE.Color();
  function setze(gruppen:Dorfgruppe[], blick:THREE.Vector3) {
    netz.count=0;
    for(const g of gruppen) for(const f of g.deckung??[]) {
      const [a,b,c]=f.first;
      if(Math.hypot(a-blick.x,b-blick.y,c-blick.z)>38+Math.hypot(f.laenge,f.lauf,f.fall)) continue;
      let pfannen=cache.get(f);
      if(!pfannen) { pfannen=deckeFeld(f); cache.set(f,pfannen); }
      for(const {ort:[u,v,w],x,y,z,folge} of pfannen) {
        if((u-blick.x)**2+(v-blick.y)**2+(w-blick.z)**2>38**2 || netz.count>=netz.instanceMatrix.count) continue;
        m.set(x[0],y[0],z[0],u,x[1],y[1],z[1],v,x[2],y[2],z[2],w,0,0,0,1);
        netz.setMatrixAt(netz.count,m);
        netz.setColorAt(netz.count++,farbe.set(f.ton).multiplyScalar(.82+.39*folge));
      }
    }
  }
  return {netz,setze};
}
