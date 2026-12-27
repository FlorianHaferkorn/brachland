import dorf from '../../content/dorfheute.json';
import { werkzeug, montiere, type Vorrat } from './Musterbau.js';
import { abstufen } from './Musterstufen.js';
import { musterwand } from './Musterwand.js';
import { musterdach } from './Musterdach.js';
import { musterwerkstatt } from './Musterwerkstatt.js';
import { mustergarten } from './Mustergarten.js';
import type { Oeffnung } from '../world/hausaufnahme.js';
import { dorfmessAus } from '../world/dorfheute.js';

// Ganze Aufbauten auslassen, damit z.B. weder die Fassfüllung noch ein
// Scheit freistehen. Trittspur, Gras, Ranken und deren Saat bleiben gleich.
const zubehoer=new Set([
  'Barrel_02','Regenwasser','Fass innen','wooden_crate_01','plastic_crate_02','metal_toolbox',
  'handsaw_wood','cross_pein_hammer','adjustable_wrench',
  'Lagerholz','Lagerpfette','Holzstütze','Kopfband','Schutzdach','Scheitrinde','Stirnholz',
  'Gartenerde','Beetwand','Beetende','Pflock','Beetnagel','Spanndraht','Draht','Zaunlatte',
  'Lattennagel','Gemüse','Beetkraut','Kies',
]);

function lasseZubehoerAus(bau:ReturnType<typeof werkzeug>) {
  bau.teile=bau.teile.filter(t=>!zubehoer.has(t.name));
  const haus=bau.b.gruppe;
  for(const o of [...haus.children]) if(zubehoer.has(o.name)) haus.remove(o);
}

export function baueMuster(tor:Oeffnung,hoehe:(x:number,z:number)=>number,vorrat:Vorrat) {
  // Die abgesenkte Bodenplatte verändert weder Dachstuhl noch Gelände.
  const bezug=tor.unten+dorf.muster.torwand.absenkungM;
  const bau=werkzeug(vorrat,(x,z)=>hoehe(tor.x+tor.nz*x+tor.nx*z,tor.z-tor.nx*x+tor.nz*z)-bezug);
  const wand=musterwand(bau.b,vorrat);
  musterdach(bau.b);
  musterwerkstatt(bau.b);
  mustergarten(bau.b);
  if(dorfmessAus('kleinteile')) lasseZubehoerAus(bau);
  const haus=montiere(bau);
  const stufen=abstufen(bau,wand,vorrat);
  haus.name='Werkstatt 1684';
  haus.position.set(tor.x,bezug,tor.z);
  haus.rotation.y=Math.atan2(tor.nx,tor.nz);
  haus.updateMatrixWorld(true);
  return {...bau,haus,stufen};
}
