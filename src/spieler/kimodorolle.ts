/** D1338 · Schulterrolle auf dem Spielrig. Die Höhe wird beim Laden in
 * die Beckenspur geschrieben. Keine Abfrage der Haut im Spielbild. */
import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { SPEERTRAGE } from '../kampf/speertragepose.js';
import { KIMODO_SPIELERIN, rollenweg } from '../kampf/echtzeit.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import type { baueSohlenkontakt } from './sohlenkontakt.js';
import { bodenNormale } from '../figur/fussboden.js';
import { schuh, schuhbindung } from './kimodogelenke.js';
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
  const ende=60*KIMODO_SPIELERIN.rolle.dauer, mitte=(ende+w.auftritt)/2;
  const strecke=(t:number)=>rollenweg(KIMODO_SPIELERIN.rolle,t/60);
  const auslauf=w.zeiten.at(-1)![0];
  const ruheF=fuss.quaternion.clone(), ruheB=ball.quaternion.clone();
  a.time=rollzeit(mitte); mixer.update(0);
  becken.position.setScalar(0);
  const huefte=knie.parent!;
  const anker=huefte.getWorldPosition(new T.Vector3());
  const flach=new T.Quaternion().set(0,-Math.sin(Math.PI/4-.18),Math.cos(Math.PI/4-.18),0);
  const l1=knie.position.length(), l2=fuss.position.length();
  // Die Marken beschreiben die Intervalle bei 60 Hz. Auch die
  // Zwischenlagen auswerten, weil die Berührstelle wandert.
  for(let i=0;i<=2*auslauf;i++){
    const t=i/2;
    a.time=rollzeit(t);
    mixer.update(0);
    // Die Regel bewegt die Figur. Die Bodenphase startet vor dem
    // Handaufsatz, ohne die Flugbahn über das Hindernis.
    becken.position.setScalar(0);
    if(t>w.auftritt-w.bindung && t<ende+w.loesen) {
      // Unter dem Körper auf den linken Stiefel kommen. Die BVH
      // setzt den Fuß quer auf den Spann und beugt die Zehen abwärts.
      const zeit=T.MathUtils.clamp((t-w.auftritt+w.bindung)/w.bindung,0,1);
      // Stetiges Tempo am Beginn und Ende des kurzen Bindefensters.
      const rand=.18/w.bindung;
      const anteil=zeit<rand ? zeit**2/(2*rand) : zeit>1-rand
        ? 1-rand-(1-zeit)**2/(2*rand) : zeit-rand/2;
      const u=anteil/(1-rand)*(1-T.MathUtils.smoothstep(t,ende,ende+w.loesen));
      const ziel=huefte.getWorldPosition(new T.Vector3());
      const abstand=T.MathUtils.clamp(t-w.auftritt,0,ende-w.auftritt);
      const dz=-w.vorgriff+strecke(w.auftritt+abstand)-strecke(w.auftritt);
      const ort=new T.Vector3(anker.x,-w.tiefe-w.vorlast-w.aufstieg*abstand/60,dz+anker.z).sub(ziel);
      const d=ort.length();
      const kniewinkel=Math.acos(T.MathUtils.clamp((d*d-l1*l1-l2*l2)/(2*l1*l2),-1,1));
      const neigung=Math.atan2(ort.z,-ort.y)-Math.atan2(l2*Math.sin(kniewinkel),l1+l2*Math.cos(kniewinkel));
      const oben=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,-1),Math.atan2(-ort.x,Math.hypot(ort.y,ort.z)))
        .multiply(new T.Quaternion().set(0,0,1,0)).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),neigung));
      const unten=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),kniewinkel);
      const f=oben.clone().multiply(unten).invert().multiply(flach);
      const von=fuss.getWorldPosition(new T.Vector3()).sub(ziel);
      huefte.quaternion.slerp(lage(huefte.parent!).invert().multiply(oben),u);
      // Im Umsetzen den Knöchel auf dem kurzen Weg führen.
      const bahn=von.lerp(ort,u);
      bahn.y+=4*w.bogen*u*(1-u);
      const weg=bahn.length();
      knie.quaternion.setFromAxisAngle(new T.Vector3(1,0,0),Math.acos(T.MathUtils.clamp((weg*weg-l1*l1-l2*l2)/(2*l1*l2),-1,1)));
      const ist=fuss.getWorldPosition(new T.Vector3()).sub(ziel);
      const aus=new T.Quaternion().slerp(new T.Quaternion().setFromUnitVectors(ist.normalize(),bahn.normalize()),.88);
      huefte.quaternion.copy(lage(huefte.parent!).invert().multiply(aus).multiply(lage(huefte)));
      fuss.quaternion.slerp(f,u);
      ball.quaternion.slerp(ruheB,u);
      schuh(fuss.quaternion,ball.quaternion,1,ruheF,ruheB);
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
  const auf=Math.round(w.einstieg*120);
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
  return new T.AnimationClip('Roll',auslauf/60,spuren.filter(({b})=>b).map(({s,werte})=>
    s.name.endsWith('.position')?new T.VectorKeyframeTrack(s.name,zeiten,werte):new T.QuaternionKeyframeTrack(s.name,zeiten,werte)));
}

