/** D1338 · Schulterrolle auf dem Spielrig. Die Höhe wird beim Laden in
 * die Beckenspur geschrieben. Keine Abfrage der Haut im Spielbild. */
import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { SPIELERIN } from '../kampf/echtzeit.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import type { baueSohlenkontakt } from './sohlenkontakt.js';
import { bodenNormale } from '../figur/fussboden.js';
import { zweiKnochen } from './fussik.js';

const x = new T.Vector3(1,0,0), y = new T.Vector3(0,1,0), z = new T.Vector3(0,0,1);
const dreh = (achse:T.Vector3, grad:number) => new T.Quaternion().setFromAxisAngle(achse,grad*GRAD);
const lage = (b:T.Object3D) => b.getWorldQuaternion(new T.Quaternion());
function stelle(b:T.Object3D, q:T.Quaternion) {
  b.quaternion.copy(lage(b.parent!).invert().multiply(q)).normalize();
}

// Hermite mit gemeinsamer Tangente an jeder Marke.
function pose(t:number, zeilen:number[][]) {
  let i=0;
  while (i+2<zeilen.length && zeilen[i+1][0]<t) i++;
  const a=zeilen[Math.max(0,i-1)], b=zeilen[i], c=zeilen[i+1], d=zeilen[Math.min(i+2,zeilen.length-1)];
  const dt=c[0]-b[0], u=(t-b[0])/dt;
  return b.map((v,j)=>T.MathUtils.lerp(v,c[j],u*u*(3-2*u)) + dt*u*(1-u)*(
    (1-u)*(c[j]-a[j])/(c[0]-a[0])-u*(d[j]-v)/(d[0]-b[0])));
}

