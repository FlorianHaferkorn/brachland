/** D1724 · Wuchs und Licht getrennt prüfen. Kein Render- oder Zeitvergleich. */
import assert from 'node:assert/strict';
import { Color, ImageLoader, ShaderLib, Vector3 } from 'three';
import sharp from 'sharp';
import { wilderEfeu, type Efeuwand } from '../src/world/wildefeu.js';
import type { EfeuKarte, Efeusatz } from '../src/world/efeukarten.js';
import { ladeSpielwelt } from '../tools/spielwelt.js';
import wild from '../content/wildwuchs.json';
import dorf from '../content/dorfheute.json';

const spiel=await ladeSpielwelt('oental','wildwuchs=1');
const {efeuvorrat,setzeEfeuSammler,kartenMatrizen,kachelGeometrie,efeuKartenMaterial}=await import('../src/world/efeukarten.js');
const {fertigstellen,WILDWUCHS_AN}=await import('../src/world/wildwuchs.js');
assert.ok(WILDWUCHS_AN);
const wand:Efeuwand={
  laenge:9,traufe:6,start:[0,0],normal:[0,1],boden:()=>0,saat:1,hausprobe:0,
  oeffnungen:[{u0:3,u1:4,y0:0,y1:2.1},{u0:6,u1:7,y0:1,y1:2.3},{u0:2,u1:3,y0:3.9,y1:5.2}],
};
function wachse(v:Efeuwand) {
  const karten:EfeuKarte[]=[];
  wilderEfeu(v,p=>karten.push(p));
  return karten;
}
const dach={ueber:1.13,dick:.22,neigung:.4,laufM:4};
let oben=0, unten=0, amFenster=0, ohneDach=0;
for(let saat=1;saat<=32;saat++) {
  const alt=wachse({...wand,saat,dach});
  assert.deepEqual(alt,wachse({...wand,saat,dach}));
  const jung=wachse({...wand,saat,dach,hausprobe:.99});
  assert.ok(jung.every(p=>p.ort[1]<wild.efeu4.fussM[1]));
  if(!alt.some(p=>p.flaeche)) ohneDach++;
  const triebe=new Map<NonNullable<EfeuKarte['wurzel']>,Vector3[]>();
  for(const p of alt) {
    const w=p.wurzel!, ort=new Vector3(...p.ort);
    const ast=triebe.get(w) ?? [new Vector3(...w)];
    assert.ok(ast.some(a=>a.distanceTo(ort)<.81));
    ast.push(ort);
    triebe.set(w,ast);
    const [x,y,z]=p.ort, u=-x;
    assert.equal(p.wurzel![1],-.02);
    assert.ok(p.groesse>=.8 && p.groesse<=1.1);
    if(p.flaeche) {
      const oberseite=p.flaeche[1]>0;
      const h=wand.traufe+(dach.ueber-z)*dach.neigung;
      const abstand=(y-h-(oberseite ? dach.dick : 0))/Math.hypot(1,dach.neigung);
      assert.ok(Math.abs(abstand-(oberseite ? .06 : 0))<1e-8);
      const m=kartenMatrizen([p])[0][0];
      const n=new Vector3(0,0,1).transformDirection(m);
      assert.ok(n.dot(new Vector3(...p.flaeche))>.99999);
      assert.ok(Math.abs(n.dot(new Vector3(0,-dach.neigung,1)))<1e-9);
      if(oberseite) oben++; else unten++;
      continue;
    }
    for(const o of wand.oeffnungen) {
      assert.ok(u<=o.u0 || u>=o.u1 || y<=o.y0 || y>=o.y1);
      const r=.5*p.groesse;
      if(u+r>o.u0 && u-r<o.u1 && y+r>o.y0 && y-r<o.y1) {
        assert.ok(o.y0>0);
        amFenster++;
      }
    }
  }
}
assert.ok(oben && unten && amFenster && ohneDach);

