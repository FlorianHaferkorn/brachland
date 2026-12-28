/** D1338/1339 · Gelenkachsen des Spielrigs. +Y längs jedes Segments.
 * Im Raum von root ist +X links, −Y vorwärts und +Z oben. */
import { AnimationClip, Euler, MathUtils, Quaternion as Q, QuaternionKeyframeTrack, Vector3 as V, type Object3D } from 'three';
import { MASSE } from './koerpermass.js';
import { FIGUR, GRAD } from '../figur/werte.js';

const w=FIGUR.kimodo.gelenke;
const x=new V(1,0,0), y=new V(0,1,0);
const um=(v:V,a:number)=>new Q().setFromAxisAngle(v,a);
const kurz=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a));
const drall=(q:Q)=>kurz(2*Math.atan2(q.y,q.w));
const lokal=(q:Q,r:Q)=>q.clone().invert().multiply(r).normalize();

// Identität bis zum Randstreifen, dort tangential in die Asymptote.
// Eingabe und Ausgabe rad, Grenzen wie in figurlaufzeit.json in Grad.
export function weich(a:number,min:number,max:number,rand=3) {
  const b=min*GRAD, h=max*GRAD, r=Math.min(rand*GRAD,(h-b)/2);
  if (!r) return MathUtils.clamp(a,b,h);
  if (a<b+r) return b+r*Math.exp((a-b-r)/r);
  if (a>h-r) return h-r*Math.exp((h-r-a)/r);
  return a;
}

type Lage=Record<string,Q>;
type Ruhe=(name:string)=>Q;
const achse=new V(), hebel=new V(), normal=new V(), dreh=new Q(), alt=new Q();
// Zwei Stäbe, Endpunkt fest. Aus der Länge folgt die Beugung. Die
// Flächennormale muss senkrecht zur Verbindung Hüfte–Knöchel stehen.
// Damit bleibt der Knöchel auch beim Ausrichten des Scharniers am Ort.
export function beinebene(oben:Q,unten:Q,a:number,b:number,rolle=false) {
  const winkel=Math.acos(MathUtils.clamp(1-2*(unten.x**2+unten.z**2),-1,1));
  hebel.copy(y).applyQuaternion(unten).multiplyScalar(b).addScaledVector(y,a).applyQuaternion(oben).normalize();
  achse.copy(x).applyQuaternion(oben);
  const gier=Math.atan2(achse.y,achse.x);
  const ziel=rolle ? gier : weich(gier,-w.ebene,w.ebene,1.5);
  normal.set(Math.cos(ziel),Math.sin(ziel),0);
  if (Math.abs(hebel.z)>.001 && !rolle) normal.z=-normal.dot(hebel)/hebel.z;
  else normal.copy(achse).projectOnPlane(hebel);
  normal.normalize();
  unten.setFromAxisAngle(x,winkel);
  const phase=Math.atan2(b*Math.sin(winkel),a+b*Math.cos(winkel));
  oben.setFromUnitVectors(x,normal);
  achse.copy(y).applyQuaternion(oben);
  const cos=achse.dot(hebel), u=Math.atan2(normal.dot(achse.cross(hebel)),cos);
  oben.multiply(dreh.setFromAxisAngle(x,u-phase));
}

const e=new Euler();
/** Fuß relativ zur Schienbeinachse, erst Auswärtsdrehung, dann
 * Hebung und Kantung. Die Zehe hat nur die Querachse des Mittelfußes. */
export function schuh(fuss:Q,ball:Q,seite:number,ruheF:Q,ruheB:Q,rand=3) {
  e.setFromQuaternion(alt.copy(fuss).multiply(dreh.copy(ruheF).invert()).normalize(),'YXZ');
  e.x=-weich(-e.x,-w.senken,w.heben,rand);
  e.y=-seite*weich(-seite*e.y,0,w.spitze,rand);
  e.z=weich(e.z,-w.seite,w.seite,rand);
  fuss.setFromEuler(e).multiply(ruheF);
  alt.copy(ball).multiply(dreh.copy(ruheB).invert());
  ball.setFromAxisAngle(x,-weich(-kurz(2*Math.atan2(alt.x,alt.w)),0,w.ballen,rand)).multiply(ruheB);
}