const stiefel=new WeakMap<T.Object3D,ReturnType<typeof schuhbindung>>();
/** Von der letzten Laufpose auf kürzestem Drehbogen bis zur ersten
 * Stütze. Die Gruppe dreht dabei bereits in die Ausweichrichtung.
 * Den Beckenwinkel deshalb vor und nach der Blende umrechnen. */
export function rollwechsel(figur:T.Object3D, clip:T.AnimationClip) {
  stiefel.set(figur,schuhbindung(figur));
  const dauer=FIGUR.kimodo.rolle.einstieg, becken=figur.getObjectByName('pelvis')!;
  const spuren=clip.tracks.filter(t=>t.name.endsWith('.quaternion')).map(t=>{
    const lese=t.InterpolantFactoryMethodLinear(new Float32Array(4));
    return { knochen:figur.getObjectByName(t.name.split('.')[0])!, lese,
      anfang:new T.Quaternion(), ziel:new T.Quaternion().fromArray(lese.evaluate(dauer)).normalize() };
  });
  const lage=new T.Quaternion(), eltern=new T.Quaternion();
  let zeit=Infinity, richtung=0, gleichlauf=0;
  function gier(winkel:number) {
    becken.parent!.getWorldQuaternion(eltern);
    return lage.setFromAxisAngle(y,winkel).multiply(eltern).premultiply(eltern.invert());
  }
  function beginn(gruppe:T.Object3D, winkel:number, boden:(x:number,z:number)=>number) {
    richtung=winkel;
    // Anteil des Richtungswechsels (Differenz der Einheitsvektoren
    // zum Quadrat, normiert auf eine Kehrtwende).
    gleichlauf=(1-Math.cos(richtung-gruppe.rotation.y))/2;
    rollstart(gruppe,becken);
    const punkt=gruppe.getWorldPosition(new T.Vector3());
    // Ausgangslage des Beckens in die spätere Hangfläche umrechnen.
    const hang=new T.Quaternion().setFromUnitVectors(
      new T.Vector3(...bodenNormale(boden,punkt.x,punkt.z)).normalize(),y);
    const korrektur=becken.parent!.getWorldQuaternion(eltern).clone().invert()
      .multiply(new T.Quaternion().setFromAxisAngle(y,gruppe.rotation.y-richtung))
      .multiply(hang).multiply(eltern);
    for(const s of spuren) {
      s.anfang.copy(s.knochen.quaternion);
      if(s.knochen===becken) s.anfang.premultiply(korrektur);
    }
  }
  function ein(gruppe:T.Object3D, t:number) {
    if(t>=dauer) return;
    // Bei einer Kehrtwende addiert sich jede Beschleunigung der Blende
    // zur Schwenkbewegung des freien Fußes um das Becken.
    // Beim Einrollen geradeaus bleibt die Zeitkurve von 127_24 erhalten.
    const u=t/dauer, anteil=u-(1-gleichlauf)*.014*Math.sin(2*Math.PI*u);
    for(const s of spuren) s.knochen.quaternion.slerpQuaternions(s.anfang,s.ziel,anteil);
    becken.quaternion.premultiply(gier(richtung-gruppe.rotation.y));
  }
  // Die Kampfuhr endet in der Hocke. Die letzten zwölf Bilder der
  // Aufnahme parallel zum Gang ausspielen. Die vertikale Trägheit im
  // Becken läuft bereits seit der Stütze. Neue Aktionen haben Vorrang.
  function aus(dt:number, rolle:boolean, frei:boolean) {
    if (rolle || !frei) { zeit=rolle ? KIMODO_SPIELERIN.rolle.dauer : Infinity; return; }
    if (zeit>=clip.duration) return;
    zeit+=dt;
    const loesen=T.MathUtils.smoothstep(zeit-KIMODO_SPIELERIN.rolle.dauer,0,FIGUR.uebergang.rolle);
    const gewicht=loesen*(1-T.MathUtils.smoothstep(zeit,KIMODO_SPIELERIN.rolle.dauer,clip.duration));
    for(const s of spuren) s.knochen.quaternion.slerp(lage.fromArray(s.lese.evaluate(zeit)).normalize(),gewicht);
  }
  return {beginn,ein,aus};
}