// Dieselbe Pflanze behält ihren Ton über die gesamte Wand. Die
// dritte Matrixachse verändert auf der flachen Karte keinen Eckpunkt.
const g=kachelGeometrie(0), pos=g.getAttribute('position');
for(let i=0;i<pos.count;i++) assert.equal(pos.getZ(i),0);
const toene=new Map<NonNullable<EfeuKarte['wurzel']>,number>();
const {randM,tonstreuung,saettigung,helligkeit,rauheit}=wild.efeu4;
let spitze=false;
for(let saat=1;saat<=16;saat++) {
  const k=wachse({...wand,saat,oeffnungen:[]});
  for(let i=0;i<k.length;i++) {
    const p=k[i], w=p.wurzel!;
    assert.ok(p.ton!==undefined && Math.abs(p.ton)<=tonstreuung);
    if(toene.has(w)) assert.equal(toene.get(w),p.ton);
    toene.set(w,p.ton);
    const a=kartenMatrizen([p])[0][0], b=kartenMatrizen([{...p,ton:0}])[0][0];
    assert.ok(Math.abs(new Vector3().setFromMatrixColumn(a,2).length()-3-p.ton)<1e-8);
    for(let j=0;j<pos.count;j++) {
      const ecke=new Vector3().fromBufferAttribute(pos,j);
      assert.deepEqual(ecke.clone().applyMatrix4(a),ecke.applyMatrix4(b));
    }
    // Mindestens ein Ausläufer steigt seitlich über die Einbuchtung
    // hinaus. Das Ende bleibt verbunden und trägt kleinere Spreiten.
    if(i<3 || Math.abs(p.groesse-.8)>1e-8) continue;
    for(let j=i-1;j<=i;j++) {
      assert.ok(k[j].groesse<k[j-1].groesse);
      assert.ok(k[j].ort[1]>k[j-1].ort[1]);
      assert.ok(new Vector3(...k[j].ort).distanceTo(new Vector3(...k[j-1].ort))<.51);
    }
    const ansatz=new Vector3(...k[i-2].ort);
    const anschluss=k.slice(0,i-2).filter(a=>a.wurzel===w && ansatz.y>a.ort[1] &&
      ansatz.distanceTo(new Vector3(...a.ort))<.51);
    assert.ok(anschluss.length);
    if(anschluss.some(a=>Math.abs(p.ort[0]-a.ort[0])>randM)) spitze=true;
  }
}
assert.ok(spitze && new Set(toene.values()).size===toene.size);
g.dispose();

// Bruttofläche einschließlich der Öffnungen. Den wirklichen Blattumriss
// je 4 cm nur einmal zählen, auch bei überlappenden Karten (D1701).
const {data,info}=await sharp('public/material/efeu-karten-farbe.webp').raw().toBuffer({resolveWithObject:true});
const ab=25;
function mehrAlsHalb(karten:EfeuKarte[]) {
  const feld=new Uint8Array(wand.laenge*wand.traufe*ab*ab);
  for(const m of kartenMatrizen(karten).flat()) {
    const inv=m.clone().invert(), u=-m.elements[12], y=m.elements[13], p=new Vector3();
    for(let i=Math.max(0,Math.floor((u-.8)*ab));i<Math.min(wand.laenge,u+.8)*ab;i++) {
      for(let j=Math.max(0,Math.floor((y-.8)*ab));j<Math.min(wand.traufe,y+.8)*ab;j++) {
        p.set(-(i+.5)/ab,(j+.5)/ab,m.elements[14]).applyMatrix4(inv);
        if(Math.max(Math.abs(p.x),Math.abs(p.y))>=.5) continue;
        const x=Math.floor((p.x+.5)*info.width/2), z=Math.floor((.5-p.y)*info.height/2);
        if(data[4*(x+z*info.width)+3]>=128) feld[i+j*wand.laenge*ab]=1;
      }
    }
  }
  return feld.reduce((a,b)=>a+b,0)>feld.length/2;
}
assert.ok(Array.from({length:16},(_,i)=>i+1).some(saat=>mehrAlsHalb(wachse({...wand,saat}))));

// Echte Hauskacheln mit denselben Schaltern und demselben Sammler wie im Spiel.
const haeuser=spiel.welt.gebaeude.flatMap((g,i)=>{
  const [x,z]=spiel.nachWelt(g.punkte[0]);
  return Math.hypot(x-1330,z+215)<42 ? [i] : [];
});
const ort:EfeuKarte[]=[];
setzeEfeuSammler(k=>ort.push(k));
spiel.baueHauskachel(haeuser,undefined,{gruppen:[]})?.dispose();
setzeEfeuSammler(null);
assert.ok(ort.some(k=>k.wurzel && k.flaeche && k.flaeche[1]>0));

