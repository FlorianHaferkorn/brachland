import dorf from '../../content/dorfheute.json';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as THREE from 'three';

export const werkstattDatei='/props/muster/werkstatt.glb';
/** Der Produktionsbau packt alle GLB-Puffer per EXT_meshopt_compression. */
export const modellLader=()=>new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export type Punkt = [number,number,number];
export type Belag = 'putz'|'unterputz'|'beton'|'pfanne'|'blech'|'tor'|'holz';
export interface Musterbau {
  kronen:THREE.Texture;
  boden(x:number,z:number):number;
  /** Eigene Geometrie, lokale Matrix. Identische Geometrie und Material werden automatisch instanziert. */
  teil(name:string, geo:THREE.BufferGeometry, material:THREE.MeshStandardMaterial|string, matrix?:THREE.Matrix4, kachel?:THREE.Vector2):void;
  /** Quader mit optionaler Fase in Metern, Drehung Euler XYZ in rad. */
  brett(name:string, mitte:Punkt, mass:Punkt, material:THREE.MeshStandardMaterial|string, fase?:number, drehung?:Punkt):void;
  stab(name:string, a:Punkt, b:Punkt, radius:number, material:THREE.MeshStandardMaterial|string, segmente?:number):void;
  material(belag:Belag, farbe?:string):THREE.MeshStandardMaterial;
  modell(name:string):THREE.Group;
  gruppe:THREE.Group;
}

export const karten = (art:Belag) => art==='holz' ? ['/material/dorf-holz.webp'] :
  ['Diffuse','nor_gl','arm'].map(k=>`/material/dorf-1684-${dorf.muster.fotos[art]}-${k}.webp`);
const krone='/material/baum-buche-0-fern-farbe.webp';
export const bildpfade = [...Object.keys(dorf.muster.fotos),'holz'].flatMap(a=>karten(a as Belag)).concat(krone);
export interface Vorrat { bilder:Map<string,THREE.Texture>; modelle:THREE.Group }

