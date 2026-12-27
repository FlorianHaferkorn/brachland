import { werkzeug, montiere, type Vorrat } from './Musterbau.js';
import { abstufen } from './Musterstufen.js';
import { musterwand } from './Musterwand.js';
import { musterdach } from './Musterdach.js';
import { musterwerkstatt } from './Musterwerkstatt.js';
import { mustergarten } from './Mustergarten.js';
import type { Oeffnung } from '../world/hausaufnahme.js';

export function baueMuster(tor:Oeffnung,hoehe:(x:number,z:number)=>number,vorrat:Vorrat) {
  const bau=werkzeug(vorrat,(x,z)=>hoehe(tor.x+tor.nz*x+tor.nx*z,tor.z-tor.nx*x+tor.nz*z)-tor.unten);
  const wand=musterwand(bau.b,vorrat);
  musterdach(bau.b);
  musterwerkstatt(bau.b);
  mustergarten(bau.b);
  const haus=montiere(bau);
  const stufen=abstufen(bau,wand,vorrat);
  haus.name='Werkstatt 1684';
  haus.position.set(tor.x,tor.unten,tor.z);
  haus.rotation.y=Math.atan2(tor.nx,tor.nz);
  haus.updateMatrixWorld(true);
  return {...bau,haus,stufen};
}
