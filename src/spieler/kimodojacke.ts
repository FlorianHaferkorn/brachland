/** D1463 · Nur eine Kante, die durch ein Dreieck der anderen Fläche
 * geht, löst die Korrektur aus. Die Jacke ist am Saum offen, deshalb
 * weder Volumen aus einem Radius noch ein Test auf Sichtbarkeit. */
import { BufferAttribute, MathUtils, Box3, Matrix4, Quaternion, Ray, SkinnedMesh, Vector3, type Object3D } from 'three';
import A from '../../content/anatomie.json';
import { FIGUR, GRAD } from '../figur/werte.js';
import { federSchritt, neueFeder } from '../figur/feder.js';
import { druckformen } from './kleiderfall.js';

type Seite='l'|'r';
type Bindung={knochen:Object3D;lokal:Box3;gewicht:number;punkt:Vector3;formen:{index:number;delta:Vector3}[]};
type Punkt={netz:SkinnedMesh;ort:Vector3;bild:number;beweglich:boolean;bindungen:Bindung[]};
type Flaeche={a:Punkt;b:Punkt;c:Punkt;mitte:Vector3};
type Teil={kasten:Box3;bild:number;beweglich:boolean;kinder?:[Teil,Teil];flaechen:Flaeche[];
  grenzen:{knochen:Object3D;mitte:Vector3;halb:Vector3}[]};

const v=new Vector3(),u=new Vector3(),p=new Vector3(),strahl=new Ray(),kasten=new Box3();
const inverse=new Matrix4();
// Im Baum schließt jeder Kasten die von allen beteiligten Knochen
// mitgeführten Ecken ein. Ihre gewichtete Summe liegt ebenfalls darin.
// Nur in überlappenden Blättern die tatsächlichen Dreiecke auswerten.
function punkt(netz:SkinnedMesh,i:number):Punkt {
  const {geometry:g,bindMatrix,skeleton:{bones,boneInverses}}=netz;
  const {position,skinIndex,skinWeight}=g.attributes;
  const ort=new Vector3().fromBufferAttribute(position,i), min=ort.clone(), max=ort.clone();
  // D923. Die sechs relativen Saumformen dürfen gleichzeitig wirken.
  let beweglich=false;
  for(const form of g.morphAttributes.position??[]) {
    v.fromBufferAttribute(form,i);
    if(!v.lengthSq()) continue;
    min.add(u.copy(v).min(p.setScalar(0)));
    max.add(u.copy(v).max(p));
  }
  const bindungen:Bindung[]=[];
  for(let j=0;j<4;j++) if(skinWeight.getComponent(i,j)>0) {
    const k=skinIndex.getComponent(i,j),knochen=bones[k];
    if(!/^(spine_|pelvis|thigh_|root)/.test(knochen.name)) beweglich=true;
    inverse.multiplyMatrices(boneInverses[k],bindMatrix);
    // Die relative Verformung einmal in den Knochenraum übertragen.
    const punkt=ort.clone().applyMatrix4(inverse);
    const formen:Bindung['formen']=[];
    g.morphAttributes.position?.forEach((form,index)=>{
      v.fromBufferAttribute(form,i);
      if(v.lengthSq()) formen.push({index,delta:v.clone().add(ort).applyMatrix4(inverse).sub(punkt)});
    });
    bindungen.push({knochen,gewicht:skinWeight.getComponent(i,j),lokal:new Box3().set(min,max).applyMatrix4(inverse),
      punkt,formen});
  }
  return {netz,ort,bild:-1,bindungen,beweglich};
}

