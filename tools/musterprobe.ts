/** D1635. Tatsächlicher GLB-Lader mit lokalen Bildbytes, ohne DOM und GPU. */
import * as T from 'three';
import { readFileSync } from 'node:fs';
import { packe } from './modellpacken.js';
import { ladeSpielwelt } from './spielwelt.js';
import { mitOeffnungen } from './laibungen.js';
import { putzDatei } from '../src/scenes/Putzrelief.js';
import dorf from '../content/dorfheute.json';
import { bildpfade, modellLader, werkstattDatei } from '../src/scenes/Musterbau.js';
import type { Dorfgruppe } from '../src/world/dorfteil.js';

export async function musterprobe(){
  const spiel=await ladeSpielwelt('oental','dorfheute=1&absetzen=696.3,-656.8,0&zeit=.4');
  const gruppen:Dorfgruppe[]=[];
  const {geo,oeffnungen}=mitOeffnungen(()=>spiel.baueHauskachel([dorf.muster.haus],undefined,{gruppen}));
  const tor=oeffnungen.tueren[0];
  Object.assign(globalThis,{self:globalThis,createImageBitmap:async (blob:Blob)=>({daten:new Uint8Array(await blob.arrayBuffer())})});
  const datei=readFileSync('public'+werkstattDatei);
  const gepackt=await packe(datei);
  const {scene:modelle}=await modellLader().parseAsync(Uint8Array.from(gepackt).buffer,'');
  const bilder=new Map(bildpfade.map(p=>[p,new T.Texture({daten:readFileSync('public'+p)} as unknown as HTMLImageElement)]));
  const { baueMuster }=await import('../src/scenes/Musterhaus.js');
  const haus=baueMuster(tor,spiel.boden.oberflaeche!,{bilder,modelle,putzhoehen:readFileSync('public'+putzDatei)});
  return { ...haus,tor,geo,oeffnungen,gruppen,spiel };
}
