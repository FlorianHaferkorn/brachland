/** node tools/aufnahmeclips.mjs — BVH in der T-Ruhe, Y oben, linke Seite +X.
 * liste.json enthält Ziel→Quelle unter karte und nullbasierte Bereiche [von,bis).
 * 100style mit 30 Hz, CMU mit 60 Hz (143_03 nativ, sonst aus 120 Hz), Auf_Sprint mit 120 Hz.
 */
import {pathToFileURL} from 'node:url';
import {tsImport} from 'tsx/esm/api';
import {NodeIO, PropertyType} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup, meshopt, prune, resample} from '@gltf-transform/functions';
import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {Quaternion as Q,Vector3 as V,Euler} from 'three';
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const bestand='public/figuren/held/held-clips.glb', d=await io.read(bestand), wurzel=d.getRoot();
const ordner='.cache/aufnahmen/', json=p=>JSON.parse(readFileSync(p,'utf8'));
const mass=json('content/figurlaufzeit.json').gang.sohle;
const seiten=['l','r'], hoch=new V(0,1,0), grad=Math.PI/180;
const achsen={Vor:new V(0,0,-1),Rueck:new V(0,0,1),L:new V(-1,0,0),R:new V(1,0,0),Stand:new V()};
const folge=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const minus=(a,b)=>new V().subVectors(a,b), flach=v=>v.clone().setY(0);
const um=y=>new Q().setFromAxisAngle(hoch,y);
const mittel=a=>a.reduce((s,x)=>s+x,0)/a.length;
const sanft=x=>(x=Math.max(0,Math.min(1,x)),x*x*(3-2*x));
const knoten=Object.fromEntries(wurzel.listNodes().map(n=>[n.getName(),n]));
const pos=k=>new V(...knoten[k].getWorldTranslation());
const ruhe=k=>new Q(...knoten[k].getWorldRotation()).normalize();
const eltern=k=>knoten[k].getParentNode()?.getName();
const a=pos('thigh_l').distanceTo(pos('calf_l')), b=pos('calf_l').distanceTo(pos('foot_l'));
const standard={pelvis:'Hips',spine_01:'Chest',spine_02:'Chest2',spine_03:'Chest4',neck_01:'Neck',Head:'Head'};
for(const s of seiten) for(const [k,q] of Object.entries({clavicle:'Collar',upperarm:'Shoulder',lowerarm:'Elbow',hand:'Wrist',thigh:'Hip',calf:'Knee',foot:'Ankle',ball:'Toe'}))
  standard[k+'_'+s]=(s==='l'?'Left':'Right')+q;
const namen=Object.keys(standard);

// Nur Hierarchie, Kanalreihenfolge und endliche Zahlen aus BVH lesen.
function einlesen(datei,karte,aufnahmeHz,hals=false,mitOrten=false){
  const [kopf,daten]=readFileSync(datei,'utf8').split(/\bMOTION\s+/);
  const stapel=[], gelenke=new Map();
  let aktuell,anzahl=0;
  for(const zeile of kopf.split('\n')){
    const [typ,name,...rest]=zeile.trim().split(/\s+/);
    if(['ROOT','JOINT','End'].includes(typ)){
      aktuell={name,vater:stapel.at(-1),start:anzahl};
      if(typ!=='End') gelenke.set(name,aktuell);
      else if(mitOrten) aktuell.vater.ende=aktuell;
    }else if(typ==='{') stapel.push(aktuell);
    else if(typ==='}') stapel.pop();
    else if(typ==='OFFSET') aktuell.ort=new V(...[name,...rest].map(Number));
    else if(typ==='CHANNELS'){
      anzahl+=Number(name);
      aktuell.dreh=rest.filter(x=>x.endsWith('rotation')).map(x=>x[0]).join('');
      aktuell.kanal=rest;
    }
  }
  const [zahl,takt,...zeilen]=daten.trim().split('\n'), deklaration=Math.round(1/Number(takt.split(':')[1]));
  const hz=aufnahmeHz??deklaration, raster=aufnahmeHz??30;
  if(zeilen.length!==Number(zahl.split(':')[1])||hz%30) throw Error(datei+' Bildzahl oder Takt');
  const ziel=k=>gelenke.get(karte[k]);
  for(const k of namen) if(!ziel(k)) throw Error('Karte fehlt für '+k);
  const faktor=(a+b)/(ziel('calf_l').ort.length()+ziel('foot_l').ort.length());
  const bilder=folge(Math.ceil(zeilen.length/(hz/raster)),i=>{
    const werte=zeilen[i*hz/raster].trim().split(/\s+/).map(Number);
    if(werte.length!==anzahl||!werte.every(Number.isFinite)) throw Error(datei+' ungültige Zeile');
    for(const g of gelenke.values()){
      const wert=k=>werte[g.start+g.kanal.indexOf(k)];
      const lokal=new Q().setFromEuler(new Euler(...['X','Y','Z'].map(x=>wert(x+'rotation')*grad),g.dreh));
      g.q=g.vater?lokal.premultiply(g.vater.q):lokal;
      g.p=g.vater?g.ort.clone().multiplyScalar(faktor).applyQuaternion(g.vater.q).add(g.vater.p):
        new V(...['X','Y','Z'].map(x=>wert(x+'position'))).multiplyScalar(faktor);
    }
    const p=ziel('pelvis').p;
    if(hals) ziel('neck_01').p=gelenke.get('Neck').p;
    const orte=karte===cmu||mitOrten?Object.fromEntries(namen.map(k=>[k,ziel(k).p])):undefined;
    const q=Object.fromEntries(namen.map(k=>[k,ziel(k).q]));
    if(mitOrten)for(const s of seiten){
      const hand=ziel('hand_'+s);
      // CMU 40_10, Rohbild 2000 (ab 0, 120 Hz), rechts, ZYX in Grad:
      // Hand = 0/0/24,4285. Erst FingerBase am selben Ort liefert
      // −66,6983/41,1656/−56,8022 bis HandIndex1. Weltrotation
      // einschließlich beider Gelenke, vor der eigentlichen Fingerbeuge.
      if(!hand.ende){
        const basis=gelenke.get((s==='l'?'Left':'Right')+'FingerBase');
        if(basis?.vater!==hand||basis.ort.lengthSq()!==0) throw Error('CMU-Handbindung '+datei);
        q['hand_'+s]=basis.q;
      }
      orte['middle_01_'+s]=hand.ende
        ? hand.ende.ort.clone().multiplyScalar(faktor).applyQuaternion(hand.q).add(hand.p)
        : gelenke.get((s==='l'?'Left':'Right')+'HandIndex1').p;
    }
    return {p,orte,q,f:seiten.map(s=>minus(ziel('foot_'+s).p,p)),
      links:minus(ziel('upperarm_l').p,ziel('upperarm_r').p)};
  });
  return {bilder,hz,deklaration,faktor};
}

// Kurs über 1,07 bzw. 1,27 s mitteln. Blickrichtung aus der Schulterlinie prüft auch das Vorzeichen beim Seitschritt.
function vorbereiten(bilder,art){
  const weg=achsen[art], steht=art==='Stand';
  const mitte=bilder.slice(Math.floor(bilder.length*.3),Math.floor(bilder.length*.7));
  const links=mitte.reduce((v,r)=>v.add(r.links),new V());
  const standort=mitte.reduce((v,r)=>v.add(r.p),new V()).divideScalar(mitte.length);
  return bilder.map((r,i)=>{
    const radius=weg.x?19:16;
    const teil=bilder.slice(Math.max(0,i-radius),i+radius+1);
    const v=flach(minus(teil.at(-1).p,teil[0].p)).multiplyScalar(30/(teil.length-1));
    const winkel=steht?Math.PI-Math.atan2(links.x,links.z)+Math.PI/2:
      Math.atan2(weg.x,weg.z)-Math.atan2(v.x,v.z);
    const kurs=um(winkel);
    const zentrum=steht?standort:teil.reduce((u,t)=>u.add(t.p),new V()).divideScalar(teil.length);
    const p=minus(r.p,flach(zentrum)).applyQuaternion(kurs);
    const q=Object.fromEntries(namen.map(k=>[k,kurs.clone().multiply(r.q[k]).multiply(um(Math.PI))]));
    const f=r.f.map(u=>u.clone().applyQuaternion(kurs));
    return {p,q,f,v,tempo:v.length(),blick:-flach(r.links).normalize().applyQuaternion(kurs).x,
      phase:minus(...f).dot(weg)};
  });
}

function schnitt(B,auftrag){
  const stand=auftrag.art==='Stand',gang=auftrag.ziel==='Auf_Gang';
  let beste=Infinity,bereich;
  const spitzen=B.map((r,i)=>i>4&&i<B.length-5&&r.phase===Math.max(...B.slice(i-5,i+6).map(t=>t.phase)));
  for(let i=Math.floor(B.length*(stand?.27:.06));i<B.length*(stand?.76:.94);i++){
    let zyklen=0,fehler=0,minX=Infinity,maxX=-Infinity;
    for(let j=i+1;j<Math.min(B.length*(stand?.77:.95),i+(stand?361:166));j++){
      const r=B[j],t=B[i],n=j-i;
      if(j-i>14&&spitzen[j-7]) zyklen++;
      if(stand){
        fehler+=r.tempo**2*20;
        minX=Math.min(minX,r.p.x);maxX=Math.max(maxX,r.p.x);
      }
      else {
        if(r.blick<.65||r.tempo<.23) break;
        fehler+=(1-r.blick)*3+minus(r.v,t.v).lengthSq()*.35;
      }
      if(stand?n<240:n<(gang?110:52)||zyklen<(gang?3:2)||zyklen>5) continue;
      let kosten=fehler/n+5*t.p.distanceToSquared(r.p)+(stand?-.75*Math.min(.024,maxX-minX):.14/zyklen);
      for(const s of [0,1]){
        kosten+=t.f[s].distanceToSquared(r.f[s])*4;
        kosten+=minus(B[i+2].f[s],t.f[s]).distanceToSquared(minus(B[j+2].f[s],r.f[s]))*3;
      }
      for(const k of namen){
        const delta=h=>B[h].q[k].clone().invert().multiply(B[h+2].q[k]);
        kosten+=(t.q[k].angleTo(r.q[k])**2+delta(i).angleTo(delta(j))**2)*.025;
      }
      if(kosten<beste){beste=kosten;bereich=[i,j]}
    }
  }
  if(!bereich) throw Error('Kein Schnitt '+auftrag.ziel);
  return bereich;
}

const {sohlenpunkte,aufstandsTempo}=await tsImport('../src/figur/fortbewegung.ts',import.meta.url);
const sohle=(p,v,t=0)=>sohlenpunkte({...p,t},p.clone().add(v),mass);
const tiefe=u=>Math.min(u.ferse.y,u.ballen.y);
const finger=Object.keys(knoten).filter(k=>/^(index|middle|pinky|ring|thumb)_0[123]_/.test(k));
const spuren=[...namen,...finger];
const lokal=k=>new Q(...knoten[k].getRotation()).normalize();
const versatz=k=>new V(...knoten[k].getTranslation());

// Gleicher Weg für Bestand und zurückgelesene Ausgabe, einschließlich komprimierter Schlüssel.
function abtasten(quelle,name,hz=30){
  const clip=quelle.listAnimations().find(c=>c.getName()===name);
  const kanaele=clip.listChannels().map(c=>{
    const s=c.getSampler();
    return {k:c.getTargetNode().getName(),zeit:s.getInput().getArray(),werte:s.getOutput(),ort:c.getTargetPath()==='translation'};
  });
  const dauer=Math.max(...kanaele.map(c=>c.zeit.at(-1))), n=Math.round(dauer*hz);
  return folge(n+1,i=>{
    const t=i*dauer/n,q={},w={},p={};
    for(const {k,zeit,werte,ort} of kanaele){
      let j=0;
      while(j+1<zeit.length&&zeit[j+1]<=t) j++;
      const lese=h=>ort?new V(...werte.getElement(h,[])):new Q(...werte.getElement(h,[])).normalize();
      const x=lese(j);
      if(j+1<zeit.length) x[ort?'lerp':'slerp'](lese(j+1),Math.max(0,(t-zeit[j])/(zeit[j+1]-zeit[j])));
      if(ort) p[k]=x; else q[k]=x;
    }
    function setze(k){
      if(!k||w[k])return;
      const e=eltern(k); setze(e);
      q[k]??=lokal(k);
      w[k]=(w[e]?.clone()??new Q()).multiply(q[k]);
      p[k]=(p[k]??versatz(k)).applyQuaternion(w[e]??new Q()).add(p[e]??new V());
    }
    spuren.forEach(setze);
    const f=seiten.map(s=>sohle(p['foot_'+s],minus(p['ball_'+s],p['foot_'+s]),t));
    return {t,q,w,p,f};
  });
}
const idle=abtasten(wurzel,'Idle'), gang=abtasten(wurzel,'Koerper_Gang');
const boden=Math.min(...gang.flatMap(r=>r.f.map(tiefe)));
const basis=ruhe('root'), ursprung=pos('root');

// Überblendung aus acht zusätzlichen Bildern vor dem Schnitt in den Auslauf.
function schleife(B,i,j){
  return B.slice(i,j).map((r,h)=>{
    const u=B[i+h-(j-i)], gewicht=sanft((h-(j-i)+8)/8);
    if(!gewicht)return r;
    const q=Object.fromEntries(namen.map(k=>[k,r.q[k].clone().slerp(u.q[k],gewicht)]));
    return {...r,q,p:r.p.clone().lerp(u.p,gewicht),f:r.f.map((v,k)=>v.clone().lerp(u.f[k],gewicht))};
  });
}
const ring=(A,i)=>A[(i%A.length+A.length)%A.length];
const differenz=(u,v)=>new Q().setFromUnitVectors(u.clone().normalize(),v.clone().normalize());