function baum(flaechen:Flaeche[]):Teil {
  const kaesten=new Map<Object3D,Box3>(), rahmen=new Box3();
  let beweglich=false;
  for(const f of flaechen) {
    rahmen.expandByPoint(f.mitte);
    for(const e of [f.a,f.b,f.c]) {
      beweglich ||= e.beweglich;
      for(const {knochen,lokal} of e.bindungen) {
        const alt=kaesten.get(knochen);
        if(alt) alt.union(lokal); else kaesten.set(knochen,lokal.clone());
      }
    }
  }
  const teil:Teil={kasten:new Box3(),bild:-1,beweglich,grenzen:Array.from(kaesten,([knochen,lokal])=>({
    knochen,mitte:lokal.getCenter(new Vector3()),halb:lokal.getSize(new Vector3()).multiplyScalar(.5)
  })),flaechen};
  if(flaechen.length>6) {
    const {x,y,z}=rahmen.getSize(v),k=x>y && x>z?'x':y>z?'y':'z';
    flaechen.sort((a,b)=>a.mitte[k]-b.mitte[k]);
    const n=flaechen.length>>1;
    teil.kinder=[baum(flaechen.slice(0,n)),baum(flaechen.slice(n))];
    teil.flaechen=[];
  }
  return teil;
}

// Bei der Winkelsuche ändern sich nur die Matrizen ab Schlüsselbein.
let stand=0;
function huelle(t:Teil,bild:number) {
  if(!t.beweglich) bild=stand;
  if(t.bild!==bild) {
    t.bild=bild;
    t.kasten.makeEmpty();
    for(const {knochen,mitte,halb} of t.grenzen) {
      // Das Maximum jeder Koordinate ist die Summe der Absolutbeträge.
      const m=knochen.matrixWorld.elements, {x,y,z}=halb;
      u.set(Math.abs(m[0])*x+Math.abs(m[4])*y+Math.abs(m[8])*z,
        Math.abs(m[1])*x+Math.abs(m[5])*y+Math.abs(m[9])*z,
        Math.abs(m[2])*x+Math.abs(m[6])*y+Math.abs(m[10])*z);
      v.copy(mitte).applyMatrix4(knochen.matrixWorld);
      t.kasten.min.min(p.subVectors(v,u));
      t.kasten.max.max(p.addVectors(v,u));
    }
  }
  return t.kasten;
}
function ort(e:Punkt,bild:number) {
  if(!e.beweglich) bild=stand;
  if(e.bild!==bild) {
    e.bild=bild;
    e.ort.setScalar(0);
    for(const b of e.bindungen) {
      v.copy(b.punkt);
      for(const {index,delta} of b.formen) v.addScaledVector(delta,e.netz.morphTargetInfluences?.[index]??0);
      e.ort.addScaledVector(v.applyMatrix4(b.knochen.matrixWorld),b.gewicht);
    }
  }
  return e.ort;
}
const treffer=new Vector3();
function durch(a:Vector3,b:Vector3,f:Flaeche) {
  strahl.origin.copy(a);
  strahl.direction.subVectors(b,a);
  return !!strahl.intersectTriangle(f.a.ort,f.b.ort,f.c.ort,false,treffer)
    && treffer.distanceToSquared(a)<strahl.direction.lengthSq() && treffer.distanceToSquared(a)>0;
}
function kreuzt(a:Flaeche,b:Flaeche) {
  return durch(a.a.ort,a.b.ort,b)||durch(a.b.ort,a.c.ort,b)||durch(a.c.ort,a.a.ort,b);
}
const stoffBox=new Box3();
function schnitt(arm:Teil,stoff:Teil,bild:number):boolean {
  if(!huelle(arm,bild).intersectsBox(huelle(stoff,bild))) return false;
  if(arm.kinder) return schnitt(arm.kinder[0],stoff,bild)||schnitt(arm.kinder[1],stoff,bild);
  if(stoff.kinder) return schnitt(arm,stoff.kinder[0],bild)||schnitt(arm,stoff.kinder[1],bild);
  for(const f of arm.flaechen) {
    kasten.makeEmpty().expandByPoint(ort(f.a,bild)).expandByPoint(ort(f.b,bild)).expandByPoint(ort(f.c,bild));
    if(!kasten.intersectsBox(stoff.kasten)) continue;
    for(const g of stoff.flaechen) {
      stoffBox.makeEmpty().expandByPoint(ort(g.a,bild)).expandByPoint(ort(g.b,bild)).expandByPoint(ort(g.c,bild));
      if(kasten.intersectsBox(stoffBox) && (kreuzt(f,g)||kreuzt(g,f))) return true;
    }
  }
  return false;
}

