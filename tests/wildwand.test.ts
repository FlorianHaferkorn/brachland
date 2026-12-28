/** D1724 · Statische Ablaufspuren an verlassenen Putzwänden. */
import assert from 'node:assert/strict';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import type { Efeuwand } from '../src/world/wildefeu.js';
import type { Kalkwand } from '../src/world/dorfkalk.js';
import wild from '../content/wildwuchs.json';

const spiel=await ladeSpielwelt('oental','wildwuchs=1');
const {ablaufquelle}=await import('../src/world/dorfkalk.js');
const {setzeEfeuSammler}=await import('../src/world/efeukarten.js');
const {KALK_FARBE}=await import('../src/scenes/Dorfputz.js');

const wand:Kalkwand={x:0,z:0,nx:1,nz:0,boden:0,oben:6,laenge:7,stufe:1,stark:false,
  traufe:true,saat:1,loecher:[{u0:1,u1:2.1,y0:.9,y1:2.25},{u0:3,u1:4,y0:.1,y1:2.2}]};
const quelle=(l:number,r:number,y:number,v=wand)=>ablaufquelle(v,1,l,r,y,6);
assert.deepEqual(quelle(0,3,.9),{u:1.55,y:.9,art:11});
assert.deepEqual(quelle(0,3,.34),quelle(0,3,.9),'Ablauf bis zum Sockel');
assert.deepEqual(quelle(0,7,6),{u:0,y:6,art:12});
assert.equal(quelle(0,3,.9,{...wand,stufe:0}),undefined);
assert.equal(quelle(0,7,6,{...wand,stufe:0}),undefined);
assert.equal(quelle(0,7,6,{...wand,traufe:false}),undefined);
assert.equal(quelle(0,3,1),undefined,'Kein Wasserlauf über der Bank');
assert.equal(quelle(3,4,.1),undefined,'Keine Fensterbank am Tor');
assert.equal(quelle(0,7,3,{...wand,oben:3}),undefined,'Die Holzschwelle ist keine Traufe');

// Rückprojektion der gespeicherten Meter auf die echten Öffnungen.
// 0,5 mm Toleranz für Float32-Weltkoordinaten der Hauskachel.
const waende:Efeuwand[]=[];
const ort=spiel.welt.gebaeude.flatMap((g,i)=>{
  const [x,z]=spiel.nachWelt(g.punkte[0]);
  return Math.hypot(x-1330,z+215)<42 ? [i] : [];
});
setzeEfeuSammler(null,waende);
const geo=spiel.baueHauskachel(ort,undefined,{gruppen:[]});
setzeEfeuSammler(null);
assert(geo);
const {position,raumUv,rolle,zustand}=geo.attributes;
let bank=0,traufe=0;
for(let i=0;i<position.count;i++) {
  const art=raumUv.getZ(i);
  if(rolle.getX(i)!==0 || (art!==11 && art!==12)) continue;
  assert(zustand.getX(i)>=1 && raumUv.getY(i)<=0);
  const x=position.getX(i), z=position.getZ(i), y=position.getY(i)-raumUv.getY(i);
  const passt=waende.some(w=>{
    const [nx,nz]=w.normal, dx=x-w.start[0],dz=z-w.start[1];
    if(Math.abs(dx*nx+dz*nz)>.0005) return false;
    const u=dz*nx-dx*nz-raumUv.getX(i);
    if(art===12) return Math.abs(w.traufe-y)<.0005 && Math.abs(u)<.0005;
    return w.oeffnungen.some(o=>Math.abs((o.u0+o.u1)/2-u)<.0005 && Math.abs(o.y0-y)<.0005);
  });
  if(passt) { if(art===11) bank++; else traufe++; }
}
assert(bank>=6 && traufe>=6);
geo.dispose();
assert(KALK_FARBE.includes('if (vStufe>.75)'));
for(const ton of [wild.wand.algen,wild.wand.moos])
  assert(KALK_FARBE.includes('vec3('+ton.join(',')+')'));
assert(KALK_FARBE.includes('smoothstep(.02,tiefe,-q.y)'));
