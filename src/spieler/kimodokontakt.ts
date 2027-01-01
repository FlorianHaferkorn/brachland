/** D1463. Der Stiel kann beim Öffnen noch quer zwischen den Fingern
 * liegen. Die Hand am Schlüsselbein aus dem Stiel führen, ohne an
 * Handgelenk oder Ellbogen zu drehen oder Knochen zu verlängern. */
import { Matrix4, Mesh, Quaternion, SkinnedMesh, Vector3, type Object3D } from 'three';
import A from '../../content/anatomie.json';
import type { Kimodoarm } from './kimodoarm.js';

const haut=new Vector3(), achse=new Vector3(), ort=new Vector3(), ziel=new Vector3();
const dreh=new Quaternion(), basis=new Quaternion(), invers=new Matrix4(), zurWaffe=new Matrix4();
const hebel=new Vector3(), hinten=new Vector3(), bindung=new Matrix4();
const richtungen=Array.from({length:32},(_,i)=>[Math.cos(i*Math.PI/16),Math.sin(i*Math.PI/16)]);

export class Kimodokontakt {
  private readonly daumen:{netz:SkinnedMesh;nummern:number[]}[]=[];
  private readonly rumpf:{netz:SkinnedMesh;nummern:number[]}[]=[];
  private readonly netze:{netz:SkinnedMesh;nummern:number[]}[]=[];
  private readonly kanten:number[]=[];
  private readonly punkte:Float64Array;
  constructor(figur:Object3D) {
    let n=0;
    figur.traverse(netz=>{
      if(!(netz instanceof SkinnedMesh) || /Schatten/.test(netz.name)) return;
      const {skinIndex,skinWeight}=netz.geometry.attributes;
      const nummern:number[]=[],rumpf:number[]=[],daumen:number[]=[];
      const nr=new Map<number,number>();
      for(let i=0;i<skinIndex.count;i++) {
        let j=0;
        for(let k=1;k<4;k++) if(skinWeight.getComponent(i,k)>skinWeight.getComponent(i,j)) j=k;
        const name=netz.skeleton.bones[skinIndex.getComponent(i,j)].name;
        if(/^thumb_.*_r$/.test(name)) daumen.push(i);
        if(/^(pelvis|spine_0[123]|thigh_r|calf_r)$/.test(netz.skeleton.bones[skinIndex.getX(i)].name)) rumpf.push(i);
        if(/^(thumb|index|middle|ring|pinky)_.*_l$/.test(name)) {
          nr.set(i,2*(n+nummern.length));
          nummern.push(i);
        }
      }
      if(rumpf.length) this.rumpf.push({netz,nummern:rumpf});
      if(daumen.length) this.daumen.push({netz,nummern:daumen});
      if(!nummern.length) return;
      this.netze.push({netz,nummern});
      const index=netz.geometry.index;
      if(index) for(let i=0;i<index.count;i+=3) for(let j=0;j<3;j++) {
        const a=nr.get(index.getX(i+j)), b=nr.get(index.getX(i+(j+1)%3));
        if(a!==undefined && b!==undefined && a<b) this.kanten.push(a,b);
      }
      n+=nummern.length;
    });
    this.punkte=new Float64Array(2*n+this.kanten.length);
  }

  /** Am gepackten Rig ist die Daumenkuppe teilweise an den Unterarm
   * gebunden. Beim Ausholen verändert deshalb schon die Handdrehung
   * die lichte Weite der Faust. Den Griff nur um den Fehlbetrag rücken. */
  klinge(arm:Kimodoarm,waffe:Object3D) {
    arm.elle.b.updateWorldMatrix(true,true);
    invers.copy(waffe.matrixWorld).invert();
    const r=A.waffenarm.radius.klinge-A.waffenarm.eindringen;
    let d=r;
    for(const {netz,nummern} of this.daumen) {
      zurWaffe.copy(netz.bindMatrixInverse).invert().premultiply(invers);
      for(const i of nummern) {
        netz.getVertexPosition(i,haut).applyMatrix4(zurWaffe).setY(0);
        if(haut.lengthSq()<d*d) {
          ort.copy(haut);
          d=haut.length();
        }
      }
    }
    if(d<r)waffe.position.sub(ort.setLength((r-d+1e-8)*waffe.scale.y).applyQuaternion(waffe.quaternion));
  }