/** Sechs Flächen, zwölf Schrägen und acht Dreiecke an den Ecken. */
function faseBauen(mass:Punkt,f:number,holz:boolean) {
  const pos:number[]=[], uv:number[]=[];
  const h=mass.map(v=>v/2), r=Math.min(f,Math.min(...h)*.9);
  const richtungen=[-1,1];
  const laengs=mass.indexOf(Math.max(...mass));
  for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) for(let k=-1;k<=1;k++){
    const n=new THREE.Vector3(i,j,k);
    if(!n.lengthSq()) continue;
    const werte=[i,j,k], ecken:THREE.Vector3[]=[];
    for(const a of richtungen) for(const b of richtungen) for(const c of richtungen) {
      const s=[a,b,c];
      if(werte.some((v,i)=>v && v!==s[i])) continue;
      werte.forEach((v,t)=>{
        if(v) ecken.push(new THREE.Vector3(...h.map((w,l)=>s[l]*(w-(l===t?0:r)))));
      });
    }
    const mitte=ecken.reduce((p,v)=>p.add(v),new THREE.Vector3()).divideScalar(ecken.length);
    const u=ecken[0].clone().sub(mitte).normalize(),v=n.normalize().cross(u);
    const winkel=(p:THREE.Vector3)=>Math.atan2(v.dot(p)-v.dot(mitte),u.dot(p)-u.dot(mitte));
    ecken.sort((a,b)=>winkel(a)-winkel(b));
    for(let t=2;t<ecken.length;t++) for(const p of [ecken[0],ecken[t-1],ecken[t]]) {
      pos.push(...p.toArray());
      const x=i?p.z:p.x, y=j?p.z:p.y;
      if(holz) {
        // Ein Meter pro Kachel. Die Faser läuft in V entlang der
        // längsten Kante, auch an stehenden Flügelrahmen.
        const quer=werte.findIndex((w,l)=>!w && l!==laengs);
        uv.push(p.getComponent(quer<0?(laengs+1)%3:quer)+.3+mass[0]*9,
          p.getComponent(laengs)+.5+mass[1]*29);
      }
      else uv.push(x/mass[i?2:0]+.5,y/mass[j?2:1]+.5);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  return geo;
}

/** Geschlossene Stäbe. Ein Fächer ab einer Ecke statt ab der Mitte
 * spart pro ebener Stirnseite zwei Dreiecke bei gleichem Umriss und UV. */
function stabprofil(n:number) {
  const geo=new THREE.CylinderGeometry(1,1,1,n);
  const [mantel,...deckel]=geo.groups;
  const alt=geo.index!;
  const index=Array.from(alt.array.slice(0,mantel.count));
  for(const {start} of deckel) {
    // Die ersten beiden Indizes jedes Dreiecks folgen dem Rand,
    // am Boden in umgekehrter Reihenfolge.
    const ring=Array.from({length:n},(_,i)=>alt.getX(start+3*i));
    if(ring[0] > alt.getX(start+1)) ring.reverse();
    for(let i=2;i<n;i++) index.push(ring[0],ring[i-1],ring[i]);
  }
  geo.clearGroups();
  geo.setIndex(index);
  return geo;
}

type Eintrag={name:string; geo:THREE.BufferGeometry; mat:THREE.MeshStandardMaterial; matrix:THREE.Matrix4; kachel?:THREE.Vector2};
export function werkzeug(vorrat:Vorrat,boden:Musterbau['boden']) {
  const gruppe=new THREE.Group(), teile:Eintrag[]=[];
  const materialien=new Map<string,THREE.MeshStandardMaterial>(), formen=new Map<string,THREE.BufferGeometry>();
  function form(key:string,neu:()=>THREE.BufferGeometry) {
    if(!formen.has(key)) formen.set(key,neu());
    return formen.get(key)!;
  }
  function stoff(farbe:string, art?:Belag) {
    const key=(art??'')+farbe;
    if(!materialien.has(key)) {
      const m=new THREE.MeshStandardMaterial({color:farbe,roughness:.83});
      if(!art) m.name='Vollton';
      if(art) {
        const [bild,normal,arm]=karten(art).map(p=>vorrat.bilder.get(p)!);
        bild.wrapS=bild.wrapT=THREE.RepeatWrapping;
        bild.colorSpace=THREE.SRGBColorSpace;
        bild.anisotropy=4;
        m.map=bild;
        m.name=art;
        if(normal && arm) {
          normal.wrapS=normal.wrapT=arm.wrapS=arm.wrapT=THREE.RepeatWrapping;
          m.normalMap=normal;
          m.normalScale.setScalar(.78);
          m.roughnessMap=m.aoMap=m.metalnessMap=arm;
          // ARM-R moduliert einmal das indirekte Licht. Profil und Überdeckung
          // werfen bereits Schatten, der Scan liefert nur die feinen Vertiefungen.
          if(art!=='holz') m.aoMapIntensity=dorf.muster.verdeckung[art];
          m.roughness=m.metalness=1;
        }
      }
      materialien.set(key,m);
    }
    return materialien.get(key)!;
  }
  const b:Musterbau={
    boden,gruppe,kronen:vorrat.bilder.get(krone)!,
    material:(art,farbe='#ffffff')=>stoff(farbe,art),
    modell(name){
      const o=vorrat.modelle.getObjectByName(name);
      if(!o) throw Error('Modell fehlt: '+name);
      const g=new THREE.Group();
      g.name=name;
      g.add(o.clone());
      return g;
    },
    teil(name,geo,material,matrix=new THREE.Matrix4(),kachel){
      teile.push({name,geo,mat:typeof material==='string'?stoff(material):material,matrix:matrix.clone(),kachel});
    },
    brett(name,mitte,mass,material,fase=0,drehung=[0,0,0]){
      const holz=typeof material!=='string' && material.map===vorrat.bilder.get(karten('holz')[0]);
      const geo=form([mass,fase,holz].join(),()=>{
        if(fase>0) return faseBauen(mass,fase,holz);
        const g=new THREE.BoxGeometry(...mass);
        if(holz) {
          const uv=g.attributes.uv;
          for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getY(i)*mass[1]*.72,uv.getX(i)*mass[0]*.5);
        }
        return g;
      });
      b.teil(name,geo,material,new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...drehung)).setPosition(...mitte));
    },
    stab(name,a,ende,radius,material,segmente=6){
      const von=new THREE.Vector3(...a),d=new THREE.Vector3(...ende).sub(von);
      const m=new THREE.Matrix4().compose(von.addScaledVector(d,.5),
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.clone().normalize()),
        new THREE.Vector3(radius,d.length(),radius));
      b.teil(name,form('stab'+segmente,()=>stabprofil(segmente)),material,m);
    },
  };
  return {b,teile};
}

/** Nur die großen Schattenspender in den Sonnenpass schicken. Auch die
 * anderen Oberflächen empfangen weiter den Schatten von Dach und Bäumen. */
const wirft=new Set(['Oberputz','Bruchkante','Spritzwasser','Schalung','Dachpfanne',
  'Flickblech','Firstpfanne','Ortgang','Sparrenkopf','Traufbohle','Dachrinne','Modulrahmen',
  'Torlamellen','Sturz','Fensterbank','Nagelbrett','Schutzdach','Beetwand','Scheitrinde']);

/** Linearer Farbton als Instanz- oder Eckfarbe. Nur identische Karten,
 * Shader, Materialwerte und Schattenpfade dürfen sich ein Netz teilen. */
