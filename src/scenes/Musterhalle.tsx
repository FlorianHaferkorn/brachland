/** D1635. Der Bestandskörper bleibt bis zum vollständigen Laden und in der Ferne sichtbar. */
import * as T from 'three';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useWasserUmgebung } from './WasserUmgebung.js';
import type { Oeffnung } from '../world/hausaufnahme.js';
import { ladeBild } from '../world/bildspeicher.js';
import { dorfmessAus } from '../world/dorfheute.js';
import { mitRegionslicht } from '../world/regionslicht.js';
import { ladePutzhoehen } from './Putzrelief.js';
import dorf from '../../content/dorfheute.json';

const nurFern = dorfmessAus('halle');

async function laden(tor:Oeffnung,hoehe:(x:number,z:number)=>number) {
  const [{baueMuster},{bildpfade,modellLader,werkstattDatei,begrenzeArbeitslicht},{detailstufe}]=await Promise.all([
    import('./Musterhaus.js'), import('./Musterbau.js'), import('./Musterstufen.js'),
  ]);
  const bild=(pfad:string)=>new Promise<T.Texture>((fertig,fehlt)=>ladeBild(pfad,fertig,fehlt));
  const [bilder,glb,putzhoehen]=await Promise.all([
    Promise.all(bildpfade.map(async p=>[p,await bild(p)] as const)),
    modellLader().loadAsync(werkstattDatei),ladePutzhoehen(),
  ]);
  const {haus,stufen}=baueMuster(tor,hoehe,{bilder:new Map(bilder),modelle:glb.scene,putzhoehen});
  stufen.buendle();
  haus.add(stufen.mittel,stufen.weit,stufen.schatten);
  begrenzeArbeitslicht(haus);
  const lokal=haus.matrixWorld.clone().invert(),ort=new T.Vector3();
  let stufe=-1;
  function entfernung(kamera:T.Vector3) {
    ort.copy(kamera).applyMatrix4(lokal);
    const neu=detailstufe(ort.x,ort.z,stufe);
    if(neu!==stufe) stufen.waehle(stufe=neu);
  }
  const materialien=new Set<T.MeshStandardMaterial>();
  haus.traverse(o=>{ if(o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) materialien.add(o.material); });
  for(const m of materialien) mitRegionslicht(m);
  return {haus,entfernung,glas:[...materialien].find(m=>m.name==='Fensterglas')!};
}

function freigeben(haus:T.Group) {
  haus.removeFromParent();
  const objekte=new Set<T.Texture|T.Material|T.BufferGeometry>();
  haus.traverse(o=>{
    if(o instanceof T.Mesh){
      if(o instanceof T.InstancedMesh)o.dispose();
      objekte.add(o.geometry);
      objekte.add(o.material);
      for(const wert of Object.values(o.material)) if(wert instanceof T.Texture && wert!==o.material.envMap)objekte.add(wert);
    }
  });
  for(const o of objekte)o.dispose();
}

/** Die Himmelskarte gehört der WasserUmgebung. Kein zusätzlicher Szenenpass. */
function Spiegelung({glas}:{glas:T.MeshStandardMaterial}) {
  useWasserUmgebung(glas);
  return null;
}

export function Musterhalle({mass,material,hoehe}:{
  mass:{tor:Oeffnung;fern:T.BufferGeometry};material:T.Material;hoehe:(x:number,z:number)=>number;
}) {
  const [scheibe,setzeScheibe]=useState<T.MeshStandardMaterial|null>(null);
  const fern=useRef<T.Mesh>(null);
  const bau=useMemo(()=>({gruppe:new T.Group(),nah:null as Awaited<ReturnType<typeof laden>>|null,gestartet:false,aktiv:true}),[mass,hoehe]);
  useEffect(()=>{
    bau.aktiv=true;
    return ()=>{
      bau.aktiv=false;
      if(bau.nah) freigeben(bau.nah.haus);
      bau.nah=null;
      bau.gestartet=false;
      mass.fern.dispose();
    };
  },[bau,mass]);
  useFrame(({camera})=>{
    if(nurFern) return;
    const d=Math.hypot(camera.position.x-mass.tor.x,camera.position.z-mass.tor.z);
    const grenze=dorf.muster.nahM;
    if(!bau.gestartet && d<grenze+24) {
      bau.gestartet=true;
      void laden(mass.tor,hoehe).then(ergebnis=>{
        const {haus,glas}=ergebnis;
        if(!bau.aktiv) return freigeben(haus);
        setzeScheibe(glas);
        haus.visible=false;
        bau.nah=ergebnis;
        bau.gruppe.add(haus);
      }).catch(fehler=>console.warn('Halle 1684 bleibt in der Fernfassung',fehler));
    }
    if(!fern.current || !bau.nah) return;
    const {haus,entfernung}=bau.nah;
    haus.visible=d<grenze+(haus.visible?3:0);
    if(haus.visible) entfernung(camera.position);
    fern.current.visible=!haus.visible;
  });
  return <>
    <mesh ref={fern} geometry={mass.fern} material={material} castShadow receiveShadow />
    <primitive object={bau.gruppe}/>
    {scheibe && <Spiegelung glas={scheibe}/>}
  </>;
}
