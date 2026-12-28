/** D1463. Der Stiel kann beim Öffnen noch quer zwischen den Fingern
 * liegen. Die Hand am Schlüsselbein aus dem Stiel führen, ohne an
 * Handgelenk oder Ellbogen zu drehen oder Knochen zu verlängern. */
import { Matrix4, Quaternion, SkinnedMesh, Vector3, type Object3D } from 'three';
import A from '../../content/anatomie.json';
import type { Kimodoarm } from './kimodoarm.js';

const haut=new Vector3(), achse=new Vector3(), ort=new Vector3(), ziel=new Vector3();
const dreh=new Quaternion(), basis=new Quaternion(), invers=new Matrix4(), zurWaffe=new Matrix4();
const richtungen=Array.from({length:32},(_,i)=>[Math.cos(i*Math.PI/16),Math.sin(i*Math.PI/16)]);

export class Kimodokontakt {
  private readonly netze:{netz:SkinnedMesh;nummern:number[]}[]=[];
  private readonly kanten:number[]=[];
  private readonly punkte:Float64Array;
  constructor(figur:Object3D) {
    let n=0;
    figur.traverse(netz=>{
      if(!(netz instanceof SkinnedMesh) || /Schatten/.test(netz.name)) return;
      const {skinIndex,skinWeight}=netz.geometry.attributes;
      const nummern:number[]=[];
      const nr=new Map<number,number>();
      for(let i=0;i<skinIndex.count;i++) {
        let j=0;
        for(let k=1;k<4;k++) if(skinWeight.getComponent(i,k)>skinWeight.getComponent(i,j)) j=k;
        const name=netz.skeleton.bones[skinIndex.getComponent(i,j)].name;
        if(/^(thumb|index|middle|ring|pinky)_.*_l$/.test(name)) {
          nr.set(i,2*(n+nummern.length));
          nummern.push(i);
        }
      }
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

  frei(arm:Kimodoarm,waffe:Object3D,radius:number,griff?:Vector3) {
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
    if(griff && Math.hypot(griff.x+ziel.x-ort.x,griff.z+ziel.z-ort.z)>radius) return false;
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
