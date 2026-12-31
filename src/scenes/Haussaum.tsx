/** D1724 · Ein festes Netz für den kleinen Hof. Der Stammplan, die
 * Schattenwerfer und die beweglichen Instanzpuffer bleiben davon unabhängig. */
import * as THREE from 'three';
import { useEffect, useMemo, useState } from 'react';
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { SAUMWIND, type Saumpflanze } from '../world/siedlungssaum.js';
import { HORST_SCHWELLE, horstRechteckAbWurzel, ladeHorstAtlas, type HorstAtlas } from '../world/grashorst.js';
import { mitWindfeld, WIND_GLSL } from '../world/windfeld.js';
import { mitKameralaub } from '../world/kameralaub.js';
import { mitRegenfilm } from '../world/regenmaterial.js';
import daten from '../../content/wildwuchs.json';

type Netze=ReadonlyMap<string,THREE.BufferGeometry>;
export function saumnetz(pflanzen:readonly Saumpflanze[],netze:Netze,atlas:HorstAtlas) {
  const pos:number[]=[],normal:number[]=[],uv:number[]=[],fuss:number[]=[],index:number[]=[];
  const v=new THREE.Vector3(),achse=new THREE.Vector3(0,1,0);
  for(const p of pflanzen) {
    const {x,y,z,drehung,form}=p;
    const start=pos.length/3;
    if(typeof form!=='number') {
      // Die Weltmatrix des GLB-Knotens steckt bereits in der Geometrie.
      const g=netze.get(form+'_1')!, a=g.attributes;
      for(let i=0;i<a.position.count;i++) {
        v.fromBufferAttribute(a.position,i).applyAxisAngle(achse,drehung);
        pos.push(x+v.x,y+v.y,z+v.z);
        v.fromBufferAttribute(a.normal,i).applyAxisAngle(achse,drehung);
        normal.push(v.x,v.y,v.z);
        uv.push(a.uv.getX(i),a.uv.getY(i));
        fuss.push(x,z,a.aWind.getX(i),0);
      }
      for(const i of g.index!.array) index.push(start+i);
      continue;
    }
    const [quelle,mass,grenzen]=daten.haussaum.horste[form] as [string,number,number[]];
    const k=atlas.kacheln.find(t=>t.quelle===quelle);
    if(!k || k.groesse!==mass) throw Error('Abweichender Horstatlas bei '+quelle);
    const [u,v0,du,dv]=horstRechteckAbWurzel(k),[links,rechts,oben,unten]=grenzen;
    // D272: zwei rechtwinklige, in halber Höhe geteilte Flanken.
    // Auf die Alpha-Hülle begrenzen, ohne die Pixel pro Meter zu ändern.
    const n=384;
    for(const winkel of [drehung,drehung+Math.PI/2]) {
      const anfang=pos.length/3;
      for(const t of [0,.5,1]) for(const spalte of [links,rechts+1]) {
        const q=(spalte/n-.5)*mass, h=t*(unten+1-oben)/n;
        pos.push(x+q*Math.cos(winkel),y+h*mass,z-q*Math.sin(winkel));
        normal.push(0,1,0);
        uv.push(u+du*spalte/n,v0+dv*(1-(unten+1)/n+h));
        fuss.push(x,z,t*t*mass,1);
      }
      for(const i of [anfang,anfang+2]) index.push(i,i+1,i+3,i,i+3,i+2);
    }
  }
  const g=new THREE.BufferGeometry();
  for(const [name,werte,n] of [['position',pos,3],['normal',normal,3],['uv',uv,2],['saumFuss',fuss,4]] as const)
    g.setAttribute(name,new THREE.Float32BufferAttribute(werte,n));
  g.setIndex(index);
  g.computeBoundingSphere();
  g.boundingSphere!.radius+=SAUMWIND*Math.hypot(1,.5);
  return g;
}

export function saumstoff(basis:THREE.MeshStandardMaterial,atlas:HorstAtlas,zeit:{value:number}) {
  const m=basis.clone();
  m.alphaToCoverage=true;
  m.customProgramCacheKey=()=> 'wildwuchs-haussaum';
  m.onBeforeCompile=s=>{
    mitWindfeld(s);
    s.uniforms.uHorste={value:atlas.textur};
    s.uniforms.uSaumzeit=zeit;
    s.vertexShader='attribute vec4 saumFuss; varying float vHorst; uniform float uSaumzeit;\n'+s.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vHorst=saumFuss.w;
        vec2 ort=saumFuss.xy;
        ${PHYSIK_AKTIV ? `vec2 wind=${WIND_GLSL}*windlast(ort);` : `
          float phase=dot(ort,vec2(.09,.07));
          vec2 wind=vec2(.72*sin(uSaumzeit*.55+phase)+.28*sin(uSaumzeit*1.6+phase*1.9),
            .5*cos(uSaumzeit*.42+phase*1.3));`}
        transformed.xz+=wind*(${SAUMWIND}*saumFuss.z);`);
    // Der Horstatlas enthält linear mit Alpha gewichtete Farben (D272).
    s.fragmentShader='uniform sampler2D uHorste; varying float vHorst;\n'+s.fragmentShader
      .replace('#include <map_fragment>',`
        if(vHorst>.5) {
          vec4 h=texture2D(uHorste,vMapUv);
          diffuseColor*=vec4(h.rgb/max(h.a,1e-5),h.a*(alphaTest/${HORST_SCHWELLE}));
        } else {
          diffuseColor*=texture2D(map,vMapUv);
        }`)
      .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nif(vHorst>.5) normal=normalize(vNormal);');
  };
  mitKameralaub(m);
  return mitRegenfilm(m,'blatt');
}

export function Haussaum({pflanzen,netze,basis,zeit}:{
  pflanzen:readonly Saumpflanze[];netze:Netze;basis:THREE.MeshStandardMaterial;zeit:{value:number}
}) {
  const [atlas,setze]=useState<HorstAtlas>();
  useEffect(()=>{
    let aktiv=true;
    void ladeHorstAtlas().then(a=>{if(aktiv) setze(a);});
    return ()=>{aktiv=false;};
  },[]);
  const g=useMemo(()=>atlas && saumnetz(pflanzen,netze,atlas),[pflanzen,netze,atlas]);
  const m=useMemo(()=>atlas && saumstoff(basis,atlas,zeit),[atlas,basis,zeit]);
  useEffect(()=>()=>{g?.dispose();m?.dispose();},[g,m]);
  return g && m ? <mesh geometry={g} material={m} name="Wildwuchs Haussaum" receiveShadow /> : null;
}