export function kimodorolle(vorlage:T.Object3D, quelle:T.AnimationClip, links:boolean) {
  // Eigene Knochen, dieselben Geometrien. So bleibt die gemeinsame
  // GLB unverändert, auch bei erneutem Laden in der laufenden Szene.
  const figur=clone(vorlage);
  figur.position.setScalar(0);
  figur.quaternion.identity();
  const kn = (n:string)=>figur.getObjectByName(n)!;
  const haut:T.SkinnedMesh[]=[];
  figur.traverse(o=>{
    if (o instanceof T.SkinnedMesh && o.name!=='Schattenhuelle') haut.push(o);
  });
  const mixer=new T.AnimationMixer(figur), a=mixer.clipAction(quelle).play();
  const becken=kn('pelvis'), p=new T.Vector3();
  const spuren=quelle.tracks.map(s=>({s,b:kn(s.name.split('.')[0]),werte:[] as number[]}));
  const zeiten:number[]=[];
  const w=FIGUR.kimodo.rolle;
  // Die Marken beschreiben 45 Intervalle bei 60 Hz. Auch die
  // Zwischenlagen auswerten, weil die Berührstelle wandert.
  const meter=SPIELERIN.rolle.strecke/(60*SPIELERIN.rolle.dauer);
  for(let i=0;i<=90;i++){
    const t=i/2;
    const [,bild,winkel,brust,quer,knick,h,vor,hinten]=pose(t,w.marken);
    a.time=Math.min(quelle.duration-1e-6,bild*quelle.duration/45);
    mixer.update(0);
    becken.position.set(0,0,h);
    const rumpf=(n:string,grad:number,kipp:number)=>{
      stelle(kn(n),dreh(z,kipp).multiply(dreh(x,-grad)).multiply(dreh(y,180)));
    };
    // Beim Einrollen führt die linke Schulter. Über dem Rücken
    // wechselt die Querneigung zur gegenüberliegenden Beckenseite.
    const wechsel=T.MathUtils.smoothstep(t,16,18);
    rumpf('pelvis',winkel,quer*T.MathUtils.lerp(.3,1.35,wechsel));
    rumpf('spine_01',T.MathUtils.lerp(winkel,brust,.38),quer*T.MathUtils.lerp(.55,1.15,wechsel));
    rumpf('spine_02',T.MathUtils.lerp(winkel,brust,.72),quer*.8);
    rumpf('spine_03',brust,quer);
    rumpf('neck_01',brust+37+knick*.6,quer);
    rumpf('Head',brust+10+knick,quer);
    const [,elle,hand]=pose(t,w.arm);
    for(const [name,grad] of [['lowerarm_l',elle],['hand_l',hand]] as const) {
      stelle(kn(name),dreh(x,grad).multiply(lage(kn(name))));
    }
    // Arme und Finger stammen aus der Aufnahme. Knie zur Brust
    // zwischen Abdruck und Wiederaufsetzen, sonst zwei Glieder bis
    // zum Knöchelziel. Der vordere Fuß folgt dem Einstieg aus Runde 3.
    for(const s of ['l','r']){
      const seite=s==='l'?-1:1, vorn=links===(s==='l');
      const ob=kn('thigh_'+s), un=kn('calf_'+s), fuss=kn('foot_'+s);
      const rund=T.MathUtils.smoothstep(t,6,12)*(1-T.MathUtils.smoothstep(t,17,22));
      const basis=dreh(x,-winkel);
      const knie=basis.clone().multiply(dreh(y,-seite*w.beinAbGrad)).multiply(dreh(x,w.huefteGrad));
      const schienbein=knie.clone().multiply(dreh(x,-w.knieGrad));
      const eindrehen=dreh(y,-seite*w.beinAusGrad);
      const sohle=dreh(x,-112).multiply(dreh(y,180));
      if(rund<1){
        // In der Stützzeit läuft das Ziel genau um den Spielweg
        // zurück. Beim Fußwechsel trägt zuerst der hintere Fuß.
        let tief=w.sohle, weg=(vorn?vor:hinten)-.04;
        if(t<=10 && !vorn) weg=w.abdruck+meter*(Math.max(1,Math.min(7,t))-6);
        if(t>17 && !vorn){
          weg=T.MathUtils.lerp(-w.abdruck+meter*(Math.max(21,t)-22),weg,T.MathUtils.smoothstep(t,29,34));
          tief+=.10*T.MathUtils.smoothstep(t,29,33)*(1-T.MathUtils.smoothstep(t,33,40));
        }
        if(t>17 && vorn){
          tief+=.10*T.MathUtils.smoothstep(t,18,24)*(1-T.MathUtils.smoothstep(t,26,30));
          const u=T.MathUtils.smoothstep(t,24,29)*(1-T.MathUtils.smoothstep(t,33,39));
          weg=T.MathUtils.lerp(weg,-w.auftritt+meter*(Math.max(29,t)-33),u);
        }
        if(!vorn && t<10) tief+=.04*T.MathUtils.smoothstep(t,6,8);
        const ziel=new T.Vector3(seite*w.spur,tief,weg);
        stelle(ob,dreh(x,45).multiply(dreh(z,180)));
        stelle(un,dreh(x,-45).multiply(dreh(z,180)));
        zweiKnochen(ob,un,fuss,ziel,new T.Vector3(0,0,-1));
      }
      stelle(ob,lage(ob).slerp(knie.multiply(dreh(z,180)).multiply(eindrehen),rund));
      stelle(un,lage(un).slerp(schienbein.multiply(dreh(z,180)).multiply(eindrehen),rund));
      stelle(fuss,dreh(x,((t<17?0:360)-winkel-20)*rund).multiply(sohle));
      stelle(kn('ball_'+s),lage(fuss).multiply(dreh(x,-22)).multiply(dreh(y,180)));
    }
    figur.updateMatrixWorld(true);
    // Knochen allein lassen die Dicke von Schulter und Rücken aus.
    let tief=Infinity;
    for(const m of haut) for(let j=0;j<m.geometry.attributes.position.count;j++){
      m.getVertexPosition(j,p).applyMatrix4(m.matrixWorld);
      tief=Math.min(tief,p.y);
    }
    becken.position.z-=tief;
    zeiten.push(t/60);
    for(const {s,b,werte} of spuren) if(b) werte.push(...(s.name.endsWith('.position')?b.position:b.quaternion).toArray());
  }
  mixer.stopAllAction();
  // Beim Wechsel von einer Körperpartie zur nächsten wechselt auch
  // die Stützecke. Die Mitte zwischen oberer und unterer Hüllkurve
  // verteilt eine zu scharfe Kante gleichmäßig auf beide Seiten.
  // Reserve für die Projektion auf die Vertikale am 15°-Hang.
  const spur=spuren.find(({s})=>s.name==='pelvis.position')!.werte;
  const oben=zeiten.map((_,i)=>spur[3*i+2]), unten=oben.slice();
  const schritt=w.hubMax*Math.cos(15*GRAD)/2;
  for(const reihe of [oben,unten]) {
    const sign=reihe===oben?1:-1;
    const kante=(i:number,j:number)=>{
      if(sign*(reihe[j]-reihe[i])>schritt) reihe[i]=reihe[j]-sign*schritt;
    };
    for(let i=1;i<reihe.length;i++) kante(i,i-1);
    for(let i=reihe.length-2;i>=0;i--) kante(i,i+1);
  }
  oben.forEach((v,i)=>{spur[3*i+2]=(v+unten[i])/2;});
  return new T.AnimationClip(quelle.name,quelle.duration,spuren.filter(({b})=>b).map(({s,werte})=>
    s.name.endsWith('.position')?new T.VectorKeyframeTrack(s.name,zeiten,werte):new T.QuaternionKeyframeTrack(s.name,zeiten,werte)));
}

