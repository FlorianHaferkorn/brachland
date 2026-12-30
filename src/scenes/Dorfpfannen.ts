/** D1621. Eine profilierte Pfanne für alle Dächer, Maße quer und längs normiert, Höhe in m. */
import * as THREE from 'three';
import { deckeFeld, type Deckfeld, type Pfanne } from '../world/dorfdeckung.js';
import type { Dorfgruppe } from '../world/dorfteil.js';
import { SCHATTENHUELLEN_EBENE } from './sichtweiten.js';

/** Geschlossene Wand- und Dachfelder für den Sonnenpass. Auf Ebene 0
 * zeichnet Three auch eine Hülle ohne Farb- und Tiefenschreibzugriff. */
export function schattenhuelle(name:string,position:number[]) {
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  const m=new THREE.MeshBasicMaterial({side:THREE.DoubleSide,colorWrite:false,depthWrite:false});
  const netz=new THREE.Mesh(g,m);
  netz.name=name;
  netz.castShadow=true;
  netz.raycast=()=>{};
  netz.layers.set(SCHATTENHUELLEN_EBENE);
  return netz;
}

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

/** Nur am Werkstatthof und nur für Netze ohne Schattenwurf.
 * Je 16 benachbarte Teile konservativ testen. Die Kapazitätsentscheidung
 * für ganze Häuser und die Reihenfolge der Instanzen bleiben erhalten. */
export function hofauswahl(netz:THREE.InstancedMesh,weite:number,innen=0,windreserveM?:number) {
  const block=16, voll=netz.instanceMatrix.count;
  const matrizen=new Float32Array(voll*16),farben=new Float32Array(voll*3);
  const grenzen=Array.from({length:Math.ceil(voll/block)},()=>new THREE.Box3());
  const sichtbar=new Uint8Array(grenzen.length), ort=new THREE.Vector3();
  const sicht=new THREE.Frustum(), pv=new THREE.Matrix4(), zuletzt=new THREE.Matrix4();
  const gesamt=new THREE.Box3();
  netz.geometry.computeBoundingBox();
  const {min,max}=netz.geometry.boundingBox!;
  const x=Math.max(-min.x,max.x), y=Math.max(-min.y,max.y), z=Math.max(-min.z,max.z);
  let anzahl=0,neu=false;
  function merke() {
    anzahl=netz.count;
    netz.visible=anzahl>0;
    neu=true;
    gesamt.makeEmpty();
    matrizen.set(netz.instanceMatrix.array.subarray(0,anzahl*16));
    if(netz.instanceColor) farben.set(netz.instanceColor.array.subarray(0,anzahl*3));
    for(let i=0;i<anzahl;i+=block) {
      const box=grenzen[i/block].makeEmpty();
      // Pfannen und Zubehör haben 1 m Drehreserve. Ortsfeste Gräser
      // benötigen zusätzlich zur Hülle nur ihren maximalen Windversatz.
      let radius=windreserveM===undefined ? 1 : 0;
      for(let j=i;j<Math.min(i+block,anzahl);j++) {
        const k=j*16;
        box.expandByPoint(ort.fromArray(matrizen,k+12));
        // Halbmaße der gedrehten Hüllbox, auch für geneigte und gescherte Achsen.
        for(let l=k;l<k+3;l++) radius=Math.max(radius,
          x*Math.abs(matrizen[l])+y*Math.abs(matrizen[l+4])+z*Math.abs(matrizen[l+8]));
      }
      gesamt.union(box.expandByScalar(radius+(windreserveM??0)));
    }
    // Eine Kugel für alle Blickrichtungen. Den zweiten Durchgang über
    // jede einzelne Matrix in InstancedMesh.computeBoundingSphere sparen.
    gesamt.getBoundingSphere(netz.boundingSphere??=new THREE.Sphere());
  }
  function sichte(kamera:THREE.Camera) {
    if(!anzahl) return;
    pv.multiplyMatrices(kamera.projectionMatrix,kamera.matrixWorldInverse);
    if(!neu && zuletzt.equals(pv)) return;
    zuletzt.copy(pv);
    sicht.setFromProjectionMatrix(pv);
    let ab=neu ? 0 : anzahl, anfang=0;
    for(let i=0;i<anzahl;i+=block) {
      const j=i/block, box=grenzen[j];
      // Jenseits der Ausblendung verwirft der Shader das ganze Teil.
      const k=kamera.position;
      const imKern=innen>0 &&
        Math.max(Math.abs(k.x-box.min.x),Math.abs(k.x-box.max.x))**2+
        Math.max(Math.abs(k.y-box.min.y),Math.abs(k.y-box.max.y))**2+
        Math.max(Math.abs(k.z-box.min.z),Math.abs(k.z-box.max.z))**2 <= innen*innen;
      const an=Number(!imKern && sicht.intersectsBox(box) && box.distanceToPoint(k)<=weite);
      if(an!==sichtbar[j] && ab===anzahl) ab=i;
      sichtbar[j]=an;
      if(i<ab && an) anfang+=block;
    }
    if(ab===anzahl) return;
    neu=false;
    // Bei Drehung den unveränderten Anfang im GPU-Puffer belassen.
    netz.count=anfang;
    for(let i=ab;i<anzahl;) {
      if(!sichtbar[i/block]) { i+=block; continue; }
      const von=i;
      do { i+=block; } while(i<anzahl && sichtbar[i/block]);
      const bis=Math.min(i,anzahl);
      netz.instanceMatrix.array.set(matrizen.subarray(von*16,bis*16),netz.count*16);
      netz.instanceColor!.array.set(farben.subarray(von*3,bis*3),netz.count*3);
      netz.count+=bis-von;
    }
    netz.visible=netz.count>0;
    if(netz.count>anfang) for(const p of [netz.instanceMatrix,netz.instanceColor!]) {
      // Bei verdecktem Netz kann der vorherige Upload noch ausstehen.
      const start=Math.min(anfang*p.itemSize,p.updateRanges[0]?.start??Infinity);
      p.clearUpdateRanges();
      p.addUpdateRange(start,netz.count*p.itemSize-start);
      p.needsUpdate=true;
    }
  }
  return {merke,sichte};
}

