/** D1635. Der Nahpuffer hat nur dort einen Boden, wo die Kachel denselben Rand trägt. */
import assert from 'node:assert/strict';
import { MeshStandardMaterial, PerspectiveCamera } from 'three';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import type { Dorfgruppe } from '../src/world/dorfteil.js';
import { bruchkarte, sektoren, formen } from '../src/world/dorfkalk.js';
import dorf from '../content/dorfheute.json';

const spiel=await ladeSpielwelt('oental','dorfheute=1');
const {schnitte,KALK_PARS}=await import('../src/scenes/Dorfputz.js');
// Der Block steht vor dem Shadertext, der mit #define beginnt. Ohne Umbruch
// übersetzt der Shader nicht und alle Dorfhäuser fehlen im Bild.
assert.ok(KALK_PARS.endsWith('\n'));
const gruppen:Dorfgruppe[]=[];
const geo=spiel.baueHauskachel([1057],undefined,{gruppen});
assert.ok(geo);
const {position,raumUv,rolle,normal}=geo.attributes;
const ring=bruchkarte();
assert.deepEqual(ring,bruchkarte());
assert.equal(ring.length,sektoren*formen);
assert.ok(ring.every(r=>r>.4 && r<.98));
const stellen=gruppen.flatMap(g=>g.putz??[]);
assert.ok(stellen.length>2);
for(const s of stellen) {
  // Projektion der Mittelpunkte aus den Kartenkoordinaten beider Wanddreiecke.
  let ecken=0;
  for(let i=0;i<position.count;i++) {
    if(raumUv.getZ(i)!==16+s.form || Math.abs(normal.getX(i)-s.nx)>.001 || Math.abs(normal.getZ(i)-s.nz)>.001) continue;
    const u=raumUv.getX(i)*s.halb,v=raumUv.getY(i)*s.hoch;
    if(Math.hypot(position.getX(i)-s.x-u*s.nz,position.getY(i)-s.y-v,position.getZ(i)-s.z+u*s.nx)>.0005) continue;
    assert.equal(rolle.getX(i),0);
    assert.ok(Math.abs(raumUv.getX(i))>.99 && Math.abs(raumUv.getY(i))>.99);
    ecken++;
  }
  assert.equal(ecken,6,'Eine Scholle je Wandfeld');
}
const m=new MeshStandardMaterial(), kamera=new PerspectiveCamera();
m.userData.kalkNah={value:0};
const p=schnitte(m), g=p.netz.geometry;
const s=stellen[0];
const gruppe={x:s.x,z:s.z,teile:[],putz:[s]};
const daten={je:new Map([['k',[gruppe]]]),stand:1};
kamera.position.set(s.x,s.y,s.z);
p.aktualisiere(daten,kamera);
assert.equal(m.userData.kalkNah.value,dorf.muster.detailM[1]);
assert.equal(g.drawRange.count,sektoren*9);
for(let i=0;i<sektoren;i++) {
  for(const [j,faktor] of [[1,.975],[2,1.018]]) {
    const n=i*2+j,a=g.attributes.position;
    const u=((a.getX(n)-s.x)*s.nz-(a.getZ(n)-s.z)*s.nx)/s.halb;
    const v=(a.getY(n)-s.y)/s.hoch;
    const uv=g.attributes.raumUv;
    assert.equal(uv.getZ(n),64+2*s.form+(j===1?1:0));
    assert.ok(Math.hypot(u-uv.getX(n),v-uv.getY(n))<.001);
    assert.ok(Math.abs(Math.hypot(u,v)/faktor-ring[s.form*sektoren+i])<.001);
  }
}
gruppe.putz=Array(220).fill(s);
daten.stand++;
p.aktualisiere(daten,kamera);
assert.equal(m.userData.kalkNah.value,0,'Bei Gleichstand am Pufferende bleibt die Wand geschlossen');
kamera.position.z+=30;
p.aktualisiere(daten,kamera);
assert.equal(p.netz.visible,false);
assert.equal(g.drawRange.count,0);
p.freigeben();
m.dispose();
geo.dispose();
