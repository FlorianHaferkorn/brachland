/** D1635. Der Bestandskörper bleibt bis zum vollständigen Laden und in der Ferne sichtbar. */
import * as T from 'three';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { useWasserUmgebung } from './WasserUmgebung.js';
import type { Oeffnung } from '../world/hausaufnahme.js';
import { ladeBild } from '../world/bildspeicher.js';
import { mitRegionslicht } from '../world/regionslicht.js';
import dorf from '../../content/dorfheute.json';

async function laden(tor:Oeffnung,hoehe:(x:number,z:number)=>number) {
  const [{baueMuster},{bildpfade,modellLader,werkstattDatei}]=await Promise.all([
    import('./Musterhaus.js'), import('./Musterbau.js'),
  ]);
  const bild=(pfad:string)=>new Promise<T.Texture>((fertig,fehlt)=>ladeBild(pfad,fertig,fehlt));
  const [bilder,glb]=await Promise.all([
    Promise.all(bildpfade.map(async p=>[p,await bild(p)] as const)),
    modellLader().loadAsync(werkstattDatei),
  ]);
  const {haus}=baueMuster(tor,hoehe,{bilder:new Map(bilder),modelle:glb.scene});
  const materialien=new Set<T.MeshStandardMaterial>();
  haus.traverse(o=>{ if(o instanceof T.Mesh) materialien.add(o.material); });
  for(const m of materialien) mitRegionslicht(m);
  return {haus,glas:[...materialien].find(m=>m.name==='Fensterglas')!};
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
  const bau=useMemo(()=>({gruppe:new T.Group(),nah:null as T.Group|null,gestartet:false,aktiv:true}),[mass,hoehe]);
  useEffect(()=>{
    bau.aktiv=true;
    return ()=>{
      bau.aktiv=false;
      if(bau.nah) freigeben(bau.nah);
      bau.nah=null;
      bau.gestartet=false;
      mass.fern.dispose();
    };
  },[bau,mass]);
  useFrame(({camera})=>{
    const d=Math.hypot(camera.position.x-mass.tor.x,camera.position.z-mass.tor.z);
    const grenze=dorf.muster.nahM;
    if(!bau.gestartet && d<grenze+24) {
      bau.gestartet=true;
      void laden(mass.tor,hoehe).then(({haus,glas})=>{
        if(!bau.aktiv) return freigeben(haus);
        setzeScheibe(glas);
        haus.visible=false;
        bau.nah=haus;
        bau.gruppe.add(haus);
      }).catch(fehler=>console.warn('Halle 1684 bleibt in der Fernfassung',fehler));
    }
    if(!fern.current || !bau.nah) return;
    bau.nah.visible=d<grenze+(bau.nah.visible?3:0);
    fern.current.visible=!bau.nah.visible;
  });
  return <>
    <mesh ref={fern} geometry={mass.fern} material={material} castShadow receiveShadow />
    <primitive object={bau.gruppe}/>
    {scheibe && <Spiegelung glas={scheibe}/>}
  </>;
}