// Ferse und Ballen rollen nacheinander ab. Der jeweils tragende Punkt wandert
// um genau einen Zeitschritt entgegen der Spielbewegung, auch über Bild 0.
function fussbahn(B,s,h,schritt,stand){
  const k='foot_'+s, zehe='ball_'+s;
  const laenge=versatz(zehe).length();
  const neigung=Math.atan2(mass.ferseHoch-mass.ballenHoch,laenge+mass.ballenVor-mass.ferseVor);
  const F=B.map(r=>{
    const v=versatz(zehe).applyQuaternion(r.w[k]);
    const pitch=Math.asin(v.y/laenge);
    const ziel=neigung+(pitch-neigung)*sanft(Math.abs(pitch-neigung)/.12);
    const neu=flach(v).setLength(Math.cos(ziel)*laenge).setY(Math.sin(ziel)*laenge);
    r.w[k].premultiply(differenz(v,neu));
    const u=sohle(new V(),neu), p=r.p.clone().add(r.f[h]);
    const y=p.y+tiefe(u);
    return {p,u,y};
  });
  const grund=Math.min(...F.map(f=>f.y));
  for(const [i,f] of F.entries()){
    const vorher=ring(F,i-1),nachher=ring(F,i+1);
    const punkt=f.u.ballen.y<=f.u.ferse.y?'ballen':'ferse';
    const drift=minus(nachher.p,vorher.p).add(minus(nachher.u[punkt],vorher.u[punkt])).multiplyScalar(.5).add(schritt);
    f.kontakt=stand||(f.y-grund<.031&&flach(drift).length()<.017);
  }
  const mehrheit=F.map((_,i)=>folge(5,j=>ring(F,i+j-2).kontakt).filter(Boolean).length>=3);
  for(const [i,f] of F.entries())f.kontakt=mehrheit[i];
  const start=stand?0:F.findIndex(f=>!f.kontakt);
  if(start<0||!F.some(f=>f.kontakt))throw Error('Keine Schrittfolge');
  for(let i=start;i<start+F.length;){
    if(!ring(F,i).kontakt){i++;continue}
    const gruppe=[], weg=new V();
    while(gruppe.length<F.length&&ring(F,i).kontakt){
      const f=ring(F,i++),alt=gruppe.at(-1);
      if(alt){
        const punkt=Math.max(f.u.ballen.y-tiefe(f.u),alt.u.ballen.y-tiefe(alt.u))<=mass.toleranz?'ballen':'ferse';
        weg.add(minus(alt.u[punkt],f.u[punkt])).sub(schritt);
      }
      f.ziel=flach(weg);
      gruppe.push(f);
    }
    const anker=gruppe.reduce((v,f)=>v.add(minus(f.p,f.ziel)),new V()).divideScalar(gruppe.length);
    for(const f of gruppe)f.ziel.add(anker);
  }
  const ziele=F.map((f,i)=>{
    const p=f.p.clone();
    let hub=0;
    if(f.kontakt)p.copy(f.ziel);
    else{
      let l=1,r=1;
      while(!ring(F,i-l).kontakt)l++;
      while(!ring(F,i+r).kontakt)r++;
      const rand=Math.min(l,r);
      const alt=ring(F,i-l),neu=ring(F,i+r);
      const von=alt.ziel.clone().addScaledVector(schritt,-l),bis=neu.ziel.clone().addScaledVector(schritt,r);
      const kurve=von.lerp(bis,sanft(l/(l+r)));
      p.lerp(kurve,1-.75*sanft((rand-1)/5));
      hub=Math.max(.009*sanft(rand/1.3),(f.y-grund)*sanft(rand/3));
    }
    return p.setY(boden-tiefe(f.u)+hub);
  });
  // Höhenbezug der Aufnahme am flachen Auftritt auf das Ziel verschieben.
  const kontakte=F.filter(f=>f.kontakt&&Math.abs(f.u.ballen.y-f.u.ferse.y)<.01);
  const hoehe=mittel((kontakte.length?kontakte:F.filter(f=>f.kontakt)).map(f=>f.p.y-boden+tiefe(f.u)));
  return {hoehe,ziele:ziele.map((v,i)=>{
    if(F[i].kontakt)return v;
    const geglaettet=ring(ziele,i-1).clone().lerp(ring(ziele,i+1),.5).lerp(v,.5);
    geglaettet.y=Math.max(geglaettet.y,boden-tiefe(F[i].u)+.0065);
    return geglaettet;
  })};
}

function uebertragen(B,auftrag){
  const stand=auftrag.art==='Stand';
  const tempo=stand?0:auftrag.solltempo==='auto'?mittel(B.map(r=>r.tempo)):auftrag.solltempo;
  if(!Number.isFinite(tempo)||(!stand&&tempo<=0))throw Error('Solltempo '+auftrag.ziel);
  const mitte=flach(B.reduce((v,r)=>v.add(r.p),new V()).divideScalar(B.length));
  const schritt=achsen[auftrag.art].clone().multiplyScalar(tempo/30);
  // T-Ruhe durch tatsächliche Segmentrichtungen herstellen, Hand folgt dem Unterarm.
  const ausrichtung={};
  for(const s of seiten){
    const seit=new V(s==='l'?-1:1,0,0);
    for(const [k,e] of [['upperarm','lowerarm'],['lowerarm','hand']])
      ausrichtung[k+'_'+s]=differenz(minus(pos(e+'_'+s),pos(k+'_'+s)),seit);
    ausrichtung['hand_'+s]=ausrichtung['lowerarm_'+s];
  }
  for(const r of B){
    r.p.sub(mitte);
    r.p.z+=pos('pelvis').z;
    r.w={root:basis};
    for(const k of namen)r.w[k]=r.q[k].clone().multiply(ausrichtung[k]??new Q()).multiply(ruhe(k));
  }
  // Kurze Spitzen an den Zehen und Knöcheln vor dem Festsetzen dämpfen.
  for(const s of seiten)for(const k of ['ball_'+s,'foot_'+s]){
    const alt=B.map(r=>r.w[k]);
    B.forEach((r,i)=>{
      const nachbarn=ring(alt,i-1).clone().slerp(ring(alt,i+1),.5);
      r.w[k]=alt[i].clone().slerp(nachbarn,.5);
    });
  }
  const fuesse=seiten.map((s,h)=>fussbahn(B,s,h,schritt,stand));
  const bahnen=fuesse.map(f=>f.ziele);
  const korrektur=mittel(fuesse.map(f=>f.hoehe))+versatz('thigh_l').applyQuaternion(ruhe('pelvis')).y;
  for(const r of B)r.p.y-=korrektur;
  const huefte=(r,s)=>versatz('thigh_'+s).applyQuaternion(r.w.pelvis).add(r.p);
  // Der tiefere der beiden Reichweiten-Deckel bestimmt die Beckenhöhe.
  // Eine weiche Hüllkurve nimmt das Absenken vorweg, 1,2 mm Reserve (rund 6° Beugung) gegen Durchstrecken.
  const senkung=B.map((r,i)=>Math.max(0,...seiten.map((s,h)=>{
    const v=minus(huefte(r,s),bahnen[h][i]);
    return v.y-Math.sqrt(Math.max(0,(a+b-.0012)**2-v.x*v.x-v.z*v.z));
  })));
  const grund=mittel(senkung);
  const huelle=senkung.map((_,i)=>Math.max(grund,...folge(15,j=>ring(senkung,i+j-7)-.00065*(j-7)**2)));
  for(const [i,r] of B.entries()){
    r.p.y-=Math.max(senkung[i],mittel(folge(5,j=>ring(huelle,i+j-2)))+.0004);
    for(const [h,s] of seiten.entries()){
      const ob='thigh_'+s,un='calf_'+s,fu='foot_'+s;
      const v=minus(bahnen[h][i],huefte(r,s)), dist=v.length(),achse=v.clone().normalize();
      if(dist>=a+b||dist<=Math.abs(a-b))throw Error('Bein ausser Reichweite');
      const pol=new V(0,0,-1).applyQuaternion(r.q[ob]).projectOnPlane(achse).normalize();
      const x=(a*a-b*b+dist*dist)/(2*dist);
      const knie=achse.multiplyScalar(x).addScaledVector(pol,Math.sqrt(a*a-x*x));
      r.w[ob].premultiply(differenz(versatz(un).applyQuaternion(r.w[ob]),knie));
      r.w[un].premultiply(differenz(versatz(fu).applyQuaternion(r.w[un]),v.sub(knie)));
    }
    for(const k of namen)r.q[k]=r.w[eltern(k)].clone().invert().multiply(r.w[k]).normalize();
    for(const k of finger)r.q[k]=idle[0].q[k].clone();
    r.p.sub(ursprung).applyQuaternion(basis.clone().invert());
  }
  return tempo;
}

const cmu={pelvis:'Hips',spine_01:'LowerBack',spine_02:'Spine',spine_03:'Spine1',neck_01:'Neck1',Head:'Head'};
for(const s of seiten)for(const [k,q] of Object.entries({clavicle:'Shoulder',upperarm:'Arm',lowerarm:'ForeArm',hand:'Hand',thigh:'UpLeg',calf:'Leg',foot:'Foot',ball:'ToeBase'}))
  cmu[k+'_'+s]=(s==='l'?'Left':'Right')+q;
const pfad=id=>'.cache/referenz/cmu-lauf/'+id+'.bvh';
const segmente={upperarm:'lowerarm',lowerarm:'hand',thigh:'calf',calf:'foot',foot:'ball'};
const richtung=(p,k,s)=>minus(p[segmente[k]+'_'+s],p[k+'_'+s]);
const summiere=A=>A.reduce((v,u)=>v.add(u),new V());
const laeufe=[
  ['Auf_Lauf',[['16_45',38,120],['16_46',42,128]]],
  ['Auf_Anlauf',[['127_03',81,293]],true],
  ['Auf_Abstoppen',[['127_05',1,387]],true]
];
const referenzen=new Map();
// Ganze Aufnahme an der Mittelebene, links und rechts vertauscht.
function spiegle(bilder){
  const um=v=>new V(-v.x,v.y,v.z),quat=q=>new Q(q.x,-q.y,-q.z,q.w);
  const gegen=k=>k.replace(/_([lr])$/,(_,s)=>s==='l'?'_r':'_l');
  for(const b of bilder){
    b.p=um(b.p);b.links=um(b.links).negate();b.f=b.f.map(um).reverse();
    b.orte=Object.fromEntries(namen.map(k=>[k,um(b.orte[gegen(k)])]));
    b.q=Object.fromEntries(namen.map(k=>[k,quat(b.q[gegen(k)])]));
  }
}
function abschnitt([id,von,bis],offen,datei=pfad(id),stand=false,raster=60,blick=[von,bis],gespiegelt=false){
  // Falsche Taktangabe. Fallprobe in .cache/referenz/cmu-lauf/QUELLEN.md.
  const hz=['143_01','143_02','143_03','141_01','141_02'].includes(id)?60:120, schritt=hz/raster;
  const {bilder:B,faktor,deklaration}=einlesen(datei,cmu,hz);
  if(gespiegelt)spiegle(B);
  const t=B[0], ende=B[Math.min(bis,B.length-1)];
  const delta=flach(minus(ende.p,B[von].p));
  // Bei einem Sprung auf der Stelle liefert die mittlere Schulterachse den Kurs.
  const linke=stand&&summiere(B.slice(...blick).map(r=>r.links));
  const kurs=um(stand?Math.PI+Math.atan2(linke.z,linke.x):Math.PI-Math.atan2(delta.x,delta.z));
  const links=flach(t.links).normalize();
  if(deklaration!==120||links.x<.95||seiten.some(s=>Math.abs(richtung(t.orte,'upperarm',s).normalize().x)<.85||
    richtung(t.orte,'thigh',s).normalize().y>-.95)||t.p.distanceTo(B[1].p)>.01)
    throw Error('T-Haltung prüfen '+id);
  const korrektur={};
  for(const s of seiten)for(const [k,e] of Object.entries(segmente)){
    const name=k+'_'+s;
    korrektur[name]=differenz(minus(pos(e+'_'+s),pos(name)),richtung(t.orte,k,s).applyQuaternion(um(Math.PI)));
    if(k==='lowerarm')korrektur['hand_'+s]=korrektur[name];
    if(k==='foot')korrektur['ball_'+s]=korrektur[name];
  }
  const kalibrierung=Object.fromEntries(namen.map(k=>[k,t.q[k].clone().invert().multiply(um(Math.PI))
    .multiply(korrektur[k]??new Q()).multiply(ruhe(k))]));
  const ort=i=>{
    const j=Math.max(1,Math.min(B.length-1,i));
    const u=minus(B[j].p,B[von].p).applyQuaternion(kurs);
    if(i!==j){
      const k=j===1?j+10:j-10;
      u.addScaledVector(minus(B[k].p,B[j].p).applyQuaternion(kurs),(i-j)/(k-j));
    }
    return u;
  };
  // Bei Übergängen nur die Bahn mitteln, den Rest der Beckenbewegung erhalten.
  const bahn=i=>-mittel(folge(25,j=>ort(i+j-12).z));
  const start=bahn(von),n=(bis-von)/schritt;
  const x=mittel(folge(n,i=>ort(von+schritt*i).x));
  const bild=i=>{
    const j=von+schritt*i,r=B[j],p=ort(j);
    const weg=offen?bahn(j)-start:delta.length()*i/n;
    p.x-=x;p.y=r.p.y;p.z+=weg+pos('pelvis').z;
    const w=Object.fromEntries(namen.map(k=>[k,kurs.clone().multiply(r.q[k]).multiply(kalibrierung[k])]));
    const quelle=Object.fromEntries(namen.map(k=>[k,minus(r.orte[k],r.p).applyQuaternion(kurs)]));
    return {p,w,quelle,rumpf:quelle.neck_01.clone(),weg,kontakt:seiten.map(s=>kontakt(j,s))};
  };
  // Das tiefere Ende der Stützfläche zählt. Die Geschwindigkeiten
  // stammen direkt aus der Weltbahn der BVH, vor der Wegentnahme.
  function kontakt(i,s){
    const l=Math.max(1,i-2),r=Math.min(B.length-1,i+2);
    const f='foot_'+s,z='ball_'+s;
    const tief=k=>B[i].orte[k].y-(k===f?.06:0);
    const v=k=>B[r].orte[k].distanceTo(B[l].orte[k])*hz/(r-l);
    const h=Math.min(tief(f),tief(z));
    return h<.068&&[f,z].some(k=>tief(k)<h+.025&&v(k)<.78);
  }
  return {bild,n,weg:delta.length(),info:{datei,bereich:[von,bis],skalierung:faktor/.0564444,
    [hz===120?'kontakt120':'kontakt60']:folge(schritt*n,i=>seiten.map(s=>kontakt(von+i,s)))}};
}

function laufbilder(job,teile,hz=60){
  const B=teile.flatMap(t=>folge(t.n,t.bild));
  const n=B.length;
  if(!job.offen){
    job.solltempo=teile.reduce((v,t)=>v+t.weg,0)*hz/n;
    let anfang=0;
    for(const [j,t] of teile.entries()){
      const vor=ring(teile,j-1);
      for(let h=-7;h<5;h++){
        const r=ring(B,anfang+h),u=vor.bild(vor.n+h),v=t.bild(h),g=sanft((h+7)/12);
        r.p=u.p.lerp(v.p,g);
        r.rumpf=u.rumpf.lerp(v.rumpf,g);
        if(job.ziel==='Auf_Sprint') r.armquelle=Object.fromEntries(namen.map(k=>[k,u.quelle[k].lerp(v.quelle[k],g)]));
        for(const k of namen)r.w[k]=u.w[k].slerp(v.w[k],g);
      }
      anfang+=t.n;
    }
  }else{
    job.weg=B.map((r,i)=>i?r.weg-B[i-1].weg:0);
    job.solltempo=B.at(-1).weg*60/(n-1);
  }
  referenzen.set(job.ziel,B);
  return B;
}

function richteRumpf(B){
  // Gleiche Rumpfachse trotz unterschiedlicher Wirbellängen. Die
  // Halsposition liegt auf dem Strahl vom Becken durch Neck1 und
  // zugleich auf der Kugel um den ersten Wirbel. Kopf bleibt in Weltrotation.
  for(const r of B){
    const achse=versatz('neck_01').applyQuaternion(r.w.spine_03)
      .add(versatz('spine_03').applyQuaternion(r.w.spine_02))
      .add(versatz('spine_02').applyQuaternion(r.w.spine_01));
    const unten=versatz('spine_01').applyQuaternion(r.w.pelvis);
    const ziel=r.rumpf.clone().normalize(),lot=unten.dot(ziel);
    ziel.multiplyScalar(lot+Math.sqrt(achse.lengthSq()-unten.lengthSq()+lot*lot)).sub(unten);
    const korrektur=differenz(achse,ziel);
    for(const k of ['spine_01','spine_02','spine_03'])r.w[k].premultiply(korrektur);
  }
}

function lokalisiere(B){
  for(const r of B){
    r.w.root=basis;r.q={};
    for(const k of namen)r.q[k]=r.w[eltern(k)].clone().invert().multiply(r.w[k]).normalize();
    for(const k of finger)r.q[k]=idle[0].q[k].clone();
    r.p.sub(ursprung).applyQuaternion(basis.clone().invert());
  }
}