const schulter=new Vector3(),elle=new Vector3(),hand=new Vector3(),quer=new Vector3();
const ursprung=new Quaternion(),basis=new Quaternion(),drehung=new Quaternion(),achse=new Vector3();
const blattAlt=new Quaternion(),brustlage=new Quaternion(),bewegung=new Quaternion(),versatz=new Vector3(),schluessel=new Vector3();
const ziel=new Vector3(),lokal=new Quaternion(),bogen=new Quaternion(),drall=new Quaternion();
const einschraenken=(x:number)=>Math.asin(Math.max(-1,Math.min(1,x)));
export const neueLuft=()=>({ziel:0,feder:neueFeder(),ruhe:0});
/** Außenwinkel in Grad. Den größten Bedarf über die Doppelschritte
 * halten, danach lösen. Kritisch gedämpfte Feder, exakt integriert. */
export function schwebe(z:ReturnType<typeof neueLuft>,dt:number,grund:number,bedarf:number,gang=true) {
  const w=FIGUR.kimodo.jacke.luft;
  z.ruhe=bedarf>=z.ziel?0:z.ruhe+dt;
  if(z.ruhe>w.halten) z.ziel=Math.max(grund,z.ziel-w.loesen*dt);
  z.ziel=gang?Math.min(w.max,Math.max(grund,z.ziel,bedarf)):0;
  return federSchritt(z.feder,z.ziel,2*Math.LN2/w.feder,dt);
}

export class Kimodojacke {
  private stoff!:Teil;
  private arme!:Record<Seite,Teil>;
  private readonly brust:Object3D;
  private bild=0;
  bewegung:'tritt'|'rolle'|undefined;
  constructor(private readonly figur:Object3D,private readonly mitDruck=false) {
    this.brust=figur.getObjectByName('spine_03')!;
  }

  private readonly druck:{gewichte:number[];anfang:number}[]=[];

  loese() {
    for(const {gewichte,anfang} of this.druck) gewichte[anfang]=gewichte[anfang+1]=0;
  }

  // D923. Erst den Luftraum zwischen Stoff und Körper ausnutzen.
  // Die Ärmel liegen in der Bindung am ausgestreckten Arm. Die Ecken
  // an den Nähten und aufgenähte Teile folgen derselben Verformung.
  private stoffspiel(netz:SkinnedMesh) {
    const {position,_saum}=netz.geometry.attributes;
    if(!_saum) return;
    const vorhanden=druckformen.get(netz.geometry);
    if(vorhanden!==undefined) {
      this.druck.push({gewichte:netz.morphTargetInfluences!,anfang:vorhanden});
      this.loese();
      return;
    }
    const g=netz.geometry.clone(), {rumpf,aermel}=FIGUR.kimodo.jacke;
    const formen=g.morphAttributes.position??=[];
    const anfang=formen.length;
    const daten=[new Float32Array(3*position.count),new Float32Array(3*position.count)];
    const ruhe=(name:string)=>new Vector3().setFromMatrixPosition(new Matrix4().copy(
      netz.skeleton.boneInverses[netz.skeleton.bones.findIndex(b=>b.name===name)]).invert());
    const achsen=['l','r'].map(s=>[ruhe('upperarm_'+s),ruhe('lowerarm_'+s),ruhe('hand_'+s)]);
    const becken=ruhe('pelvis'),brust=ruhe('spine_03');
    inverse.copy(netz.bindMatrix).invert();
    for(let i=0;i<position.count;i++) {
      if(_saum.getX(i)<.5) continue;
      p.fromBufferAttribute(position,i).applyMatrix4(netz.bindMatrix);
      const j=p.x<0?0:1,[oben,elle,hand]=achsen[j];
      const x=Math.abs(p.x), y=p.y;
      // Bereiche der Armkugel aus feldjacke() im Schnitt.
      const arm=MathUtils.smoothstep(x,.15,.21)*MathUtils.smoothstep(y,1.2,1.28);
      const f=MathUtils.smoothstep(x,0,Math.abs(oben.x)/2)*
        MathUtils.smoothstep(y,becken.y,(brust.y+becken.y)/2)*(1-MathUtils.smoothstep(y,brust.y,oben.y));
      v.set(-p.x,0,brust.z-p.z);
      v.setLength((rumpf+v.length()*FIGUR.kimodo.jacke.mehrweite)*f*(1-arm));
      if(arm) {
        const a=x<Math.abs(elle.x)?oben:elle,b=a===oben?elle:hand;
        const t=MathUtils.clamp((p.x-a.x)/(b.x-a.x),0,1);
        u.copy(a).lerp(b,t).sub(p).setX(0);
        v.addScaledVector(u.setLength(aermel+u.length()*FIGUR.kimodo.jacke.mehrweite),arm);
      }
      if(v.lengthSq()) v.add(p).applyMatrix4(inverse).sub(p.applyMatrix4(inverse)).toArray(daten[j],3*i);
    }
    for(const d of daten) {
      formen.push(new BufferAttribute(d,3));
      g.morphAttributes.normal?.push(new BufferAttribute(new Float32Array(d.length),3));
    }
    g.morphTargetsRelative=true;
    netz.geometry=g;
    const gewichte=netz.morphTargetInfluences??=[];
    gewichte.push(0,0);
    druckformen.set(g,anfang);
    this.druck.push({gewichte,anfang});
  }

