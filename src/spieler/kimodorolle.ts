/** D1338 · Schulterrolle auf dem Spielrig. Die Höhe wird beim Laden in
 * die Beckenspur geschrieben. Keine Abfrage der Haut im Spielbild. */
import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { SPEERTRAGE } from '../kampf/speertragepose.js';
import { SPIELERIN } from '../kampf/echtzeit.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import type { baueSohlenkontakt } from './sohlenkontakt.js';
import { bodenNormale } from '../figur/fussboden.js';
import { zweiKnochen } from './fussik.js';

const y = new T.Vector3(0,1,0);
const lage = (b:T.Object3D) => b.getWorldQuaternion(new T.Quaternion());

/** Zeitmarken auf dem 60-Hz-Raster. Nur die Uhr ändert sich, alle
 * Gelenke bleiben in der gleichen Phase derselben CMU-Aufnahme. */
export function rollzeit(bild:number) {
  const marken=FIGUR.kimodo.rolle.zeiten;
  let j=0;
  while (j+2<marken.length && bild>marken[j+1][0]) j++;
  const [a,von]=marken[j], [b,bis]=marken[j+1];
  return T.MathUtils.lerp(von,bis,(bild-a)/(b-a))/60;
}

export function kimodorolle(vorlage:T.Object3D, quelle:T.AnimationClip) {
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
  // Für die letzte Stütze bleibt der linke Stiefel in der Raumlage
  // der Kontaktmitte. Der Weltweg der Regel ist länger als der der BVH.
  const fuss=kn('foot_l'), ball=kn('ball_l'), knie=fuss.parent!;
  const ende=60*SPIELERIN.rolle.dauer, mitte=(ende+w.auftritt)/2;
  const schrittweg=SPIELERIN.rolle.strecke/ende;
  a.time=rollzeit(mitte); mixer.update(0);
  becken.position.setScalar(0);
  const anker=fuss.getWorldPosition(new T.Vector3()), schuh=lage(fuss), zehe=ball.quaternion.clone();
  // Die Marken beschreiben 45 Intervalle bei 60 Hz. Auch die
  // Zwischenlagen auswerten, weil die Berührstelle wandert.
  for(let i=0;i<=90;i++){
    const t=i/2;
    a.time=rollzeit(t);
    mixer.update(0);
    // Die Regel bewegt die Figur. Die Bodenphase startet vor dem
    // Handaufsatz, ohne die Flugbahn über das Hindernis.
    becken.position.setScalar(0);
    if(t>w.auftritt-w.bindung && t<ende+w.bindung) {
      const u=T.MathUtils.smoothstep(t,w.auftritt-w.bindung,w.auftritt)*(1-T.MathUtils.smoothstep(t,ende,ende+w.bindung));
      const ziel=fuss.getWorldPosition(new T.Vector3());
      const anschluss=anker.clone().setY(ziel.y);
      anschluss.z+=schrittweg*(t-mitte);
      anschluss.y-=w.vorlast;
      const richtung=lage(fuss).slerp(schuh,u);
      zweiKnochen(knie.parent!,knie,fuss,ziel.lerp(anschluss,u),vor.set(0,0,-1));
      fuss.quaternion.copy(lage(knie).invert().multiply(richtung));
      ball.quaternion.slerp(zehe,u);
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
  // Vor dem Handaufsatz trägt noch die Sohle (rollantritt). Die
  // Höhe aus dem Hechtsprung würde den Einstieg wieder anheben.
  const auf=Math.round(FIGUR.uebergang.rolle*120);
  for(let i=0;i<auf;i++) spur[3*i+2]=spur[3*auf+2];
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
  return new T.AnimationClip('Roll',SPIELERIN.rolle.dauer+.2,spuren.filter(({b})=>b).map(({s,werte})=>
    s.name.endsWith('.position')?new T.VectorKeyframeTrack(s.name,zeiten,werte):new T.QuaternionKeyframeTrack(s.name,zeiten,werte)));
}

/** Von der letzten Laufpose auf kürzestem Drehbogen bis zur ersten
 * Stütze. Die Gruppe dreht dabei bereits in die Ausweichrichtung.
 * Den Beckenwinkel deshalb vor und nach der Blende umrechnen. */
export function rollwechsel(figur:T.Object3D, clip:T.AnimationClip) {
  const dauer=FIGUR.uebergang.rolle, becken=figur.getObjectByName('pelvis')!;
  const spuren=clip.tracks.filter(t=>t.name.endsWith('.quaternion')).map(t=>{
    const lese=t.InterpolantFactoryMethodLinear(new Float32Array(4));
    return { knochen:figur.getObjectByName(t.name.split('.')[0])!, lese,
      anfang:new T.Quaternion(), ziel:new T.Quaternion().fromArray(lese.evaluate(dauer)).normalize() };
  });
  const lage=new T.Quaternion(), eltern=new T.Quaternion();
  let zeit=Infinity, richtung=0;
  function gier(winkel:number) {
    becken.parent!.getWorldQuaternion(eltern);
    return lage.setFromAxisAngle(y,winkel).multiply(eltern).premultiply(eltern.invert());
  }
  function beginn(gruppe:T.Object3D, winkel:number) {
    richtung=winkel;
    rollstart(gruppe,becken);
    for(const s of spuren) {
      s.anfang.copy(s.knochen.quaternion);
      if(s.knochen===becken) s.anfang.premultiply(gier(gruppe.rotation.y-richtung));
    }
  }
  function ein(gruppe:T.Object3D, t:number) {
    if(t>=dauer) return;
    for(const s of spuren) s.knochen.quaternion.slerpQuaternions(s.anfang,s.ziel,t/dauer);
    becken.quaternion.premultiply(gier(richtung-gruppe.rotation.y));
  }
  // Die Kampfuhr endet in der Hocke. Die letzten zwölf Bilder der
  // Aufnahme parallel zum Gang ausspielen. Die vertikale Trägheit im
  // Becken läuft bereits seit der Stütze. Neue Aktionen haben Vorrang.
  function aus(dt:number, rolle:boolean, frei:boolean) {
    if (rolle || !frei) { zeit=rolle ? SPIELERIN.rolle.dauer : Infinity; return; }
    if (zeit>=clip.duration) return;
    zeit+=dt;
    const loesen=T.MathUtils.smoothstep(zeit-SPIELERIN.rolle.dauer,0,dauer);
    const gewicht=loesen*(1-T.MathUtils.smoothstep(zeit,SPIELERIN.rolle.dauer,clip.duration));
    for(const s of spuren) s.knochen.quaternion.slerp(lage.fromArray(s.lese.evaluate(zeit)).normalize(),gewicht);
  }
  return {beginn,ein,aus};
}

// Die gesamte Kontaktfläche mit dem Gelände drehen. Das Lot im
// Elternraum der Ansicht ermitteln, auch bei seitlichem Ausweichen.
const lot=new T.Vector3(), ort=new T.Vector3(), q=new T.Quaternion();
const versatz=new WeakMap<T.Object3D,{rest:T.Vector3; becken:T.Object3D; aus:number}>();

/** Waagerechten Versatz aus dem Lauf vor dem Richtungswechsel
 * festhalten. Die Gruppe ist schon auf der neuen Wegmarke. */
function rollstart(gruppe:T.Object3D, becken:T.Object3D) {
  const punkt=becken.getWorldPosition(new T.Vector3());
  const rest=punkt.sub(gruppe.getWorldPosition(ort)).setY(0);
  versatz.set(gruppe,{rest,becken,aus:0});
}

export function rollhang(ansicht:T.Object3D, boden:(x:number,z:number)=>number, becken:T.Object3D, dt:number) {
  const gruppe=ansicht.parent!;
  gruppe.getWorldPosition(ort);
  lot.fromArray(bodenNormale(boden,ort.x,ort.z)).applyQuaternion(gruppe.getWorldQuaternion(q).invert());
  ansicht.quaternion.setFromUnitVectors(y,lot.normalize());
  // Die Regel gibt den horizontalen Ort vor. Dieselbe Höhe entlang
  // des Lots auf die Vertikale projizieren. Die Differenz liegt in
  // der Tangentialebene und ändert keinen einzigen Bodenabstand.
  ansicht.position.copy(y).multiplyScalar(1/lot.y).sub(lot).multiplyScalar(becken.position.z);
  const start=versatz.get(gruppe);
  if(start) {
    const rest=start.rest;
    // Bei 3,8 m in 0,55 s bleiben bis 12 cm pro Bild nur 4,85 mm
    // je 1/60 s für den Abbau. In der Hangfläche verschieben.
    const tempo=SPIELERIN.rolle.strecke/SPIELERIN.rolle.dauer;
    rest.setLength(Math.max(0,rest.length()-dt*(FIGUR.kimodo.rolle.wegMax*60-tempo)));
    const delta=ort.copy(rest).applyQuaternion(q);
    delta.y=-delta.dot(lot)/lot.y;
    becken.getWorldPosition(vor);
    ansicht.worldToLocal(vor);
    vor.setY(0).applyQuaternion(ansicht.quaternion);
    ansicht.position.add(delta).sub(vor);
  }
}

/** Der erste Gangschritt übernimmt den Winkel der Hanglage über
 * Kimodowechsel. Solange diese Blende noch nach der Bein-IK wirkt,
 * den Rest unter der tragenden Sohle am visuellen Ursprung auffangen. */
export function rollauslauf(ansicht:T.Object3D, dt:number,
    sohle:NonNullable<ReturnType<typeof baueSohlenkontakt>>, boden:(x:number,z:number)=>number) {
  const gruppe=ansicht.parent!, start=versatz.get(gruppe);
  if(!start) return;
  start.aus+=dt;
  if(start.aus>=FIGUR.uebergang.rolle) { versatz.delete(gruppe); return; }
  let hub=0;
  for(let i=0;i<2;i++) {
    const ball=start.becken.getObjectByName(i?'ball_r':'ball_l')!, fuss=ball.parent!;
    fuss.getWorldPosition(ort);
    hub=Math.max(hub,sohle.knoechelhoehe(i,ort.x,ort.z,fuss.getWorldQuaternion(q),ball,boden)-ort.y);
  }
  ansicht.position.y+=hub;
}

const ebene=()=>0;
const vor=new T.Vector3(0,0,-1);
export function rollantritt(figur:T.Object3D, sohle:NonNullable<ReturnType<typeof baueSohlenkontakt>>, zeit:number, links:boolean) {
  if (zeit>=FIGUR.uebergang.rolle-1e-6) return;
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

/** Beim Rollen beide Schäfte im Tragegurt parallel zur Längsachse
 * des Rückens drehen. Anker in der Ruhelage des Trageknochens. */
export function rollwaffen(ruecken:Partial<Record<'speer'|'axt',T.Object3D>>) {
  const w=FIGUR.kimodo.rolle;
  const lasten=(['speer','axt'] as const).flatMap(art=>{
    const last=ruecken[art];
    if(!last) return [];
    const richtung=art==='speer'?new T.Vector3(...SPEERTRAGE.dir):new T.Vector3(.42,.9,0).normalize();
    const ruhe=last.quaternion.clone();
    const basis=ruhe.clone().multiply(new T.Quaternion().setFromUnitVectors(y.clone().negate(),richtung).invert());
    const achse=y.clone().applyQuaternion(basis);
    const stelle=ruhe.clone().premultiply(new T.Quaternion().setFromUnitVectors(richtung.applyQuaternion(basis),achse));
    const anker=new T.Vector3(0,art==='speer'?-SPEERTRAGE.auf:-.36,0).multiply(last.scale);
    const gurt=anker.clone().applyQuaternion(ruhe).add(last.position);
    const quer=new T.Vector3(-1,0,0).applyQuaternion(basis);
    const weg=art==='speer'?w.stange:w.hammer;
    return [{last,ruhe,stelle,anker,gurt,achse,quer,weg}];
  });
  const dauer=FIGUR.kimodo.rolle.anlegen;
  let vorher=0;
  return (zeit:number)=>{
    const u=T.MathUtils.smoothstep(zeit,0,dauer)*(1-T.MathUtils.smoothstep(zeit,SPIELERIN.rolle.dauer-dauer,SPIELERIN.rolle.dauer));
    if(!u && !vorher) return;
    vorher=u;
    // Begrenztes Gleiten im Gurt. Beim Wechsel von der Schulter
    // auf den Rücken tauschen Spitze und Fuß ihre Rollen.
    const wechsel=2*T.MathUtils.smoothstep(zeit,w.schulter-dauer/2,w.schulter+dauer/2)-1;
    for(const {last,ruhe,stelle,anker,gurt,achse,quer,weg} of lasten){
      last.quaternion.copy(ruhe).slerp(stelle,u);
      last.position.copy(anker).applyQuaternion(last.quaternion).negate().add(gurt)
        .addScaledVector(achse,weg*u*wechsel).addScaledVector(quer,w.seite*u);
    }
  };
}