// Dasselbe Haus mit dem Aufschub der Szene. Die Wände bleiben beim
// Hausbau leer, erst die Auswahlschritte liefern dieselben Matrizen.
const satz:Efeusatz=[];
satz.waende=[];
setzeEfeuSammler(k=>satz.push(k),satz.waende);
spiel.baueHauskachel(haeuser,undefined,{gruppen:[]})?.dispose();
setzeEfeuSammler(null);
assert(satz.waende.length && !satz.some(k=>k.wurzel));
const waehle=efeuvorrat(2000);
const karten=(k:Efeusatz)=>fertigstellen(waehle(new Map([['Ort',k]]),1330,-215));
const direkt=karten(ort), verzoegert=karten(satz);
assert.deepEqual(verzoegert,direkt);
assert.deepEqual(karten(satz),direkt);
assert(verzoegert.flat().some(m=>m.elements[9]>.5),'Dachlaub auch nach der Entfernungsauswahl');

const lade=ImageLoader.prototype.load;
ImageLoader.prototype.load=()=>({} as HTMLImageElement);
const m=efeuKartenMaterial();
ImageLoader.prototype.load=lade;
const sh={vertexShader:ShaderLib.standard.vertexShader,fragmentShader:ShaderLib.standard.fragmentShader} as Parameters<typeof m.onBeforeCompile>[0];
m.onBeforeCompile(sh,{} as Parameters<typeof m.onBeforeCompile>[1]);
const f=sh.fragmentShader, t=wild.efeu4.durchlicht.toFixed(3);
assert.deepEqual(m.color.toArray(),dorf.wuchs.giebelefeu.blattton);
assert.equal(m.roughness,rauheit);
assert.ok(helligkeit[0]<1 && helligkeit[1]>1 && saettigung<1 && rauheit>.6);
assert.ok(sh.vertexShader.includes('length(instanceMatrix[2].xyz)-3.'));
assert.ok(sh.vertexShader.includes('mix('+helligkeit.map(h=>h.toFixed(3)).join(',')+',jung)'));
assert.ok(f.includes('mix(vec3(grauEfeu),diffuseColor.rgb,'+saettigung.toFixed(3)+')*vEfeuton'));
assert.ok(f.includes('#include <normal_fragment_maps>'));
assert.ok(f.includes('mix('+dorf.wuchs.giebelefeu.tief+', 1.0, texture2D(normalMap'));
assert.ok(f.includes('irradiance+='+t+'*(hinten-vorn)'));
assert.ok(f.includes('mix(reflectedLight.directDiffuse,gegenlicht,'+t+')'));
assert.ok(f.includes('hemisphereLights[0].skyColor') && f.includes('#define GEGENLICHT'));
// Getrennte Schattenprobe. Himmelsbestrahlung auf 1 normiert,
// Boden auf 0, Lichtquelle hinter der Mauer, also kein Direktlicht.
// Stock mit neutralem Farbversatz und mittlerem Blattalter.
const normal=await sharp('public/material/efeu-karten-normal.webp').raw().toBuffer();
assert.equal(info.channels,4);
assert.equal(data.length,normal.length);
const linear=Array.from({length:256},(_,j)=>new Color(j/255,0,0).convertSRGBToLinear().r);
const gruen=[0,0,0], d=wild.efeu4.durchlicht, tief=dorf.wuchs.giebelefeu.tief;
let vorher=0;
for(let y=4;y<info.height;y+=8) for(let x=4;x<info.width;x+=8) {
  const i=4*(x+y*info.width);
  if(data[i+3]<128) continue;
  const n=new Vector3().fromArray(normal,i).multiplyScalar(2/255).subScalar(1).normalize();
  const vorne=.5+.5*n.y, hinten=1-vorne, alpha=normal[i+3]/255;
  const licht=((1-d)*vorne+d*hinten+.20)/Math.PI;
  assert.ok(licht>0);
  const rgb=dorf.wuchs.giebelefeu.blattton.map((ton,j)=>linear[data[i+j]]*ton);
  const grau=.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
  for(let j=0;j<3;j++) gruen[j]+=(grau+(rgb[j]-grau)*saettigung)
    *(helligkeit[0]+helligkeit[1])*.5*(tief+(1-tief)*alpha)*licht;
  // D1088, HAUSEFEU_AN, Grünkanal.
  vorher+=linear[data[i+1]]*(.55+.45*alpha)*vorne*1.95/Math.PI;
}
assert.ok(gruen[1]>vorher && gruen[1]>gruen[0] && gruen[1]>gruen[2]);
console.log('D1724 · Efeu, Laibung, Deckung, Dachauflage und Lichtweg geprüft.');
