/** D1724 · Statische Ablaufspuren an verlassenen Putzwänden. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { MathUtils } from 'three';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import { mitOeffnungen } from '../tools/laibungen.js';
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
const {trenneFeinteile,indexiereHausGeometrie}=await import('../src/world/hausindex.js');
const {aktualisiereKachelpuffer}=await import('../src/world/kachelgruppen.js');
const ort=spiel.welt.gebaeude.flatMap((g,i)=>{
  const [x,z]=spiel.nachWelt(g.punkte[0]);
  return Math.hypot(x-1330,z+215)<42 ? [i] : [];
});
const quellen=ort.map((id,spalte)=>{
  const waende:Efeuwand[]=[];
  setzeEfeuSammler(null,waende);
  const {geo:haus,oeffnungen}=mitOeffnungen(()=>spiel.baueHauskachel([id],undefined,{gruppen:[],blockputz:true}));
  setzeEfeuSammler(null);
  assert(haus);
  const {koerper,fein}=trenneFeinteile(haus);
  const geometrie=indexiereHausGeometrie(koerper);
  haus.dispose(); fein?.dispose(); koerper.dispose();
  return {reihe:0,spalte,id,waende,geometrie,oeffnungen};
});
const {geometrie:geo}=aktualisiereKachelpuffer(new Map(),new Map([['Ort',quellen]])).get('Ort')!;
const {position,raumUv,rolle,zustand,laibung,normal}=geo.attributes;
let ab=0,scholle=0,leck=0;
assert(ort.includes(1017) && ort.includes(1018));
for(const {id,waende,geometrie,oeffnungen} of quellen) {
  let bank=0,traufe=0,sockel=0;
  const bis=ab+geometrie.index!.count;
  for(let j=ab;j<bis;j++) {
    const i=geo.index!.getX(j), feld=raumUv.getZ(i);
    if(rolle.getX(i)!==0 || feld<7.5) continue;
    const art=laibung.getZ(i);
    if(feld===9 && zustand.getY(i)<wild.wand.sockelM) sockel++;
    if(art===0) continue;
    assert(art===11 || art===12);
    const x=position.getX(i), z=position.getZ(i), y=laibung.getY(i);
    assert(zustand.getX(i)>=1 && position.getY(i)<=y);
    const quer=z*normal.getX(i)-x*normal.getZ(i)-laibung.getX(i);
    const passt=art===11 ? oeffnungen.fenster.some(o=>
      Math.hypot(x-o.x+o.nz*quer,z-o.z-o.nx*quer)<.0005 && Math.abs(y-o.unten)<.0005
    ) : waende.some(w=>{
      const [nx,nz]=w.normal, dx=x-w.start[0],dz=z-w.start[1];
      if(Math.abs(dx*nx+dz*nz)>.0005) return false;
      const u=dz*nx-dx*nz-quer;
      return Math.abs(w.traufe-y)<.0005 && Math.abs(u)<.0005;
    });
    assert(passt,'Quelle an der wirklichen Bank oder Traufe von Haus '+id);
    if(feld>=16) scholle++;
    if(feld===10) leck++;
    if(art===11 && feld!==9) bank++;
    if(art===12) traufe++;
  }
  assert(bank>=6 && traufe>=6 && sockel>=6,'Alle drei Spuren am Haus '+id);
  ab=bis;
  geometrie.dispose();
}
assert(scholle && leck,'Auch mit Putzbruch und Rinnenleck bleiben die Quellen erhalten');
geo.dispose();
assert(KALK_FARBE.includes('if (vStufe>.75)'));
for(const ton of [wild.wand.algen,wild.wand.moos])
  assert(KALK_FARBE.includes('vec3('+ton.join(',')+')'));
assert(KALK_FARBE.includes('smoothstep(.02,tiefe,-q.y)'));

// Dieselbe Einhängung wie in hausspar.test.ts, ohne Bildabrufe und Renderer.
function haus(schalter:string):{vertex:string;fragment:string} {
  // Das optionale Putzrelief bekommt wie die Texturlader keine Bilddaten.
  return JSON.parse(execFileSync(process.execPath,['--import','tsx',
    '--import','data:text/javascript,globalThis.fetch=()=>new Promise(()=>{})','tests/hausspar.test.ts',
    'shaderkind','?weltlook=1&mips=0&laub=0&waldwuchs=0'+schalter],{encoding:'utf8'}));
}
const aus=haus('');
assert(!aus.vertex.includes('vAblauf') && !aus.fragment.includes('vAblauf'));
for(const zusatz of ['','&dorfputz=1']) {
  const {vertex,fragment}=haus('&wildwuchs=1'+zusatz);
  assert(vertex.includes('vAblauf=laibung;') && vertex.includes('if (rolle==0. && raumUv.z>=7.5)'));
  assert(vertex.includes('} else if (dot(cameraPosition.xz, laibung.xy) < laibung.z)'));
  assert(fragment.includes('bool dorfKalk = scanR < .5 && floor(vRaumUv.z + .5) >= 8.;'));
  assert(fragment.includes('vec2 q=vAblauf.xy;') && fragment.includes('if (vStufe>.75)'));
  assert(fragment.includes('float nass=.78-.22*scanN.z;'));
  if(!zusatz) assert(fragment.includes(KALK_FARBE));
}

// Materialprobe im Kern einer Bahn, Fleck und Rauschen im Mittel.
// Setzungen für die Projektion: 768 px, 60° vertikal, Frontansicht.
// Weder Bildschirmfarbe noch Sichtbarkeit bei Streiflicht sind damit belegt.
const {sockelM,breiteM,traufM,bankM,algen,moos}=wild.wand;
assert.equal(sockelM,.6);
const pixelM=15*2*Math.tan(Math.PI/6)/768;
assert(breiteM/pixelM>8 && sockelM/pixelM>24);
function anteile(nz:number,abstand:number,hoehe:number,laenge:number) {
  const nass=.78-.22*nz;
  const lauf=(.46+.54*nass)*(1-MathUtils.smoothstep(abstand,.02,.87*laenge))*.895;
  const saum=sockelM*.84;
  const fuss=(.65+.35*nass)*.91*(1-MathUtils.smoothstep(hoehe,saum-.13,saum));
  return algen.map((a,j)=>MathUtils.lerp(1,a,lauf)*MathUtils.lerp(1,moos[j],fuss));
}
for(const laenge of [bankM,traufM]) {
  const nord=anteile(-1,laenge*.3,1,laenge), sued=anteile(1,laenge*.3,1,laenge);
  assert(nord.every((v,i)=>v<sued[i] && sued[i]<.65));
  assert.deepEqual(anteile(-1,laenge,sockelM,laenge),[1,1,1]);
  const [r,g,b]=anteile(-1,laenge,.35,laenge);
  assert(g>1.8*r && g>1.8*b);
}
