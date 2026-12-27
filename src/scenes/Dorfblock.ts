/** D1635 · Wohnblock 1709. Geschlossene Wandfelder und Pfannen teilen
 * ein Netz, die Laubkarten ein zweites. Der Rohbau bleibt im Hauspuffer. */
import * as T from 'three';
import daten from '../../content/dorfheute.json';
import { ladeBild } from '../world/bildspeicher.js';
import { kartenMaterial } from '../world/efeukarten.js';
import type { Blockhaut } from '../world/dorfteil.js';

type Licht = (m:T.MeshStandardMaterial)=>T.MeshStandardMaterial;

function kalkputz() {
  const fotos=daten.muster.fotos;
  // Den geschlossenen, mattgrauen Grundkörper auch bei fehlender Karte
  // beibehalten. Erst mit vollständigem Satz auf den Fotoauftrag gehen.
  const bereit={value:false};
  const normalScale=new T.Vector2(0,0);
  const dachBereit={value:false};
  let geladen=0, dachGeladen=0;
  const karte=(name:string,art='Diffuse')=>{
    const t=ladeBild(`/material/dorf-1684-${name}-${art}.webp`,()=>{
      if(name===fotos.pfanne) {
        dachBereit.value=++dachGeladen===2;
        return;
      }
      if(++geladen===3) {
        bereit.value=true;
        normalScale.setScalar(.65);
      }
    });
    t.wrapS=t.wrapT=T.RepeatWrapping;
    if(art==='Diffuse') {
      t.colorSpace=T.SRGBColorSpace;
      t.anisotropy=4;
    }
    return t;
  };
  const kern=karte(fotos.unterputz), relief=karte(fotos.putz,'nor_gl');
  const pfanne=karte(fotos.pfanne), wulst=karte(fotos.pfanne,'nor_gl');
  const putz=new T.MeshStandardMaterial({map:karte(fotos.putz), normalMap:relief,
    roughness:.92});
  putz.normalScale=normalScale;
  putz.customProgramCacheKey=()=>'block-1709';
  putz.onBeforeCompile=sh=>{
    sh.uniforms.uUnterputz={value:kern};
    sh.uniforms.uPutzBereit=bereit;
    sh.uniforms.uPfanne={value:pfanne};
    sh.uniforms.uWulst={value:wulst};
    sh.uniforms.uDachBereit=dachBereit;
    // 16 Spalten und 13 Reihen im Foto, Maße wie in Musterdach.
    const mass=daten.pfanne;
    sh.uniforms.uDeckmass={value:new T.Vector2(16*mass.breiteM,13*mass.schrittM)};
    sh.vertexShader='attribute float nass; varying float vNass, vDach; uniform vec2 uDeckmass;\n'+sh.vertexShader.replace(
      '#include <uv_vertex>', `#include <uv_vertex>
      vNass=nass; vDach=step(.65,normal.y);
      vNormalMapUv/=vDach>.5 ? uDeckmass : vec2(3.2);`);
    sh.fragmentShader=`uniform bool uPutzBereit, uDachBereit;
      uniform sampler2D uUnterputz, uPfanne, uWulst;
      varying float vNass, vDach;
    `+sh.fragmentShader.replace(
      '#include <map_fragment>',`
      if(vDach>.5) {
        vec3 ziegel=texture2D(uPfanne,vNormalMapUv).rgb;
        // Staufeuchte in rauen Fugen, mit höherem Anteil an der Tropflinie.
        float moos=smoothstep(.22,.54,texture2D(uUnterputz,vMapUv*.21).g+.12*vNass);
        float falz=1.-smoothstep(.06,.32,ziegel.g);
        vec3 alt=mix(ziegel*vec3(.76,.70,.61),vec3(.063,.076,.022),moos*falz);
        diffuseColor.rgb*=uDachBereit ? alt : vec3(.105,.081,.064);
      } else {
      // Dieselben 3,2 und 2,1 m wie an der Halle. Das Wasser läuft an
      // einzelnen Lecks unter der Traufe und unter den Bankenden ab.
      vec2 p=vMapUv;
      vec2 ablauf=vec2(p.x*1.7+.036*sin(p.y*6.),p.y*.28);
      vec3 kalk=texture2D(map,p/3.2).rgb;
      vec3 grau=texture2D(uUnterputz,p/2.1+vec2(.37,.84)).rgb;
      float spur=texture2D(uUnterputz,ablauf).g;
      float feld=.5+.24*sin(.91*p.x+.58*p.y)+.24*cos(1.38*p.x-.81*p.y);
      float feuchte=clamp(vNass*(.62+1.35*spur)+.14*feld,0.,1.);
      float ausbruch=smoothstep(.71,.81,feuchte+.33*(grau.r-.26));
      kalk=mix(kalk,texture2D(map,p/3.2+vec2(.45,.23)).rgb,feld);
      vec3 grund=mix(kalk*vec3(.63,.59,.51),grau*vec3(.68,.66,.60),ausbruch);
      diffuseColor.rgb*=uPutzBereit ? grund*(1.-.44*feuchte-.16*feld) : vec3(.24,.205,.165);
      }
    `).replace('#include <normal_fragment_maps>',`
      if(vDach>.5) {
        vec3 profil=texture2D(uWulst,vNormalMapUv).xyz*2.-1.;
        if(uDachBereit) normal=normalize(tbn*profil);
      } else {
        #include <normal_fragment_maps>
      }
    `);
  };
  return {putz,kern,pfanne,wulst};
}

