/** D1721. Nahstufe am Försterhaus. Alle Instanzen werden beim Aufstellen
 * berechnet. Kies, Ranken, Blätter und Gräser teilen die Blende des Hauses. */
import * as THREE from 'three';
import { ladeBild } from './bildspeicher.js';
import { HORST_SCHWELLE, horstRechteckAbWurzel, ladeHorstAtlas, leereHorstTextur } from './grashorst.js';
import type { Hauslage } from './hauslage.js';
import { hauswiese, ranken, saumplan } from './haussaumplan.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import type { PropInstanz } from './props.js';
import { mulberry } from './wandschaden.js';
export { freierHaussaum } from './haussaumplan.js';

type Zeit = { value: number };
type Kraut = (basis: THREE.MeshStandardMaterial, zeit: Zeit) => THREE.MeshStandardMaterial;
type Blende = (material: THREE.Material, bereich: THREE.Vector2) => void;

export function hausfarne(l: Hauslage, feld: HoehenFeld): PropInstanz[] {
  return saumplan(l,'farn').map(({u,v,mass,drehung})=>{
    const [x,z] = l.welt(u,v);
    return { art:'farn', variante:1, position:[x,hoeheAufFlaeche(feld,x,z),z], drehung, skalierung:mass };
  });
}

/** D298 gravel_floor_02, 2 m je Wiederholung (HERKUNFT.md). Auf Bodenniveau
 * ohne Stufe. Der Tiefenversatz gehört nur in den Tiefenpuffer. */