  // Nach dem Einhängen von Tasche, Saumformen und Zwischenknochen.
  // Diese Änderungen geschehen in der Szene erst nach dem Konstruktor.
  private vorbereiten() {
    const teile:{jacke:Flaeche[];l:Flaeche[];r:Flaeche[]}={jacke:[],l:[],r:[]};
    this.figur.traverse(netz=>{
      if(!(netz instanceof SkinnedMesh)||/Schatten/.test(netz.name)) return;
      if(this.mitDruck) this.stoffspiel(netz);
      const {index,attributes:{skinIndex,skinWeight,position,_saum}}=netz.geometry;
      if(!index) return;
      const ecken=Array.from({length:position.count},(_,i)=>{
        let k=0;
        for(let j=1;j<4;j++) if(skinWeight.getComponent(i,j)>skinWeight.getComponent(i,k)) k=j;
        const name=netz.skeleton.bones[skinIndex.getComponent(i,k)].name;
        // tools/heldfein.mjs D923. 1 kennzeichnet die Feldjacke,
        // .98 die mitbewegten Aufbauten. Den Ärmel am Arm belassen.
        const teil:keyof typeof teile|undefined=/^(unterarm|lowerarm|hand|thumb|index|middle|ring|pinky)_/.test(name)
          ? name.endsWith('_l')?'l':'r'
          : _saum?.getX(i)>.99 && !name.startsWith('upperarm_')?'jacke':undefined;
        return teil?{...punkt(netz,i),teil}:undefined;
      });
      for(let i=0;i<index.count;i+=3) {
        const a=ecken[index.getX(i)],b=ecken[index.getX(i+1)],c=ecken[index.getX(i+2)];
        if(!a||!b||!c||a.teil!==b.teil||a.teil!==c.teil) continue;
        const teil=a.teil;
        teile[teil].push({a,b,c,mitte:a.ort.clone().add(b.ort).add(c.ort).divideScalar(3)});
      }
    });
    this.stoff=baum(teile.jacke);
    this.arme={l:baum(teile.l),r:baum(teile.r)};
  }

  schneidet(s:Seite) {
    if(!this.arme) this.vorbereiten();
    this.figur.getObjectByName('pelvis')!.updateWorldMatrix(true,true);
    stand=++this.bild;
    return schnitt(this.arme[s],this.stoff,stand);
  }