  /** Stützebene des verformten Rumpfs einschließlich des rechten
   * Beins. Abstand zur Schulter auf der Querachse in Metern. */
  aussen(quer:Vector3,schulter:Vector3) {
    let rand=-Infinity;
    for(const {netz,nummern} of this.rumpf) {
      invers.copy(netz.bindMatrixInverse).invert();
      for(const i of nummern)
        rand=Math.max(rand,netz.getVertexPosition(i,haut).applyMatrix4(invers).dot(quer));
    }
    return rand-schulter.dot(quer);
  }

  /** Nach dem Anlegen kann die hintere Jackenkante noch über die
   * Trennebene ragen. Der Arm behält seine Raumlage ab Schlüsselbein.
   * Nur der an der Brust gebundene Anteil der Ecke schwenkt relativ
   * zu dieser Achse. Die Hautgewichte kommen aus dem gepackten Netz. */
  brustwinkel(arm:Kimodoarm,waffe:Object3D,quer:Vector3) {
    let rand=Infinity;
    waffe.traverse(o=>{
      if(!(o instanceof Mesh)) return;
      const p=o.geometry.attributes.position;
      for(let i=0;i<p.count;i++)
        rand=Math.min(rand,haut.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).dot(quer));
    });
    rand-=A.waffenarm.eindringen;
    const brust=arm.blatt.b.parent!;
    ort.setFromMatrixPosition(arm.blatt.b.matrixWorld);
    hinten.set(-quer.z,0,quer.x);
    let winkel=0;
    for(const {netz,nummern} of this.rumpf) {
      const {skinIndex,skinWeight}=netz.geometry.attributes;
      const k=netz.skeleton.bones.findIndex(knochen=>knochen===brust);
      if(k<0)continue;
      invers.copy(netz.bindMatrixInverse).invert();
      bindung.multiplyMatrices(brust.matrixWorld,netz.skeleton.boneInverses[k]).multiply(netz.bindMatrix);
      for(const i of nummern) {
        // Am Jackensaum wirkt der obere Brustwirbel auch als zweiter
        // Einfluss (Ecke 524 der Waldläuferin mit 83/255 Gewicht).
        let spur=0;
        while(spur<4 && skinIndex.getComponent(i,spur)!==k) spur++;
        if(spur===4)continue;
        const gewicht=skinWeight.getComponent(i,spur);
        if(!gewicht)continue;
        const weg=netz.getVertexPosition(i,haut).applyMatrix4(invers).dot(quer)-rand;
        if(weg<=0)continue;
        Mesh.prototype.getVertexPosition.call(netz,i,hebel);
        hebel.applyMatrix4(bindung).sub(ort).multiplyScalar(gewicht);
        const x=hebel.dot(quer),z=hebel.dot(hinten);
        if(x<=0 && z<=0)continue;
        // x cos(w) - z sin(w) = x - weg
        winkel=Math.max(winkel,Math.acos(Math.max(-1,(x-weg)/Math.hypot(x,z)))-Math.atan2(z,x));
      }
    }
    return winkel;
  }

  /** Beim Ziehen ist die Hand noch unterwegs zum Fotogriff.
   * Die innere Kante am geladenen Modell bestimmen. Nur den fehlenden
   * Weg am Schultergelenk ausdrehen, beide Griffpunkte bleiben fest.
   * Rückgabe, ob der Arm dafür noch ausweichen musste. */
  ziehen(arm:Kimodoarm,waffe:Object3D,quer:Vector3) {
    const oben=arm.arm.b;
    oben.getWorldPosition(ort);
    const rand=this.aussen(quer,ort)+A.waffenarm.eindringen;
    waffe.updateWorldMatrix(true,true);
    let winkel=0;
    waffe.traverse(o=>{
      if(!(o instanceof Mesh)) return;
      const p=o.geometry.attributes.position;
      for(let i=0;i<p.count;i++) {
        haut.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).sub(ort);
        const x=haut.dot(quer), y=-haut.y;
        if(x>=rand || y<=0) continue;
        const radius=Math.hypot(x,y);
        winkel=Math.max(winkel,Math.asin(Math.min(1,rand/radius))-Math.atan2(x,y));
      }
    });
    if(winkel>0) {
      achse.set(0,1,0).cross(quer).negate().applyQuaternion(oben.parent!.getWorldQuaternion(basis).invert());
      oben.quaternion.premultiply(dreh.setFromAxisAngle(achse,winkel));
    }
    return winkel>0;
  }

  frei(arm:Kimodoarm,waffe:Object3D,radius:number,griff?:Vector3,weite=radius) {
    // In der Ebene quer zum Stiel die kleinste freie Verschiebung
    // suchen. Für jede Ecke ist die verbotene Menge ein Kreis.
    // Beim Öffnen wandert der nächste Kantenpunkt beim Freiführen
    // über das Glied. Eine halbe Eindringtoleranz Luft lassen.
    const r=radius+(griff?-1:1)*A.waffenarm.eindringen/2;
    const p=this.punkte;
    let n=0, eng=false;
    arm.hand.b.updateWorldMatrix(true,true);
    invers.copy(waffe.matrixWorld).invert();
    for(const {netz,nummern} of this.netze) {
      // Vor dem Rendern kann die inverse Bindung noch vom letzten
      // Bild stammen. Genau die in getVertexPosition benutzte aufheben.
      zurWaffe.copy(netz.bindMatrixInverse).invert().premultiply(invers);
      for(const i of nummern) {
        netz.getVertexPosition(i,haut).applyMatrix4(zurWaffe);
        const {x,z}=haut;
        if(x*x+z*z<r*r) eng=true;
        p[n++]=x; p[n++]=z;
      }
    }
    // Auch das Kanteninnere kann im Stiel liegen, obwohl beide
    // Endpunkte frei sind.
    const k=this.kanten;
    for(let i=0;i<k.length;i+=2) {
      const a=k[i], b=k[i+1];
      const dx=p[b]-p[a],dz=p[b+1]-p[a+1];
      const t=Math.max(0,Math.min(1,-(p[a]*dx+p[a+1]*dz)/(dx*dx+dz*dz || 1)));
      const x=p[a]+t*dx, z=p[a+1]+t*dz;
      if(x*x+z*z<r*r) eng=true;
      p[n++]=x; p[n++]=z;
    }
    if(!eng) return true;
    const blatt=arm.blatt.b, oben=arm.arm.b;
    ort.setFromMatrixPosition(oben.matrixWorld).applyMatrix4(invers)
      .sub(haut.setFromMatrixPosition(blatt.matrixWorld).applyMatrix4(invers));
    const laenge=ort.lengthSq();
    arm.kontaktRaum(waffe);
    let best=Infinity;
    for(const [x,z] of richtungen) {
      let weg=0;
      // Schnitt des Suchstrahls mit den überlappenden Kreisen.
      for(let j=0;j<12;j++) {
        const alt=weg;
        for(let i=0;i<n;i+=2) {
          const a=p[i], b=p[i+1], quer=a*z-b*x;
          const rest=r*r-quer*quer;
          if(rest<=0) continue;
          const mitte=-a*x-b*z;
          if((weg-mitte)**2<rest) weg=mitte+Math.sqrt(rest)+1e-6;
        }
        if(weg===alt || weg*weg>=best) break;
      }
      const dx=ort.x+x*weg, dz=ort.z+z*weg;
      const h=laenge-dx*dx-dz*dz;
      if(h<0) continue;
      // Am selben Strahl gibt es längs des Stiels zwei mögliche
      // Schulterorte. Nur bei Kollision auch den ferneren prüfen.
      const nah=Math.sign(ort.y||1)*Math.sqrt(h);
      for(let i=0;i<2;i++) {
        const dy=i?-nah:nah;
        const schnitt=arm.schnitt(dx-ort.x,dy-ort.y,dz-ort.z);
        const preis=weg*weg+(dy-ort.y)**2+1e6*schnitt*schnitt;
        if(preis<best) {best=preis;ziel.set(dx,dy,dz);}
        if(!schnitt) break;
      }
    }
    if(!Number.isFinite(best)) return false;
    // Eine geschlossene Hand darf nicht neben dem Schaft landen.
    if(griff && Math.hypot(griff.x+ziel.x-ort.x,griff.z+ziel.z-ort.z)>weite) return false;
    // Die fehlende Komponente längs des Schafts folgt aus der
    // Schlüsselbeinlänge. Der Oberarm behält seine Raumdrehung.
    basis.copy(blatt.quaternion).multiply(oben.quaternion);
    achse.copy(ziel).normalize().applyQuaternion(waffe.getWorldQuaternion(dreh))
      .applyQuaternion(blatt.parent!.getWorldQuaternion(dreh).invert());
    ort.copy(oben.position).normalize().applyQuaternion(blatt.quaternion);
    blatt.quaternion.premultiply(dreh.setFromUnitVectors(ort,achse));
    oben.quaternion.copy(blatt.quaternion).invert().multiply(basis);
    return true;
  }
}