function kiesstreifen(l: Hauslage, feld: HoehenFeld) {
  const { b } = l, { breiteM, abstandM } = b.spiel.saum;
  const wurf = mulberry(b.saat+3), anzahl = Math.ceil(b.laenge/abstandM);
  const ort: number[] = [], uv: number[] = [], index: number[] = [], ton: number[] = [];
  for (let i=0;i<=anzahl;i++) {
    const u = i/anzahl*b.laenge;
    const tritt = Math.abs(u-b.tuer.x)<b.tuer.breite;
    const breite = abstandM + breiteM*(tritt ? 1 : .62+.34*wurf());
    for (const d of [0,breite]) {
      const [x,z] = l.welt(u,b.breite/2+d);
      ort.push(x,hoeheAufFlaeche(feld,x,z),z);
      uv.push(u/2,-d/2);
      const licht = d ? .83+.17*wurf() : .44;
      ton.push(licht,licht,licht);
    }
    const a=2*i;
    if (i) index.push(a-2,a-1,a,a,a-1,a+1);
  }
  const g = new THREE.BufferGeometry().setIndex(index);
  g.setAttribute('position',new THREE.Float32BufferAttribute(ort,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(ton,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  // Bis der Scan bereit ist (und bei Ladefehlern) bleibt der Untergrund sichtbar.
  const m = new THREE.MeshStandardMaterial({ visible:false, vertexColors:true, roughness:1,
    polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1 });
  // Eigener Cache-Schlüssel nur für den Hauslauf. Ohne Normalenkarte
  // bleibt die Streu im Gelände, ohne Farbkarte der Geländekies.
  const map = ladeBild('/material/hof-kies-farbe.webp?musterhaus=2',()=>{ m.visible = true; });
  const normal = ladeBild('/material/hof-kies-normal.webp?musterhaus=2',undefined,()=>{
    m.normalMap=null;
    m.needsUpdate=true;
    normal.dispose();
  });
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  normal.anisotropy = 4;
  m.normalMap = normal;
  m.normalScale.setScalar(.78);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  m.map = map;
  m.onBeforeCompile = sh=>{
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      // Am Übergang zur Narbe bleiben einzelne helle Steine liegen.
      float korn = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      if (-2.*vMapUv.y > .45 + .40*smoothstep(.04,.31,korn)) discard;
      diffuseColor.rgb *= .74;`);
  };
  return new THREE.Mesh(g,m);
}

/** Die drei Lappen je Seite und die hängende Spitze folgen teile.py.
 * Der Blattgrund ist der Drehpunkt direkt am Trieb. */
function efeublatt() {
  const ort = [0,0,0, 0,-.92,.44], dreiecke: number[] = [];
  for (const seite of [-1,1]) {
    const i = ort.length/3;
    ort.push(seite*.38,-.1,.32, seite*.27,-.33,.41, seite*.43,-.56,.52);
    const teil = [0,i,i+1, 0,i+1,1, i+1,i+2,1];
    dreiecke.push(...(seite<0 ? teil : teil.reverse()));
  }
  const g = new THREE.BufferGeometry().setIndex(dreiecke);
  g.setAttribute('position',new THREE.Float32BufferAttribute(ort,3));
  g.computeVertexNormals();
  return g;
}

function efeu(l: Hauslage) {
  const { b } = l, holz = ranken(b), wurf = mulberry(b.saat+4), { blatt, trieb } = b.vorplatz.efeu;
  const [x,z] = l.welt(0,0);
  const lage = new THREE.Matrix4().makeRotationY(l.drehung).setPosition(x,l.y,z);
  const punkt = ({u,y}:{u:number;y:number})=>{
    // Der Eckverband steht bis zur dritten Steinlage über den Putz vor.
    const d = trieb*1.35 + b.stein.tiefe*(1-THREE.MathUtils.smoothstep(y,3*b.stein.hoehe,4*b.stein.hoehe));
    return new THREE.Vector3(u<=0 ? -d : u,y,b.breite/2+(u>=0 ? d : u));
  };
  const triebe = new THREE.InstancedMesh(new THREE.CylinderGeometry(.81,1,1,3,1,true),
    new THREE.MeshStandardMaterial({color:0x493423,roughness:1}),2*holz.length);
  const laub = new THREE.InstancedMesh(efeublatt(),
    new THREE.MeshStandardMaterial({side:THREE.DoubleSide,roughness:.7}),7*holz.length);
  triebe.count = laub.count = 0;
  const o = new THREE.Object3D(), oben = new THREE.Vector3(0,1,0), farbe = new THREE.Color();
  function stab(a: THREE.Vector3, e: THREE.Vector3, r: number) {
    const achse = e.clone().sub(a);
    o.position.lerpVectors(a,e,.5);
    o.scale.set(r,achse.length()+r,r);
    o.quaternion.setFromUnitVectors(oben,achse.normalize());
    o.updateMatrix();
    triebe.setMatrixAt(triebe.count++,o.matrix.premultiply(lage));
  }
  for (const [i,{von,bis,radius,wein}] of holz.entries()) {
    const a = punkt(von), e = punkt(bis), west = von.u<0 || bis.u<0;
    stab(a,e,radius);
    if (!(i%3) && bis.u) {
      // Haftwurzel durch den Putz bis in den rauen Untergrund.
      const kontakt = e.clone(), tiefe = b.putz.oberputz+b.putz.unterputz;
      if (bis.u<0) kontakt.x = tiefe; else kontakt.z = b.breite/2-tiefe;
      stab(e,kontakt,radius*.37);
    }
    const zahl = Math.ceil(1.7+3*radius/trieb);
    for (let j=0;j<zahl;j++) {
      o.position.lerpVectors(a,e,(j+.18+.64*wurf())/zahl);
      if (o.position.y < 2*blatt) continue;
      // Wechselständige Blätter, einzelne verfärbte Blätter am älteren Holz.
      o.rotation.set(0,west ? -Math.PI/2 : 0, (j%2 ? 1 : -1)*(.18+1.09*wurf()),'YXZ');
      o.scale.setScalar(blatt*(wein ? 1.42+.86*wurf() : .83+.69*wurf()));
      o.updateMatrix();
      laub.setMatrixAt(laub.count,o.matrix.premultiply(lage));
      farbe.set(wein ? (wurf()<.27 ? 0x843d29 : 0x62712c) : 0x465b29);
      laub.setColorAt(laub.count++,farbe.multiplyScalar(.47+1.03*wurf()));
    }
  }
  return [triebe,laub];
}

function gras(l: Hauslage, feld: HoehenFeld, zeit: Zeit, kraut: Kraut) {
  // D272. Beide Flanken nutzen dasselbe Foto. Die Fußkante erhält die
  // Höhe an beiden Enden aus dem Gelände, die Windbiegung bleibt darüber.
  const platzhalter = leereHorstTextur();
  const basis = new THREE.MeshStandardMaterial({map:platzhalter,roughness:1});
  const m = kraut(basis,zeit), wind = m.onBeforeCompile;
  basis.dispose();
  m.alphaTest = HORST_SCHWELLE;
  m.alphaToCoverage = true;
  m.customProgramCacheKey = ()=>'haussaum-horste';
  m.onBeforeCompile = (sh,r)=>{
    wind.call(m,sh,r);
    sh.vertexShader = 'attribute vec4 ausschnitt; attribute vec2 fusskante; varying float vSpitze;\n'+
      sh.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vSpitze = uv.y;
      vMapUv = ausschnitt.xy + (.008 + .984*uv)*ausschnitt.zw;`)
      .replace('#include <project_vertex>',`
      transformed.y += mix(fusskante.x,fusskante.y,uv.x);
      #include <project_vertex>`);
    sh.fragmentShader = 'varying float vSpitze;\n'+sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      diffuseColor.rgb *= mix(.52,1.14,smoothstep(.0,.65,vSpitze))/max(.002,diffuseColor.a);`);
  };
  const stellen = [
    ...saumplan(l,'gras').map(p=>({...p,kraut:true})),
    ...(l.b.spiel.runde===2 ? hauswiese(l,feld.hausplanum?.wegabstand) : []),
  ];
  const o = new THREE.Object3D(), wurf=mulberry(l.b.saat+32);
  const g = new THREE.PlaneGeometry(1,1).translate(0,.5,0);
  const netz = new THREE.InstancedMesh(g,m,2*stellen.length);
  const ausschnitt = new THREE.InstancedBufferAttribute(new Float32Array(stellen.length*4),4,false,2);
  const fuss = new THREE.InstancedBufferAttribute(new Float32Array(stellen.length*4),2);
  g.setAttribute('ausschnitt',ausschnitt);
  g.setAttribute('fusskante',fuss);
  const farbe = new THREE.Color();
  stellen.forEach(({u,v,mass,drehung,kraut},i)=>{
    const [x,z] = l.welt(u,v), y=hoeheAufFlaeche(feld,x,z);
    o.position.set(x,y,z);
    o.scale.set(mass*(kraut ? 1 : 1.68),mass,mass);
    farbe.setRGB(.86,1,.75).multiplyScalar(.72+.54*wurf());
    for (let j=0;j<2;j++) {
      o.rotation.y = drehung + j*Math.PI/2;
      o.updateMatrix();
      const dx=o.matrix.elements[0]*.5, dz=o.matrix.elements[2]*.5;
      const hub=(s:number)=>(hoeheAufFlaeche(feld,x+s*dx,z+s*dz)-y)/mass;
      fuss.setXY(i*2+j,hub(-1),hub(1));
      netz.setMatrixAt(i*2+j,o.matrix);
      netz.setColorAt(i*2+j,farbe);
    }
  });
  let aktiv=true;
  m.addEventListener('dispose',()=>{ aktiv=false; platzhalter.dispose(); });
  if (typeof document!=='undefined') void ladeHorstAtlas().then(({textur,kacheln})=>{
    if (!aktiv) return;
    const gruen=kacheln.filter(k=>k.art==='gruen'), kraeuter=kacheln.filter(k=>k.art==='kraut');
    stellen.forEach(({kraut},i)=>{
      const auswahl=kraut ? kraeuter : gruen;
      ausschnitt.setXYZW(i,...horstRechteckAbWurzel(auswahl[Math.floor(wurf()*auswahl.length)]));
    });
    ausschnitt.needsUpdate=true;
    m.map=textur;
    m.needsUpdate=true;
  }).catch(e=>console.warn('Horste am Haus fehlen',e));
  return netz;
}

export function haussaum(l: Hauslage, feld: HoehenFeld, zeit: Zeit, bereich: THREE.Vector2,
  blende: Blende, kraut: Kraut, mitGras: boolean, mitPflanzen: boolean) {
  const gruppe = new THREE.Group(), kies = kiesstreifen(l,feld);
  const pflanzen = mitPflanzen ? efeu(l) : [];
  const tiefe = mitPflanzen ? new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}) : undefined;
  if (tiefe) {
    blende(tiefe,bereich);
    for (const mesh of pflanzen) { mesh.castShadow = true; mesh.customDepthMaterial = tiefe; }
  }
  const netze = [kies,...pflanzen,...(mitGras && mitPflanzen ? [gras(l,feld,zeit,kraut)] : [])];
  for (const mesh of netze) {
    mesh.receiveShadow = true;
    blende(mesh.material,bereich);
    gruppe.add(mesh);
  }
  return { gruppe, entsorge() {
    tiefe?.dispose();
    kies.material.map?.dispose();
    kies.material.normalMap?.dispose();
    for (const mesh of netze) {
      if (mesh instanceof THREE.InstancedMesh) mesh.dispose();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  } };
}
