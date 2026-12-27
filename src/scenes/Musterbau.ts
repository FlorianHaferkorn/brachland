import { putzfotos } from './Putzrelief.js';
import dorf from '../../content/dorfheute.json';
import { mulberry } from '../world/wandschaden.js';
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
// Der alte Unterputz bleibt als Archiv und Feuchtekarte am Block.
export const bildpfade = [...Object.keys(dorf.muster.fotos),'holz'].filter(a=>a!=='unterputz')
  .flatMap(a=>karten(a as Belag)).concat(krone,putzfotos);
export interface Vorrat { putzhoehen:Uint8Array; bilder:Map<string,THREE.Texture>; modelle:THREE.Group }

/** Abgesplittertes Stirnholz. Setzung: Ausrisse bis 38 mm längs der
 * Faser, bis 6 mm Versatz zwischen Vorder- und Rückseite. Die beiden
 * Nagelpaare gehören zum Schnitt, damit Rost nur am eigenen Brett läuft. */
export function nagelbrett(b:Musterbau,x:number,y:number,breite:number,hoehe:number,winkel:number,
  stoff:THREE.MeshStandardMaterial,naegel:THREE.Vector2[]) {
  const zufall=mulberry(dorf.muster.saat+Math.round(y*1000));
  const pos:number[]=[], uv:number[]=[];
  const h=hoehe/2, z=.019, fase=.006;
  const reihen=[-h,-h+fase,...Array.from({length:7},(_,i)=>
    h*((i+1+(zufall()-.5)*.8)/4-1)),h-fase,h];
  const schnitt=reihen.map((v,i)=>{
    const ende=(s:number)=>{
      const kerbe=.003+zufall()*.006+(i%2===0 ? .010+.019*zufall() : 0);
      const t=z-(Math.abs(v)===h ? fase : 0);
      const u=s*(breite/2-kerbe);
      return [[u,v,t],[u+(zufall()-.5)*.012,v,-t]];
    };
    return [...ende(-1).reverse(),...ende(1)];
  });
  function flaeche(a:number[],b:number[],c:number[],d:number[],seite:number) {
    for(const p of [a,b,c,a,c,d]) {
      pos.push(...p);
      const stirn=seite===0 || seite===2;
      uv.push((seite===4 ? p[2] : p[1])+y, (stirn ? p[2] : p[0])+breite*9);
    }
  }
  // Umlauf hinten links, vorn links, vorn rechts, hinten rechts.
  for(let i=1;i<schnitt.length;i++) {
    const a=schnitt[i-1], c=schnitt[i];
    for(let k=0;k<4;k++) {
      const j=(k+1)%4;
      flaeche(a[k],a[j],c[j],c[k],k);
    }
  }
  const unten=schnitt[0], oben=schnitt[schnitt.length-1];
  flaeche(unten[3],unten[2],unten[1],unten[0],4);
  flaeche(oben[0],oben[1],oben[2],oben[3],4);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  for(let i=0;i<2;i++) {
    const paar=new THREE.BufferAttribute(new Float32Array(pos.length/3*4),4);
    const a=naegel[2*i], c=naegel[2*i+1]??a;
    for(let j=0;j<paar.count;j++) paar.setXYZW(j,a.x,a.y,c.x,c.y);
    geo.setAttribute('nagel'+i,paar);
  }
  // montiere() fasst die fünf Bretter in Hallenkoordinaten zusammen.
  // Regen läuft auch beim schiefen Brett in Richtung der Schwerkraft.
  const vorher=stoff.onBeforeCompile, schluessel=stoff.customProgramCacheKey();
  stoff.customProgramCacheKey=()=>schluessel+'-Nagelrost';
  stoff.onBeforeCompile=(sh,renderer)=>{
    vorher.call(stoff,sh,renderer);
    const lage='varying vec4 vNagel0, vNagel1; varying vec3 vBrett;\n';
    sh.vertexShader=lage+'attribute vec4 nagel0, nagel1;\n'+sh.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vBrett=position; vNagel0=nagel0; vNagel1=nagel1;');
    sh.fragmentShader=lage+`
      float rostspur(vec2 nagel) {
        float fallweg=nagel.y-vBrett.y;
        float quer=abs(nagel.x-vBrett.x+.0015*sin(230.*fallweg));
        float breite=mix(.013,.003,smoothstep(.0,.08,fallweg));
        return step(0.,fallweg)*(1.-smoothstep(.008,.102,fallweg))*(1.-smoothstep(0.,breite,quer));
      }
    `+sh.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      if(vBrett.z>.037) {
        float rost=max(max(rostspur(vNagel0.xy),rostspur(vNagel0.zw)),
                       max(rostspur(vNagel1.xy),rostspur(vNagel1.zw)));
        diffuseColor.rgb*=mix(vec3(1.),vec3(.86,.43,.24),rost);
      }
    `);
  };
  b.teil('Nagelbrett',geo,stoff,new THREE.Matrix4().makeRotationZ(winkel).setPosition(x,y,z));
}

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

export type Eintrag={name:string; geo:THREE.BufferGeometry; mat:THREE.MeshStandardMaterial; matrix:THREE.Matrix4; kachel?:THREE.Vector2};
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
      let geo=form([mass,fase,holz].join(),()=>{
        if(fase>0) return faseBauen(mass,fase,holz);
        const g=new THREE.BoxGeometry(...mass);
        if(holz) {
          const uv=g.attributes.uv;
          for(let i=0;i<uv.count;i++) uv.setXY(i,uv.getY(i)*mass[1]*.72,uv.getX(i)*mass[0]*.5);
        }
        return g;
      });
      // Profilierter Außenputz. Vorn läuft die Projektion der Wand
      // durch, auf den Rücksprüngen wird sie um die Kante abgewickelt.
      if(typeof material!=='string' && material.userData.aussenputz) {
        geo=geo.clone();
        const {position,normal,uv}=geo.attributes,stufen:number[]=[];
        const u=mitte[0]*Math.cos(drehung[1])-mitte[2]*Math.sin(drehung[1]);
        for(let i=0;i<position.count;i++) {
          const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
          const nx=normal.getX(i),ny=normal.getY(i);
          const s=u+x-(Math.abs(nx)>.7?z*Math.sign(nx):0);
          const t=mitte[1]+y-(Math.abs(ny)>.7?z*Math.sign(ny):0);
          uv.setXY(i,s,t);
          stufen.push(s,t,0,1);
        }
        geo.setAttribute('putz',new THREE.Float32BufferAttribute(stufen,4));
      }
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

/** Linearer Farbton als Instanz- oder Eckfarbe. Nur identische Karten,
 * Shader und Materialwerte dürfen sich ein Netz teilen. */
function oberflaeche({mat:m}:Eintrag) {
  if(m.transparent) return m.uuid;
  return [m.customProgramCacheKey(),m.map?.uuid,m.bumpMap?.uuid,m.bumpScale,m.aoMap?.uuid,
    m.aoMapIntensity,m.normalMap?.uuid,...m.normalScale,m.roughnessMap?.uuid,m.roughness,
    m.metalnessMap?.uuid,m.metalness,m.side].join('|');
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

/** Nur die GLB-Nahmodelle, nach der Aufmaßnahme für die anderen Stufen.
 * Rohrstücke und Kisten mit demselben Material gemeinsam einreichen.
 * Das erste Netz bleibt in seiner Gruppe, damit die Stufenwahl weiter greift. */
export function buendleScans(scans:THREE.Group[]) {
  const gruppen=new Map<THREE.Material,THREE.Mesh[]>();
  for(const g of scans) g.traverse(o=>{
    if(!(o instanceof THREE.Mesh) || Array.isArray(o.material) || o.material.transparent) return;
    if(!gruppen.has(o.material)) gruppen.set(o.material,[]);
    gruppen.get(o.material)!.push(o);
  });
  for(const liste of gruppen.values()) {
    if(liste.length<2) continue;
    const [ziel,...rest]=liste, lokal=ziel.matrixWorld.clone().invert();
    const geo=mergeGeometries([ziel.geometry,...rest.map(o=>o.geometry.clone().applyMatrix4(
      new THREE.Matrix4().multiplyMatrices(lokal,o.matrixWorld)))]);
    if(!geo) continue;
    let bis=0;
    ziel.userData.bereiche=liste.map(o=>{
      bis+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;
      return {bis,name:o.name};
    });
    ziel.geometry=geo;
    for(const o of rest) o.removeFromParent();
  }
}

/** Fest montierte Lampe. Der Durchgang ins Innere ist gesperrt, die
 * wenigen Zentimeter Streulicht vor dem Tor auf Fremdobjekten entfallen.
 * Dämpfung in Metern und BRDF bleiben die von Three. Eine globale
 * PointLight würde auch für jedes Grasfragment im Tal ausgewertet. */
export function begrenzeArbeitslicht(haus:THREE.Group) {
  const licht=haus.getObjectByName('Arbeitslicht');
  if(!(licht instanceof THREE.PointLight)) throw Error('Arbeitslicht fehlt');
  haus.updateMatrixWorld(true);
  const ort=licht.getWorldPosition(new THREE.Vector3()), staerke=licht.color.clone().multiplyScalar(licht.intensity);
  const empfaenger=new Set<THREE.MeshStandardMaterial>(), box=new THREE.Box3();
  // Im Achsensystem des Hauses prüfen. Die Welthülle einer gedrehten
  // Fassade schlösse fälschlich auch die Werkbank mit ein.
  const lokal=haus.matrixWorld.clone().invert(), lage=new THREE.Matrix4();
  const lampe=ort.clone().applyMatrix4(lokal);
  haus.traverse(o=>{
    if(!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
    const form=o instanceof THREE.InstancedMesh ? o : o.geometry;
    if(!form.boundingBox) form.computeBoundingBox();
    box.copy(form.boundingBox!).applyMatrix4(lage.multiplyMatrices(lokal,o.matrixWorld));
    if(box.distanceToPoint(lampe)<=licht.distance) empfaenger.add(o.material);
  });
  // Das Modell behält die Leuchte als Quelle, die Szene zählt sie in
  // keinem Kamerapass ein zweites Mal. So ändert der Stufenwechsel am
  // Tor auch die Anzahl der Lichtquellen in den übrigen Shadern nicht.
  licht.layers.disableAll();
  for(const m of empfaenger) {
    const vorher=m.onBeforeCompile, schluessel=m.customProgramCacheKey();
    m.customProgramCacheKey=()=>schluessel+'-werklicht';
    m.onBeforeCompile=(sh,r)=>{
      vorher.call(m,sh,r);
      sh.uniforms.uWerkOrt={value:ort};
      sh.uniforms.uWerkCd={value:staerke};
      sh.uniforms.uWerkRadius={value:licht.distance};
      sh.fragmentShader='uniform vec3 uWerkOrt, uWerkCd; uniform float uWerkRadius;\n'+
        sh.fragmentShader.replace('#include <lights_fragment_begin>',`
          #include <lights_fragment_begin>
          vec3 zurLampe=(viewMatrix*vec4(uWerkOrt,1.)).xyz-geometryPosition;
          float wegM=length(zurLampe);
          if(wegM<uWerkRadius) {
            directLight.direction=normalize(zurLampe);
            directLight.color=uWerkCd*getDistanceAttenuation(wegM,uWerkRadius,2.);
            directLight.visible=true;
            RE_Direct(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
          }
        `);
    };
  }
}

export function montiere({b,teile}:ReturnType<typeof werkzeug>) {
  const serien=new Map<string,Eintrag[]>(), zuschnitte=new Map<string,Eintrag[]>();
  function sammeln(m:Map<string,Eintrag[]>,key:string,t:Eintrag) {
    if(!m.has(key)) m.set(key,[]);
    m.get(key)!.push(t);
  }
  // Den Sonnenpass übernimmt der gemeinsame Schattenkörper.
  b.gruppe.traverse(o=>{
    if(o instanceof THREE.Mesh) {
      o.receiveShadow=true;
      o.castShadow=false;
    }
  });
  for(const t of teile) sammeln(serien,t.geo.uuid+oberflaeche(t)+t.mat.vertexColors,t);
  for(const liste of serien.values()){
    const {geo,mat,name}=liste[0];
    // Kleinere Serien ohne Karte gehen mit den Zuschnitten desselben
    // Materials in ein Netz. Ab 100 Wiederholungen immer instanzieren.
    if(liste.length<(mat.map?64:100) && !liste[0].kachel) {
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
    b.gruppe.add(mesh);
  }
  return b.gruppe;
}