/** Kachel und Herbstfärbung je Instanz. Ein Atlas für Efeu, Rebe und
 * die gebündelten Blätter der Sträucher in der Mittelfassung. */
function laub(haut:Blockhaut,licht:Licht) {
  const m=kartenMaterial('efeu',.69), karte=m.onBeforeCompile;
  m.customProgramCacheKey=()=>'laub-1709';
  m.onBeforeCompile=(sh,r)=>{
    karte.call(m,sh,r);
    sh.vertexShader='attribute vec3 atlas; varying float vHerbst;\n'+sh.vertexShader.replace(
      '#include <uv_vertex>',`#include <uv_vertex>
      vMapUv=atlas.xy+.005+vMapUv*.49;
      vNormalMapUv=vMapUv;
      vHerbst=atlas.z;`);
    sh.fragmentShader='varying float vHerbst;\n'+sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      vec3 rost=diffuseColor.g*vec3(2.12,.52,.16);
      diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.39,1.29,.89),rost,vHerbst);`)
      // Wie im Haus-Efeu D1088 nähert der indirekte Anteil das durch
      // die Blattlage hindurchtretende Licht an. Kein Eigenlicht.
      .replace('#include <aomap_fragment>',`#include <aomap_fragment>
      reflectedLight.indirectDiffuse *= vec3(1.80, 1.95, 1.40);`);
  };
  const g=new T.PlaneGeometry(), werte:number[]=[];
  const netz=new T.InstancedMesh(g,licht(m),haut.polster.length);
  const z=new T.Vector3(0,0,1), q=new T.Quaternion(), dreh=q.clone(), lage=new T.Matrix4();
  const ort=z.clone(), mass=z.clone(), n=z.clone();
  haut.polster.forEach((p,i)=>{
    q.setFromUnitVectors(z,n.fromArray(p.normal).normalize()).multiply(dreh.setFromAxisAngle(z,p.winkel));
    netz.setMatrixAt(i,lage.compose(ort.fromArray(p.ort),q,mass.set(p.kante,p.kante,1)));
    werte.push(.5*(p.kachel%2),p.kachel<2 ? .5 : 0,p.herbst);
  });
  g.setAttribute('atlas',new T.InstancedBufferAttribute(new Float32Array(werte),3));
  netz.receiveShadow=true;
  return netz;
}

export function baueBlockhaut(haut:Blockhaut,licht:Licht) {
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(haut.position,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(haut.uv,2));
  g.setAttribute('nass',new T.Float32BufferAttribute(haut.nass,1));
  g.computeVertexNormals();
  const {putz,kern,pfanne,wulst}=kalkputz();
  const wand=new T.Mesh(g,licht(putz)), pflanzen=laub(haut,licht);
  wand.castShadow=wand.receiveShadow=true;
  const gruppe=new T.Group().add(wand,pflanzen);
  return {gruppe,haut,freigeben() {
    gruppe.removeFromParent();
    for(const m of [putz,pflanzen.material]) {
      m.map?.dispose();
      m.normalMap?.dispose();
      m.dispose();
    }
    g.dispose();
    pflanzen.geometry.dispose();
    pflanzen.dispose();
    kern.dispose();
    pfanne.dispose();
    wulst.dispose();
  }};
}
