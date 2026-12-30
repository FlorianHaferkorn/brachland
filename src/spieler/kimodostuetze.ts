/** D1463 · Die Stützzeit ändert sich mit dem Tempo. Beim Laden die
 * aufgenommene Bewegung auf die neue Auflage projizieren. Alle Winkel
 * in rad, Längen in m. Keine Winkelschlüssel im Spiel vorgeben. */
import { type AnimationClip, type Object3D, Quaternion, Vector3 } from 'three';
import { MASSE } from './koerpermass.js';
import { federhub } from '../figur/kimodo.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import { BEWEGUNG, GEHEN } from './tempo.js';

const w=FIGUR.kimodo.sprint, bezug=BEWEGUNG.laufen.rennen.kimodo;
const {sin,cos,PI}=Math;

// Normalgleichungen der linearisierten Zwangsbedingungen. Die Bindung
// an die Vorlage macht die Matrix positiv definit (Cholesky).
function schritt(m:Float64Array[],b:Float64Array) {
  for(let i=0;i<b.length;i++) {
    for(let j=0;j<=i;j++) {
      let x=m[i][j];
      for(let k=0;k<j;k++) x-=m[i][k]*m[j][k];
      m[i][j]=i===j?Math.sqrt(x):x/m[j][j];
      if(i!==j)b[i]-=m[i][j]*b[j];
    }
    b[i]/=m[i][i];
  }
  for(let i=b.length-1;i>=0;i--) {
    for(let j=i+1;j<b.length;j++)b[i]-=m[j][i]*b[j];
    b[i]/=m[i][i];
  }
}