// Kontaktanker in Weltkoordinaten, bei einem Wechsel der tragenden
// Sohlenkante den gemeinsamen Punkt des Bildpaares beibehalten.
function laufBeine(B,job){
  const n=B.length,offen=job.offen;
  const index=i=>offen?Math.max(0,Math.min(n-1,i)):(i+n)%n;
  richteRumpf(B);
  // Nur im freien Schwung die sehr schnelle Richtungsumkehr dämpfen.
  for(const [h,s] of seiten.entries())for(const k of ['thigh_'+s,'calf_'+s]){
    const q=B.map(r=>r.w[k]);
    B.forEach((r,i)=>{
      if(!r.kontakt[h]&&!B[index(i-1)].kontakt[h]&&!B[index(i+1)].kontakt[h])
        r.w[k]=q[i].clone().slerp(q[index(i-1)].clone().slerp(q[index(i+1)],.5),.5);
    });
  }
  const gruppen=[];
  const beine=seiten.map((s,h)=>{
    const ob='thigh_'+s,un='calf_'+s,fu='foot_'+s;
    const huefte=versatz(ob);
    if(job.hueften)huefte.x=Math.sign(huefte.x)*job.hueften/2;
    const F=B.map((r,i)=>{
      const hip=huefte.clone().applyQuaternion(r.w.pelvis).add(r.p);
      const oben=versatz(un).applyQuaternion(r.w[ob]),unten=versatz(fu).applyQuaternion(r.w[un]);
      const p=hip.clone().add(oben).add(unten);
      const u=sohle(new V(),versatz('ball_'+s).applyQuaternion(r.w[fu]));
      return {p,hip,oben,unten,u,i,steht:r.kontakt[h]};
    });
    for(const f of F)if(!F[index(f.i-1)].steht&&!F[index(f.i+1)].steht)f.steht=false;
    const start=offen?0:F.findIndex(f=>!f.steht);
    for(let i=start;i<start+n;){
      if(!F[index(i)].steht){i++;continue}
      const gruppe=[],weg=new V();
      while(i<start+n&&F[index(i)].steht){
        const f=F[index(i++)],alt=gruppe.at(-1);
        if(alt){
          // Im Axthieb trägt der Ballen, die Ferse darf sich darum drehen.
          const k=job.ballen||[alt,f].every(x=>x.u.ballen.y-tiefe(x.u)<=mass.toleranz)?'ballen':'ferse';
          weg.add(minus(alt.u[k],f.u[k]));
          weg.z+=offen?job.weg[f.i]:job.solltempo/60;
        }
        f.ziel=flach(weg);
        gruppe.push(f);
      }
      gruppen.push(gruppe);
      const anker=flach(summiere(gruppe.map(f=>minus(f.p,f.ziel))).divideScalar(gruppe.length));
      // Der Fuß steht beim Beginn schon in der Welt, den Ballen genau dorthin.
      if(job.fest?.[h]){
        const [x,z]=job.fest[h],f=gruppe[0],vor=job.weg.slice(0,f.i+1).reduce((s,w)=>s+w,0);
        anker.set(x,0,z+vor).sub(flach(versatz('ball_'+s).applyQuaternion(B[f.i].w[fu])));
        gruppe.fest=true;
      }
      for(const f of gruppe)f.ziel.add(anker).setY(boden-tiefe(f.u));
    }
    return F;
  });
  // Gleicher Höhenbezug über den ganzen Clip. Den Anker je Standphase
  // so verschieben, dass die gemessene Kniebeugung möglichst erhalten bleibt.
  const kontakte=beine.flat().filter(f=>f.steht);
  let hoehe=mittel(kontakte.map(f=>f.p.y-f.ziel.y));
  const laenge=f=>f.hip.distanceTo(f.p);
  const rest=f=>minus(f.ziel,f.hip).addScaledVector(hoch,hoehe);
  for(let j=0;j<90;j++){
    let dy=0,gewicht=0;
    for(const gruppe of gruppen){
      const schub=new V();
      let summe=0;
      for(const f of gruppe){
        const v=rest(f),l=v.length(),g=l>a+b-.009?12:1;
        const fehler=(l-Math.min(laenge(f),a+b-.009))*g;
        schub.addScaledVector(v,fehler/l).addScaledVector(minus(f.ziel,f.p),.055);
        summe+=g;
        dy+=fehler*v.y/l;gewicht+=g;
      }
      if(!gruppe.fest)for(const f of gruppe)f.ziel.addScaledVector(flach(schub),-.9/summe);
    }
    hoehe-=.45*dy/gewicht;
  }
  hoehe=Math.max(hoehe,...kontakte.map(f=>{
    const v=minus(f.hip,f.ziel);
    return v.y-Math.sqrt(Math.max(0,(a+b-.002)**2-v.x*v.x-v.z*v.z));
  }));
  job.hoehenversatz=hoehe;
  for(const r of B)r.p.y-=hoehe;
  for(const F of beine)for(const f of F){
    f.hip.y-=hoehe;f.p.y-=hoehe;
    if(f.steht){
      f.korrektur=minus(f.ziel,f.p);
      f.beugung=Math.acos(Math.max(-1,Math.min(1,(f.hip.distanceToSquared(f.ziel)-a*a-b*b)/(2*a*b))))-f.oben.angleTo(f.unten);
    }
  }
  for(const [h,F] of beine.entries())for(const f of F){
    const s=seiten[h],r=B[f.i],ziel=f.p.clone();
    if(f.steht){ziel.copy(f.ziel);if(job.nach)ziel.add(job.nach[h][f.i]);}
    else{
      // Ausschließlich die IK-Differenz auslaufen lassen, kein Anker im Flug.
      for(let j=1;j<=6;j++){
        const rand=[F[index(f.i-j)],F[index(f.i+j)]].find(x=>x.steht);
        if(rand){
          const g=1-sanft(j/7),winkel=Math.max(6*grad,f.oben.angleTo(f.unten)+g*rand.beugung);
          ziel.addScaledVector(rand.korrektur,g).sub(f.hip).setLength(Math.sqrt(a*a+b*b+2*a*b*Math.cos(winkel))).add(f.hip);
          break;
        }
      }
      ziel.y=Math.max(ziel.y,boden+.007-tiefe(f.u));
    }
    const v=minus(ziel,f.hip).clampLength(Math.abs(a-b)+.001,a+b-.0012);
    const dist=v.length(),achse=v.clone().normalize();
    const pol=f.oben.clone().projectOnPlane(f.oben.clone().add(f.unten).normalize()).normalize();
    pol.applyQuaternion(differenz(f.oben.clone().add(f.unten),v));
    const x=(a*a-b*b+dist*dist)/(2*dist);
    const knie=achse.multiplyScalar(x).addScaledVector(pol,Math.sqrt(a*a-x*x));
    r.w['thigh_'+s].premultiply(differenz(f.oben,knie));
    r.w['calf_'+s].premultiply(differenz(f.unten,v.sub(knie)));
  }
  // Zehen lokal leicht dämpfen, damit die BVH-Spitzen nicht den Schuh knicken.
  for(const s of seiten){
    const k='ball_'+s,fu='foot_'+s;
    const q=B.map(r=>r.w[fu].clone().invert().multiply(r.w[k]));
    B.forEach((r,i)=>{
      const nachbarn=q[index(i-1)].clone().slerp(q[index(i+1)],.5);
      r.w[k]=r.w[fu].clone().multiply(q[i].clone().slerp(nachbarn,.5));
    });
  }
  lokalisiere(B);
}

const {gelenkfolge}=await tsImport('../src/spieler/kimodogelenke.ts',import.meta.url);
const gelenkeKim=(B,name)=>gelenkfolge(B.map(r=>r.q),lokal,k=>versatz(k).length(),name);
function schreibe(name,B,hz=30,offen=false,auswahl=spuren,bank=d){
  const ziel=bank.getRoot(),puffer=ziel.listBuffers()[0];
  const karten=Object.fromEntries(ziel.listNodes().map(n=>[n.getName(),n]));
  const clip=bank.createAnimation(name);
  // Die Sprungbank bleibt im Meshopt-Modus QUANTIZE. Die neuen
  // Rotationen explizit als normierte vorzeichenbehaftete 16 Bit packen.
  const daten=(typ,x)=>{
    const a=bank.createAccessor().setType(typ).setBuffer(puffer);
    if((name==='Auf_Sprint'||name==='Auf_Lauf09'||name.startsWith('Auf_Axt_')) && typ==='VEC4')return a.setArray(Int16Array.from(x,v=>Math.round(32767*v))).setNormalized(true);
    return a.setArray(Float32Array.from(x));
  };
  const zeit=daten('SCALAR',folge(B.length+Number(!offen),i=>i/hz));
  function spur(k,pfad,werte){
    const sampler=bank.createAnimationSampler().setInput(zeit).setOutput(daten(pfad==='rotation'?'VEC4':'VEC3',werte));
    clip.addSampler(sampler).addChannel(bank.createAnimationChannel().setSampler(sampler).setTargetNode(karten[k]).setTargetPath(pfad));
  }
  const reihe=offen?B:[...B,B[0]];
  spur('pelvis','translation',reihe.flatMap(r=>r.p.toArray()));
  for(const k of auswahl){
    let zuletzt;
    spur(k,'rotation',reihe.flatMap(r=>{
      const q=r.q[k].clone();
      if(zuletzt&&zuletzt.dot(q)<0)q.fromArray(q.toArray().map(x=>-x));
      zuletzt=q;
      return q.toArray();
    }));
  }
  return clip;
}

function entferneBestandsclips(){
  for(const c of wurzel.listAnimations()){
    for(const s of [...c.listSamplers(),...c.listChannels()])s.dispose();
    c.dispose();
  }
}

// D1462. Alle Bildnummern ab null. Bild 0 dient ausschließlich zur
// Kalibrierung in abschnitt. Die Differenz zur BVH vor jeder IK bleibt
// als Vergleich in Modellmetern im Clip, unabhängig von den Gelenkspuren.
if(process.argv.includes('--ausweichen')){
  entferneBestandsclips();
  const {binde}=await import('./ausweichbindung.mjs');
  const {MASSE}=await tsImport('../src/spieler/koerpermass.ts',import.meta.url);
  const {schrittwinkel,schrittbereiche}=await tsImport('../tools/kimodowinkel.ts',import.meta.url);
  const punkte=['calf_l','calf_r','foot_l','foot_r','lowerarm_l','lowerarm_r','Head'];
  function teil(id,von,bis,richtung){
    const t=abschnitt([id,von,bis],true,'.cache/referenz/cmu-ausweichen/'+id+'.bvh');
    // abschnitt richtet den Weg auf -Z aus. Zurück in die gewählte
    // Richtung drehen, dabei das Becken nur vertikal im Clip bewegen.
    const dreh=um(richtung*grad);
    const B=folge(t.n+1,i=>{
      const r=t.bild(i);
      for(const k of namen){
        r.w[k].premultiply(dreh);
        r.quelle[k].applyQuaternion(dreh);
      }

      // Hips und pelvis haben verschiedene Ursprünge. Vergleich am
      // anatomischen Beckenmittelpunkt zwischen den Hüftgelenken.
      const mitte=r.quelle.thigh_l.clone().lerp(r.quelle.thigh_r,.5);
      for(const k of namen) r.quelle[k].sub(mitte);
      // CMU Hips liegt oberhalb der Hüftgelenke. Vom Mittelpunkt
      // aus den ersten Wirbel dorthin richten, ohne die Querachse
      // oder die Weltrotationen der Oberschenkel mitzudrehen.
      const quer=minus(r.quelle.thigh_r,r.quelle.thigh_l).normalize();
      const huefte=versatz('thigh_l').lerp(versatz('thigh_r'),.5);
      const unten=versatz('spine_01').sub(huefte).applyQuaternion(r.w.pelvis);
      r.w.pelvis.premultiply(differenz(unten.projectOnPlane(quer),r.quelle.pelvis.clone().projectOnPlane(quer)));
      r.rumpf.copy(r.quelle.neck_01).add(huefte.applyQuaternion(r.w.pelvis));
      r.p.set(0,r.p.y,0);
      return r;
    });
    richteRumpf(B);
    for(const [nr,r] of B.entries()){
      // Die fertige Figur hat die Maße der Waldläuferin, insbesondere
      // kürzere Schlüsselbeine und Oberarme als die Clipbank.
      const ort=k=>{
        if(k==='pelvis')return new V();
        const d=versatz(k);
        if(k.startsWith('upperarm')) d.multiplyScalar((MASSE.w.schultern/2-Math.abs(pos(eltern(k)).x))/(Math.abs(pos(k).x)-Math.abs(pos(eltern(k)).x)));
        if(k.startsWith('lowerarm')) d.setLength(MASSE.w.oberarm);
        return ort(eltern(k)).add(d.applyQuaternion(r.w[eltern(k)]));
      };
      let mitte=ort('thigh_l').lerp(ort('thigh_r'),.5);
      const blick=differenz(minus(ort('Head'),ort('neck_01')),minus(r.quelle.Head,r.quelle.neck_01));
      r.w.neck_01.premultiply(blick);
      // Kopf und Hüftmitte bleiben Messpunkte. Die Länge der Kette
      // durch den Bogen anpassen, nie durch Skalieren der Wirbel.
      const ziel=r.quelle.Head.clone().sub(minus(ort('Head'),ort('neck_01')));
      const unten=ort('spine_02').sub(mitte),oben=minus(ort('neck_01'),ort('spine_02'));
      const d=ziel.length(), l=unten.length(), h=(l*l+d*d-oben.lengthSq())/(2*d);
      const pol=unten.clone().projectOnPlane(ziel);
      const soll=pol.setLength(Math.sqrt(Math.max(0,l*l-h*h))).add(ziel.clone().setLength(h));
      const bogen=differenz(unten,soll);
      const kipp=new Q().rotateTowards(bogen,id==='76_11'?20*grad:22*grad);
      for(const k of ['pelvis','spine_01'])r.w[k].premultiply(kipp);
      mitte=ort('thigh_l').lerp(ort('thigh_r'),.5);
      const richtung=differenz(oben,ziel.sub(ort('spine_02')).add(mitte));
      for(const k of ['spine_02','spine_03'])r.w[k].premultiply(richtung);
      for(const s of seiten){
        const o='upperarm_'+s, u='lowerarm_'+s;
        const c='clavicle_'+s;
        const ziel=r.quelle[u].clone().add(mitte);
        const hebel=ort(o).sub(ort(c)), achse=ziel.clone().sub(ort(c));
        const l=hebel.length(), d=achse.length();
        // Schnitt der Kugeln um Brust und Ellbogen. Die aufgenommene
        // Schulter wählt die nähere Seite des Schnittkreises.
        const h=Math.min(l,(l*l+d*d-MASSE.w.oberarm**2)/(2*d));
        const quer=r.quelle[o].clone().add(mitte).sub(ort(c)).projectOnPlane(achse);
        quer.setLength(Math.sqrt(Math.max(0,l*l-h*h))).add(achse.setLength(h));
        const quelle=minus(r.quelle[o].clone().add(mitte),ort(c)).setLength(l);
        // Beim schrägen Abdruck den Schulterort stärker gewichten.
        // Zum Abfangen wieder das Ellbogenziel am kürzeren Arm führen.
        const haltung=id==='102_25'?1-sanft((nr-20)/20):0;
        r.w[c].premultiply(differenz(hebel,quelle.lerp(quer,.84-.54*haltung)));
        const arm=minus(r.quelle[u],r.quelle[o]);
        const korrektur=differenz(minus(ort(u),ort(o)),minus(ziel,ort(o)).setLength(arm.length()).lerp(arm,.08+.16*haltung));
        for(const k of [o,u,'hand_'+s]) r.w[k].premultiply(korrektur);
      }
    }
    lokalisiere(B);
    return bild=>{
      const i=Math.max(0,Math.min(t.n,(bild-von)/2)),j=Math.floor(i);
      return mische(B[j],B[Math.ceil(i)],i-j);
    };
  }
  function mische(u,v,f){
    return {p:u.p.clone().lerp(v.p,f),
      q:Object.fromEntries(spuren.map(k=>[k,u.q[k].clone().slerp(v.q[k],f)])),
      quelle:Object.fromEntries(punkte.map(k=>[k,u.quelle[k].clone().lerp(v.quelle[k],f)]))};
  }
  // CMU, 120 Hz, nullbasiert. Die letzte und erste Flugprobe der
  // Teilstücke überlappen sich um zehn Spielbilder (1/6 s).
  const schritt=json('content/figurlaufzeit.json').kimodo.ausweichschritt;
  const schnitte=[
    ['Seite','102_24',24,96,168,300,90-schritt.seitGrad],
    ['Schraeg','102_25',54,120,190,292,-45],
    ['Zurueck','76_11',42,198,198,198,180],
  ];
  for(const [name,id,von,ab,an,bis,richtung] of schnitte){
    const roh=einlesen('.cache/referenz/cmu-ausweichen/'+id+'.bvh',cmu,120,true).bilder;
    const sprung=ab!==an, luecke=sprung?an-ab+20:0;
    if(sprung) {
      // RMS von sechs Orten relativ zu Hips und dem Weg aus der
      // Tempodifferenz über 80 ms (rund die halbe Blende). Geschwindigkeit in m/s.
      const beine=seiten.flatMap(s=>['calf_','foot_','ball_'].map(k=>k+s));
      const ort=(j,k)=>minus(roh[j].orte[k],roh[j].p);
      const tempo=(j,k)=>minus(ort(j+2,k),ort(j-2,k)).multiplyScalar(30);
      const fehler=(i,j)=>Math.sqrt(mittel(beine.map(k=>
        ort(i,k).distanceToSquared(ort(j,k))+.08**2*tempo(i,k).distanceToSquared(tempo(j,k)))));
      // Flugfenster an beiden Ballen, auf 60 Hz. Die Mitte der Blende
      // liegt zehn BVH-Bilder vor bzw. nach den beiden Randbildern.
      const seit=name==='Seite', versatz=seit?0:24;
      const paare=[];
      for(let i=96+versatz;i<=110+versatz;i+=2)for(let j=152+versatz;j<=(seit?170:190);j+=2){
        const d=minus(roh[i-10].p,roh[von].p).add(minus(roh[bis].p,roh[j+10].p)).setY(0);
        // 1 cm Rundung beim seitlichen Richtwert, diagonal der Weg
        // des vorgeschlagenen Schnitts 108/198 einschließlich Rundung.
        if(seit?-d.x<=1.41:d.length()<=1.65) paare.push({i,j,fehler:fehler(i,j)});
      }
      paare.sort((a,b)=>a.fehler-b.fehler);
      console.log(id,paare,'Vorschlag',fehler(84+versatz,174+versatz));
      if(paare[0]?.i!==ab || paare[0]?.j!==an)throw Error('Fluganschluss prüfen '+id);
    }
    const n=(bis-von-luecke)/2;
    const gewicht=i=>sprung?sanft((i-ab+20)/20):0;
    if(sprung){
      // Abstand je Messpunkt zum eigenen Boden des Teilstücks. Erst
      // überblenden, dann den tiefsten Punkt beider Schuhe bestimmen.
      const art=name.toLowerCase(), [,abheben,landen]=schritt[art];
      const sohle=i=>seiten.flatMap(s=>[roh[i].orte['ball_'+s].y,roh[i].orte['foot_'+s].y-.06]);
      const start=von+2*abheben,ende=von+2*landen+luecke;
      const unten=Math.min(...sohle(start)),oben=Math.min(...sohle(ende));
      const flug=folge(landen-abheben+1,j=>{
        const i=start+2*j,u=gewicht(i),nach=sohle(i+luecke);
        const hub=sohle(i).map((y,k)=>(1-u)*Math.max(0,y-unten)+u*Math.max(0,nach[k]-oben));
        return Math.round(1000*Math.min(...hub));
      });
      if(JSON.stringify(flug)!==JSON.stringify(schritt.bindung.flug[art]))
        throw Error(id+' Flug in mm prüfen '+JSON.stringify(flug));
    }
    // In der Naht die Geschwindigkeiten überblenden. Eine Interpolation
    // der absoluten Orte würde den übersprungenen Weg hineinziehen.
    const delta=i=>minus(roh[i+4].p,roh[i-4].p).setY(0).multiplyScalar(15);
    const v=folge(n+1,j=>{
      const i=von+2*j;
      const a=gewicht(i);
      return a===1?delta(i+luecke):a===0?delta(i):delta(i).lerp(delta(i+luecke),a);
    });
    const weg=summiere(v).multiplyScalar(1/60);
    const kurs=weg.clone().normalize();
    const beckentempo=v.map((u,j)=>+(
      Math.max(0,u.dot(kurs))*sanft(j/6)*sanft((n-j)/10)).toFixed(4));
    const strecke=+(name==='Seite'?-(weg.x-(v[0].x+v[n].x)/120):beckentempo.reduce((s,x)=>s+x,0)/60).toFixed(5);
    console.log(name,JSON.stringify({dauer:n/60,strecke,beckentempo}));

    const bahn=teil(id,von,bis,richtung);
    const B=folge(n+1,j=>{
      const i=von+2*j;
      return sprung?mische(bahn(i),bahn(i+luecke),gewicht(i)):bahn(i);
    });
    const bereich=(a,b)=>folge(1+(b-a)/2,j=>schrittwinkel(k=>roh[a+2*j].orte[k]));
    const winkel=schrittbereiche(sprung?[bereich(von,ab),bereich(an,bis)]:[bereich(von,bis)]);
    const ziel='Kim_Schritt'+name;
    gelenkeKim(B,ziel);
    // Symmetrisches Fenster ohne Zeitversatz. Verhindert Überschwingen
    // der Gelenkachsen beim Strecken in der Flugnaht.
    for(const k of namen){
      const spur=B.map(r=>r.q[k]);
      const radius=6;
      for(const [i,r] of B.entries()){
        const q=spur[i].clone();
        let summe=0;
        for(let j=-radius;j<=radius;j++){
          const g=radius+1-Math.abs(j);
          q.slerp(spur[Math.max(0,Math.min(n,i+j))],g/(summe+=g));
        }
        r.q[k]=q;
      }
    }
    gelenkeKim(B,ziel);
    binde(ziel,B,schreibe,basis,versatz,lokal);
    schreibe(ziel,B,60,true).setExtras({id,von,ab,an,bis,winkel,punkte,vergleich:B.map(r=>punkte.flatMap(k=>r.quelle[k].toArray().map(x=>Math.round(x*1000))))});
  }
  await d.transform(prune(),dedup({propertyTypes:[PropertyType.ACCESSOR]}),meshopt({encoder:MeshoptEncoder,level:'high'}));
  await io.write('public/figuren/held/held-clips-schritt.glb',d);
  process.exit(0);
}

