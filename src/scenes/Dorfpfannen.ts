/** D1621. Eine profilierte Pfanne für alle Dächer, Maße quer und längs normiert, Höhe in m. */
import * as THREE from 'three';
import daten from '../../content/dorfheute.json';
import { AUSBAU_RAUSCHEN } from '../world/hausausbau.js';
import { DACHFLECHTEN, dachmoosGlsl, deckeFeld, pfannensteigung, type Deckfeld, type Pfanne } from '../world/dorfdeckung.js';
import type { Dorfgruppe } from '../world/dorfteil.js';
import { SCHATTENHUELLEN_EBENE } from './sichtweiten.js';

const dach = daten.dachfein;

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

function pfannengeometrie(fein = false) {
  const geo=new THREE.BufferGeometry(), punkte:number[]=[], farben:number[]=[], index:number[]=[];
  // Der Aufwurf am Ende trägt die nächste Pfanne. Seitenfalz und Wasserlauf.
  // D1828: Hohlpfanne nach reihendach.py (WELLE und NASE). Die
  // Tropfnase steht senkrecht. Ihre Normale bleibt vom Rücken getrennt.
  const profil=fein ? dach.profilM.map(([u,h])=>[u-.5,h]) : [[-.5,.008],[-.43,.022],[-.34,.026],[-.23,.009],[.03,0],[.32,.003],[.46,.013],[.5,.009]];
  for(const [x,h] of profil) {
    const i=punkte.length/3, moos=x<-.4;
    if(fein) {
      const nase=h+dach.naseM;
      punkte.push(x,h,-.5, x,nase,.5, x,nase,.5, x,h+.003,.5);
      farben.push(.62,.62,.62, 1,.99,.95, .62,.62,.62, .34,.34,.34);
      if(i) index.push(i-4,i-3,i, i,i-3,i+1, i-2,i-1,i+2, i+2,i-1,i+3);
      continue;
    }
    punkte.push(x,h+.014,-.5, x,h+.039,.5, x,h+.018,.5);
    farben.push(.39,.38,.34, ...(moos ? [.64,.69,.36] : [1,.99,.95]), .33,.30,.24);
    if(i>0) index.push(i-3,i-2,i, i,i-2,i+1, i-2,i-1,i+1, i+1,i-1,i+2);
  }
  const ende=punkte.length/3-3;
  if(!fein) for(const i of [0,ende]) {
    const j=punkte.length/3;
    punkte.push(punkte[i*3],punkte[i*3+1]-.014,-.5);
    farben.push(.3,.26,.23);
    index.push(i,i+1,i+2,i,i+2,j);
  }
  geo.setAttribute('position',new THREE.Float32BufferAttribute(punkte,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(farben,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // Gleiche Tangenten an beiden Seiten des Falzes. Die Extrema der
  // gepressten Welle liegen waagerecht. Normale vor der Instanzskalierung.
  if(fein) for(let j=0;j<profil.length;j++) {
    const steigung=pfannensteigung(j);
    const n=new THREE.Vector3(-steigung,1,-dach.naseM).normalize();
    for(const k of [0,1]) geo.attributes.normal.setXYZ(4*j+k,n.x,n.y,n.z);
  }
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
  const belag=netz.geometry.getAttribute('aDachmoos') as THREE.InstancedBufferAttribute|undefined;
  const mooswerte=belag ? new Uint8Array(voll) : undefined;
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
    if(mooswerte && belag) mooswerte.set(belag.array.subarray(0,anzahl));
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
      if(mooswerte && belag) belag.array.set(mooswerte.subarray(von,bis),netz.count);
      netz.count+=bis-von;
    }
    netz.visible=netz.count>0;
    if(belag && netz.count>anfang) belag.needsUpdate=true;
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

export function pfannensatz(licht:(m:THREE.MeshStandardMaterial)=>THREE.MeshStandardMaterial, fein=false) {
  const material=licht(new THREE.MeshStandardMaterial({vertexColors:true,roughness:.92,side:THREE.DoubleSide}));
  blendeFerne(material,21,34);
  if(fein) {
    // Indirektes Licht aus der AgX-Gegenrechnung, wie im Hausshader.
    const vorher=material.onBeforeCompile, key=material.customProgramCacheKey();
    material.customProgramCacheKey=()=>key+'-hohlpfanne';
    material.onBeforeCompile=function(shader,renderer) {
      vorher.call(this,shader,renderer);
      shader.vertexShader=shader.vertexShader.replace('#include <common>',
        '#include <common>\nattribute float aDachmoos; varying vec3 vPfannenort;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPfannenort=vec3((instanceMatrix*vec4(position,1.)).xz,aDachmoos);');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>',
        '#include <common>\nvarying vec3 vPfannenort; float verfallPixel=0.;\n'+AUSBAU_RAUSCHEN+dachmoosGlsl())
        .replace('#include <color_fragment>', `#include <color_fragment>
          verfallPixel=max(length(dFdx(vViewPosition)),length(dFdy(vViewPosition)));
          float dachMoos=vPfannenort.z;
          vec2 ziegelOrt=vPfannenort.xy;
          ${DACHFLECHTEN}`);
      shader.fragmentShader=shader.fragmentShader.replace('#include <aomap_fragment>',
        '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= dachLicht;');
    };
  }
  // Die kleinere Pfanne braucht 16 statt 32 Dreiecke. Beide Fassungen
  // teilen sich die Grenze von bisher 22 000 × 32 Dreiecken.
  const netz=new THREE.InstancedMesh(pfannengeometrie(fein),material,fein ? 44000 : 22000);
  const belag=fein ? new THREE.InstancedBufferAttribute(new Uint8Array(netz.instanceMatrix.count),1,true) : undefined;
  if(belag) netz.geometry.setAttribute('aDachmoos',belag);
  const basis = fein ? new THREE.Color(dach.ton[0]) : undefined;
  const patina=basis ? new THREE.Color(dach.altton) : undefined;
  const tonreihe = basis ? dach.ton.map(t=>new THREE.Color(t).lerp(basis,1-dach.streuung)) : undefined;
  netz.receiveShadow=true;
  netz.count=0;
  const cache=new WeakMap<Deckfeld,Pfanne[]>(), m=new THREE.Matrix4(), farbe=new THREE.Color();
  let hof:ReturnType<typeof hofauswahl>|undefined, imHof=false;
  const grundton=new THREE.Color();
  function setze(gruppen:Dorfgruppe[], blick:THREE.Vector3, ortsprobe=false, vorrechnen=false, frei=netz.instanceMatrix.count) {
    netz.count=0;
    let reserviert=0;
    for(const g of gruppen) for(const f of g.deckung??[]) {
      if(fein && !f.fein) continue;
      if(netz.count>=frei-reserviert) break;
      const [a,b,c]=f.first;
      if(Math.hypot(a-blick.x,b-blick.y,c-blick.z)>38+Math.hypot(f.laenge,f.lauf,f.fall)) continue;
      let pfannen=cache.get(f);
      // Erst die alte Reihenfolge einschließlich des 38-m-Vorrats auswerten.
      // Kein unverändertes Haus darf durch die kleineren Pfannen Plätze verlieren.
      const ersetzt=!fein && !!f.fein;
      if(!pfannen) { pfannen=deckeFeld(ersetzt ? {...f,fein:undefined} : f); cache.set(f,pfannen); }
      if(vorrechnen) grundton.set(f.ton);
      for(const {ort:[u,v,w],x,y,z,folge,moos,brand,ablauf,alter} of pfannen) {
        if(netz.count>=frei-reserviert) break;
        if((u-blick.x)**2+(v-blick.y)**2+(w-blick.z)**2>38**2) continue;
        if(ersetzt) { reserviert++; continue; }
        m.set(x[0],y[0],z[0],u,x[1],y[1],z[1],v,x[2],y[2],z[2],w,0,0,0,1);
        netz.setMatrixAt(netz.count,m);
        if(tonreihe && brand!==undefined) farbe.copy(tonreihe[brand]);
        else (vorrechnen ? farbe.copy(grundton) : farbe.set(f.ton)).multiplyScalar(.82+.39*folge);
        if(belag) belag.setX(netz.count,moos??0);
        if(alter && patina && basis && brand!==4) {
          farbe.r+=(patina.r-basis.r)*alter;
          farbe.g+=(patina.g-basis.g)*alter;
          farbe.b+=(patina.b-basis.b)*alter;
        }
        if(ablauf) farbe.multiplyScalar(1-.17*ablauf);
        netz.setColorAt(netz.count++,farbe);
      }
    }
    if(belag) belag.needsUpdate=true;
    imHof=ortsprobe;
    if(imHof) (hof??=hofauswahl(netz,34)).merke();
    return reserviert;
  }
  return {netz,setze,sichte(kamera:THREE.Camera) { if(imHof) { kamera.updateMatrixWorld(); hof!.sichte(kamera); } }};
}