// Die gesamte Kontaktfläche mit dem Gelände drehen. Das Lot im
// Elternraum der Ansicht ermitteln, auch bei seitlichem Ausweichen.
const lot=new T.Vector3(), ort=new T.Vector3(), q=new T.Quaternion();
const versatz=new WeakMap<T.Object3D,{rest:T.Vector3; becken:T.Object3D; aus:number; zeit:number}>();

/** Waagerechten Versatz aus dem Lauf vor dem Richtungswechsel
 * festhalten. Die Gruppe ist schon auf der neuen Wegmarke. */
function rollstart(gruppe:T.Object3D, becken:T.Object3D) {
  const punkt=becken.getWorldPosition(new T.Vector3());
  const rest=punkt.sub(gruppe.getWorldPosition(ort)).setY(0);
  versatz.set(gruppe,{rest,becken,aus:0,zeit:0});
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
    // Nur den nach dem aktuellen Rollweg verbleibenden Spielraum
    // für den Abbau des horizontalen Versatzes nutzen.
    const r=KIMODO_SPIELERIN.rolle;
    const schritt=rollenweg(r,start.zeit+dt)-rollenweg(r,start.zeit);
    start.zeit+=dt;
    rest.setLength(Math.max(0,rest.length()-Math.max(0,dt*FIGUR.kimodo.rolle.wegMax*60-schritt)));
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
    sohle:NonNullable<ReturnType<typeof baueSohlenkontakt>>, boden:(x:number,z:number)=>number, anschluss=false) {
  const gruppe=ansicht.parent!, start=versatz.get(gruppe);
  if(!start) return;
  start.aus+=dt;
  const dauer=FIGUR.uebergang.rolle;
  if(anschluss || start.aus>=2*dauer) { versatz.delete(gruppe); return; }
  let hub=-Infinity;
  for(let i=0;i<2;i++) {
    const ball=start.becken.getObjectByName(i?'ball_r':'ball_l')!, fuss=ball.parent!;
    fuss.getWorldPosition(ort);
    hub=Math.max(hub,sohle.knoechelhoehe(i,ort.x,ort.z,fuss.getWorldQuaternion(q),ball,boden)-ort.y);
  }
  ansicht.position.y+=hub*(1-T.MathUtils.smoothstep(start.aus,dauer,2*dauer));
}

const ebene=()=>0;
const vor=new T.Vector3(0,0,-1);
export function rollantritt(figur:T.Object3D, sohle:NonNullable<ReturnType<typeof baueSohlenkontakt>>, zeit:number, links:boolean) {
  if (zeit>=FIGUR.kimodo.rolle.einstieg-1e-6) return;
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
  // Trägt noch die Gegenseite, den hinteren Fuß im ersten Siebtel
  // aufsetzen. Danach kein erneuter Stützbeinwechsel bis zur Hand.
  const dauer=FIGUR.kimodo.rolle.einstieg;
  const lastwechsel=1-T.MathUtils.smoothstep(zeit,0,dauer/7);
  const gegenfuss=ziel[stand].spalt>ziel[1-stand].spalt && lastwechsel>0;
  for (const [j,{f,p,h,spalt}] of ziel.entries()) {
    let frei=0;
    if(j===stand && gegenfuss) frei=Math.max(0,spalt)*lastwechsel;
    if(j!==stand && !gegenfuss) {
      frei=.025*(1-T.MathUtils.smoothstep(zeit,0,dauer));
      if(spalt>=frei) continue;
    }
    const knie=f.parent!, ob=knie.parent!;
    const ansatz=figur.worldToLocal(ob.getWorldPosition(new T.Vector3()));
    const radius=Math.sqrt(Math.max(0,(knie.position.length()+f.position.length()-.001)**2-(ansatz.y-h-frei)**2));
    p.sub(ansatz).setY(0).clampLength(0,radius).add(ansatz).setY(h+frei);
    zweiKnochen(ob,knie,f,figur.localToWorld(p),vor);
    stiefel.get(figur)?.(j);
  }
}

