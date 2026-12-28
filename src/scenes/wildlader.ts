import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { BufferGeometry } from 'three';
import daten from '../../content/wildwuchs.json';

export const WILDPAKET='/wildwuchs-blatt.glb';

/** Gemeinsame Einrichtung für useLoader und die Prüfung der ausgelieferten GLB. */
export function wildlader(lader:GLTFLoader):void {
  lader.setMeshoptDecoder(MeshoptDecoder);
}

const triebe=new WeakMap<BufferGeometry,BufferGeometry>();

/** Die gebogenen Fächer (tools/baumbau.py) haben drei Querreihen. Beim
 * kleinen Birkentrieb nur einen Ausschnitt derselben 512-Pixel-Kachel
 * abbilden. Die äußerste Reihe liegt um ihre Kantenlänge von der Mitte
 * entfernt. Trieb, Astansatz und Holz-UV der Vorlage bleiben unverändert. */
export function wildlaub(grundnetz:BufferGeometry,variante:number) {
  if(variante!==4 && variante!==6) return grundnetz;
  const alt=triebe.get(grundnetz);
  if(alt) return alt;
  const netz=grundnetz.clone(), {position:p,color,uv}=grundnetz.attributes;
  const ziel=netz.attributes.uv, index=grundnetz.index!;
  const jeMeter=Math.hypot(...daten.blatt3.referenzPx)/(2048*daten.blatt3.zielM);
  const mitte=(x:number)=>(Math.floor(x*4)+.5)/4;
  for(let i=0;i<index.count;i+=3) for(let j=0;j<3;j++) {
    const a=index.getX(i+j), b=index.getX(i+(j+1)%3);
    if(color.getW(a)<.5 || color.getW(b)<.5) continue;
    const u=uv.getX(a), v=uv.getY(a), mu=mitte(u), mv=mitte(v);
    const l=jeMeter*Math.hypot(p.getX(a)-p.getX(b),p.getY(a)-p.getY(b),p.getZ(a)-p.getZ(b));
    if(v===uv.getY(b)) {
      ziel.setX(a,mu+Math.sign(u-mu)*l/2);
      ziel.setX(b,mu+Math.sign(uv.getX(b)-mu)*l/2);
    } else if(u===uv.getX(b)) {
      ziel.setY(a,mv+Math.sign(v-mv)*l);
      ziel.setY(b,mv+Math.sign(uv.getY(b)-mv)*l);
    }
  }
  triebe.set(grundnetz,netz);
  return netz;
}

/** D1724 · Das mittlere Netz der Jungbuche liefert auch die abgestorbenen
 * Stämme. Keine Karte aus der lebenden Krone darf im Schattenpass bleiben. */
const gerippe=new WeakMap<BufferGeometry,BufferGeometry>();
export function duerrstaender(quelle:BufferGeometry) {
  const alt=gerippe.get(quelle);
  if(alt) return alt;
  const g=quelle.clone(), holz:number[]=[];
  const farbe=g.attributes.color, index=g.index!;
  for(let i=0;i<index.count;i+=3) {
    if(farbe.getW(index.getX(i))<.5) holz.push(index.getX(i),index.getX(i+1),index.getX(i+2));
  }
  g.setIndex(holz);
  gerippe.set(quelle,g);
  return g;
}