export function pfannensatz(licht:(m:THREE.MeshStandardMaterial)=>THREE.MeshStandardMaterial) {
  const material=licht(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92,side:THREE.DoubleSide}));
  blendeFerne(material,21,34);
  const netz=new THREE.InstancedMesh(pfannengeometrie(),material,22000);
  netz.receiveShadow=true;
  netz.count=0;
  const cache=new WeakMap<Deckfeld,Pfanne[]>(), m=new THREE.Matrix4(), farbe=new THREE.Color();
  let hof:ReturnType<typeof hofauswahl>|undefined, imHof=false;
  const grundton=new THREE.Color();
  function setze(gruppen:Dorfgruppe[], blick:THREE.Vector3, ortsprobe=false, vorrechnen=false) {
    netz.count=0;
    for(const g of gruppen) for(const f of g.deckung??[]) {
      if(vorrechnen && netz.count>=netz.instanceMatrix.count) break;
      const [a,b,c]=f.first;
      if(Math.hypot(a-blick.x,b-blick.y,c-blick.z)>38+Math.hypot(f.laenge,f.lauf,f.fall)) continue;
      let pfannen=cache.get(f);
      if(!pfannen) { pfannen=deckeFeld(f); cache.set(f,pfannen); }
      if(vorrechnen) grundton.set(f.ton);
      for(const {ort:[u,v,w],x,y,z,folge} of pfannen) {
        if((u-blick.x)**2+(v-blick.y)**2+(w-blick.z)**2>38**2 || netz.count>=netz.instanceMatrix.count) continue;
        m.set(x[0],y[0],z[0],u,x[1],y[1],z[1],v,x[2],y[2],z[2],w,0,0,0,1);
        netz.setMatrixAt(netz.count,m);
        netz.setColorAt(netz.count++,(vorrechnen ? farbe.copy(grundton) : farbe.set(f.ton)).multiplyScalar(.82+.39*folge));
      }
    }
    imHof=ortsprobe;
    if(imHof) (hof??=hofauswahl(netz,34)).merke();
  }
  return {netz,setze,sichte(kamera:THREE.Camera) { if(imHof) { kamera.updateMatrixWorld(); hof!.sichte(kamera); } }};
}