// Schulterbreite und Armlängen der Spielfigur statt des BVH-Rigs.
// Die Schultermitte liegt bei 104_53 im Mittel 1 cm vor Neck1.
// Die Beugeebene um die Oberarmachse drehen, bis der Handabstand
// im selben Verhältnis zur Schulterbreite steht wie in der BVH.
// Der Ellbogenwinkel bleibt erhalten. Der Oberarm folgt bis zum Anschlag.
const {MASSE}=await tsImport('../src/spieler/koerpermass.ts',import.meta.url);
function sprintarme(B){
  const m=MASSE.w,halb=m.schultern/2;
  const anatomie=json('content/anatomie.json');
  const neutral=new Q().fromArray(anatomie.neutral.spine_03).normalize();
  const hinten=-Math.sin(anatomie.schulter.zurueck*grad);
  const mittelpunkt=p=>p.upperarm_l.clone().lerp(p.upperarm_r,.5);
  const vor=mittel(B.map(r=>r.quelle.neck_01.z-mittelpunkt(r.quelle).z));
  const arm=seiten.map(s=>{
    const a=pos('clavicle_'+s).x,b=pos('upperarm_'+s).x;
    return versatz('upperarm_'+s).multiplyScalar((Math.sign(b)*halb-a)/(b-a));
  });
  const schultern=({w},winkel)=>seiten.map((s,i)=>arm[i].clone()
    .applyQuaternion(w['clavicle_'+s]).applyQuaternion(um(i?winkel:-winkel))
    .add(minus(versatz('clavicle_'+s),versatz('neck_01')).applyQuaternion(w.spine_03)));
  let winkel=0;
  for(let i=0;i<6;i++) winkel+=(vor+mittel(B.flatMap(r=>schultern(r,winkel).map(v=>v.z))))/halb;
  for(const r of B){
    const {w,armquelle:p=r.quelle}=r,[l,rechts]=schultern(r,winkel),breite=l.distanceTo(rechts);
    const quer=flach(minus(versatz('thigh_l'),versatz('thigh_r')).applyQuaternion(w.pelvis)).normalize();
    const achse=flach(minus(p.thigh_l,p.thigh_r)).normalize();
    for(const [i,s] of seiten.entries()){
      w['clavicle_'+s].premultiply(um(i?winkel:-winkel));
      const oben=versatz('lowerarm_'+s).applyQuaternion(w['upperarm_'+s]).normalize();
      // Nur den Überschuss jenseits der anatomischen Rückführgrenze
      // am Zielrig abtragen, bevor die Beugeebene übertragen wird.
      const brust=neutral.clone().multiply(w.spine_03.clone().invert());
      const lokal=oben.clone().applyQuaternion(brust);
      if(lokal.z<hinten){
        const ziel=lokal.setZ(0).setLength(Math.sqrt(1-hinten*hinten)).setZ(hinten).applyQuaternion(brust.invert());
        const d=new Q().setFromUnitVectors(oben,ziel);
        for(const k of ['upperarm','lowerarm','hand'])w[k+'_'+s].premultiply(d);
        oben.copy(ziel);
      }
      const unten=versatz('hand_'+s).applyQuaternion(w['lowerarm_'+s]).normalize();
      const ort=minus(p['hand_'+s],mittelpunkt(p)).dot(achse)/p.upperarm_l.distanceTo(p.upperarm_r);
      const ziel=Math.sign(ort)*Math.max(.5,Math.min(1.35,2*Math.abs(ort)))*breite/2;
      const schulter=minus(l,rechts).dot(quer)*(i?-.5:.5);
      const mitte=oben.dot(quer)*oben.dot(unten);
      const cos=unten.dot(quer)-mitte,sin=new V().crossVectors(oben,unten).dot(quer);
      const phase=Math.atan2(sin,cos);
      const wert=((ziel-schulter-m.oberarm*oben.dot(quer))/m.unterarm-mitte)/Math.hypot(sin,cos);
      const drall=phase-Math.sign(phase)*Math.acos(Math.max(-1,Math.min(1,wert)));
      const d=new Q().setFromAxisAngle(oben,drall);
      for(const k of ['upperarm','lowerarm','hand'])w[k+'_'+s].premultiply(d);
    }
  }
  console.log('Schultermitte vor Neck1 in m und Drehung in Grad',vor,winkel/grad);
}
// D1463. Ein ganzer Doppelschritt um 0,64 s, im gleichmäßigen
// Abschnitt ab 1,70 s. Minimale mittlere quadratische Abweichung
// der 22 beckenrelativen Gelenkorte, vor Kalibrierung und Nahtblende.
function sprintaufnahme(bank){
  const id='104_53',hz=120;
  const {bilder}=einlesen(pfad(id),cmu,hz);
  let von,bis,fehler=Infinity;
  for(let i=1.70*hz;i<bilder.length;i++){
    for(let j=i+70;j<=i+84 && j<bilder.length;j++){
      const u=bilder[i],v=bilder[j];
      const kosten=mittel(namen.map(k=>minus(u.orte[k],u.p).distanceToSquared(minus(v.orte[k],v.p))));
      if(kosten<fehler){von=i;bis=j;fehler=kosten;}
    }
  }
  const ziel='Auf_Sprint',job={ziel};
  const teil=abschnitt([id,von,bis],false,pfad(id),false,hz);
  const B=laufbilder(job,[teil],hz);
  richteRumpf(B);
  sprintarme(B);
  lokalisiere(B);
  schreibe(ziel,B,hz,false,spuren,bank).setExtras({cmu:id,von,bis,hz,tempo:job.solltempo});
  console.log(ziel,{id,von,bis,hz,tempo:job.solltempo,nahtVorBlendeM:Math.sqrt(fehler)});
}

