/** D1722–D1724. Der Baumweg gehört der Region, nur das Scanpaket ist neu. */
import * as THREE from 'three';
import { Suspense, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFrame, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { WILDPAKET, wildlader } from './wildlader.js';
import { wildbild, ordne, schreibePflanzen, sichteWildpflanzen } from './wildpuffer.js';
import type { wildstart } from '../world/wildstand.js';
import { meldeAufbau } from './ladezeit.js';
import { SPIELPAUSE, useSpielbild } from './spielbild.js';
import { baueWindMaterial, windAusHoehe } from '../world/windmaterial.js';
import { landschaftsStrauchGeometrie, hofStrauchMaterial } from '../world/hofstrauch.js';
import { heckenform } from './Heckenform.js';
import { Haussaum } from './Haussaum.js';
import { SAUMWIND } from '../world/siedlungssaum.js';
import { wiesenmaterial, wiesennetz } from '../world/bergwiesenbau.js';
import { STRAUCH_BEGINN } from '../world/straucharten.js';
import { mitKameralaub } from '../world/kameralaub.js';
import { mitRegenfilm } from '../world/regenmaterial.js';
import { baumdatei, istBaum, istGebuesch, type Scan } from '../world/wildmodell.js';
import { BILDZEIT_AN, sichteGehoelz } from '../world/pflanzensicht.js';
import { wildindex, stufen, type Wildgruppe, type Stufe } from '../world/wildsicht.js';
import type { Stamm, Wildpflanze } from '../world/wildwuchs.js';
import type { PropChunk, PropInstanz } from '../world/props.js';
import daten from '../../content/wildwuchs.json';
export { wildwuchsBudget, wildwuchsKosten } from '../world/wildsicht.js';

/** YZX: Gier um die Weltlotrechte, Längsgefälle und zuletzt die Rolle um
 * die geneigte Stammachse. Beim Keimling liegt der Wurzelhals laut
 * Nahnetz 7,6 mm über dem tiefsten Blatt. */
export function scanmatrix(ort:THREE.Object3D,p:Wildpflanze) {
  const tiefe=p.form==='keimling'?.008:0;
  ort.position.set(p.x,p.y+(p.versatz??-tiefe*p.faktor),p.z);
  ort.rotation.set(p.rolle??0,p.drehung,p.neigung,'YZX');
  // Die regionale Hasel ist auf einen Meter normiert, die Scans auf ihr Originalmaß.
  ort.scale.setScalar(istGebuesch(p.form)?p.hoehe:p.faktor);
  ort.updateMatrix();
  return ort.matrix;
}

function scanmaterial(szene:THREE.Group) {
  const netz=szene.getObjectByName('strauch1_0') as THREE.Mesh<THREE.BufferGeometry,THREE.MeshStandardMaterial>;
  const basis=netz.material.clone();
  basis.alphaToCoverage=true;
  const wind=baueWindMaterial({amplitude:SAUMWIND,durchlass:.32,randFarbe:new THREE.Color(0),randStaerke:0},basis);
  mitKameralaub(wind.material);
  mitRegenfilm(wind.material,'blatt');
  const einheit=new THREE.Matrix4();
  const geometrien=new Map<string,THREE.BufferGeometry>();
  for(const form of Object.keys(daten.scan) as Scan[]) for(const k of [0,1,2]) {
    const id=form+'_'+k;
    const knoten=szene.getObjectByName(id) as THREE.Mesh;
    knoten.updateWorldMatrix(true,false);
    const g=knoten.matrixWorld.equals(einheit)?knoten.geometry:knoten.geometry.clone().applyMatrix4(knoten.matrixWorld);
    if(!g.hasAttribute('aWind') && form!=='stamm' && form!=='aeste') {
      // Setzung bei vollem Wind: höchstens 5,4 cm bzw. 5,4 % der Höhe.
      // So knickt ein 7-cm-Keimling nicht um denselben Weg wie ein Strauch.
      const h=daten.scan[form][0];
      const gewicht=windAusHoehe(g,h).getAttribute('aWind');
      if(h<1) for(let i=0;i<gewicht.count;i++) gewicht.setX(i,h*gewicht.getX(i));
    }
    geometrien.set(id,g);
  }
  const zeit={value:0}, gras=wiesenmaterial(zeit);
  geometrien.set('altgras_1',wiesennetz('altgras',daten.saat,true,daten.ort4));
  return {wind,holz:basis,geometrien,gras,zeit};
}

function ScanGruppe({gruppe,bild}:{gruppe:Wildgruppe;bild:ReturnType<typeof scanmaterial>}) {
  const ref=useRef<THREE.InstancedMesh>(null);
  const {form,stufe,pflanzen}=gruppe;
  const kapazitaet=useRef(1);
  const max=Math.max(kapazitaet.current,2**Math.ceil(Math.log2(pflanzen.length)));
  const hasel=STRAUCH_BEGINN+1, faulbaum=STRAUCH_BEGINN+8;
  const geo=form==='hasel'||form==='faulbaum'?landschaftsStrauchGeometrie(form==='hasel'?hasel:faulbaum,stufe)
    :form==='holunder'||form==='brombeere'?heckenform(form,stufe==='fern'):bild.geometrien.get(form+'_'+stufen.indexOf(stufe))!;
  const holz=form==='aeste'||form==='stamm';
  const material=useMemo(()=>istGebuesch(form)?mitRegenfilm(hofStrauchMaterial(hasel),'laubkarte')
    :form==='altgras'?bild.gras:holz?bild.holz:bild.wind.material,[form,hasel,holz,bild]);
  useLayoutEffect(()=>{
    const mesh=ref.current!, ort=new THREE.Object3D(), ton=new THREE.Color();
    kapazitaet.current=max;
    schreibePflanzen(mesh,pflanzen,(p,i)=>{
      mesh.setMatrixAt(i,scanmatrix(ort,p));
      // Kleine, ortsfeste Warm-Kalt-Streuung in linearer Farbe, keine Artfärbung.
      const warm=.035*Math.sin(p.x*3.1+p.z*1.7);
      // D1727. Schattenblätter lassen das Himmelslicht der Rückseite durch, das
      // Netz rechnet nur die Vorderseite. Zuschlag je fehlendem Freilandlicht.
      const d=holz||form==='altgras'?0:1-(p.licht??1), [r,g,b]=daten.ort4.schattenlaub;
      mesh.setColorAt(i,ton.setRGB((1+warm)*(1+r*d),(1+warm*.25)*(1+g*d),(1-warm)*(1+b*d)));
    });
    // D736 prüft die volle Windhülle vor dem Upload. Die Rückgabe stellt
    // die feste Reihenfolge vor dem nächsten Teilupdate wieder her.
    mesh.boundingSphere=null;
    if (!BILDZEIT_AN || !istGebuesch(form)) return sichteWildpflanzen(mesh);
  },[pflanzen,max,form,holz]);
  useLayoutEffect(()=>{
    if (BILDZEIT_AN && istGebuesch(form)) return sichteGehoelz(ref.current!);
  },[form,geo,material,max]);
  return <instancedMesh ref={ref} args={[geo,material,max]}
    name={'Wildwuchs '+form+' '+stufe} frustumCulled={false} receiveShadow />;
}

const baeume=new WeakMap<Wildpflanze,PropInstanz>();
const baumteile=new WeakMap<Wildgruppe,PropChunk>();
export function baumgruppe(g:Wildgruppe):PropChunk {
  if(!istBaum(g.form)) throw Error('Scan im Baumweg');
  const alt=baumteile.get(g);
  if(alt) return alt;
  const b=baumdatei(g.form,g.stufe), art=b.art==='buche'?'laubbaum':'nadelbaum';
  const instanzen=g.pflanzen.map(p=>{
    let baum=baeume.get(p);
    if(!baum) {
      baum={art,variante:b.variante,position:[p.x,p.y,p.z],drehung:p.drehung,skalierung:p.faktor,wild:true};
      if(p.neigung) baum.bodenwinkel=[p.neigung,0];
      baeume.set(p,baum);
    }
    return baum;
  });
  const teil:PropChunk={art,variante:b.variante,instanzen,mitte:[g.pflanzen[0].x,g.pflanzen[0].z],
    radius:daten.sichtM.baumFern*2,sichtweite:daten.sichtM.baumFern};
  baumteile.set(g,teil);
  return teil;
}

export type Wald=ReturnType<typeof wildstart> & {anmelden:(staemme:Stamm[])=>void};
function Stammplaetze({wald,gruppen}:{wald:Wald;gruppen:Wildgruppe[]}) {
  const bekannt=useMemo(()=>new WeakSet<Wildpflanze>(),[wald]);
  useLayoutEffect(()=>{
    const neu:Stamm[]=[];
    for(const g of gruppen) if(istBaum(g.form)) for(const p of g.pflanzen) {
      if(bekannt.has(p)) continue;
      bekannt.add(p);
      neu.push([p.x,p.z,p.radius]);
    }
    if(neu.length) wald.anmelden(neu);
  },[wald,gruppen,bekannt]);
  return null;
}
type Baum=(c:PropChunk,stufe:Stufe,schatten:boolean,duerr:boolean)=>ReactNode;

function Scanbestand({gruppen,uhr,saum}:{gruppen:Wildgruppe[];uhr:{current:number};saum?:Wald['saum']}) {
  const {scene}=useLoader(GLTFLoader,WILDPAKET,wildlader);
  const bild=useMemo(()=>scanmaterial(scene),[scene]);
  useEffect(()=>()=>{bild.wind.material.dispose();bild.holz.dispose();bild.gras.dispose();bild.geometrien.get('altgras_1')?.dispose();},[bild]);
  // Dieselbe Windphase wie die Bestandsbäume, auch bei später geladenem Scan.
  useSpielbild(()=>{ bild.wind.setzeZeit(uhr.current); bild.zeit.value=uhr.current; });
  return <>{saum && <Haussaum pflanzen={saum} netze={bild.geometrien} basis={bild.holz} zeit={bild.zeit} />}
    {gruppen.map(g=>!istBaum(g.form) &&
    <ScanGruppe key={g.form+g.stufe} gruppe={g} bild={bild} />)}</>;
}

function nachwuchs(wald:Wald) {
  const index=wildindex();
  let letzte:Wildgruppe[]=[];
  function* erweitere(x:number,z:number,radius:number) {
    const teil=yield* wald.erweitere(x,z,radius,radius>150?120:80);
    let i=0;
    for(const p of teil.pflanzen) {
      if(++i%64===0) yield;
      index.ergaenze(p);
    }
    return teil.staemme;
  }
  function* auswahl(x:number,z:number) {
    const {gruppen,mitSaum}=yield* index.waehle(x,z,wald.saum);
    for(const [i,g] of gruppen.entries()) {
      const alt=letzte.find(a=>a.form===g.form && a.stufe===g.stufe);
      if(!alt) continue;
      g.pflanzen=yield* ordne(alt.pflanzen,g.pflanzen);
      if(g.pflanzen.length===alt.pflanzen.length && g.pflanzen.every((p,j)=>p===alt.pflanzen[j]))
        gruppen[i]=alt;
    }
    letzte=gruppen;
    return {gruppen,mitSaum};
  }
  return {x:Infinity,z:Infinity,mx:Infinity,mz:Infinity,nah:false,erweitere,auswahl,
    saat:null as ReturnType<typeof erweitere>|null, sicht:null as ReturnType<typeof auswahl>|null};
}

export function Wildwuchs({wald,baum,uhr}:{wald:Wald;baum:Baum;uhr:{current:number}}) {
  const lauf=useMemo(()=>nachwuchs(wald),[wald]);
  const [neu,setze]=useState<{gruppen:Wildgruppe[];mitSaum:boolean}>({gruppen:[],mitSaum:false});
  // Die Grenze liegt INNERHALB des aufgeschobenen Wechsels. Suspense hält die
  // gezeichneten Gruppen, bis sämtliche Stufen des Nachfolgers geladen sind.
  const {gruppen,mitSaum}=useDeferredValue(neu);
  const teile=useMemo(()=>gruppen.flatMap(g=>!istBaum(g.form)?[]:[{g,c:baumgruppe(g)}]),[gruppen]);

  useEffect(()=>()=>meldeAufbau('wildwuchs',false),[]);
  useFrame(({camera})=>{
    const {x,z}=camera.position;
    if(SPIELPAUSE.bild<3) return;
    if(!lauf.saat && (Math.abs(lauf.mx-x)>32 || Math.abs(lauf.mz-z)>32)) {
      // Erst Nahbereich samt Saum, dann Fernring mit 64 m Vorlauf.
      const radius=lauf.nah?daten.sichtM.baumFern+64:132;
      if(lauf.nah) { lauf.mx=x; lauf.mz=z; }
      lauf.saat=lauf.erweitere(x,z,radius);
    }
    if(lauf.saat) {
      const teil=wildbild.schritt(lauf.saat,lauf.nah?.55:1.1);
      if(teil) {
        lauf.saat=null;
        lauf.nah=true;
        lauf.x=Infinity;
      }
    }
    if(lauf.nah && !lauf.sicht && (lauf.x-x)**2+(lauf.z-z)**2>=4) {
      lauf.x=x; lauf.z=z;
      lauf.sicht=lauf.auswahl(x,z);
    }
    if(lauf.sicht) {
      const fertig=wildbild.schritt(lauf.sicht,.6);
      if(fertig) { lauf.sicht=null; setze(fertig.value); }
    }
    meldeAufbau('wildwuchs',!!lauf.saat || !!lauf.sicht || !Number.isFinite(lauf.mx));
  });
  return <>
    <Suspense fallback={null}><Scanbestand gruppen={gruppen} uhr={uhr} saum={mitSaum?wald.saum:undefined} /></Suspense>
    <Suspense fallback={null}>
      {teile.map(({g,c})=>baum(c,g.stufe,g.schatten,g.form==='duerr'))}
      <Stammplaetze wald={wald} gruppen={gruppen} />
    </Suspense>
  </>;
}