export function stuetzbahnen(lauf:AnimationClip,sprint:AnimationClip,rig:Object3D) {
  const n=Math.round(lauf.duration*30);
  const anzahl=3*n, m=Array.from({length:anzahl},()=>new Float64Array(anzahl));
  const b=new Float64Array(anzahl);
  const tief=Math.min(...lauf.tracks.find(t=>t.name==='pelvis.position')!.values.filter((_,i)=>i%3===2));
  const knie=lauf.userData.sprintknie as (seite:number,t:number)=>number;
  const periode=Number(lauf.userData.sprintdauer);
  const takt=periode*(w.tempo/bezug)**(1-w.weganteil);
  function bahn(clip:AnimationClip,j:number,tempo:number) {
    const s=j?'r':'l', schnell=tempo>bezug;
    const dauer=schnell?120/w.taktMax:tempo===bezug?takt:lauf.duration/2;
    const stand=tempo===GEHEN?FIGUR.kimodo.lauf.stand:w.stuetze*w.tempo/bezug*(schnell?w.schneller.stand:1);
    const spur=new Map(clip.tracks.map(t=>[t.name,t.InterpolantFactoryMethodLinear(new Float32Array(t.getValueSize()))]));
    const mass=(k:string)=>rig.getObjectByName(k+'_'+s)!.position;
    const a=mass('calf').length(),u=mass('foot').length(),l=mass('ball').length();
    const griff=schnell?w.schneller.vor:w.vor;
    const winkel=new Float64Array(anzahl);
    const bilder=Array.from({length:n},(_,i)=>{
      const phase=i/n-Math.round(i/n), t=phase*dauer;
      const zeit=(i/n+FIGUR.kimodo.lauf.mitteKim/24+j/2)*clip.duration/2;
      const q=(name:string)=>new Quaternion().fromArray(spur.get(name+'.quaternion')!.evaluate(zeit%clip.duration)).normalize();
      const p=new Vector3().fromArray(spur.get('pelvis.position')!.evaluate(zeit%clip.duration));
      const d=q('pelvis'),h=mass('thigh').clone().setX((j?-1:1)*MASSE.w.hueften/2).applyQuaternion(d);
      // Über dem Spieltempo nimmt die seitliche Kippung ab. Höhe
      // bis auf die Sohlenreserve auf die gestrecktere Stütze heben.
      if(schnell) h.z=h.z*(1-w.schneller.kippen)+w.schneller.hoehe-.0055;
      const oben=mass('calf').clone().applyQuaternion(d.multiply(q('thigh_'+s)));
      const unten=mass('foot').clone().applyQuaternion(d.multiply(q('calf_'+s)));
      const fuss=mass('ball').clone().applyQuaternion(d.multiply(q('foot_'+s)));
      const vor=Math.atan2(-oben.y,-oben.z);
      winkel[3*i]=schnell?Math.asin(Math.min(1,Math.sin(vor)*tempo*dauer/(bezug*takt))):vor;
      winkel[3*i+1]=oben.angleTo(unten);
      winkel[3*i+2]=PI-unten.angleTo(fuss);
      const hub=federhub(Math.abs(phase-Math.round(2*phase)/2)*dauer,dauer/2,stand,tempo===GEHEN?0:schnell?w.schneller.impuls:1);
      const frei=Math.abs(t)-stand/2;
      const quelle=knie(j,w.mitte+j*periode/2+(w.kontaktBilder[j]-1)*t/(120*stand));
      return {t,frei,vor:griff-tempo*t+h.y+p.y,hoch:tief+h.z+hub+FIGUR.gang.sohle.ballenHoch+(t<0?.003:-.002),
        knie:Math.acos(quelle)};
    });
    // Gedämpftes Gauss-Newton-Verfahren. Die Gewichte skalieren
    // Residuen in m und rad, sie geben keine Posen vor. Priorität
    // haben der ruhende Ballen und das Knie aus dem jeweiligen
    // Kontaktfenster. Zweite und dritte Differenzen begrenzen
    // Beschleunigung und Ruck auch über die Schleifengrenze.
    const roh=winkel.slice();
    for(let r=0;r<20;r++) {
      for(const zeile of m) zeile.fill(0);
      b.fill(0);
      function ziel(fehler:number,gewicht:number,index:number[],ableitung:number[]) {
        for(const [k,i] of index.entries()) {
          const g=gewicht*ableitung[k];
          b[i]-=g*fehler;
          for(let l=0;l<index.length;l++)m[i][index[l]]+=g*ableitung[l];
        }
      }
      for(let i=0;i<anzahl;i++) {
        const j=(i+anzahl-3)%anzahl,k=(i+3)%anzahl,l=(i+6)%anzahl;
        ziel(winkel[l]-3*winkel[k]+3*winkel[i]-winkel[j],schnell?2500:19000,[j,i,k,l],[-1,3,-3,1]);
        ziel(winkel[i]-roh[i],i%3===0?(schnell?13:tempo===GEHEN?2:4):1,[i],[1]);
        ziel(winkel[j]+winkel[k]-2*winkel[i],schnell?1000:4200,[j,i,k],[1,-2,1]);
      }
      for(const [i,p] of bilder.entries()) {
        const k=3*i,index=[k,k+1,k+2];
        const o=winkel[k],v=o-winkel[k+1],f=winkel[k+2]-PI/2-v;
        const x=a*sin(o)+u*sin(v)+l*cos(f), y=a*cos(o)+u*cos(v)+l*sin(f);
        if(schnell) {
          const index:number[]=[],dx:number[]=[],dy:number[]=[];
          let ax=0,ay=0;
          for(const d of [-1,0,1]) {
            const j=3*((i+d+n)%n), q=winkel[j], r=q-winkel[j+1];
            const x=a*sin(q)+u*sin(r), y=a*cos(q)+u*cos(r);
            const c=d?1:-2;
            ax+=c*x;ay+=c*y;
            index.push(j,j+1);dx.push(c*y,-c*u*cos(r));dy.push(-c*x,c*u*sin(r));
          }
          ziel(ax,5000,index,dx); ziel(ay,5000,index,dy);
          if(winkel[k+2]>150*GRAD)ziel(winkel[k+2]-150*GRAD,1000,[k+2],[1]);
        }
        const boden=p.frei<=dauer/n*.4;
        const flug=Math.min(Math.max(0,p.frei), (dauer/2-stand)/2);
        const luft=boden?0:Math.min(1,flug/.02)*FIGUR.kimodo.antritt.hubTempo*flug;
        if(p.frei>0 && p.frei<.02 && y<p.hoch-FIGUR.kimodo.antritt.hubTempo*p.frei)
          ziel(y-p.hoch+FIGUR.kimodo.antritt.hubTempo*p.frei,8000,index,[-x,x-a*sin(o),l*cos(f)]);
        if(boden || y>p.hoch-luft)
          ziel(y-p.hoch+luft,boden?120000:1600,index,[-x,x-a*sin(o),l*cos(f)]);
        if(winkel[k+1]<.5) ziel(winkel[k+1]-.5,1000,[k+1],[1]);
        if(!schnell && p.frei>.03 && Math.abs(p.t)<.18) {
          ziel(winkel[k+1]-roh[k+1],2,[k+1],[1]);
          ziel(winkel[k+2]-roh[k+2],2,[k+2],[1]);
        }
        if(p.frei<.04 && f<22*GRAD)ziel(f-22*GRAD,5000,index,[-1,1,1]);
        if(schnell && p.frei<.04 && f>PI/2)ziel(f-PI/2,1200,index,[-1,1,1]);
        if(p.frei>0 && p.frei<.02) {
          ziel(x-p.vor,schnell?80:180,index,[y,a*cos(o)-y,-l*sin(f)]);
          ziel(y-p.hoch+flug,8000,index,[-x,x-a*sin(o),l*cos(f)]);
        }
        if(!boden && Math.abs(p.t)>.1)
          ziel(o-roh[k],schnell?13:tempo===GEHEN?2:4,[k],[1]);
        if(boden) {
          ziel(x-p.vor,120000,index,[y,a*cos(o)-y,-l*sin(f)]);
          if(tempo===bezug)ziel(winkel[k+1]-p.knie,3500,[k+1],[1]);
          if(tempo===GEHEN)ziel(winkel[k+1]-p.knie-.08,1000,[k+1],[1]);
          if(schnell)ziel(winkel[k+1]-p.knie*(bezug/tempo)**2,10500,[k+1],[1]);

          if(p.t<0 && f>w.aufsatzGrad*GRAD)ziel(f-w.aufsatzGrad*GRAD,1000,index,[-1,1,1]);
        }
      }
      schritt(m,b);
      for(let k=0;k<anzahl;k++) winkel[k]+=.5*b[k];
    }
    // Ballenweg relativ zur Figur, Bodenfreiheit, Neigung und Knie.
    return bilder.map((p,i)=>{
      const k=i*3,o=winkel[k],v=o-winkel[k+1],f=winkel[k+2]-PI/2-v;
      return [a*sin(o)+u*sin(v)+l*cos(f)-p.vor-tempo*p.t+griff,
        p.hoch-a*cos(o)-u*cos(v)-l*sin(f),f,winkel[k+1]];
    });
  }
  return [GEHEN,bezug,BEWEGUNG.laufen.rennen.standard].map(v=>[0,1].map(j=>bahn(v===GEHEN?lauf:sprint,j,v)));
}