/** Beim Rollen die Schäfte auf dieselbe Diagonale am Rücken legen.
 * Anker in der Ruhelage des Trageknochens. Der Gurt gibt beim
 * Übergang auf den Rücken auch quer zur Rückenebene nach. */
export function rollwaffen(ruecken:Partial<Record<'speer'|'axt',T.Object3D>>) {
  const w=FIGUR.kimodo.rolle;
  const lasten=(['speer','axt'] as const).flatMap(art=>{
    const last=ruecken[art];
    if(!last) return [];
    const richtung=art==='speer'?new T.Vector3(...SPEERTRAGE.dir):new T.Vector3(.42,.9,0).normalize();
    const ruhe=last.quaternion.clone();
    const basis=ruhe.clone().multiply(new T.Quaternion().setFromUnitVectors(y.clone().negate(),richtung).invert());
    const winkel=w.schraegGrad*GRAD;
    const achse=y.clone().applyQuaternion(basis);
    const diagonal=new T.Vector3(-Math.sin(winkel),Math.cos(winkel),0).applyQuaternion(basis);
    const kippen=new T.Vector3(Math.cos(winkel),Math.sin(winkel),0).applyQuaternion(basis);
    const eng=new T.Vector3(0,0,-1).applyQuaternion(basis);
    const stelle=ruhe.clone().premultiply(new T.Quaternion().setFromUnitVectors(richtung.applyQuaternion(basis),diagonal));
    const anker=new T.Vector3(0,art==='speer'?-SPEERTRAGE.auf:-.36,0).multiply(last.scale);
    const gurt=anker.clone().applyQuaternion(ruhe).add(last.position);
    const quer=new T.Vector3(-1,0,0).applyQuaternion(basis);
    const weg=art==='speer'?w.stange:w.hammer;
    return [{last,ruhe,stelle,anker,gurt,achse,quer,weg,eng,kippen}];
  });
  const dauer=FIGUR.kimodo.rolle.anlegen;
  let vorher=0;
  return (zeit:number)=>{
    const u=T.MathUtils.smoothstep(zeit,0,dauer)*(1-T.MathUtils.smoothstep(zeit,KIMODO_SPIELERIN.rolle.dauer-dauer,KIMODO_SPIELERIN.rolle.dauer));
    if(!u && !vorher) return;
    vorher=u;
    // Begrenztes Gleiten im Gurt. Beim Wechsel von der Schulter
    // auf den Rücken tauschen Spitze und Fuß ihre Rollen.
    const wechsel=2*T.MathUtils.smoothstep(zeit,w.schulter-dauer/2,w.schulter+dauer/2)-1;
    const druck=T.MathUtils.smoothstep(zeit,w.schulter-dauer,w.schulter)
      *(1-T.MathUtils.smoothstep(zeit,w.schulter,w.schulter+dauer*.6));
    for(const {last,ruhe,stelle,anker,gurt,achse,quer,weg,eng,kippen} of lasten){
      last.quaternion.copy(ruhe).slerp(stelle,u).premultiply(q.setFromAxisAngle(kippen,w.neigungGrad*GRAD*druck));
      last.position.copy(anker).applyQuaternion(last.quaternion).negate().add(gurt)
        .addScaledVector(achse,weg*u*wechsel).addScaledVector(quer,w.seite*u).addScaledVector(eng,w.eng*u);
    }
  };
}
