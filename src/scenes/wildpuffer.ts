/** D1724 · Alle Wildschichten teilen sich eine Frist und ein Übertragungsbudget.
 * Die Frist gilt pro Spielbild, auch mit Schattenpass und Spiegelung. */
import * as THREE from 'three';
import { KARTEN_JE_BILD } from '../world/wildsicht.js';
import { sichteInstanzen } from '../world/instanzsicht.js';
import { SPIELPAUSE } from './spielbild.js';

export function bildvorrat(uhr=()=>performance.now()) {
  let bild=-1, verbraucht=0, karten=0, warten=false;
  function beginne() {
    if(bild===SPIELPAUSE.bild) return;
    bild=SPIELPAUSE.bild;
    verbraucht=karten=0;
  }
  function schritt<T>(lauf:Generator<void,T>, anteil=1.3) {
    beginne();
    // 0,2 ms Reserve für den letzten unteilbaren Schritt bis zur nächsten Abgabe.
    const frei=Math.min(anteil,1.3-verbraucht);
    if(frei<=0) return;
    warten=false;
    const start=uhr();
    let stand:IteratorResult<void,T>;
    do stand=lauf.next(); while(!stand.done && !warten && uhr()-start<frei);
    verbraucht+=uhr()-start;
    if(stand.done) return stand;
  }
  function nehmeKarten(zahl:number) {
    beginne();
    const n=Math.min(zahl,KARTEN_JE_BILD-karten);
    warten=!n;
    karten+=n;
    return n;
  }
  return {schritt,nehmeKarten};
}
export const wildbild=bildvorrat();

/** Gleiche Objekte behalten ihren Platz. Nur wenn die Gruppe schrumpft,
 * rücken überlebende Einträge vom Ende in frei gewordene Plätze nach. */
export function* ordne<T>(alt:readonly T[],neu:readonly T[],schluessel:(p:T)=>unknown=p=>p) {
  const frei=new Map<unknown,number>();
  const folge=new Array<T>(neu.length), rest:T[]=[];
  for(let i=0;i<Math.min(alt.length,neu.length);i++) {
    if(i%128===0) yield;
    frei.set(schluessel(alt[i]),i);
  }
  for(let i=0;i<neu.length;i++) {
    if(i%128===0) yield;
    const p=neu[i], k=schluessel(p), platz=frei.get(k);
    if(platz===undefined) rest.push(p);
    else { folge[platz]=p; frei.delete(k); }
  }
  let j=0;
  for(let i=0;i<folge.length;i++) {
    if(i%128===0) yield;
    if(!(i in folge)) folge[i]=rest[j++];
  }
  return folge;
}

/** Nur tatsächlich beschriebene Float32-Bereiche anmelden. Offene Bereiche
 * bleiben bis zur Übernahme durch three erhalten, auch bei verdeckter Gruppe. */
export function markiere(a:THREE.InstancedBufferAttribute, i:number) {
  const start=i*a.itemSize, letzte=a.updateRanges.at(-1);
  if(letzte && letzte.start+letzte.count===start) letzte.count+=a.itemSize;
  else a.addUpdateRange(start,a.itemSize);
}

const belegt=new WeakMap<THREE.InstancedMesh,readonly unknown[]>();
/** D736 kürzt nur vor dem Zeichnen. Nach dem Rückbau muss der gesamte
 * umgepackte Teil zum nächsten Upload, auch wenn schreibePflanzen danach
 * nur einen neuen Platz meldet. Freie Kapazität nie mit übertragen. */
export function sichteWildpflanzen(mesh:THREE.InstancedMesh) {
  if(mesh.count<24 || mesh.castShadow) return;
  const loese=sichteInstanzen(mesh);
  return ()=>{
    loese();
    for(const a of [mesh.instanceMatrix,mesh.instanceColor]) if(a) a.addUpdateRange(0,mesh.count*a.itemSize);
  };
}

export function schreibePflanzen<T>(mesh:THREE.InstancedMesh, neu:readonly T[],
  setze:(p:T,i:number)=>void) {
  const alt=belegt.get(mesh);
  let geaendert=false;
  for(let i=0;i<neu.length;i++) {
    if(alt?.[i]===neu[i]) continue;
    setze(neu[i],i);
    if(alt) {
      markiere(mesh.instanceMatrix,i);
      if(mesh.instanceColor) markiere(mesh.instanceColor,i);
    }
    geaendert=true;
  }
  mesh.count=neu.length;
  belegt.set(mesh,neu);
  if(geaendert) for(const a of [mesh.instanceMatrix,mesh.instanceColor]) if(a) {
    if(!alt) a.setUsage(THREE.DynamicDrawUsage);
    a.needsUpdate=true;
  }
}

const ort=(m:THREE.Matrix4)=>m.elements[12]+','+m.elements[13]+','+m.elements[14];
export function* schreibeKarten(mesh:THREE.InstancedMesh, alt:readonly THREE.Matrix4[], neu:readonly THREE.Matrix4[], vorrat=wildbild) {
  const folge=yield* ordne(alt,neu,ort);
  const a=mesh.instanceMatrix;
  let bild=-1;
  for(let i=0;i<folge.length;i++) {
    if(i%64===0) yield;
    if(alt[i]===folge[i] || alt[i]?.equals(folge[i])) continue;
    while(!vorrat.nehmeKarten(1)) yield;
    if(bild!==SPIELPAUSE.bild) {
      bild=SPIELPAUSE.bild;
      a.needsUpdate=true;
    }
    mesh.setMatrixAt(i,folge[i]);
    markiere(a,i);
    mesh.count=Math.max(mesh.count,i+1);
    mesh.visible=true;
  }
  mesh.count=folge.length;
  mesh.visible=mesh.count>0;
  return folge;
}