// Die gesamte Kontaktfläche mit dem Gelände drehen. Das Lot im
// Elternraum der Ansicht ermitteln, auch bei seitlichem Ausweichen.
const lot=new T.Vector3(), ort=new T.Vector3(), q=new T.Quaternion();
export function rollhang(ansicht:T.Object3D, boden:(x:number,z:number)=>number, becken:T.Object3D) {
  const gruppe=ansicht.parent!;
  gruppe.getWorldPosition(ort);
  lot.fromArray(bodenNormale(boden,ort.x,ort.z)).applyQuaternion(gruppe.getWorldQuaternion(q).invert());
  ansicht.quaternion.setFromUnitVectors(y,lot.normalize());
  // Die Regel gibt den horizontalen Ort vor. Dieselbe Höhe entlang
  // des Lots auf die Vertikale projizieren. Die Differenz liegt in
  // der Tangentialebene und ändert keinen einzigen Bodenabstand.
  ansicht.position.copy(y).multiplyScalar(1/lot.y).sub(lot).multiplyScalar(becken.position.z);
}

const ebene=()=>0;
const vor=new T.Vector3(0,0,-1);
export function rollantritt(figur:T.Object3D, sohle:NonNullable<ReturnType<typeof baueSohlenkontakt>>, zeit:number, links:boolean) {
  if (zeit>=FIGUR.uebergang.rolle) return;
  // Nur im Übergang mischen sich die Beine des letzten Laufschritts
  // in die Hocke. Knöchel aus den vorhandenen Stiefelproben stellen.
  const a=figur.getObjectByName('foot_l')!, b=figur.getObjectByName('foot_r')!;
  const basis=figur.getWorldQuaternion(q).invert().clone();
  vor.set(0,0,-1).applyQuaternion(q.invert());
  const ziel=[a,b].map((f,i)=>{
    const ballen=figur.getObjectByName(i?'ball_r':'ball_l')!;
    const p=figur.worldToLocal(f.getWorldPosition(new T.Vector3()));
    const h=sohle.knoechelhoehe(i,p.x,p.z,basis.clone().multiply(lage(f)),ballen,ebene);
    return {f,p,h,spalt:p.y-h};
  });
  // Der hintere Fuß trägt bis zur Handauflage. Der Schwungfuß
  // streicht sonst mitten in der Überblendung durch den Boden.
  const stand = links ? 1 : 0;
  const tragend = ziel[stand].spalt <= ziel[1-stand].spalt+.08 ? stand : 1-stand;
  for (const [j,{f,p,h,spalt}] of ziel.entries()) {
    const frei = j===tragend ? 0 : .025*(1-T.MathUtils.smoothstep(zeit,0,FIGUR.uebergang.rolle));
    if(frei && spalt>=frei) continue;
    const knie=f.parent!, ob=knie.parent!;
    const ansatz=figur.worldToLocal(ob.getWorldPosition(new T.Vector3()));
    const radius=Math.sqrt(Math.max(0,(knie.position.length()+f.position.length()-.001)**2-(ansatz.y-h-frei)**2));
    p.sub(ansatz).setY(0).clampLength(0,radius).add(ansatz).setY(h+frei);
    zweiKnochen(ob,knie,f,figur.localToWorld(p),vor);
  }
}
