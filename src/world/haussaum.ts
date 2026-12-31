/** D1721. Nahstufe am Försterhaus. Alle Instanzen werden beim Aufstellen
 * berechnet. Kies, Ranken, Blätter und Gräser teilen die Blende des Hauses. */
import * as THREE from 'three';
import { ladeBild } from './bildspeicher.js';
import { HORST_SCHWELLE, horstRechteckAbWurzel, ladeHorstAtlas, leereHorstTextur, type HorstKachel } from './grashorst.js';
import { BLATTHANG, halmmittel } from './grasfluss.js';
import { mitSaumlicht } from './hauslicht.js';
import type { Hauslage } from './hauslage.js';
import { hauswiese, kiesbreite, ranken, saumplan, wiesenkarten } from './haussaumplan.js';
import { FELDWEG_TEILE, hoeheAufFlaeche, LOD_STUFEN, type HoehenFeld } from './lod.js';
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
  const { b } = l, { abstandM } = b.spiel.saum;
  const wurf = mulberry(b.saat+3);
  const ort: number[] = [], uv: number[] = [], index: number[] = [], ton: number[] = [], rand: number[] = [];
  // Dieselbe Nebendiagonale und Rasterlage wie hoeheAufFlaeche. Lange
  // Dreiecke quer zur Mauer würden in der gerundeten Böschung verschwinden.
  const schritt=LOD_STUFEN[0].schritt/FELDWEG_TEILE, halb=schritt/Math.SQRT2;
  const w=b.breite/2, tiefe=b.spiel.saum.breiteM+b.tuer.tritt+abstandM;
  const ecken=[l.welt(0,w),l.welt(0,w+tiefe),l.welt(b.laenge,w),l.welt(b.laenge,w+tiefe)];
  const achse=(i:number,mitte:number)=>{
    const punkte=ecken.map(p=>(p[i]+mitte)/schritt);
    return [Math.floor(Math.min(...punkte))*schritt-mitte,Math.ceil(Math.max(...punkte))*schritt-mitte];
  };
  const [x0,x1]=achse(0,feld.breiteMeter/2), [z0,z1]=achse(1,feld.tiefeMeter/2);
  const spalten=1+Math.round((x1-x0)/schritt), eckpunkte=new Map<number,number>();
  function punkt(x:number,z:number) {
    const k=Math.round((x-x0)/schritt)+spalten*Math.round((z-z0)/schritt);
    const vorhanden=eckpunkte.get(k);
    if(vorhanden!==undefined) return vorhanden;
    const i=ort.length/3, [u,v]=l.lokal(x,z), d=v-w;
    eckpunkte.set(k,i);
    ort.push(x,hoeheAufFlaeche(feld,x,z),z);
    uv.push(u/2,-d/2);
    rand.push(kiesbreite(l,u)+abstandM*wurf()-d);
    const licht=.58+(.25+.17*wurf())*THREE.MathUtils.smoothstep(d,0,b.spiel.saum.breiteM);
    ton.push(licht,licht,licht);
    return i;
  }
  for(let z=z0;z<z1;z+=schritt) for(let x=x0;x<x1;x+=schritt) {
    const [u,v]=l.lokal(x+schritt/2,z+schritt/2);
    if(u< -halb || u>b.laenge+halb || v<w-halb || v>w+tiefe+halb) continue;
    const a=punkt(x,z), c=punkt(x,z+schritt), d=punkt(x+schritt,z), e=punkt(x+schritt,z+schritt);
    index.push(a,c,d,d,c,e);
  }
  const g = new THREE.BufferGeometry().setIndex(index);
  g.setAttribute('position',new THREE.Float32BufferAttribute(ort,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(ton,3));
  g.setAttribute('kiesrand',new THREE.Float32BufferAttribute(rand,1));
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
  m.customProgramCacheKey = ()=>'haussaum-kies-'+abstandM+'-'+b.laenge;
  m.onBeforeCompile = sh=>{
    sh.vertexShader = 'attribute float kiesrand; varying float vKiesrand;\n'+
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vKiesrand = kiesrand;');
    sh.fragmentShader = 'varying float vKiesrand;\n'+sh.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      // Die überstehenden Rasterzellen am Grundriss ausstanzen.
      // Die letzten 16 cm der Schüttung lösen sich in einzelne Steine auf.
      float korn = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      if (vMapUv.x<0. || vMapUv.x>${(b.laenge/2).toFixed(5)} || vMapUv.y>0. ||
          vKiesrand < ${abstandM.toFixed(5)}*(1.-smoothstep(.04,.31,korn))) discard;
      diffuseColor.rgb = mix(diffuseColor.rgb,vec3(korn),.45)*.94;`);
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

/** pack.py setzt den Fuß 4 Pixel über den Rand. Eine kurze Kachel
 * enthält oben bis zu einer halben Leerfläche. Nur diesen Rand kürzen,
 * damit die Höhe im Hausblatt bis zur fotografierten Spitze zählt. */
export function wiesenausschnitt(k:HorstKachel & {hoehe?:number}) {
  const [x,y,w,h]=horstRechteckAbWurzel(k);
  const innen=376/384;
  return [x+w*4/384,y+h*4/384,w*innen,h*Math.min(innen,(k.hoehe ?? k.groesse)/k.groesse)] as const;
}

export function gras(l: Hauslage, feld: HoehenFeld, zeit: Zeit, kraut: Kraut, vorgarten?: ReturnType<typeof hauswiese>,
  brombeere?: { kante:number; hoehe:number; kachel:number }) {
  // D272. Beide Flanken nutzen dasselbe Foto. Die Fußkante erhält die
  // Höhe an beiden Enden aus dem Gelände, die Windbiegung bleibt darüber.
  const platzhalter = leereHorstTextur();
  const basis = new THREE.MeshStandardMaterial({map:platzhalter,roughness:1});
  const m = kraut(basis,zeit), wind = m.onBeforeCompile;
  basis.dispose();
  m.alphaTest = HORST_SCHWELLE;
  m.alphaToCoverage = true;
  // D366, Kachel 1. Dieselben gekreuzten Horste, aber das Pflanzenbild
  // von unten bis zur gemessenen Spitze kürzen und die Proportionen erhalten.
  // Kachel oben rechts belegt bei Alpha >= .3 x=31…361 und
  // y=202…511 von 512². Den Wurzelpunkt in der Kartenmitte belassen.
  const rand=31/512;
  const ranke = brombeere ? ladeBild('/material/bodenbusch-karten-farbe.webp') : undefined;
  if (ranke) {
    ranke.colorSpace=THREE.SRGBColorSpace;
    m.addEventListener('dispose',()=>ranke.dispose());
  }
  m.customProgramCacheKey = ()=>ranke ? 'haus-horste-brombeere' : 'haussaum-horste-5a';
  m.onBeforeCompile = (sh,r)=>{
    wind.call(m,sh,r);
    sh.vertexShader = 'attribute vec4 ausschnitt, fusskante; varying float vSpitze;\n'+
      sh.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
      vSpitze = uv.y;
      vMapUv = ausschnitt.xy + uv*ausschnitt.zw;`)
      .replace('#include <defaultnormal_vertex>',`
      // D1461. Die Hülle folgt dem Hang. Nach außen neigen sich die
      // Blattspitzen stärker als der Wurzelhals. Weltachsen wie der Wind.
      vec2 flanke = normalize(instanceMatrix[0].xz)*position.x*(.32+.39*uv.y);
      vec2 hang = fusskante.zw + flanke;
      vec3 transformedNormal = normalMatrix*vec3(hang.x,1.,hang.y);`)
      .replace('#include <project_vertex>',`
      transformed.y += mix(fusskante.x,fusskante.y,uv.x);
      #include <project_vertex>`);
    sh.fragmentShader = 'varying float vSpitze;\n'+sh.fragmentShader
      .replace('#include <color_fragment>','')
      .replace('#include <alphatest_fragment>',`
      float deckung = diffuseColor.a;
      #include <alphatest_fragment>
      // D272 vormultipliziert in linearem Licht. Die Wiese liefert
      // den lokalen Mittelton, der Scan die Halmzeichnung und die Blüten.
      vec3 scan = diffuseColor.rgb / max(.002,deckung);
      float blatt = dot(scan,vec3(.2126,.7152,.0722));
      vec3 decke = vColor.rgb * clamp(.55+.45*blatt/.125,.55,1.6);
      diffuseColor.rgb = mix(scan*1.9,decke,.72)*mix(.82,1.12,smoothstep(.0,.62,vSpitze));`)
      .replace('#include <lights_physical_fragment>',`
      // Wie im Grasteppich dieselbe Hülle von beiden Seiten. Die
      // umgedrehte Flächennormale gehört zur Karte, nicht zu den Halmen.
      normal = normalize(vNormal);
      #include <lights_physical_fragment>`);
    if (ranke) {
      // Das Vorzeichen von U trennt die beiden Atlanten. Deckung der D366-
      // Karte ist gerade, der D272-Pfad erwartet vormultiplizierte Farbe.
      sh.uniforms.uBrombeere={value:ranke};
      sh.fragmentShader='uniform sampler2D uBrombeere;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
        if (vMapUv.x<0.) {
          vec4 beerblatt=texture2D(uBrombeere,abs(vMapUv));
          diffuseColor*=vec4(beerblatt.rgb*beerblatt.a,beerblatt.a);
        } else {
          #include <map_fragment>
        }`);
    }
  };
  const stellen = vorgarten ?? [
    ...saumplan(l,'gras').map(p=>({...p,kraut:false})),
    ...hauswiese(l,feld.hausplanum?.wegabstand),
  ];
  const o = new THREE.Object3D(), wurf=mulberry(l.b.saat+32);
  const g = new THREE.PlaneGeometry(1,1).translate(0,.5,0);
  const netz = new THREE.InstancedMesh(g,m,2*stellen.length);
  const ausschnitt = new THREE.InstancedBufferAttribute(new Float32Array(stellen.length*4),4,false,2);
  const fuss = new THREE.InstancedBufferAttribute(new Float32Array(stellen.length*8),4);
  g.setAttribute('ausschnitt',ausschnitt);
  g.setAttribute('fusskante',fuss);
  const farbe = new THREE.Color(), mittel = new Float32Array(3);
  stellen.forEach(({u,v,mass,drehung,kraut},i)=>{
    const [x,z] = l.welt(u,v), y=hoeheAufFlaeche(feld,x,z);
    o.position.set(x,y,z);
    if(kraut && brombeere) {
      const {kachel,kante,hoehe}=brombeere;
      ausschnitt.setXYZW(i,-(kachel%2+rand)/2,(1-Math.floor(kachel/2))/2,rand-.5,.5*hoehe/kante);
    }
    o.scale.set(mass*(kraut ? (brombeere ? (1-2*rand)*brombeere.kante/brombeere.hoehe : 1) : 1.68),mass,mass);
    let nx=0, nz=0;
    for (let j=0;j<2;j++) {
      o.rotation.y = drehung + j*Math.PI/2;
      o.updateMatrix();
      const dx=o.matrix.elements[0]*.5, dz=o.matrix.elements[2]*.5;
      const hub=(s:number)=>(hoeheAufFlaeche(feld,x+s*dx,z+s*dz)-y)/mass;
      const links=hub(-1), rechts=hub(1);
      fuss.setXY(i*2+j,links,rechts);
      // Beide orthogonalen Steigungen ergeben zusammen den negativen
      // Höhengradienten. Die Fußkanten liegen bereits in Kartenmetern vor.
      const faktor=(links-rechts)*mass/(2*(dx*dx+dz*dz));
      nx+=dx*faktor;
      nz+=dz*faktor;
      netz.setMatrixAt(i*2+j,o.matrix);
    }
    // D1539 bei mittlerer Feuchte als Näherung. Einmal beim Aufbau.
    feld.bodenfarbe(x,z,farbe);
    halmmittel(mittel,0,farbe,0,.94,Math.hypot(nx,nz),!!feld.wiesenTal);
    farbe.fromArray(mittel).multiplyScalar(.90+.22*wurf());
    const hangX=BLATTHANG*THREE.MathUtils.clamp(nx,-.8,.8);
    const hangZ=BLATTHANG*THREE.MathUtils.clamp(nz,-.8,.8);
    for (let j=i*2;j<i*2+2;j++) {
      fuss.setZ(j,hangX);
      fuss.setW(j,hangZ);
      netz.setColorAt(j,farbe);
    }
  });
  let aktiv=true;
  m.addEventListener('dispose',()=>{ aktiv=false; platzhalter.dispose(); });
  if (typeof document!=='undefined') void ladeHorstAtlas().then(({textur,kacheln})=>{
    if (!aktiv) return;
    const {gruen,stauden,aehren,decke}=wiesenkarten(kacheln);
    stellen.forEach(({kraut,mass},i)=>{
      if (kraut && brombeere) return;
      const hoch=mass>l.b.spiel.umfeld.wuchshoeheM.aussen[1];
      const auswahl=kraut ? stauden : hoch && wurf()<.42 ? aehren : decke.length && wurf()<.72 ? decke : gruen;
      ausschnitt.setXYZW(i,...wiesenausschnitt(auswahl[Math.floor(wurf()*auswahl.length)]));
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
    mitSaumlicht(mesh.material,l);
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