export function gelenkfolge(bilder:Lage[],ruhe:Ruhe,laenge:(k:string)=>number,name:string) {
  for(const [j,s] of ['l','r'].entries()) {
    const seite=j?-1:1;
    const [o,u,f,b,a,l,h]=['thigh','calf','foot','ball','upperarm','lowerarm','hand'].map(k=>k+'_'+s);
    const rf=ruhe(f), rb=ruhe(b), rh=ruhe(h);
    // Auf_Lauf: die Kreuzproduktachse von Ober- und Unterarm liegt
    // im Oberarmraum beidseits um 30° gegen X gedreht.
    const basis=um(y,-seite*30*GRAD), scharnier=x.clone().applyQuaternion(basis);
    for(const [i,q] of bilder.entries()) {
      const oben=q.pelvis.clone().multiply(q[o]);
      const fuss=oben.clone().multiply(q[u]).multiply(q[f]);
      const sprung=name.startsWith('Kim_Sprung');
      // Nach dem ersten Landekontakt mischt sich die Beckenlage
      // des Laufs ein. Beim Bau Platz für die gedrehte Stützseite lassen.
      const landung=name===FIGUR.kimodo.sprung.lauf.clip
        ? MathUtils.smoothstep(i/60-FIGUR.kimodo.sprung.lauf.auf,0,.03) : 0;
      beinebene(oben,q[u],laenge(u),laenge(f),name==='Kim_Rolle'||sprung);
      // Bei waagerechtem Schwungbein ist eine reine Drehung um
      // Hüfte–Knöchel singulär. In der Luft darf die Fußbahn mitdrehen.
      if(sprung) {
        const n=x.clone().applyQuaternion(oben), g=Math.atan2(n.y,n.x);
        const rand=w.ebene-.4-3*landung;
        const d=um(new V(0,0,1),weich(g,-rand,rand)-g);
        oben.premultiply(d); fuss.premultiply(d);
      }
      q[o]=lokal(q.pelvis,oben);
      q[f]=lokal(oben.multiply(q[u]),fuss);
      schuh(q[f],q[b],seite,rf,rb,3+3*landung);
      // Beugeebene aus der Richtung zur Hand. Bei nahezu gestrecktem
      // Arm ist sie unbestimmt, dort die Schulter der Aufnahme behalten.
      const v=y.clone().applyQuaternion(q[l]);
      const beugung=y.angleTo(v);
      const n=y.clone().cross(v).applyQuaternion(basis.clone().invert());
      const korrektur=Math.atan2(-n.z,n.x)*MathUtils.smoothstep(beugung,0,18*GRAD);
      // Beim langsamen Absprung die letzte Rückdrehung aus dem
      // Antritt über die Druckphase verteilen (16_07, 60 Hz).
      const langsam=FIGUR.kimodo.sprung.langsam;
      const vorlauf=name===langsam.clip && j ? 17*GRAD*Math.exp(-.5*((i-60*(langsam.ab-langsam.druck*langsam.rate)-5)/7)**2) : 0;
      q[a].multiply(um(y,korrektur-vorlauf));
      q[l]=um(scharnier,weich(beugung,0,w.elle,2));
      // D1351 liest den Drall aus der Handspur. Der Ellbogen bleibt
      // ruhig, die vorhandenen Zwischenknochen übernehmen 50 und 100 %.
      const delta=q[h].clone().multiply(rh.clone().invert());
      const t=drall(delta);
      const hand=new Euler().setFromQuaternion(um(y,-t).multiply(delta),'YXZ');
      const rand=w.hand-5; // Reserve für die vorhandene Handfeder
      hand.x=weich(hand.x,-rand,rand);
      hand.z=weich(hand.z,-rand,rand);
      // Rechte Handfläche zur Lastaufnahme eindrehen. Die kleine
      // Fingerkante allein trägt die erste Stütze nicht (127_24).
      const auf=name==='Kim_Rolle' && j ? 14*GRAD*Math.exp(-.5*((i-40)/4)**2) : 0;
      // Zwei nacheinander ausgeführte Handbeugungen tragen selbst
      // einen kleinen Drall. Vor dem Aufprägen der Zieldrehung abziehen.
      const max=Math.min(w.drall,w.starr)-(name.startsWith('Kim_Auslauf') ? 1 : 0);
      hand.y=0;
      q[h].setFromEuler(hand);
      q[h].premultiply(um(y,weich(t-auf,-max,max)-drall(q[h]))).multiply(rh);
    }
    // Übermäßigen Drall beidseitig auf die Nachbarbilder verteilen.
    // Paralleltransport um die mitbewegte Längsachse, kein Euler-Sprung.
    for(let k=0;k<(name==='Kim_Rolle'||name.startsWith('Koerper_')?100:16);k++) for(let i=1;i<bilder.length;i++) {
      const v=bilder[i-1][a], z=bilder[i][a], t=drall(lokal(v,z));
      const schritt=name==='Kim_Rolle' ? (i<50 ? 1.65 : 2.45) : w.schritt-1;
      const d=Math.max(0,Math.abs(t)-schritt*GRAD)*Math.sign(t)/2;
      if(d) { v.multiply(um(y,d)); z.multiply(um(y,-d)); }
    }
  }
}