function oberflaeche({mat:m,name}:Eintrag) {
  if(m.transparent) return m.uuid;
  return [m.customProgramCacheKey(),m.map?.uuid,m.bumpMap?.uuid,m.bumpScale,m.aoMap?.uuid,
    m.aoMapIntensity,m.normalMap?.uuid,...m.normalScale,m.roughnessMap?.uuid,m.roughness,
    m.metalnessMap?.uuid,m.metalness,m.side,wirft.has(name)].join('|');
}

function neutral(m:THREE.MeshStandardMaterial,eckfarben:boolean) {
  const stoff=m.clone();
  stoff.customProgramCacheKey=m.customProgramCacheKey;
  stoff.onBeforeCompile=m.onBeforeCompile;
  stoff.color.setScalar(1);
  stoff.vertexColors=eckfarben;
  return stoff;
}

/** Nach Material gebündelte Netze behalten die Herkunft ihrer Dreiecke
 * für Sichtproben. Die Enden sind jeweils exklusiv. */
type Bereich={bis:number; name:string};
export function getroffenerTeil(treffer:THREE.Intersection) {
  const bereiche:Bereich[]|undefined=treffer.object.userData.bereiche;
  return bereiche?.find(b=>treffer.faceIndex!<b.bis)?.name ?? treffer.object.name;
}

export function montiere({b,teile}:ReturnType<typeof werkzeug>) {
  const serien=new Map<string,Eintrag[]>(), zuschnitte=new Map<string,Eintrag[]>();
  function sammeln(m:Map<string,Eintrag[]>,key:string,t:Eintrag) {
    if(!m.has(key)) m.set(key,[]);
    m.get(key)!.push(t);
  }
  // Eingeladene Scans haben eigene Karten. Kleinteile auf der Bank werfen
  // keinen separaten Sonnenschatten unter dem geschlossenen Werkstattdach.
  b.gruppe.traverse(o=>{
    if(o instanceof THREE.Mesh) {
      o.receiveShadow=true;
      o.castShadow=o.material.name==='Barrel_02';
    }
  });
  for(const t of teile) sammeln(serien,t.geo.uuid+oberflaeche(t)+t.mat.vertexColors,t);
  for(const liste of serien.values()){
    const {geo,mat,name}=liste[0];
    if(liste.length<64 && !liste[0].kachel) {
      for(const t of liste) sammeln(zuschnitte,oberflaeche(t),t);
      continue;
    }
    const mesh=new THREE.InstancedMesh(geo,neutral(mat,mat.vertexColors),liste.length);
    // Die Fotokachel wechselt je Pfanne. Ein Instanzattribut genügt
    // für alle fünf Karten ab derselben UV-Lage im Atlas.
    if(liste[0].kachel) {
      const versatz=new THREE.InstancedBufferAttribute(new Float32Array(liste.length*2),2);
      liste.forEach(({kachel},i)=>versatz.setXY(i,kachel!.x,kachel!.y));
      geo.setAttribute('kachel',versatz);
    }
    liste.forEach(({matrix,mat},i)=>{
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,mat.color);
    });
    mesh.name=name;
    mesh.receiveShadow=true;
    mesh.castShadow=wirft.has(name);
    b.gruppe.add(mesh);
  }
  for(const liste of zuschnitte.values()) {
    const {mat,name}=liste[0], bereiche:Bereich[]=[];
    let bis=0;
    const geo=mergeGeometries(liste.map(t=>{
      const g=t.geo.clone().applyMatrix4(t.matrix), n=g.attributes.position.count;
      if(!g.index) g.setIndex(Array.from({length:n},(_,i)=>i));
      bis+=g.index!.count/3;
      bereiche.push({bis,name:t.name});
      if(!mat.map && !mat.alphaMap) g.deleteAttribute('uv');
      if(!mat.transparent) {
        const farbe=new THREE.Float32BufferAttribute(new Float32Array(3*n),3);
        const quelle=t.mat.vertexColors && g.attributes.color;
        const {r,g:gruen,b}=t.mat.color;
        for(let i=0;i<n;i++) {
          if(quelle) farbe.setXYZ(i,r*quelle.getX(i),gruen*quelle.getY(i),b*quelle.getZ(i));
          else farbe.setXYZ(i,r,gruen,b);
        }
        g.setAttribute('color',farbe);
      }
      return g;
    }));
    const mesh=new THREE.Mesh(geo,mat.transparent?mat:neutral(mat,true));
    mesh.name=name;
    mesh.userData.bereiche=bereiche;
    mesh.receiveShadow=true;
    mesh.castShadow=wirft.has(name);
    b.gruppe.add(mesh);
  }
  return b.gruppe;
}
