/** D570. Der Stammfuß liegt auf der echten Spielfläche. Wiedereinstieg und
 * Kamerasprünge verändern weder Farbe noch Wuchsform. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';

const region = process.argv[2] ?? 'oental';
const wehr = region === 'stauwehr';
Object.defineProperty(globalThis,'location',{value:new URL('http://localhost/?'+
  (wehr ? 'ziel=stauwehr' : 'weltlook=1&region='+region)+'&staubecken=0')});
const {entpackeWelt} = await import('../src/world/osm.js');
const {baueHoehenfeld,hoeheAufFlaeche} = await import('../src/world/lod.js');
const {zerlegeBaender} = await import('../src/world/baender.js');
const {baueUferholz,uferholzLagen} = await import('../src/world/uferholz.js');
const welt = entpackeWelt(JSON.parse(readFileSync('public/world/'+(wehr?'oental':region)+'.json','utf8')).welt);
const feld = baueHoehenfeld(welt), {baeche} = zerlegeBaender(welt,feld);
const lagen = uferholzLagen(feld,baeche);
const holz = baueUferholz(feld,baeche);
const pos = holz.netz.geometry.getAttribute('position');
const ecke = new Vector3();
const anzahl = lagen.length;
let wurzeln = 0;
const [x,z] = wehr ? [1129,854] : region==='oental' ? [606,-1468] : [-675,-75];
for (const g of lagen) {
  const p = g.fuss;
  const ufer = feld.wehrbett?.profil(p.x,p.z) ?? feld.bachbett?.profil(p.x,p.z);
  assert(ufer && ufer.rand>0 && ufer.rand<1.4 && p.y>ufer.pegel-.041);
  assert(Math.abs(hoeheAufFlaeche(feld,p.x,p.z)-p.y)<.001);
  assert(g.teile.length>=8);
  for (const t of g.teile) assert(t.matrix.determinant()>0);
  // Das gezeichnete Holz selbst muss die Spielfläche schneiden.
  let tief = Infinity, hoch = -Infinity;
  for (const t of g.teile) for (let i=0;i<pos.count;i++) {
    ecke.fromBufferAttribute(pos,i).applyMatrix4(t.matrix);
    const abstand = ecke.y-hoeheAufFlaeche(feld,ecke.x,ecke.z);
    tief = Math.min(tief,abstand);
    hoch = Math.max(hoch,abstand);
    if (tief<=0 && hoch>.02) break;
  }
  assert(tief<=0 && hoch>.02, JSON.stringify({p,tief,hoch}));
  if (g.wurzel) wurzeln++;
}
const netz = holz.netz;
holz.aktualisiere(x,z);
const nah = lagen.filter(g=>Math.hypot(g.fuss.x-x,g.fuss.z-z)<88);
const sichtbar = nah.reduce((s,g)=>s+g.teile.length,0);
console.log({region,anzahl,wurzeln,sichtbar,nah:nah.filter(g=>Math.hypot(g.fuss.x-x,g.fuss.z-z)<20).length});
assert(anzahl>5 && wurzeln>0 && wurzeln<anzahl);
assert(sichtbar>0 && netz.visible && netz.count===sichtbar);
const positionen = netz.instanceMatrix.array.slice(0,16*netz.count);
const farben = netz.instanceColor!.array.slice(0,3*netz.count);
holz.aktualisiere(1e6,1e6);
assert(!netz.visible && netz.count===0);
holz.aktualisiere(x,z);
assert.deepEqual(netz.instanceMatrix.array.slice(0,16*netz.count),positionen);
assert.deepEqual(netz.instanceColor!.array.slice(0,3*netz.count),farben);
holz.entsorge();