const sprungdatei='public/figuren/held/held-clips-sprung.glb';
// D1463. Die BVH-Handknoten sind Handgelenke. Erst mit den beiden
// Kontaktpunkten der Faust erhält man die Richtung des Stiels. Am
// Spielmaß das Scharnier aus den zwei gemessenen Segmentrichtungen
// aufbauen und beide Griffachsen auf die Verbindung der Fäuste legen.
// Axthieb aus Kimodo (30 Bilder/s). `zeit` ordnet Schlüsseln Quellbilder zu,
// Abschnitte mit gemeinsamen Schlüsseln blenden dort über. `wurzel` ist
// der Ort der Figur im Boden der Aufnahme bei Schlüssel null.
// `unten` gibt Becken und Beinen eine eigene Zeitkurve: Die Aufnahme setzt den
// Ausfallschritt, ehe die Hände fallen, im Spiel bleiben für beides 0,30 s.
async function kimodohieb({quelle,zeit,unten,oben,wurzel,fest}){
  const {probe}=await import('./kimododaten.mjs');
  const roh=probe(quelle),dreh=um(Math.PI);
  const mass=(a+b)/(roh.ruhe('thigh_l','calf_l').length()+roh.ruhe('calf_l','foot_l').length());
  const letztes=179,korrektur={};
  for(const s of seiten){
    for(const [k,e] of [['upperarm','lowerarm'],['lowerarm','hand'],['thigh','calf'],['calf','foot']])
      korrektur[k+'_'+s]=differenz(minus(pos(e+'_'+s),pos(k+'_'+s)),roh.ruhe(k+'_'+s,e+'_'+s));
    korrektur['hand_'+s]=korrektur['lowerarm_'+s];
  }
  const Bilder=folge(letztes+1,i=>({
    ort:Object.fromEntries(namen.map(k=>[k,roh.ort(i,k).multiplyScalar(mass).applyQuaternion(dreh)])),
    w:Object.fromEntries(namen.map(k=>[k,dreh.clone().multiply(roh.drehung(i,k)).multiply(dreh)
      .multiply(korrektur[k]??new Q()).multiply(ruhe(k)).normalize()])),
    boden:roh.boden(i)
  }));
  const hermite=(p0,p1,p2,p3,u)=>.5*(2*p1+(p2-p0)*u+(2*p0-5*p1+4*p2-p3)*u*u+(3*p1-p0-3*p2+p3)*u*u*u);
  const nachbarn=f=>{const i=Math.min(letztes-1,Math.floor(f));return [folge(4,j=>Math.max(0,Math.min(letztes,i-1+j))),f-i]};
  const lies=f=>{
    const [I,u]=nachbarn(f);
    const ort=Object.fromEntries(namen.map(k=>{
      const v=I.map(i=>Bilder[i].ort[k].toArray());
      return [k,new V(...folge(3,l=>hermite(v[0][l],v[1][l],v[2][l],v[3][l],u)))];
    }));
    const w=Object.fromEntries(namen.map(k=>{
      const q=I.map(i=>Bilder[i].w[k]).map((x,_,A)=>(x.dot(A[1])<0?-1:1)).map((g,j)=>Bilder[I[j]].w[k].toArray().map(x=>x*g));
      return [k,new Q(...folge(4,l=>hermite(q[0][l],q[1][l],q[2][l],q[3][l],u))).normalize()];
    }));
    const n=Bilder[Math.round(f)].boden;
    return {ort,w,kontakt:[n[0]||n[1],n[2]||n[3]]};
  };
  // Monotone kubische Zeitkurve (Fritsch–Carlson), damit das Tempo nicht springt.
  const kurve=P=>{
    const n=P.length,h=folge(n-1,i=>P[i+1][0]-P[i][0]),s=folge(n-1,i=>(P[i+1][1]-P[i][1])/h[i]);
    const m=P.map((_,i)=>!i?s[0]:i===n-1?s[n-2]:s[i-1]*s[i]<=0?0:3*(h[i-1]+h[i])/((2*h[i]+h[i-1])/s[i-1]+(h[i]+2*h[i-1])/s[i]));
    return x=>{
      const i=Math.max(0,Math.min(n-2,P.findLastIndex(p=>p[0]<=x))),u=(x-P[i][0])/h[i];
      return P[i][1]*(1+2*u)*(1-u)**2+m[i]*h[i]*u*(1-u)**2+P[i+1][1]*u*u*(3-2*u)+m[i+1]*h[i]*u*u*(u-1);
    };
  };
  const teile=zeit.map(P=>({von:P[0][0],bis:P.at(-1)[0],f:kurve(P)}));
  // Zweite Aufnahme für Becken, Rumpf, Kopf und Arme. Beine, Fußstand und Weg des
  // Beckens bleiben aus `quelle`. Vorn ist quer zur mittleren Schulterachse in `blick`.
  const rumpfzeit=oben&&kurve(oben.zeit);
  const rumpf=oben&&abschnitt([oben.quelle,oben.zeit[0][1],oben.zeit.at(-1)[1]],true,
    `.cache/referenz/${oben.ordner}/${oben.quelle}.bvh`,true,120,oben.blick,oben.spiegeln);
  const rumpfbild=j=>{
    const f=rumpfzeit(j)-oben.zeit[0][1],i=Math.min(rumpf.n-1,Math.floor(f)),u=rumpf.bild(i),v=rumpf.bild(i+1),g=f-i;
    return {w:Object.fromEntries(namen.map(k=>[k,u.w[k].slerp(v.w[k],g)])),
      quelle:Object.fromEntries(namen.map(k=>[k,u.quelle[k].lerp(v.quelle[k],g)]))};
  };
  const beine=unten&&kurve(unten),beinnamen=namen.filter(k=>/^(pelvis|thigh|calf|foot|ball)/.test(k));
  const null_=new V(wurzel[0],0,wurzel[1]).multiplyScalar(mass).applyQuaternion(dreh);
  return {n:teile.at(-1).bis,bild:j=>{
    const [t,neu]=teile.filter(t=>j>=t.von&&j<=t.bis),r=lies(t.f(j));
    if(neu){
      const v=lies(neu.f(j)),g=sanft((j-neu.von)/(t.bis-neu.von));
      for(const k of namen){r.ort[k].lerp(v.ort[k],g);r.w[k].slerp(v.w[k],g)}
      r.kontakt=r.kontakt.map((x,h)=>x&&v.kontakt[h]);
    }
    const quelle=Object.fromEntries(namen.map(k=>[k,minus(r.ort[k],r.ort.pelvis)]));
    if(beine){
      const u=lies(beine(j));
      for(const k of beinnamen){quelle[k]=minus(u.ort[k],u.ort.pelvis);r.w[k]=u.w[k]}
      r.ort.pelvis=u.ort.pelvis;r.kontakt=u.kontakt;
    }
    // Ein festgehaltener Fuß steht in der Quelle durchgehend.
    if(fest)for(const [h,s] of seiten.entries())if(fest[h]){
      // In der Quelle dreht er um die Ferse, hier um den Ballen.
      const f=beine??teile[0].f,l=lies(f(j)).ort['foot_'+s],erst=lies(f(0)).ort['foot_'+s];
      if(flach(minus(l,erst)).length()>.03)throw Error('Fuß steht nicht: '+s+' '+j);
      r.kontakt[h]=true;
    }
    if(oben){
      const u=rumpfbild(j);
      for(const k of namen)if(!/^(thigh|calf|foot|ball)/.test(k)){quelle[k]=u.quelle[k];r.w[k]=u.w[k]}
      // Die Hüfte dreht jetzt anders über den Füßen. Beide Ballen stehen in dieser
      // Spanne durchgehend, der Kontaktschalter der Quelle flackert nur.
      const erst=lies(teile[0].f(0)).ort;
      for(const s of seiten)if(flach(minus(r.ort['ball_'+s],erst['ball_'+s])).length()>.03)throw Error('Ballen steht nicht: '+s+' '+j);
      r.kontakt=[true,true];
    }
    const p=minus(r.ort.pelvis,null_);p.z+=pos('pelvis').z;
    return {p,w:r.w,quelle,rumpf:quelle.neck_01.clone(),weg:0,kontakt:r.kontakt};
  }};
}
// Priorität des Durchschlags im Löser, zwischen Armrichtung (10) und Gelenkruhe (1).
const STIEL=10;
const HANDTEMPO=1.08;
async function holzhacken(bank){
  const {Nachlauf}=await tsImport('../src/spieler/kimodonachlauf.ts',import.meta.url);
  const {schlagebene}=await tsImport('../src/figur/kette.ts',import.meta.url);
  const A=json('content/anatomie.json'),m=MASSE.w;
  const griffe=json('src/kampf/griffe.json').kimodo['w-waldlaeufer-fein+mass'].axt;
  const arme=seiten.map((s,i)=>{
    const vz=i?-1:1, k='clavicle_'+s,o='upperarm_'+s,u='lowerarm_'+s,h='hand_'+s;
    const a=pos(k).x,b=pos(o).x;
    const schulter=versatz(o).multiplyScalar((Math.sign(b)*m.schultern/2-a)/(b-a));
    const scharnier=new V(1,0,0).applyQuaternion(um(-vz*A.ellbogen.achse*grad));
    const griff=f=>new V(...griffe[s].quer[f]).lerp(new V(...griffe[s][f]),.6);
    return {s,i:i*10,vz,k,o,u,h,schulter,scharnier,ruhe:lokal(h),ort:griff('ort'),achse:griff('vorn').normalize()};
  });
  const {leicht,schwer}=json('content/waffen/axt.json').kimodo;
    for(const daten of [...leicht,schwer]){
    const {clip,ordner,quelle,spiegeln,tempo,start,vorlauf,aktiv,erholung}=daten,hz=120;
    // Bild null wie in mess.py, also ohne die T-Kalibrierung.
    const von=start+1,bis=von+tempo*(vorlauf+aktiv+erholung);
    const teil=daten.zeit?await kimodohieb(daten):
      abschnitt([quelle,von,bis],true,`.cache/referenz/${ordner}/${quelle}.bvh`,true,hz/tempo,[start+111,start+121],spiegeln);
    if(teil.n!==vorlauf+aktiv+erholung)throw Error('Länge '+clip);
    // Der Vorschritt der Regel beginnt nach `schrittAb` des Vorlaufs und
    // endet mit der Aktivzeit (echtzeit.ts). Um genau diesen Weg steht die
    // Aufnahme im Clip zurück, der Fuß bleibt dadurch in der Welt stehen.
    const ab=daten.schrittAb??2/3;
    const regelweg=j=>daten.schritt*Math.max(0,Math.min(1,(j-vorlauf*ab)/(vorlauf*(1-ab)+aktiv)));
    const B=folge(teil.n+1,i=>{
      const r=teil.bild(i);
      r.p.z+=regelweg(i)-r.weg;
      return r;
    });
    if(!daten.zeit){const z=B[0].p.z;for(const r of B)r.p.z+=pos('pelvis').z-z;}
    // Die BVH beugt die Knie nach hinten, Hüfte und Fuß stimmen. Das Knie
    // an der Linie Hüfte–Knöchel auf die Seite der Zehen spiegeln.
    for(const {w} of B)for(const s of seiten){
      const [ob,un,fu]=['thigh_'+s,'calf_'+s,'foot_'+s];
      const oben=versatz(un).applyQuaternion(w[ob]),unten=versatz(fu).applyQuaternion(w[un]);
      const linie=oben.clone().add(unten),vorn=flach(versatz('ball_'+s).applyQuaternion(w[fu])).projectOnPlane(linie.clone().normalize()).normalize();
      const tief=oben.dot(vorn);
      if(tief>=0)continue;
      const knie=oben.clone().addScaledVector(vorn,-2*tief);
      w[ob].premultiply(differenz(oben,knie));
      w[un].premultiply(differenz(unten,linie.sub(knie)));
    }
    // Die Gelenkgrenzen drehen nach dem Lösen noch an Hüfte und Knöchel, der
    // stehende Ballen rutscht dadurch. Jede Runde löst die Beine neu ab der
    // Aufnahme und hält diesen Rest am Ziel des Fußes gegen.
    const roh=B.map(r=>({p:r.p.clone(),w:Object.fromEntries(Object.entries(r.w).map(([k,q])=>[k,q.clone()]))}));
    const nach=seiten.map(()=>B.map(()=>new V())),orte=seiten.map(()=>({}));
    // Reicht der Knöchel für die flache Sohle nicht, hebt sich am stehenden Fuß
    // die Ferse. Der Ballen bleibt am Boden, die Zehen liegen flach auf
    // (ab Ruhelage, die Zehenspur der Aufnahmen rauscht). Über
    // zehn Schlüssel vor und nach dem Stand läuft diese Drehung aus.
    const ferse=seiten.map(()=>[]);
    for(let runde=0;runde<12;runde++){
      if(runde)for(const [i,r] of B.entries()){
        r.p.copy(roh[i].p);
        for(const [k,q] of Object.entries(roh[i].w))r.w[k].copy(q);
        for(const [h,s] of seiten.entries()){
          const k='foot_'+s;
          let l=0;while(l<10&&!ferse[h][i-l]&&!ferse[h][i+l])l++;
          const j=ferse[h][i-l]?i-l:i+l,q=ferse[h][j];
          if(!q)continue;
          const an=1-sanft(l/10),z='ball_'+s;
          r.w[k].premultiply(new Q().slerp(q.clone().multiply(roh[j].w[k].clone().invert()),an));
          const zehen=r.w[k].clone().multiply(lokal(z)),vorn=new V(0,1,0).applyQuaternion(zehen);
          r.w[z].slerp(zehen.premultiply(differenz(vorn,flach(vorn))),an);
        }
      }
      laufBeine(B,{offen:true,fest:daten.fest,ballen:true,nach,weg:B.map((_,j)=>j?regelweg(j)-regelweg(j-1):0),hueften:m.hueften});
      if(runde===11)break;
      const frei=B.map(({q})=>Object.fromEntries(Object.entries(q).map(([k,x])=>[k,x.clone()])));
      gelenkfolge(frei,lokal,k=>versatz(k).length(),clip);
      for(const [h,s] of seiten.entries()){
        // Ort des Ballens nach den Grenzen, in der Welt.
        const ballen=B.map(({p,w},i)=>{
          const x=p.clone(),d=basis.clone().multiply(frei[i].pelvis);
          for(const [k,e] of [['thigh_'+s,'calf_'+s],['calf_'+s,'foot_'+s],['foot_'+s,'ball_'+s]]){
            if(k===('thigh_'+s)){const u=versatz(k);u.x=Math.sign(u.x)*m.hueften/2;x.add(u.applyQuaternion(d).applyQuaternion(basis.clone().invert()));}
            d.multiply(frei[i][k]);
            if(B[i].kontakt[h]&&k==='foot_'+s)(ferse[h][i]??=w[k].clone()).slerp(d,.5);
            x.add(versatz(e).applyQuaternion(d).applyQuaternion(basis.clone().invert()));
          }
          return flach(x.applyQuaternion(basis)).sub(new V(0,0,regelweg(i)));
        });
        for(let i=0;i<B.length;i++){
          if(!B[i].kontakt[h])continue;
          let bis=i;while(bis<B.length&&B[bis].kontakt[h])bis++;
          // Der Bezug bleibt der Ort der ersten Runde, sonst wandert der Fuß.
          const mitte=orte[h][i]??=daten.fest?.[h]?new V(daten.fest[h][0],0,daten.fest[h][1]):summiere(ballen.slice(i,bis)).divideScalar(bis-i);
          for(;i<bis;i++)nach[h][i].addScaledVector(minus(mitte,ballen[i]),.5);
        }
      }
    }
    for(const [h,s] of seiten.entries())if(daten.steht?.[h])
      for(let j=daten.steht[h][0];j<=daten.steht[h][1];j++)if(!B[j].kontakt[h])throw Error('Fuß trägt nicht: '+clip+' '+s+' '+j);
    gelenkeKim(B,clip);
    const suche=new Nachlauf(),{t,min,max}=suche;
    const referenz=[],kopf=[];
    let fassung;
    // Die Griffkorrektur darf die Hand in der Welt höchstens HANDTEMPO-fach so schnell führen wie die Aufnahme.
    const welt=(v,j,p)=>v.add(p.clone().applyQuaternion(basis)).sub(new V(0,0,regelweg(j)));
    const handweg=seiten.map(s=>B.map(({quelle:p,p:becken},j)=>welt(p['hand_'+s].clone(),j,becken)));
    const handmax=Math.max(...handweg.flatMap(H=>H.slice(1).map((v,j)=>v.distanceTo(H[j]))))*HANDTEMPO;
    let haende;
    const dreh=(i)=>new Q().setFromEuler(new Euler(t[i],t[i+1],t[i+2]));
    for(const [j,{w,q,quelle:p,p:becken}] of B.entries()){
      const alt=t.slice();
      // Grenze fällt ab `ab` von hinten bis kurz nach dem Treffer auf `grad`,
      // gilt bis zum Ende der Aktivzeit und läuft in der Erholung aus.
      const durch=daten.stiel&&(()=>{
        const g=j<daten.stiel.ab?0:1-sanft((j-vorlauf-aktiv)/(.6*erholung));
        const weit=1-sanft((j-daten.stiel.ab)/(vorlauf+5-daten.stiel.ab));
        return g>0&&[STIEL*g,(daten.stiel.grad+((daten.oben?60:230)-daten.stiel.grad)*weit)*grad];
      })();
      const abstand=p.hand_l.distanceTo(p.hand_r);
      const winkel=arme.map(({s,i,vz,scharnier,h})=>{
        const oben=richtung(p,'upperarm',s).normalize(),unten=richtung(p,'lowerarm',s).normalize();
        const normal=oben.clone().cross(unten).normalize();
        const arm=differenz(hoch,oben);
        const pol=scharnier.clone().applyQuaternion(arm);
        arm.premultiply(new Q().setFromAxisAngle(oben,Math.atan2(pol.clone().cross(normal).dot(oben),pol.dot(normal))));
        const beugung=oben.angleTo(unten);
        const grenzen=[A.ellbogen.beugen,A.unterarm.ein,A.hand.beugen,A.hand.daumen];
        const untenGrad=[0,-A.unterarm.aus,-A.hand.strecken,-A.hand.kleinfinger];
        for(let l=0;l<6;l++){min[i+l]=-Math.PI/2;max[i+l]=Math.PI/2;}
        for(let l=0;l<4;l++){
          const n=i+6+l,weg=[A.ellbogen.tempo,A.unterarm.tempo,A.handwechsel.schlag,A.handwechsel.schlag][l]*grad/hz;
          min[n]=Math.max(untenGrad[l]*grad,j?alt[n]-weg:-Infinity);
          max[n]=Math.min(grenzen[l]*grad,j?alt[n]+weg:Infinity);
        }
        t[i+6]=Math.max(min[i+6],Math.min(max[i+6],beugung));
        return {oben,unten,arm,beugung,hand:p[h].clone().add(becken.clone().applyQuaternion(basis))};
      });
      // Referenz unabhängig von Griff und Lösungsweg. Modellmeter und
      // Einheitsrichtungen vor dem Schließen, auf Millimeter gerundet.
      referenz.push(winkel.flatMap(a=>[a.oben,a.unten,a.hand].flatMap(v=>v.toArray().map(x=>Math.round(x*1000)))));
      // Gewichte sind numerische Prioritäten der Übertragung. Die
      // Grenzen für Kontakt und Abweichung gelten auch am gepackten Rig.
      const zuvor=haende;
      const pruefe=f=>{
        let n=0;haende=[];
        const fehler=(v,g)=>{for(const x of v.toArray())f[n++]=x*g;};
        const paar=arme.map(({i,k,o,u,h,vz,schulter,scharnier,ruhe,ort,achse},l)=>{
          const a=winkel[l],c=dreh(i).multiply(w[k]),arm=dreh(i+3).multiply(a.arm);
          const elle=new Q().setFromAxisAngle(scharnier,t[i+6]),unter=arm.clone().multiply(elle);
          const b=t[i+8],s=t[i+9];
          const hand=um(vz*(t[i+7]-A.ellbogen.achse*grad)).multiply(differenz(hoch,
            new V(vz*Math.sin(b)*Math.cos(s),Math.cos(b)*Math.cos(s),Math.sin(s)))).multiply(ruhe);
          const oben=hoch.clone().applyQuaternion(arm),unten=hoch.clone().applyQuaternion(unter);
          const elleOrt=versatz(k).applyQuaternion(w.spine_03).add(schulter.clone().applyQuaternion(c))
            .addScaledVector(oben,m.oberarm);
          // Bei der Griffkorrektur den Ellbogen auf seiner Seite
          // der Brustmitte halten, mit Rundungsreserve für die Bank.
          const seite=elleOrt.dot(new V(vz,0,0).applyQuaternion(w.spine_03));
          // Im schweren Schlag kreuzt der rechte Ellbogen nach dem Vorlauf wie in der
          // Aufnahme, dort 3,0 cm (124_07, Quellbilder 366 bis 406).
          // Danach geht er bis zum Ende wieder auf seine Seite. Links etwas Luft für die Eingangsblende.
          let rand=A.waffenarm.eindringen/2;
          if(clip==='Auf_Axt_Schwer')rand=i?j<vorlauf?rand:-.028+(rand+.028)*sanft((j-(406-start))/((vorlauf+aktiv+erholung)-(406-start))):.006;
          f[n++]=Math.min(0,seite-rand)*500;
          const faust=elleOrt.addScaledVector(unten,m.unterarm);
          haende[l]=welt(faust.clone().add(p.spine_03),j,becken);
          f[n++]=zuvor?Math.max(0,haende[l].distanceTo(zuvor[l])-handmax)*5000:0;
          const lage=unter.multiply(hand);
          faust.add(ort.clone().applyQuaternion(lage));
          q[k]=w.spine_03.clone().invert().multiply(c);
          q[o]=c.invert().multiply(arm);q[u]=elle;q[h]=hand;
          for(const [ist,soll] of [[oben,a.oben],[unten,a.unten]]){
            fehler(minus(ist,soll),10);
            f[n++]=Math.max(0,ist.angleTo(soll)-7.6*grad)*500;
          }
          for(let l=0;l<10;l++){
            f[n++]=(t[i+l]-(l===6?a.beugung:0))*(l<3?2:1);
            if(j)f[n++]=(t[i+l]-alt[i+l])*5;
          }
          return {faust,vor:achse.clone().applyQuaternion(lage)};
        });
        const stiel=minus(paar[1].faust,paar[0].faust),weite=stiel.length();
        f[n++]=(weite-Math.max(A.tragen.faust,abstand))*40;
        f[n++]=Math.max(0,A.tragen.faust-weite)*1000;
        stiel.normalize();
        for(const a of paar)fehler(minus(a.vor,stiel),100);
        // Durchschlag: Die Aufnahme kennt keinen Stiel. Im Abschlag knicken beide
        // Handgelenke zur Kleinfingerseite, soweit ihre Grenzen es zulassen, damit
        // der Kopf vorn ankommt. Winkel über der Waagrechten nach vorn, 180° hinten.
        if(durch){
          // Im queren Hieb läuft der Kopf zur Seite, dort zählt nur die Neigung.
          const steil=daten.oben?Math.asin(stiel.y):Math.atan2(stiel.y,-stiel.z);
          f[n++]=durch[0]*Math.max(0,(steil<-Math.PI/2?steil+2*Math.PI:steil)-durch[1]);
        }
        fassung={stiel,ort:paar[1].faust};
        return n;
      };
      suche.loese(pruefe,0,24);
      kopf.push({stiel:fassung.stiel.clone(),ort:fassung.ort.clone().addScaledVector(fassung.stiel,.5).add(p.spine_03).add(becken.clone().applyQuaternion(basis))});
    }
    // Schlagebene am Axtkopf, 0,5 m vor der vorderen Faust.
    const ebene=new V(),weg=j=>minus(kopf[j+1].ort,kopf[j-1].ort);
    for(let j=vorlauf-6;j<=vorlauf+6;j++)ebene.add(weg(j).cross(kopf[j].stiel));
    const tempi=kopf.slice(1,-1).map((_,j)=>weg(j+1).length()*hz/2),schnell=Math.max(...tempi);
    console.log(clip,'Schlagebene',ebene.normalize().toArray().map(v=>v.toFixed(3)).join(', '),'Kopf',schnell.toFixed(1)+' m/s im Schlüssel',tempi.indexOf(schnell)+1,'Kontakt',vorlauf);
    // Die Normale darf in der Erholung nie mit dem Stiel zusammenfallen.
    const kante=kopf.map((k,j)=>Math.asin(Math.min(1,k.stiel.clone().cross(new V(...schlagebene(clip,j/hz))).length()))/grad);
    if(process.argv.includes('--kante'))console.log(kante.map(v=>v.toFixed(0)).join(' '));
    if(process.argv.includes('--stiel'))console.log('  Stiel über Waagrechte',kopf.map((k,j)=>j%6?'':j+':'+(Math.asin(k.stiel.y)/grad).toFixed(0)+'°/'+(100*(k.ort.y-boden)).toFixed(0)).filter(Boolean).join(' '));
    console.log('  Schneide zum Stiel mindestens',Math.min(...kante).toFixed(0)+'° im Schlüssel',kante.indexOf(Math.min(...kante)));
    schreibe(clip,B,hz,true,spuren,bank).setExtras({...daten,hz,referenz,boden:B.map(r=>r.kontakt.map(Number))});
  }
}
if(process.argv.includes('--axt')){
  const bank=await io.read(sprungdatei);
  for(const c of bank.getRoot().listAnimations())if(c.getName().startsWith('Auf_Axt_')){
    for(const s of [...c.listSamplers(),...c.listChannels()])s.dispose();
    c.dispose();
  }
  await holzhacken(bank);
  await bank.transform(prune(),dedup({propertyTypes:[PropertyType.ACCESSOR]}),meshopt({encoder:MeshoptEncoder,level:'medium'}));
  await io.write(sprungdatei,bank);
  process.exit(0);
}