  private readonly luft={l:neueLuft(),r:neueLuft()};
  /** Der Stoff gibt vor dem Arm nach. Nur einen Kontakt prüfen,
   * der ganze Arm folgt der Feder, ohne Zwischenposen zu probieren. */
  schwebe(s:Seite,dt:number,grund:number,gang:boolean) {
    const z=this.luft[s], w=FIGUR.kimodo.jacke;
    if(!gang && z.feder.x<.02 && z.ziel===0) return;
    const arm=this.brust.getObjectByName('upperarm_'+s)!;
    arm.parent!.getWorldQuaternion(basis);
    // Quer wie im BVH-Vergleich aus der Hüfte. Ein gleichbleibender
    // Außenwinkel lässt damit auch bei gehobenem Arm den vollen
    // Ausschlag in der Sagittalebene stehen.
    const becken=this.figur.getObjectByName('pelvis')!;
    quer.set(-1,0,0).applyQuaternion(becken.getWorldQuaternion(drehung)).setY(0).normalize()
      .applyQuaternion(basis.invert());
    quer.crossVectors(elle.set(0,1,0).applyQuaternion(arm.quaternion),quer).normalize();
    ursprung.copy(arm.quaternion);
    // Wie bei der Hand zwei Eindringtoleranzen für die Übertragung
    // von der Schulter aufs Netz frei lassen.
    const reserve=Math.atan2(2*A.waffenarm.eindringen,arm.getObjectByName('lowerarm_'+s)!.position.length())/GRAD;
    const setze=(grad:number)=>{
      drehung.setFromAxisAngle(quer,(s==='l'?-1:1)*grad*(1-reserve/w.medianGrad)*GRAD);
      arm.quaternion.copy(ursprung).premultiply(drehung);
    };
    setze(z.feder.x);
    let bedarf=0;
    if(gang && this.schneidet(s)) {
      for(const {gewichte,anfang} of this.druck) gewichte[anfang+(s==='l'?0:1)]=1;
      stand=++this.bild;
      // Innerhalb des mittleren Korrekturfensters bleiben. Beim
      // Antritt keine einzelne enge Pose als Dauerhaltung übernehmen.
      if(schnitt(this.arme[s],this.stoff,stand)) bedarf=w.medianGrad;
    }
    setze(schwebe(z,dt,gang?Math.min(grund,w.medianGrad):0,bedarf,gang));
  }

