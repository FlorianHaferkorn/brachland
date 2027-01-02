/** D569. Die Pflanzorte stammen aus dem gebackenen Schilf. Dessen senkrechte
 * Bänder werden durch Halme mit wechselständigen Blättern und Rispen ersetzt. */
import { WEHRZIEL_AN } from './echt.js';
import { kiesanteil } from './wehrumgebung.js';
import { PHYSIK_AKTIV } from '../engine/physik.js';
import { WIND_GLSL, mitWindfeld } from './windfeld.js';
import * as THREE from 'three';
import { mitKameralaub } from './kameralaub.js';
import type { Bauwerk } from './bauwerke.js';
import { hoeheAufFlaeche, type HoehenFeld } from './lod.js';
import { mulberry } from './props.js';

function schilfhalm(rispe: boolean) {
  const pos: number[] = [], farbe: number[] = [], index: number[] = [];
  const achse = (t: number) => new THREE.Vector3(.13*t*t, t, -.06*t*t*t);
  // Ein Band aus zwei Kanten je Abschnitt, am Blattende nur eine Spitze.
  function band(weg: THREE.Vector3[], winkel: number, breite: number[], ton: number[]) {
    const seitlich = new THREE.Vector3(Math.cos(winkel),.08,Math.sin(winkel));
    for (let i=0;i<weg.length;i++) {
      const k = pos.length/3, licht = .38+.74*Math.max(0,weg[i].y);
      for (const v of breite[i] ? [-1,1] : [0]) {
        const p = weg[i].clone().addScaledVector(seitlich,v*breite[i]);
        pos.push(p.x,p.y,p.z);
        farbe.push(ton[0]*licht,ton[1]*licht,ton[2]*licht);
      }
      if (!i) continue;
      index.push(k-2,k-1,k);
      if (breite[i]) index.push(k,k-1,k+1);
    }
  }
  band([-.12,.33,.68,1].map(achse),.7,[.009,.008,.006,.003],[.24,.23,.076]);
  for (let i=0;i<5;i++) {
    const winkel = i*2.83+(rispe?.9:0), t = .16+i*.157;
    const blatt = [0,.45,1].map(u=>achse(t).add(new THREE.Vector3(
      Math.sin(winkel)*.26*u, (.36+.023*i)*u-(.44-.054*i)*u*u,-Math.cos(winkel)*.26*u)));
    band(blatt,winkel,[.004,.016,0],i===0 ? [.25,.16,.062] : [.115,.16,.038]);
  }
  if (rispe) {
    // D1847: welke Rispen wie die Halme am Kiesrand im Talbild. Die alte
    // Rostfarbe wurde durch den Trockenanteil der Instanz noch röter.
    const ton = WEHRZIEL_AN ? [.15,.155,.066] : [.31,.215,.122];
    for (const w of [.3,1.9]) band([achse(.95),achse(1.05),achse(1.16)],w,[.005,.028,0],ton);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(farbe,3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

export function baueRoehricht(alt: THREE.Mesh, bau: Bauwerk, feld: HoehenFeld) {
  const kies = WEHRZIEL_AN ? feld.staubecken?.plan.wehr?.ziel?.umgebung : undefined;
  const lage = new Map<number,{x:number; z:number; n:number}>();
  const ecken = alt.geometry.getAttribute('position'), p = new THREE.Vector3();
  // Den Schwerpunkt der alten Halme in 1,5-m-Feldern übernehmen. Einzelne
  // Streuecken eines über die Grenze gebogenen Halms erzeugen kein neues Nest.
  for (let i=0;i<ecken.count;i+=3) {
    p.fromBufferAttribute(ecken,i).applyMatrix4(alt.matrixWorld);
    const id = Math.floor(p.x/1.5)*65536+Math.floor(p.z/1.5);
    let ort = lage.get(id);
    if (!ort) lage.set(id,ort={x:0,z:0,n:0});
    ort.x+=p.x; ort.z+=p.z; ort.n++;
  }
  const gruppe = new THREE.Group();
  const zeit = {value:0};
  const mat = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.89});
  const tiefe = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide});
  tiefe.onBeforeCompile = mat.onBeforeCompile = shader=>{
    mitWindfeld(shader);
    shader.uniforms.uRohrzeit = zeit;
    shader.vertexShader = 'uniform float uRohrzeit;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      vec4 rohr = instanceMatrix * vec4(transformed,1.);
      vec2 ort = instanceMatrix[3].xz;
      float hebel = max(0.,position.y);
      ${PHYSIK_AKTIV ? `rohr.xz += ${WIND_GLSL} * (.09 * hebel * hebel * windlast((modelMatrix * instanceMatrix[3]).xz));` : `float boee = sin(dot(ort,vec2(.52,.26))-uRohrzeit*1.72);
      rohr.xz += vec2(.084,.035) * hebel*hebel * (boee+.24*sin(ort.y*2.1-uRohrzeit*3.4));`}
      vec4 mvPosition = modelViewMatrix * rohr;
      gl_Position = projectionMatrix * mvPosition;`);
  };
  tiefe.customProgramCacheKey = mat.customProgramCacheKey = ()=>'uferrohr-1';
  mitKameralaub(mat);
  const typen = new Map<number,THREE.Matrix4[]>();
  const formen = [schilfhalm(false),schilfhalm(true)];
  const halm = new THREE.Object3D();
  for (const [id,ort] of lage) {
    if (ort.n<12) continue;
    const zufall = mulberry(id+352621);
    const mitteX = ort.x/ort.n+bau.ursprung.x, mitteZ = ort.z/ort.n+bau.ursprung.z;
    const hoehe = .78+zufall()*.96;
    const zahl = Math.min(10,2+Math.ceil(ort.n/16));
    for (let i=0;i<zahl;i++) {
      const x = mitteX+(zufall()-zufall())*.83;
      let z = mitteZ+(zufall()-zufall())*.83;
      const ufer = feld.wehrbett?.profil(x,z);
      if (ufer && ufer.einfluss>.8) {
        const seite = ufer.u>ufer.mitte ? 1 : -1;
        z += seite*(.48*zufall()-.08-ufer.rand);
      }
      const y = hoeheAufFlaeche(feld,x,z);
      if (feld.wasserTiefe(x,z)>.29 || (ufer && ufer.einfluss>.8 && y>ufer.pegel+.54)) continue;
      const h = hoehe*(.58+zufall()*.56);
      halm.position.set(x-bau.ursprung.x,y-bau.h0,z-bau.ursprung.z);
      halm.rotation.set(.28*(zufall()-.5),zufall()*Math.PI*2,.24*(zufall()-.5),'YXZ');
      halm.scale.set(.93,h,.93);
      halm.updateMatrix();
      const idFeld = (Math.floor(x/48)*65536+Math.floor(z/48))*2+(zufall()<.27 ? 1 : 0);
      if (kies && kiesanteil(kies, x, z) > .4) continue;
      let liste = typen.get(idFeld);
      if (!liste) typen.set(idFeld,liste=[]);
      liste.push(halm.matrix.clone());
    }
  }
  // D1847. Am Zulauf je 3×3 benachbarte 48-m-Zellen gemeinsam
  // einreichen. Die Halmfarben bleiben an ihre Ursprungszelle gebunden.
  const buendel = new Map<number,THREE.Matrix4[][]>();
  for (const [id,liste] of typen) {
    const x = Math.floor(id/131072), z = Math.floor(id/2)%65536;
    const block = kies && (x+1)*48 < bau.ursprung.x
      ? -2*(Math.floor(x/3)*65536+Math.floor(z/3))+(id&1) : id;
    const reihen = buendel.get(block) ?? [];
    reihen.push(liste); buendel.set(block,reihen);
  }
  const netze = Array.from(buendel,([id,reihen])=>{
    const i = id & 1;
    const m = new THREE.InstancedMesh(formen[i],mat,reihen.reduce((n,r)=>n+r.length,0));
    m.name = i ? 'Schilfrispen' : 'Schilfblaetter';
    m.castShadow = m.receiveShadow = true;
    m.customDepthMaterial = tiefe;
    const ton = new THREE.Color();
    let j = 0;
    for (const liste of reihen) {
      const zufall = mulberry(724+i);
      for (const matrix of liste) {
        m.setMatrixAt(j,matrix);
        const trocken = zufall(), licht = .65+.5*zufall();
        if (WEHRZIEL_AN && i) m.setColorAt(j,ton.setRGB(licht*(.84+.16*trocken),licht,licht*.88));
        else m.setColorAt(j,ton.setRGB(licht*(.84+trocken*.68),licht*(1.07-.38*trocken),licht*.94));
        j++;
      }
    }
    m.computeBoundingSphere();
    m.boundingSphere!.radius+=.18;
    gruppe.add(m);
    return m;
  });
  return {gruppe,zeit,entsorge(){
    for(const m of netze) m.dispose();
    for(const g of formen) g.dispose();
    tiefe.dispose(); mat.dispose();
  }};
}