async function sprungbank(bank){
  sprintaufnahme(bank);
  if(process.argv.includes('--sprung')){await holzhacken(bank);laufaufnahme(bank);}
  await bank.transform(prune(),dedup({propertyTypes:[PropertyType.ACCESSOR]}),meshopt({encoder:MeshoptEncoder,level:'medium'}));
  const aus=await io.writeBinary(bank);
  const neu=(await io.readBinary(aus)).getRoot();
  const B=referenzen.get('Auf_Sprint'),R=abtasten(neu,'Auf_Sprint',120);
  if(R.length!==B.length+1||R.some((r,i)=>namen.some(k=>r.q[k].angleTo(ring(B,i).q[k])>.01*grad)))
    throw Error('Gelenkspuren prüfen Auf_Sprint');
  console.log('Auf_Sprint gegen BVH in Grad',abweichung(B,R.slice(0,-1)));
  return {aus,neu};
}
// Einzelbau erhält die übrigen Spuren der Sprungbank.
// D1463. Zwei Doppelschritte einer Person mit gleicher Dauer (88 Bilder),
// gerade gelaufen, 6° Vorlage. Zusammen auf 1,40 s wie bisher, 4,8 % schneller
// als aufgenommen. laufbilder() schließt beide Schnitte.
function laufaufnahme(bank){
  const job={ziel:'Auf_Lauf09',offen:false};
  const B=laufbilder(job,[['09_04',30,118],['09_06',16,104]].map(q=>abschnitt(q,false)));
  laufBeine(B,job);
  schreibe(job.ziel,B,B.length/1.4,false,spuren,bank);
}
if(process.argv.includes('--lauf09')){
  const bank=await io.read(sprungdatei);
  for(const c of bank.getRoot().listAnimations())if(c.getName()==='Auf_Lauf09'){
    for(const s of [...c.listSamplers(),...c.listChannels()])s.dispose();
    c.dispose();
  }
  laufaufnahme(bank);
  await bank.transform(prune(),dedup({propertyTypes:[PropertyType.ACCESSOR]}),meshopt({encoder:MeshoptEncoder,level:'medium'}));
  await io.write(sprungdatei,bank);
  process.exit(0);
}
if(process.argv.includes('--sprint')){
  const bank=await io.read(sprungdatei);
  for(const c of bank.getRoot().listAnimations())if(c.getName()==='Auf_Sprint'){
    for(const s of [...c.listSamplers(),...c.listChannels()])s.dispose();
    c.dispose();
  }
  writeFileSync(sprungdatei,(await sprungbank(bank)).aus);
  process.exit(0);
}

// Die fünf ersten Bilder (einschließlich der T-Kalibrierung) entfallen
// wie in sprungmess.py. Zeit 0 entspricht damit BVH-Bild 5, nullbasiert.
// Nur jedes zweite Bild übernehmen, kein Schnitt zwischen Aufnahmen.
if(process.argv.includes('--sprung')){
  const ausgabe=sprungdatei;
  const auswahl=[
    ['Kim_SprungStand','16_02',467],
    ['Kim_SprungLangsam','16_07',423],
    // Nach dem Satz läuft 49_05 weiter, 127_22 bremst bis fast zum Stand.
    ['Kim_SprungLauf','49_05',165],
    ['Kim_Rolle','127_24',339]
  ];
  entferneBestandsclips();
  for(const [ziel,id,bis] of auswahl){
    const teil=abschnitt([id,5,bis],true,'.cache/referenz/cmu-sprung/'+id+'.bvh',id==='16_02');
    const B=laufbilder({ziel,offen:true},[teil]);
    // Dieselbe T-Kalibrierung und Wirbelkorrektur wie Auf_Lauf. Keine
    // Lauf-IK am fliegenden oder rollenden Körper. Die Spielbahn führt
    // horizontal, die Darstellung setzt die tiefste Stelle auf den Boden.
    richteRumpf(B);
    const aufstand=[];
    for(const r of B){
      r.p.set(0,r.p.y,0);
      for(const [i,s] of seiten.entries())if(r.kontakt[i]){
        const fuss=r.p.clone();
        for(const [k,e] of [['thigh','pelvis'],['calf','thigh_'+s],['foot','calf_'+s]])
          fuss.add(versatz(k+'_'+s).applyQuaternion(r.w[e]));
        aufstand.push(tiefe(sohle(fuss,versatz('ball_'+s).applyQuaternion(r.w['foot_'+s])))-boden);
      }
    }
    const hoehe=mittel(aufstand);
    if(!Number.isFinite(hoehe))throw Error('Kein Aufstand '+id);
    for(const r of B)r.p.y-=hoehe;
    lokalisiere(B);
    schreibe(ziel,B,60,true);
  }
  await d.transform(prune(),dedup({propertyTypes:[PropertyType.ACCESSOR]}));
  const daten=await io.writeBinary(d);
  const neu=(await io.readBinary(daten)).getRoot();
  for(const [ziel] of auswahl){
    const B=referenzen.get(ziel),R=abtasten(neu,ziel,60);
    const fehler=abweichung(B,R);
    if(R.length!==B.length||Object.values(fehler).some(f=>!(f.max<.01)))
      throw Error('Übertragung prüfen '+ziel+' '+JSON.stringify(fehler));
    console.log(ziel,R.length,'Bilder bei 60 Hz, Fehler in Grad',fehler);
  }
  // Erst die unveränderte Übertragung wie bisher zurückprüfen.
  // Danach die Spielachsen anwenden und die tatsächliche Abweichung
  // zur BVH aus der ausgelieferten Datei getrennt ausweisen.
  entferneBestandsclips();
  for(const [ziel] of auswahl){
    const B=referenzen.get(ziel);
    gelenkeKim(B,ziel);
    schreibe(ziel,B,60,true);
  }
  const {aus,neu:bank}=await sprungbank(d);
  for(const [ziel] of auswahl){
    const B=referenzen.get(ziel),R=abtasten(bank,ziel,60);
    if(R.length!==B.length||R.some((r,i)=>namen.some(k=>r.q[k].angleTo(B[i].q[k])>.01*grad)))
      throw Error('Gelenkspuren prüfen '+ziel);
    console.log(ziel,'nach Scharnieren gegen BVH in Grad',abweichung(B,R));
  }
  writeFileSync(ausgabe,aus);
  process.exit(0);
}

// D1338 · 143_03, Nullbild T-Haltung. Vor Bild 126 verlagert
// sich das Gewicht, erst ab 130 löst sich der rechte Ballen.
if(process.argv.includes('--antritt')){
  const id='143_03',von=122,teil=abschnitt([id,von,240],true);
  const {bilder:roh}=einlesen(pfad(id),cmu,60);
  const job={ziel:'Kim_Antritt',offen:true};
  const B=laufbilder(job,[teil]), n=B.length;
  const rand=i=>Math.max(0,Math.min(n-1,i));
  const fenster=folge(33,i=>i-16);
  const filter=(i,sigma,f)=>{
    let summe=0,wert=0;
    for(const j of fenster){
      const g=Math.exp(-.5*(j/(2*sigma))**2);
      summe+=g;wert+=g*f(rand(i+j));
    }
    return wert/summe;
  };
  for(const k of namen){
    const q=B.map(r=>r.w[k]);
    B.forEach((r,i)=>{
      const neu=new Q(0,0,0,0);
      for(const j of fenster){
        const p=q[rand(i+j)],g=Math.exp(-.5*(j/(/arm|hand/.test(k)?5.9:4))**2)*Math.sign(p.dot(q[i]));
        neu.set(neu.x+g*p.x,neu.y+g*p.y,neu.z+g*p.z,neu.w+g*p.w);
      }
      r.w[k]=neu.normalize();
    });
  }
  // ToeBase in Weltkoordinaten, rechts zuerst. Abdruck und
  // Aufsatz im nativen 60-Hz-Raster. Den Beginn des zweiten
  // Abrollens für die Standbeinreichweite bei gedrehtem Start auf
  // 154 vorziehen. Der Weg bis 192 bleibt der des linken Ballens.
  const schritte=[[130,162],[154,192],[178,214],[202,236]]
    .map(paar=>paar.map(i=>i-von));
  const vor=flach(minus(roh.at(-1).p,roh[von].p)).normalize();
  const winkel=v=>Math.atan2(v.dot(vor),v.y)/grad;
  // Referenzen vor Filter und Übertragung, Grad in der Sagittalebene.
  const referenz=B.map((_,i)=>{
    const r=roh[von+i];
    return [winkel(minus(r.orte.neck_01,r.p)),winkel(hoch.clone().applyQuaternion(r.q.Head))];
  });
  const rumpf=B.map(r=>r.rumpf);
  for(const [i,r] of B.entries())
    r.rumpf=new V(...['x','y','z'].map(k=>filter(i,2,j=>rumpf[j][k])));
  const spur=s=>B.map(r=>{
    const ball=r.quelle['ball_'+s];
    return {weg:r.weg-ball.z,hoch:ball.y+r.p.y,vor:-ball.z};
  });
  const fuss=seiten.map(spur);
  const schwung=schritte.map(([ab,auf],nr)=>{
    const f=fuss[1-nr%2],weg=i=>filter(i,2.4,j=>f[j].weg);
    const start=weg(ab),ende=weg(auf);
    const boden=Math.min(...f.slice(auf,auf+7).map(p=>p.hoch));
    const ruhe=Math.min(...f.slice(Math.max(0,ab-8),ab).map(p=>p.hoch));
    // Breiten der Randfilter in 60-Hz-Schlüsseln, Setzungen gegen
    // das Messrauschen nahe der Auflage. Der zweite Fuß rollt aus
    // dem Stand ab und kommt besonders schnell wieder herunter.
    const [heben,senken]=[[4,4],[12,4],[12,12],[6,6]][nr];
    const bahn=folge(auf-ab+1,i=>{
      const u=(weg(i+ab)-start)/(ende-start);
      const h=filter(i+ab,2.5,j=>f[j].hoch)-(nr ? ruhe+(boden-ruhe)*u : boden);
      // Am festen Ballen ist die Höhe null. Die Zehenhöhe der BVH
      // schwankt selbst im Stand um mehrere cm.
      const rand=Math.min(i/heben,(auf-ab-i)/senken);
      return [u,Math.max(0,h)*sanft(rand)];
    });
    // Am Aufsatz ist die Weltgeschwindigkeit null. Die letzten
    // gefilterten Wegdifferenzen entsprechend auslaufen lassen.
    const schritte=bahn.slice(1).map(([u],i)=>{
      const loesen=nr%2 ? 1 : sanft((i+.5)/8);
      const landen=sanft((auf-ab-i-.5)/(nr===1 ? 2.5 : 10));
      return (u-bahn[i][0])*(landen*loesen);
    });
    let weganteil=0;
    const summe=schritte.reduce((x,y)=>x+y,0);
    schritte.forEach((v,i)=>{bahn[i+1][0]=(weganteil+=v)/summe;});
    return {ab,auf,vor:f[auf].vor,bahn};
  });
  const weg=B.map(r=>r.weg);
  const senke=B.map((_,i)=>filter(i,1.6,j=>B[j].p.y-roh[von].p.y));
  entferneBestandsclips();
  laufBeine(B,job);
  for(const r of B){
    // Horizontal führt die beschleunigte Spielbahn. Der Restweg
    // der BVH würde am kleinen Anfangstempo die Richtung umkehren.
    r.p.set(0,0,r.p.z);
    // Die längeren Schlüsselbeine des Rigs verstärken das Wechseln
    // der Schulterhöhe. Halbe Höhendifferenz übernehmen (Setzung).
    const schulter=s=>versatz('clavicle_'+s).applyQuaternion(r.w.spine_03)
      .add(versatz('upperarm_'+s).applyQuaternion(r.w['clavicle_'+s]));
    const achse=minus(schulter('l'),schulter('r'));
    const ziel=minus(r.quelle.upperarm_l,r.quelle.upperarm_r).normalize();
    const dy=(ziel.y*.5*achse.length()-achse.y)/2;
    for(const s of seiten){
      const k='clavicle_'+s;
      const ort=versatz('upperarm_'+s).applyQuaternion(r.w[k]);
      const neu=ort.clone().setY(ort.y+(s==='l'?dy:-dy));
      neu.x=Math.sign(ort.x)*Math.sqrt(Math.max(0,ort.lengthSq()-neu.y**2-neu.z**2));
      r.w[k].premultiply(differenz(ort,neu));
      for(const name of [k,'upperarm_'+s])r.q[name]=r.w[eltern(name)].clone().invert().multiply(r.w[name]).normalize();
    }
  }
  gelenkeKim(B,job.ziel);
  schreibe(job.ziel,B,60,true).setExtras({schwung,weg,senke,referenz,aufnahmeHz:60});
  await d.transform(prune(),dedup({propertyTypes:[PropertyType.ACCESSOR]}));
  await d.transform(meshopt({encoder:MeshoptEncoder,level:'high'}));
  await io.write('public/figuren/held/held-clips-antritt.glb',d);
  process.exit(0);
}
// D1711 · Derselbe Parser und dieselbe Beinlängenskalierung. Im Import
// weder den alten Lauf starten noch Dateien in .cache anlegen.
export function bewohnerQuelle(datei, istCmu) {
  return einlesen(datei, istCmu ? cmu : standard, undefined, false, true);
}
export const bein = a + b;
export {namen, differenz, um, richtung, seiten, minus};