  /** Drehungen von Schlüsselbein und Arm erhalten die Segmentlängen, die Beugung,
   * den Handwinkel und den fest an der Hand sitzenden Griff. */
  frei(s:Seite) {
    if(!this.schneidet(s)) return true;
    if(this.druck.length) {
      const druck=(w:number)=>{
        for(const {gewichte,anfang} of this.druck) gewichte[anfang+(s==='l'?0:1)]=w;
        stand=++this.bild;
        return schnitt(this.arme[s],this.stoff,stand);
      };
      if(!druck(1)) {
        let a=0,b=1;
        for(let i=0;i<5;i++) {
          const m=(a+b)/2;
          if(druck(m)) a=m; else b=m;
        }
        druck(b);
        return true;
      }
    }
    const {drehGrad,medianGrad}=FIGUR.kimodo.jacke;
    const seitlich=FIGUR.kimodo.jacke.seitlich;
    const arm=this.brust.getObjectByName('upperarm_'+s)!;
    const blatt=arm.parent!;
    blattAlt.copy(blatt.quaternion);
    this.brust.getWorldQuaternion(brustlage);
    ursprung.copy(arm.quaternion);
    basis.copy(arm.parent!.getWorldQuaternion(drehung)).invert();
    schulter.setFromMatrixPosition(arm.matrixWorld);
    elle.setFromMatrixPosition(arm.getObjectByName('lowerarm_'+s)!.matrixWorld).sub(schulter);
    hand.setFromMatrixPosition(arm.getObjectByName('hand_'+s)!.matrixWorld).sub(schulter);
    quer.set(s==='l'?1:-1,0,0).transformDirection(this.brust.matrixWorld);
    schluessel.copy(schulter).sub(p.setFromMatrixPosition(blatt.matrixWorld));
    achse.copy(elle).normalize();
    const winkel=drehGrad*GRAD,klein=medianGrad*GRAD;
    const ab=einschraenken(achse.dot(quer));

    const alt=hand.dot(quer);
    const setze=(vor:number,seit:number,drehen:number,vorgriff:number,heben:number)=>{
      bewegung.setFromAxisAngle(v.set(0,1,0).applyQuaternion(brustlage),(s==='l'?-1:1)*vorgriff);
      if(heben) bewegung.premultiply(lokal.setFromAxisAngle(v.set(0,0,1).applyQuaternion(brustlage),(s==='l'?1:-1)*heben));
      versatz.copy(schluessel).applyQuaternion(bewegung).sub(schluessel);
      const querweg=versatz.dot(quer);
      if(Math.abs(querweg)>seitlich) return false;
      seit=Math.min(seit,einschraenken((elle.dot(quer)+seitlich-querweg)/elle.length())-ab);
      ziel.copy(achse).applyAxisAngle(quer,(s==='l'?-1:1)*vor)
        .projectOnPlane(quer).setLength(Math.cos(ab+seit)).addScaledVector(quer,Math.sin(ab+seit));
      bogen.setFromUnitVectors(achse,ziel);
      // Bei Drehung um den Oberarm bewegt sich die Hand auf einem
      // Kreis. Seitenziel auf die nächstliegende Stelle des Kreises
      // begrenzen. Auch am gestreckten Arm keinen Drall erzwingen.
      u.copy(hand).applyQuaternion(bogen);
      const mitte=ziel.dot(u)*ziel.dot(quer), cos=u.dot(quer)-mitte;
      const sin=v.crossVectors(ziel,u).dot(quer);
      const radius=Math.hypot(sin,cos);
      let t=0;
      if(radius>1e-8) {
        const phase=Math.atan2(sin,cos);
        const beta=Math.acos(Math.max(-1,Math.min(1,(alt+drehen-querweg-mitte)/radius)));
        // Bei kleinem Hebel den Arm nicht um seine Längsachse
        // umschlagen lassen, wenn das Seitenziel unerreichbar ist.
        t=Math.max(-winkel,Math.min(winkel,phase-(phase>=0?beta:-beta)));
      }
      drehung.copy(bogen).multiply(drall.setFromAxisAngle(achse,t));
      const d=p.copy(hand).applyQuaternion(drehung).dot(quer)-alt+querweg;
      if(Math.abs(d)>seitlich+1e-7) return false;
      lokal.copy(brustlage).invert().multiply(bewegung).multiply(brustlage);
      blatt.quaternion.copy(blattAlt).premultiply(lokal);
      lokal.copy(basis).multiply(bewegung.invert()).multiply(drehung).multiply(drall.copy(basis).invert());
      arm.quaternion.copy(ursprung).premultiply(lokal);
      return true;
    };
    const schnittBei=(vor:number,seit:number,drall:number,vorgriff:number,heben:number)=>{
      if(!setze(vor,seit,drall,vorgriff,heben)) return true;
      blatt.updateWorldMatrix(false,true);
      return schnitt(this.arme[s],this.stoff,++this.bild);
    };
    // Zuerst nach vorn, dann die Beugeebene um den Oberarm drehen.
    // Bei weiterer Durchdringung muss auch der Ellbogen mitgehen.
    // Nach jedem freien Versuch die Korrektur an die Kontaktgrenze
    // zurücknehmen. Eine Stufe entspricht 1/64 des geprüften Bogens.
    const frei=(vor:number,seit:number,drehen:number,vorgriff:number,heben=0)=>{
      if(schnittBei(vor,seit,drehen,vorgriff,heben)) return false;
      let lo=0,hi=1;
      for(let i=0;i<6;i++) {
        const m=(lo+hi)/2;
        if(schnittBei(vor*m,seit*m,drehen*m,vorgriff*m,heben*m)) lo=m; else hi=m;
      }
      // Bei einem Kontakt nahe am Ellbogen hat die Hand oft noch
      // seitliches Spiel. Ohne den Ellbogen noch einmal zu versetzen,
      // auch diese Restverschiebung bis an den Stoff zurücknehmen.
      let a=0,b=drehen*hi;
      if(b && (seit || vor || vorgriff || heben)) {
        if(!schnittBei(vor*hi,seit*hi,0,vorgriff*hi,heben*hi)) return true;
        for(let i=0;i<6;i++) {
          const m=(a+b)/2;
          if(schnittBei(vor*hi,seit*hi,m,vorgriff*hi,heben*hi)) a=m; else b=m;
        }
      }
      setze(vor*hi,seit*hi,b,vorgriff*hi,heben*hi);
      return true;
    };
    if(this.bewegung==='tritt'||this.bewegung==='rolle') {
      if(frei(klein/3,0,0,0)||frei(0,0,seitlich,0)||frei(0,klein,seitlich,0)||frei(0,2*klein,seitlich,0)||
        frei(0,klein,seitlich,0,winkel)||frei(0,klein,seitlich,0,-winkel)||
        frei(0,2*klein,seitlich,0,-winkel)||frei(0,2*klein,seitlich,0,winkel)||
        frei(2*klein,klein,seitlich,0)||frei(2*klein,2*klein,seitlich,0)||
        frei(2*klein,2*klein,seitlich,0,-winkel)||frei(2*klein,2*klein,seitlich,0,winkel)) return true;
      for(const hub of [0,winkel,-winkel,2*winkel,-2*winkel])
        if(frei(winkel,2*klein,seitlich,0,hub)||frei(-klein,klein,seitlich,0,hub)||
          frei(-2*klein,klein,seitlich,0,hub)) return true;
      for(const hub of [0,winkel,-winkel,2*winkel,-2*winkel])
        if(frei(-klein,2*klein,seitlich,0,hub)||frei(-2*klein,2*klein,seitlich,0,hub)||
          frei(2*klein,2*klein,seitlich,klein,hub)||frei(0,2*klein,seitlich,klein,hub)) return true;
      for(const griff of [-klein,winkel,-winkel,2*winkel])
        for(const hub of [0,winkel,-winkel,2*winkel,-2*winkel])
          if(frei(klein,2*klein,seitlich,griff,hub)||frei(0,2*klein,seitlich,griff,hub)||
            frei(-klein,2*klein,seitlich,griff,hub)||frei(2*klein,2*klein,seitlich,griff,hub)) return true;
    }
    // Zunächst innerhalb der kleineren Stufe der Aufnahmetreue
    // lösen. Erst bei Restkontakt weiter abspreizen und den Vorschub
    // auf Schlüsselbein und Arm verteilen. Der Ansatz bleibt fest.
    if(frei(klein,0,0,0)||frei(0,0,0,klein)||frei(0,0,seitlich,0)||frei(0,klein,seitlich,0)||
      frei(klein,klein,seitlich,0)||frei(klein,klein,seitlich,klein)||
      frei(0,winkel,seitlich,0)||frei(klein,winkel,seitlich,klein)||
      frei(klein,winkel,seitlich,klein,-winkel)||frei(klein,winkel,seitlich,klein,winkel)||
      frei(0,winkel,seitlich,winkel)||frei(klein,winkel,seitlich,winkel)||
      frei(0,winkel,seitlich,2*winkel)||frei(klein,winkel,seitlich,2*winkel)||
      frei(0,0,0,winkel)||frei(0,0,seitlich,winkel)||
      frei(winkel,0,seitlich,winkel)||frei(winkel,winkel,seitlich,winkel)||
      frei(winkel,winkel,seitlich,2*winkel)) return true;
    // Bei einseitiger Bewegung dreht sich das Schlüsselbein um den
    // Brustansatz, die Schulterlinie um die gesamte Schulterbreite.
    for(const hub of [-winkel,winkel,-2*winkel,2*winkel]) {
      if(frei(winkel,winkel,seitlich,winkel,hub)||frei(0,winkel,seitlich,0,hub)||
        frei(winkel,winkel,seitlich,2*winkel,hub)) return true;
    }
    // Klemmt die Hand hinter dem Saum, kann Vorziehen den Schnitt
    // vertiefen. Am selben Kontakt auch nach hinten abrollen.
    for(const griff of [0,-klein,klein,-winkel,winkel,-winkel*1.5])
      for(const hub of [0,-winkel,winkel,-2*winkel,2*winkel])
        for(const vor of [-klein,-2*klein,-(winkel+2*klein)/2,0,klein])
          if(frei(vor,2*klein,seitlich,griff,hub)||frei(vor,klein,seitlich,griff,hub)||
            frei(vor,0,seitlich,griff,hub)) return true;
    blatt.quaternion.copy(blattAlt);
    arm.quaternion.copy(ursprung);
    return false;
  }
}