// Eigene Ärmelbahn nur für die freie Bewegung. Im Raum der Wurzel
// dem Vor-/Rückwinkel der Aufnahme folgen. Beide Schlüsselbeine bleiben
// stehen. Die Clipbank ist für beide Figuren geteilt, der kurze Oberarm
// der Waldläuferin bestimmt die Reserve für den Ärmel.
function armfreiheit(bilder:Lage[],rig:Object3D,name:string) {
  const m=MASSE.w, kn=(k:string)=>rig.getObjectByName(k)!;
  const lauf=name==='Kim_Lauf'||name==='Kim_Trab';
  const wende=name==='Kim_Links'||name==='Kim_Rechts';
  const sprint=name==='Kim_Sprint', zyklus=lauf||sprint;
  const antritt=name.startsWith('Kim_Antritt');
  const gewicht=(i:number)=>name.startsWith('Kim_An') ? MathUtils.smoothstep(i,0,antritt?50:20) : 1;
  const h=FIGUR.kimodo.aermel;
  const bahn=lauf?h.lauf:wende?h.wende:sprint?h.sprint:name.startsWith('Kim_Auslauf')?h.halt:h.wechsel;
  for(const [i,q] of bilder.entries()) {
    const brust=q.pelvis.clone().multiply(q.spine_01).multiply(q.spine_02).multiply(q.spine_03);
    const schultern=['l','r'].map(s=>{
      const c='clavicle_'+s, a='upperarm_'+s, l='lowerarm_'+s;
      const basis=brust.clone().multiply(q[c]);
      const ort=kn(c).position.clone().applyQuaternion(brust).add(kn(a).position.clone().applyQuaternion(basis));
      return {a,l,basis,ort};
    });
    const [links,rechts]=schultern.map(b=>b.ort);
    const halb=links.distanceTo(rechts)/2;
    const mitte=links.clone().lerp(rechts,.5);
    for(const [j,{a,l,basis,ort}] of schultern.entries()) {
      const s=j?-1:1, arm=basis.clone().multiply(q[a]), v=y.clone().applyQuaternion(arm);
      const original=v.clone(), schulter=ort.sub(mitte);
      const hinten=(schulter.y+m.oberarm*v.y)/halb;
      // Erst am Rumpf vorbeiführen, dann im Rückschwung öffnen.
      const rueck=lauf ? .18*MathUtils.smoothstep(hinten,.3,.64)+.82*MathUtils.smoothstep(hinten,.89,1.24)
        : MathUtils.smoothstep(hinten,.7,1.3);
      const ziel=MathUtils.lerp(...bahn,rueck);
      let seit=weich(Math.asin((halb*ziel-s*schulter.x)/m.oberarm),0,wende?h.wendeGrad:h.abGrad);
      if(wende) {
        // Setzung am Wendeclip in s. Die Seitenneigung baut sich bis
        // zum Gegenkurs auf. Die Arme nehmen 8° davon zurück. Um die
        // beiden Stützen enger führen (Standardabweichung 90/105 ms).
        const innen=(name==='Kim_Links'?1:-1)*s;
        const t=i/60;
        const quer=MathUtils.smoothstep(t,1.32,1.62)*(1-MathUtils.smoothstep(t,1.62,1.99));
        seit+=GRAD*(innen*8*quer-4*Math.exp(-.5*((t-1.32)/.09)**2)
          -2*Math.exp(-.5*((t-.43)/.105)**2));
      }
      if(antritt) {
        // Übergang von 143_03 in Auf_Lauf. Den weit nach oben
        // reichenden Ellbogen über den dritten Aufsatz zurückführen.
        const ende=MathUtils.smoothstep(i,60,92);
        const bogen=Math.atan2(v.y,-v.z);
        v.applyAxisAngle(x,ende*(weich(bogen,-110,h.rueckGrad,8)-bogen));
        seit=MathUtils.lerp(seit,Math.min(seit,h.anschlussGrad*GRAD),ende);
      }
      if(sprint) v.applyAxisAngle(x,h.kinnGrad*GRAD*MathUtils.smoothstep(-v.y,0,.4));
      const richtung=v.clone().setX(0).setLength(Math.cos(seit)).setX(s*Math.sin(seit));
      arm.premultiply(new Q().setFromUnitVectors(original,richtung));
      // Durch Drehung um die neue Oberarmachse die Hand nach außen
      // führen. Der Ellbogen bleibt ein Scharnier mit derselben Beugung.
      const unter=y.clone().applyQuaternion(q[l]).applyQuaternion(arm);
      const vor=-m.oberarm*richtung.y-m.unterarm*unter.y;
      const hand=h.hand-h.einzug*MathUtils.smoothstep(vor,.12,.35);
      const hebel=richtung.clone().cross(unter).x;
      const fehlt=(s*(hand-halb*ziel)/m.unterarm-unter.x);
      // Gedämpfter Schritt auf die seitliche Handposition. Bei
      // gestrecktem Arm verschwindet der Hebel. Dämpfung 0,2 als
      // Anteil der Unterarmlänge, Setzung gegen Überdrehen.
      const d=fehlt*hebel/(hebel*hebel+.04);
      const frei=lauf ? h.laufAnteil*(1-MathUtils.smoothstep(vor,.13,.34))
        : antritt ? 1-.65*MathUtils.smoothstep(i,76,106) : 1;
      // Im Sprint den Unterarm schon vor dem Passieren der Hüfte
      // ausdrehen. Ein Nachregeln am fast gestreckten Arm käme zu spät.
      const drehen=sprint ? -s*GRAD*MathUtils.lerp(...h.sprintDrallGrad,MathUtils.smoothstep(hinten,-.9,.8))
        : frei*weich(d,-h.drallGrad,h.drallGrad,8);
      arm.multiply(um(y,drehen));
      q[a].slerp(lokal(basis,arm),gewicht(i));
      if(sprint) {
        const hand=q[j?'hand_r':'hand_l'];
        const unten=arm.multiply(q[l]);
        const finger=y.clone().applyQuaternion(hand);
        const aus=x.clone().multiplyScalar(s).applyQuaternion(unten.invert());
        const neigung=(w.hand-5)*GRAD*(1-MathUtils.smoothstep(vor,.08,.28));
        hand.premultiply(um(finger.cross(aus).normalize(),neigung));
      }
    }
  }
  // Den Drall über Nachbarbilder verteilen, auch über die Naht hinweg.
  for(const a of ['upperarm_l','upperarm_r']) {
    const n=bilder.length-1;
    for(let k=0;k<(name.startsWith('Kim_Auslauf')?32:12);k++) {
      const d=bilder.map((q,i)=>{
        const vor=bilder[i?i-1:zyklus?n-1:0][a], nach=bilder[i<n?i+1:zyklus?1:n][a];
        return (drall(lokal(q[a],vor))+drall(lokal(q[a],nach)))*.25;
      });
      bilder.forEach((q,i)=>q[a].multiply(um(y,d[i]*gewicht(i))));
    }
  }
}