if(process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href){
// Ohne Liste erzeugt der erste Lauf die bearbeitbare Standardauswahl.
mkdirSync(ordner,{recursive:true});
if(!existsSync(ordner+'liste.json')){
  const auswahl=[];
  for(const [stil,prefix] of [['Neutral',''],['Crouched','Duck_'],['BentKnees','Kampf_']]){
    for(const [art,typ] of Object.entries({Stand:'ID',Vor:'FW',Rueck:'BW',L:'SW',R:'SW'})){
      const name=art==='Vor'&&stil!=='BentKnees'?'Gang':!prefix&&art.length===1?'Seit_'+art:art;
      auswahl.push({datei:'.cache/referenz/100style/'+stil+'_'+typ+'.bvh',bereich:'auto',
        ziel:'Auf_'+prefix+name,art,solltempo:art==='Stand'?0:'auto'});
    }
  }
  writeFileSync(ordner+'liste.json',JSON.stringify(auswahl,null,2)+'\n');
}
const liste=json(ordner+'liste.json'), aus=ordner+'held-clips-aufnahmen.glb';
const vergleich=['Koerper_Laufschritt','Koerper_Sprint'].map(ziel=>({ziel,R:abtasten(wurzel,ziel,60)}));
for(const clip of wurzel.listAnimations()){
  clip.listSamplers().forEach(s=>s.dispose());
  clip.listChannels().forEach(c=>c.dispose());
  clip.dispose();
}
let letzte,quelle;
for(const job of liste){
  if(!Object.hasOwn(achsen,job.art)||!job.ziel||liste.filter(x=>x.ziel===job.ziel).length!==1)
    throw Error('Art oder Zielname ungültig '+job.ziel);
  const karte={...standard,...job.karte};
  const id=JSON.stringify([job.datei,karte]);
  if(id!==letzte)quelle=einlesen(job.datei,karte);
  letzte=id;
  const {bilder,hz,faktor}=quelle;
  const alle=vorbereiten(bilder,job.art);
  const [i,j]=job.bereich==='auto'?schnitt(alle,job):job.bereich.map(x=>x*30/hz);
  if(![i,j].every(Number.isInteger)||i<8||j>=alle.length||j<=i+8)throw Error('Bildbereich '+job.ziel);
  const B=schleife(alle,i,j);
  job.bereich=[i*hz/30,j*hz/30]; job.hz=hz; job.meterJeEinheit=faktor;
  job.solltempo=uebertragen(B,job);
  schreibe(job.ziel,B);
}
for(const [ziel,quellen,offen=false] of laeufe){
  const teile=quellen.map(q=>abschnitt(q,offen));
  const job={ziel,offen,art:'Vor',hz:120,ausgabeHz:60,quellen:teile.map(t=>t.info)};
  const B=laufbilder(job,teile);
  laufBeine(B,job);
  liste.push(job);
  schreibe(ziel,B,60,offen);
}
await d.transform(resample(),prune({propertyTypes:[PropertyType.ACCESSOR,PropertyType.ANIMATION_SAMPLER,PropertyType.BUFFER]}),
  dedup({propertyTypes:[PropertyType.ACCESSOR]}),meshopt({encoder:MeshoptEncoder,level:'medium'}));
await io.write(aus,d);
const neu=(await io.read(aus)).getRoot();
if(neu.listAnimations().length!==liste.length||neu.listMeshes().length)throw Error('GLB-Inhalt');
for(const acc of neu.listAccessors())if(!acc.getArray().every(Number.isFinite))throw Error('Nicht endliche Werte');

function messen(R,job){
  const n=R.length-1,dauer=R[n].t,B=R.slice(0,n);
  const F=seiten.map((_,h)=>Object.fromEntries(['ballen','ferse'].map(k=>[k,R.map(r=>r.f[h][k])])));
  const tief=Math.min(...R.flatMap(r=>r.f.map(tiefe))),grenze=tief+mass.toleranz;
  const tempo=aufstandsTempo(F,mass.toleranz);
  const schuebe=[],antritte=[],fehler=[];
  for(const [h,f] of F.entries()){
    const steht=B.map(r=>tiefe(r.f[h])<=grenze);
    antritte.push(tempo===null?[]:steht.flatMap((x,i)=>x&&(!job.offen||i>0)&&!ring(steht,i-1)?[i]:[]));
    for(let i=0;i<n;i++)for(const bahn of [f.ballen,f.ferse]){
      const u=bahn[i],v=bahn[i+1];
      if(Math.max(u.y,v.y)<=grenze){const schub=flach(minus(v,u));
        schuebe.push(schub);
        if(job.offen)fehler.push(schub.distanceTo(new V(0,0,job.weg[i+1])));
        break}
    }
  }
  if(!schuebe.length)throw Error('Keine messbaren Kontakte '+job.ziel);
  const drift=schuebe.reduce((v,u)=>v.add(u),new V()).divideScalar(schuebe.length);
  const soll=job.art?achsen[job.art].clone().multiplyScalar(-job.solltempo*dauer/n):drift;
  const gleiten=Math.max(...(job.offen?fehler:schuebe.map(v=>v.distanceTo(soll))))*1000;
  const naht={},umfang={},winkel=(u,v)=>u.angleTo(v)/grad;
  let ruck=0,knochen,bild;
  for(const k of spuren){
    naht[k]=winkel(R[0].q[k],R[n].q[k]);
    const folge=B.map((r,i)=>r.q[k].clone().invert().multiply(R[i+1].q[k]));
    for(const [i,x] of folge.entries()){
      if(job.offen&&!i)continue;
      const y=winkel(x,ring(folge,i-1));
      if(y>ruck){ruck=y;knochen=k;bild=i}
    }
  }
  for(const k of ['lowerarm_l','lowerarm_r','hand_l','hand_r','Head','Wirbelsaeule']){
    const q=B.map(r=>k==='Wirbelsaeule'?r.w.pelvis.clone().invert().multiply(r.w.spine_03):r.q[k]);
    let max=0;
    for(const [i,x] of q.entries())for(let j=0;j<i;j++)max=Math.max(max,winkel(x,q[j]));
    umfang[k]=max;
  }
  const ausschlag=k=>{
    const werte=B.map(r=>r.p.pelvis[k]);
    return (Math.max(...werte)-Math.min(...werte))*100;
  };
  // Segmentrichtungen in der Welt spiegeln. Die Achsen der lokalen UE-Knochen sind verschieden.
  const gelenke=Object.keys(segmente);
  const bewegung=B.map(r=>Object.fromEntries(seiten.flatMap(s=>gelenke.map(g=>{
    const k=g+'_'+s;
    return [k,minus(r.p[segmente[g]+'_'+s],r.p[k]).normalize()];
  }))));
  const lr=[],zyklus=[];
  for(const [h,starts] of antritte.entries()){
    const s=seiten[h],andere=antritte[1-h];
    const wert=(liste,j,t,k)=>{
      const von=liste[j%liste.length],bis=liste[(j+1)%liste.length];
      return ring(bewegung,Math.round(von+t*(bis>von?bis-von:n+bis-von)))[k];
    };
    for(const [j,start] of starts.entries()){
      if(job.offen&&j+1>=starts.length)continue;
      const paar=andere.findIndex(x=>x>=start);
      for(const g of gelenke)for(let t=0;t<30;t++){
        const u=wert(starts,j,t/30,g+'_'+s);
        if(h===0&&andere.length&&(!job.offen||paar>=0&&paar+1<andere.length)){
          const v=wert(andere,Math.max(0,paar),t/30,g+'_r');
          lr.push(winkel(u,new V(-v.x,v.y,v.z)));
        }
        if(starts.length>1&&(!job.offen||j+2<starts.length))zyklus.push(winkel(u,wert(starts,j+1,t/30,g+'_'+s)));
      }
    }
  }
  if(!antritte.flat().length)for(const r of bewegung)for(const g of gelenke){
    const v=r[g+'_r'];lr.push(winkel(r[g+'_l'],new V(-v.x,v.y,v.z)));
  }
  const knie=R.flatMap(r=>seiten.map(s=>winkel(minus(r.p['calf_'+s],r.p['thigh_'+s]),minus(r.p['foot_'+s],r.p['calf_'+s]))));
  const letzterSchritt=Object.fromEntries(spuren.map(k=>[k,winkel(B.at(-1).q[k],R[0].q[k])]));
  return {...job,dauer,tempo,knieGrad:[Math.min(...knie),Math.max(...knie)],
    luftMm:1000*Math.max(...R.map(r=>Math.min(...r.f.map(tiefe))-boden)),
    beckenHoeheCm:100*mittel(B.map(r=>r.p.pelvis.y)),
    letzterSchritt,letztesBildGrad:Math.max(...Object.values(letzterSchritt)),
    letztesBildCm:B.at(-1).p.pelvis.distanceTo(R[0].p.pelvis)*100,aufstandMProS:drift.multiplyScalar(-n/dauer).toArray(),
    schritteMin:antritte.flat().length*60/dauer,antritte,gleitenMm:gleiten,intervalle:schuebe.length,
    sohleMm:(tief-boden)*1000,nahtGrad:Math.max(...Object.values(naht)),nahtJeKnochenGrad:naht,
    nahtCm:R[0].p.pelvis.distanceTo(R[n].p.pelvis)*100,hubCm:ausschlag('y'),seitCm:ausschlag('x'),
    linksRechtsGrad:lr.length?mittel(lr):null,doppelschritteGrad:zyklus.length?mittel(zyklus):null,
    umfangGrad:umfang,winkelruck:ruck,knochen,bild};
}
const ergebnisse=[messen(idle,{ziel:'Idle',datei:bestand}),messen(gang,{ziel:'Koerper_Gang',datei:bestand}),
  ...liste.map(job=>messen(abtasten(neu,job.ziel,job.ausgabeHz),job))];

const neue=ergebnisse.slice(2);
for(const r of neue){
  if(r.ausgabeHz)continue; // Variable Wegstrecken werden unten gesondert geprüft.
  if(r.nahtGrad>.01||r.nahtCm>.01||r.knieGrad[0]<1||r.gleitenMm>=5||
    Math.abs((r.tempo??0)-r.solltempo)>.005||r.aufstandMProS.reduce((u,x,i)=>u+x*achsen[r.art].getComponent(i),0)<-.001)
    throw Error('Kontakt, Richtung, Knie oder Naht prüfen '+r.ziel);
}
// Vom GLB zurück zu Weltorten. Gegen die unverblendeten BVH-Orte
// vergleichen, damit auch der Fehler der beiden Schnitte sichtbar bleibt.
function abweichung(B,R){
  const rumpf=p=>minus(p.neck_01,p.pelvis).angleTo(hoch)/grad;
  const knie=(p,s)=>richtung(p,'thigh',s).angleTo(richtung(p,'calf',s))/grad;
  const fehler={knie:[],oberschenkel:[],rumpf:[]};
  for(const [i,{quelle:p}] of B.entries()){
    const q=R[i].p;
    fehler.rumpf.push(Math.abs(rumpf(p)-rumpf(q)));
    for(const s of seiten){
      fehler.knie.push(Math.abs(knie(p,s)-knie(q,s)));
      fehler.oberschenkel.push(richtung(p,'thigh',s).angleTo(richtung(q,'thigh',s))/grad);
    }
  }
  return Object.fromEntries(Object.entries(fehler).map(([k,v])=>[k,{mittel:mittel(v),max:Math.max(...v)}]));
}
function zeiten(K,hz,offen){
  const n=K.length-Number(offen),A=K.slice(0,n);
  const anzahl=h=>A.filter(x=>x[h]).length;
  return {links:anzahl(0)/hz,rechts:anzahl(1)/hz,kontakt:A.filter(x=>x.some(Boolean)).length/hz,
    flug:A.filter(x=>!x.some(Boolean)).length/hz};
}
const lauf=abtasten(neu,'Auf_Lauf',60).slice(0,-1);
function anschluss(R,start){
  const kosten=lauf.map((_,i)=>{
    let summe=0;
    for(let j=0;j<4;j++){
      const h=start?j:j-3;
      const p=R[start?h:R.length-1+h].p,q=ring(lauf,i+h).p;
      for(const s of seiten)for(const k of Object.keys(segmente)){
        summe+=richtung(p,k,s).angleTo(richtung(q,k,s))**2*(k==='thigh'||k==='calf'?3:1);
      }
    }
    return summe;
  });
  return kosten.indexOf(Math.min(...kosten))/lauf.length;
}
for(const r of neue.filter(x=>x.ausgabeHz)){
  const R=abtasten(neu,r.ziel,60),B=referenzen.get(r.ziel);
  if(R.length!==B.length+Number(!r.offen))throw Error('Bildzahl '+r.ziel);
  r.abweichungGrad=abweichung(B,R);
  r.aufnahmeSekunden=zeiten(r.quellen.flatMap(q=>q.kontakt120).slice(0,2*(R.length-1)+Number(r.offen)),120,r.offen);
  r.clipSekunden=zeiten(R.map(t=>t.f.map(f=>tiefe(f)<=boden+mass.toleranz)),60,true);
  r.knieruckGrad=Math.max(...seiten.flatMap(s=>R.slice(r.offen?1:0,-1).map((t,j)=>{
    const i=r.offen?j+1:j;
    const k='calf_'+s;
    const vor=R[i?i-1:R.length-2];
    return vor.q[k].clone().invert().multiply(t.q[k]).angleTo(t.q[k].clone().invert().multiply(R[i+1].q[k]))/grad;
  })));
  if(r.offen){
    r.phase=anschluss(R,r.ziel==='Auf_Abstoppen');
    for(const k of ['nahtGrad','nahtCm','nahtJeKnochenGrad','letztesBildGrad','letztesBildCm','letzterSchritt'])r[k]=null;
  }
  if(r.gleitenMm>=5||r.knieGrad[0]<5.9||r.nahtGrad>.01||r.nahtCm>.01||
    (!r.offen&&Math.abs(r.tempo-r.solltempo)>.005))throw Error('Lauf prüfen '+r.ziel);
}
for(const {ziel,R} of vergleich){
  const r=messen(R,{ziel,datei:bestand,ausgabeHz:60});
  r.clipSekunden=zeiten(R.map(t=>t.f.map(f=>tiefe(f)<=boden+r.sohleMm/1000+mass.toleranz)),(R.length-1)/r.dauer,true);
  ergebnisse.push(r);
}
const sicherung=ordner+'vor-auftrag2.glb';
let regression;
if(existsSync(sicherung)){
  const alt=(await io.read(sicherung)).getRoot();
  regression={clips:alt.listAnimations().length,orte:0,maxMm:0};
  for(const clip of alt.listAnimations()){
    const name=clip.getName(),A=abtasten(alt,name),B=abtasten(neu,name);
    if(A.length!==B.length||A.at(-1).t!==B.at(-1).t)throw Error('Dauer '+name);
    for(const [i,r] of A.entries())for(const k of spuren){
      regression.orte++;
      regression.maxMm=Math.max(regression.maxMm,r.p[k].distanceTo(B[i].p[k])*1000);
    }
  }
  if(regression.maxMm>.01)throw Error('Abweichung Altclips '+regression.maxMm);
}
const protokoll=JSON.stringify({boden,regression,ergebnisse},(_,x)=>{
  if(typeof x==='number'&&!Number.isFinite(x))throw Error('Ungültiger Messwert');
  return x;
},2);
writeFileSync(ordner+'messung.json',protokoll+'\n');

const format=(x,n=1)=>x==null?'–':x.toFixed(n).replace('.',',');
const paar=(x,y)=>format(x)+' / '+format(y);
const tabelle=(kopf,zeile,zeilen=ergebnisse)=>[
  '| '+kopf.join(' | ')+' |','|'+kopf.map(()=>'---').join('|')+'|',
  ...zeilen.map(r=>'| '+[r.ziel,...zeile(r)].join(' | ')+' |')
].join('\n');
const spitze=[...neue].sort((a,b)=>b.winkelruck-a.winkelruck)[0];
const bericht=[
  '# Aufnahmen auf dem Held-Skelett',
  'Mit `node tools/aufnahmeclips.mjs` aus dem Repo-Stamm erzeugt. '+neue.length+
  ' Clips, davon drei CMU-Clips mit 60 Hz und die übrigen mit 30 Hz. NodeIO hat die Meshopt-GLB zurückgelesen und alle Accessor-Werte auf Endlichkeit geprüft. Die vier Bestandsclips dienen nur dem Vergleich.',
  '## Bodenkontakt und Schnitt',
  tabelle(['Clip','Quelle · Bilder','s','m/s','Schritte/min','Gleiten mm','Sohle mm','Naht ° / cm','Letzter Schritt ° / cm'],r=>[
    r.quellen?r.quellen.map(q=>q.datei.split('/').at(-1)+' '+q.bereich.join('–')).join(' + '):r.bereich?r.datei.split('/').at(-1)+' '+r.bereich.join('–'):'held-clips.glb komplett',
    format(r.dauer,2),format(r.tempo,2),format(r.schritteMin),format(r.gleitenMm,4),format(r.sohleMm,2),
    format(r.nahtGrad,3)+' / '+format(r.nahtCm,3),paar(r.letztesBildGrad,r.letztesBildCm)]),
  'Bereiche zählen ab 0 bis ausschließlich zur zweiten Zahl. Bei 100style gilt folgende Regel. Die letzten acht Bilder blenden zusätzlich den Vorlauf unmittelbar vor dem Start ein (0,267 s). Naht vergleicht Endschlüssel und Anfang. Der letzte Schritt vergleicht das letzte eigenständige Bild mit Bild 0. Winkel jeweils als Maximum, Strecke am Becken. Einzelwerte je Knochen in messung.json.',
  'Sohlenmodell und aufstandsTempo aus src/figur/fortbewegung.ts mit '+format(mass.toleranz*1000)+' mm Toleranz. Boden ist das Sohlenminimum von Koerper_Gang ('+format(boden*1000,3)+' mm über dem Ursprung). Sohle ist das Minimum relativ dazu. Für zwei benachbarte Bilder im Kontakt zählt zuerst der Ballen, sonst die Ferse. Gleiten ist die größte horizontale Abweichung vom Sollweg pro Bild, im Bestand vom mittleren Aufstandsweg. Ein Strich beim Tempo bedeutet keinen messbaren Gang über 0,2 m/s. Schritte zählen Kontaktanfänge beider Füße im laufenden Zyklus.',
  '## Bewegung',
  tabelle(['Clip','Hub / seitlich cm','Knie min–max °','L/R °','Zyklen °','Ellbogen L/R °','Hand L/R °','Kopf °','Rücken °','Ruck °/Bild²'],r=>{
    const u=r.umfangGrad;
    return [paar(r.hubCm,r.seitCm),r.knieGrad.map(x=>format(x)).join('–'),format(r.linksRechtsGrad),format(r.doppelschritteGrad),
      paar(u.lowerarm_l,u.lowerarm_r),paar(u.hand_l,u.hand_r),format(u.Head),format(u.Wirbelsaeule),format(r.winkelruck)+' '+r.knochen];
  }),
  'Beckenwerte sind Spannweiten. Kniebeugung zählt ab dem gestreckten Bein. Gelenkumfang ist der größte Winkel zwischen zwei lokalen Drehungen, beim Rücken zwischen Becken und spine_03. Ruck bezeichnet die größte Änderung des Drehschritts zwischen zwei aufeinanderfolgenden Intervallen einschließlich der Naht.',
  'L/R mittelt die Winkel zwischen gespiegelten Segmentrichtungen von Oberarm, Unterarm, Oberschenkel, Unterschenkel und Fuß. Im Stand zeitgleich, sonst ab jeweiligem Auftritt an 30 Phasen pro Doppelschritt. Zyklen vergleicht gleichseitig aufeinanderfolgende Doppelschritte. Bei weniger als zwei steht ein Strich. Auch der Bestand ist nach diesem Maß über alle fünf Segmente nicht exakt spiegelgleich.',
  '## CMU · Lauf und Übergänge',
  tabelle(['Clip','Kontakt Aufnahme / GLB s','Flug Aufnahme / GLB s','Knie °','Oberschenkel °','Rumpf °','Knieruck °/Bild²'],r=>{
    const zeit=k=>format(r.aufnahmeSekunden?.[k],3)+' / '+format(r.clipSekunden[k],3);
    return [zeit('kontakt'),zeit('flug'),...['knie','oberschenkel','rumpf'].map(k=>{
      const w=r.abweichungGrad?.[k];return w?format(w.mittel,2)+' / '+format(w.max,2):'–';
    }),format(r.knieruckGrad)];
  },ergebnisse.filter(r=>r.clipSekunden)),
  'Kontakt und Flug sind Gesamtdauern je Clip. Doppelstütze zählt einmal. Links und rechts stehen separat in messung.json. Die Aufnahme liefert eine Schätzung ohne Kraftplatte. Pro Fuß zählen Knöchel minus 6 cm und ToeBase. Der tiefere Punkt muss unter 6,8 cm liegen. Einer der Punkte höchstens 2,5 cm über diesem Minimum muss sich in der Welt langsamer als 0,78 m/s bewegen (Differenz über bis zu vier Quellintervalle, auf Beinlänge des Helden skaliert). Die engen Grenzen erfassen vor allem die ruhige Stützphase und können den Flug überschätzen. Im Clip zählt der gemessene Sohlenabstand nach Rücklesen. Das 60-Hz-Raster und verworfene isolierte Kontaktbilder erklären Zeitunterschiede.',
  'Winkel als Mittel / Maximum der absoluten Abweichung über jedes ausgegebene Bild gegen die unverblendeten Gelenkorte der Aufnahme in Laufrichtung. Knie und Oberschenkel umfassen beide Seiten. Gemessen werden die Beugung, der räumliche Winkel zwischen den Oberschenkelrichtungen und die Neigung Becken–Hals gegen die Vertikale. Knieruck misst die Änderung der lokalen Drehschritte am Unterschenkel.',
  'Bild 0 wurde auf seitlich gestreckte Oberarme, senkrechte Oberschenkel und identischen Startort geprüft und ausgeschlossen. CMU liefert 120 Hz und 0,0564444 m je Einheit. Das Verhältnis der linken Beinlängen skaliert die Orte. Die T-Pose kalibriert Weltrotationen sowie Arm-, Bein- und Fußrichtungen. Die Wirbelkette richtet den Hals auf die gemessene Rumpfachse aus. Oberkörper, Kopf, Hände und Becken bleiben außerhalb der Schnitte ungefiltert. Finger stammen aus Idle.',
  'Auf_Lauf enthält zwei Doppelschritte. Jeder Schnitt mischt zwölf Bilder (0,20 s, sieben davor und fünf ab Schnitt) mit dem benachbarten Take. Auf_Sprint entsteht mit --sprung aus CMU 104_53. Die falsch beschrifteten 141_01, 141_02, 143_01 und 143_02 haben 60 Hz und zeigen Trab.',
  'Die Fußneigung folgt der Aufnahme. Der tiefere Sohlenpunkt bestimmt den Auftritt. Die IK optimiert den Anker je Kontakt und einen konstanten Höhenversatz pro Clip auf die gemessene Beinbeugung. Im Flug gibt es keine Bindung oder zusätzliche Beckenabsenkung. Die Korrektur klingt über bis zu sieben Bilder aus. Freie Sohlen erhalten 7 mm Mindestabstand, die Beine mindestens 1,2 mm Streckreserve. Eine leichte Glättung (1:2:1) betrifft nur Zehen und freie Ober- und Unterschenkel zwischen kontaktfreien Nachbarbildern.',
  ...neue.filter(r=>r.offen).map(r=>r.ziel+' bewegt sich von '+format(r.weg[1]*60,2)+' auf '+format(r.weg.at(-1)*60,2)+' m/s (erstes und letztes Intervall), insgesamt '+format(r.weg.reduce((a,b)=>a+b,0),3)+' m. Anschluss '+(r.ziel==='Auf_Anlauf'?'am Ende':'am Anfang')+' bei Phase '+format(r.phase,5)+' von Auf_Lauf.'),
  'Die Übergänge sind offen. weg[i] in messung.json ist der Vorwärtsweg in Metern seit dem vorherigen Bild, weg[0] = 0. Nur die entnommene Bahn wird über 25 Quellbilder gemittelt. Gleiten wird gegen das jeweilige Intervall geprüft. Das Tabellentempo ist die Messung am Fuß einschließlich der Standzeiten. Die Phase liegt zwischen 0 und 1 über beide Doppelschritte, bestimmt über vier benachbarte Posen mit dreifachem Gewicht der Beinrichtungen. Sie ist eine Annäherung. Der tiefe Bremsschritt in 127_05 führt zu einem großen Hub und zur größten Abweichung der Kniebeugung. Die Anschlussposen sind nicht identisch.',
  regression?'Gegen vor-auftrag2.glb wurden '+regression.clips+' Clips bei 30 Hz einschließlich Endschlüssel verglichen. Größte Abweichung an '+regression.orte+' Gelenkorten einschließlich Fingern '+format(regression.maxMm,6)+' mm.':'Keine Vergleichsdatei vor-auftrag2.glb verfügbar.',
  '## Verfahren für 100style',
  'Die Ruhearme des Ziels liegen bereits im T. Die Schulterlinie und der Fuß des Bestands ergeben links −X und vorwärts −Z. Die Weltrotation gegen die BVH-Ruhe wird auf die ausgerichtete Zielruhe gesetzt. Beinlängen skalieren die Verschiebung. Finger folgen Idle, Bild 0. Die Richtung der seitlichen Bewegung wird gegen die Schultern geprüft.',
  'Automatische Auswahl nach Richtung, Tempo, Pose und Geschwindigkeitsanschluss. Nur Kurs und Weg werden über 1,07 s, seitlich 1,27 s gemittelt. Knöchel- und Zehendrehung sowie die freie Fußbahn verwenden drei Bilder mit Gewichten 1:2:1. Kontakt folgt Höhe und Drift mit Mehrheitsentscheid über fünf Bilder. Die IK setzt den tragenden Punkt fest, blendet über die Schwungphase aus und senkt das Becken für 1,2 mm Streckreserve weich ab. Die freie Sohle hat mindestens 6,5 mm Abstand. Oberkörper und Hände bleiben außerhalb der Naht ungefiltert.',
  'Der größte Winkelruck liegt bei '+spitze.ziel+' an '+spitze.knochen+' in Bild '+spitze.bild+' ('+format(spitze.winkelruck)+' °/Bild²). Die Kontaktmessung gilt für die beiden Modellpunkte auf ebenem Boden bei Solltempo. Sie erfasst weder das ganze Schuhnetz noch Mischungen im Spiel. Keine Sichtprüfung in Browser oder Blender.',
  ...['Duck','Kampf'].flatMap(gruppe=>{
    const stand=neue.find(r=>r.ziel==='Auf_'+gruppe+'_Stand');
    const gang=neue.find(r=>r.ziel==='Auf_'+gruppe+(gruppe==='Duck'?'_Gang':'_Vor'));
    return stand&&gang?[gruppe+' hat im Stand '+format(stand.knieGrad[0])+'° Mindestbeugung. Das Becken liegt im Stand im Mittel bei '+format(stand.beckenHoeheCm)+' cm und vorwärts bei '+format(gang.beckenHoeheCm)+' cm. '+(gruppe==='Duck'?'Die Aufnahme richtet sich beim Gehen merklich auf.':'BentKnees ist im Stand stärker gebeugt als eine leichte Kampfhaltung. Die Aufnahme enthält keine Waffenführung.')]:[];
  }),
  '## Wiederholen',
  'liste.json wird bei fehlender Datei angelegt. Pro Eintrag sind bereich als „auto“ oder [Start, Ende] auf dem 30-Hz-Raster mit acht Bildern Vorlauf, art als Stand, Vor, Rueck, L oder R und solltempo in m/s oder „auto“ möglich. Optional überschreibt karte einzelne Zielnamen mit BVH-Namen, etwa `{"pelvis":"hip","thigh_l":"lThigh"}`. Kanalreihenfolge und Bildrate kommen aus der Datei. Die vier CMU-Schnitte stehen gesondert in laeufe mit der Knochenkarte cmu. Jedes zweite Bild wird ausgegeben.'
].join('\n\n');
writeFileSync(ordner+'BERICHT.md',bericht+'\n');
console.log(neue.length,'Clips geprüft, maximales Gleiten in mm:',Math.max(...neue.map(r=>r.gleitenMm)));
}
