/** D1721. Originalnetze der regionalen Sträucher und Hofplatten für die optionale Cycles-Ansicht. */
import {mkdir, writeFile} from 'node:fs/promises';
import {baueRegionalstrauch, STRAUCH_BEGINN, strauchHoehe} from '../../src/world/straucharten.ts';

import {baueHoftrittplatten} from '../../src/world/hoftrittplatten.ts';

const netze = [];
for (let i=STRAUCH_BEGINN;i<STRAUCH_BEGINN+9;i++) {
  const netz = baueRegionalstrauch(i);
  const werte = name => Array.from(netz.getAttribute(name).array);
  netze.push({hoehe:strauchHoehe(i), position:werte('position'), uv:werte('uv'),
    blatt:werte('blatt'), index:Array.from(netz.index.array)});
  netz.dispose();
}
// Ein Paar je Abschnitt, jeweils vorwärts im Maßstab der beiden Trittplatten.
const paare = [];
for (let i=0;i<8;i++) {
  const ringe = [];
  baueHoftrittplatten((a,b,c,d)=>ringe.push([a,b,c,d]),[0,0],[0,1],()=>0,1018+i,null);
  paare.push(ringe);
}
await mkdir('.cache/hausbau',{recursive:true});
await writeFile('.cache/hausbau/saum.json',JSON.stringify({netze,paare}));