/** Einmal beim Bau der Kimodo-Bank. Eigene Spuren, damit die
 * gemeinsame Aufnahmen-GLB und die übrigen Modi unverändert bleiben. */
export function gelenkclip(c:AnimationClip,rig:Object3D) {
  const frei=/^Kim_(An|Lauf|Trab|Sprint|Aus|Links|Rechts)/.test(c.name);
  const rumpf=/^(spine_0[123]|clavicle_[lr])\.quaternion$/;
  const spuren=c.tracks.filter(t=>frei && rumpf.test(t.name) || /^(pelvis|thigh_[lr]|calf_[lr]|foot_[lr]|ball_[lr]|upperarm_[lr]|lowerarm_[lr]|hand_[lr])\.quaternion$/.test(t.name))
    .map(t=>({name:t.name.split('.')[0],lese:t.InterpolantFactoryMethodLinear(new Float32Array(4))}));
  const n=Math.round(c.duration*60), zeiten=Array.from({length:n+1},(_,i)=>i*c.duration/n);
  const bilder=zeiten.map(t=>Object.fromEntries(spuren.map(({name,lese})=>[name,new Q().fromArray(lese.evaluate(t)).normalize()])));
  const kn=(k:string)=>rig.getObjectByName(k)!;
  const knoten=new Map(spuren.map(({name})=>[name,kn(name)]));
  gelenkfolge(bilder,k=>knoten.get(k)!.quaternion.clone().normalize(),k=>knoten.get(k)!.position.length(),c.name);
  if(frei) armfreiheit(bilder,rig,c.name);
  const neu=new AnimationClip(c.name,c.duration,c.tracks.map(t=>{
    const k=t.name.split('.')[0];
    if(k==='pelvis'||rumpf.test(t.name)||!knoten.has(k)) return t;
    return new QuaternionKeyframeTrack(t.name,zeiten,bilder.flatMap(q=>q[k].toArray()));
  }));
  neu.userData={...c.userData};
  return neu;
}

// Die bestehende Sperre für den Doppelstütz und das Einrollen löst
// ebenfalls mit zwei Knochen. Die Neigung dort im selben Raum prüfen.
export function schuhbindung(figur:Object3D) {
  const seiten=['l','r'].map(s=>{
    const f=figur.getObjectByName('foot_'+s)!, b=figur.getObjectByName('ball_'+s)!;
    return {f,b,rf:f.quaternion.clone().normalize(),rb:b.quaternion.clone().normalize()};
  });
  return (i:number)=>{
    const {f,b,rf,rb}=seiten[i];
    schuh(f.quaternion,b.quaternion,i?-1:1,rf,rb,.2);
  };
}
