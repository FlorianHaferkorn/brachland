/** D576. Konservative Sichtprüfung an den tatsächlich gezeichneten Nahkacheln.
 * Nur für die durchgängige 64-m-Höhenfläche von baueKachelGeometrie. */
import { Box3, Frustum, Matrix4, Vector3 } from 'three';
import type { BufferGeometry, Camera, FrustumArray, InstancedMesh, Mesh, Scene } from 'three';

const BREITE = 64, N = 32, SCHRITT = BREITE/N;
const speicher = new WeakMap<BufferGeometry, Float32Array>();
const aktive = new WeakMap<Scene, Hangprofil>();

// Ein Intervall pro 2-m-Grundzelle enthält auch alle feineren Uferdreiecke.
// Senkrechte Schürzen erweitern das Intervall allenfalls nach unten.
function raster(g: BufferGeometry, x: number, z: number) {
  const alt = speicher.get(g);
  if (alt) return alt;
  const p = g.getAttribute('position'), ind = g.index?.array;
  const h = new Float32Array(N*N*2);
  for (let i=0;i<h.length;i+=2) { h[i]=Infinity; h[i+1]=-Infinity; }
  for (let i=0;i<(ind?.length ?? p.count);i+=3) {
    const a=ind?.[i] ?? i, b=ind?.[i+1] ?? i+1, c=ind?.[i+2] ?? i+2;
    const u=p.getX(a), v=p.getX(b), w=p.getX(c);
    const r=p.getZ(a), s=p.getZ(b), t=p.getZ(c);
    const links=Math.min(u,v,w), rechts=Math.max(u,v,w);
    const hinten=Math.min(r,s,t), vorne=Math.max(r,s,t);
    if (links===rechts || hinten===vorne) continue;
    // Das DEM beginnt auf gebrochenen Meterkoordinaten, die Eckpunkte
    // der GPU sind Float32. Die Strahlbox umfasst zusätzlich 20 mm je Seite.
    const ix=Math.floor(((links+rechts)*.5-x)/SCHRITT), iz=Math.floor(((hinten+vorne)*.5-z)/SCHRITT);
    if (ix<0 || ix>=N || iz<0 || iz>=N || links<x+ix*SCHRITT-.002 || hinten<z+iz*SCHRITT-.002 ||
        rechts>x+(ix+1)*SCHRITT+.002 || vorne>z+(iz+1)*SCHRITT+.002) return;
    const j=2*(ix+iz*N);
    const y0=p.getY(a), y1=p.getY(b), y2=p.getY(c);
    h[j]=Math.min(h[j],y0,y1,y2);
    h[j+1]=Math.max(h[j+1],y0,y1,y2);
  }
  for (let i=0;i<h.length;i+=2) if (!(h[i]<=h[i+1])) return;
  speicher.set(g,h);
  return h;
}

const abstaende = [2,6,12,20,30,42,56,72,90,110];
// Am flach streifenden Ufer können auch kurze Grate das Wasser verdecken.
const uferabstaende = Array.from({length: 56}, (_,i) => 2+2*i);
export class Hangprofil {
  private readonly felder = new Map<number,Float32Array>();
  constructor(private readonly loch?: {z: number}) {}

  private x0 = 0;
  private z0 = 0;

  ergaenze(g: BufferGeometry, x: number, z: number) {
    const h = raster(g,x,z);
    if (!h) return false;
    if (!this.felder.size) { this.x0=x; this.z0=z; }
    const a=(x-this.x0)/BREITE, b=(z-this.z0)/BREITE;
    if (!Number.isInteger(a) || !Number.isInteger(b)) return false;
    this.felder.set(a+4096*b,h);
    return true;
  }

  anmelden(szene: Scene) {
    aktive.set(szene,this);
    return () => { if (aktive.get(szene)===this) aktive.delete(szene); };
  }

  verdeckt(auge: Vector3, sicht: Frustum, box: Box3, amUfer=false): boolean {
    if (this.loch && this.loch.z>0) return false;
    const {min,max}=box;
    const dx=min.x-auge.x, dz=min.z-auge.z, dy=min.y-auge.y;
    const ex=max.x-auge.x, ez=max.z-auge.z, ey=max.y-auge.y;
    const d=Math.max(dx,-ex,dz,-ez);
    if (d<12 || max.x-min.x>48 || max.z-min.z>48) return false;
    const nah=sicht.planes[5], n=nah.normal;
    let frei: Float32Array | undefined;
    // Zu festem Strahlparameter t füllt die Zielbox wieder eine Box.
    // Auf derselben Kachel muss die gesamte Schar einmal über und danach
    // unter dem Terrain liegen. Dazwischen schneidet jeder Strahl die Fläche.
    const proben=amUfer ? uferabstaende : abstaende;
    for (let i=0;i<proben.length;i++) {
      if (proben[i]>=d) break;
      const t=proben[i]/d;
      const x=auge.x+t*dx-.02, z=auge.z+t*dz-.02, y=auge.y+t*dy-.05;
      const X=auge.x+t*ex+.02, Z=auge.z+t*ez+.02, Y=auge.y+t*ey+.05;
      // Auch die schräge Nahfläche der Spiegelkamera muss vor dem Schnitt liegen.
      if (n.x*(n.x>0?x:X)+n.y*(n.y>0?y:Y)+n.z*(n.z>0?z:Z)+nah.constant<.02) continue;
      const a=Math.floor((x-this.x0)/BREITE), b=Math.floor((z-this.z0)/BREITE);
      const h=this.felder.get(a+4096*b);
      if (!h) continue;
      const u=this.x0+a*BREITE, v=this.z0+b*BREITE;
      if (X>=u+BREITE || Z>=v+BREITE) continue;
      const l=Math.floor((x-u)/SCHRITT), r=Math.floor((X-u)/SCHRITT);
      const o=Math.floor((z-v)/SCHRITT), p=Math.floor((Z-v)/SCHRITT);
      const unter=h===frei;
      let passt=true;
      for (let j=o;j<=p && passt;j++) for (let k=l;k<=r;k++) {
        const f=2*(j*N+k);
        if (unter ? h[f]<=Y : h[f+1]>=y) { passt=false; break; }
      }
      if (!passt) continue;
      if (unter) return true;
      frei=h;
    }
    return false;
  }
}

// Three schiebt den Schattenlauf zwischen die Farbliste und deren Ausgabe.
// Nur die zur laufenden Farbkamera gehörende Projektion darf Gelände ausblenden.
let profil: Hangprofil | undefined;
let fenster: Frustum | undefined;
const auge = new Vector3();
export function setzeHangsicht(szene?: Scene, kamera?: Camera, sicht?: Frustum) {
  profil=szene && aktive.get(szene);
  fenster=sicht;
  if (profil && kamera) auge.setFromMatrixPosition(kamera.matrixWorld);
}

// Wasser nimmt nur dort Reflexionen auf, wo es im Hauptbild sichtbar sein kann.
export function empfangsprofil(szene: Scene) {
  return aktive.get(szene);
}

export function hangVerdeckt(box: Box3) {
  return !!(profil && fenster && profil.verdeckt(auge,fenster,box));
}

export function hangpruefung(sicht: Frustum | FrustumArray) {
  if (!profil || !fenster || !(sicht instanceof Frustum)) return undefined;
  for (let i=0;i<6;i++) if (!sicht.planes[i].equals(fenster.planes[i])) return undefined;
  return hangVerdeckt;
}

/** Nur starre GLB-Netze ohne Verformung. Die Frustum-Box gilt auch für die Sonne. */
export function begrenzeBauwerk(netz: Mesh) {
  const g=netz.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const lokal=g.boundingBox!.clone(), welt=new Box3();
  netz.intersectsFrustum = f => {
    if (!f.intersectsObject(netz)) return false;
    welt.copy(lokal).applyMatrix4(netz.matrixWorld).expandByScalar(.02);
    return f.intersectsBox(welt) && !hangpruefung(f)?.(welt);
  };
}

/** Bei weit auseinanderstehenden Sträuchern enthält die Gruppenkugel viel Luft.
 * Unveränderte Instanzreihenfolge und kein Upload bei einer Kameradrehung. */
export function begrenzeStraeucher(netz: InstancedMesh) {
  const g=netz.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  const wind=g.getAttribute('aWind');
  let auslenkung=0;
  if (wind) for (let i=0;i<wind.count;i++) auslenkung=Math.max(auslenkung,Math.abs(wind.getX(i)));
  const lokal=g.boundingBox!.clone().expandByScalar(.1+auslenkung*.25);
  const m=new Matrix4(), einheit=new Matrix4(), boxen: Box3[]=[];
  for (let i=0;i<netz.count;i++) {
    netz.getMatrixAt(i,m);
    boxen.push(lokal.clone().applyMatrix4(m));
  }
  netz.intersectsFrustum = f => {
    if (!f.intersectsObject(netz)) return false;
    if (netz.count!==boxen.length || !netz.matrixWorld.equals(einheit)) return true;
    const test=hangpruefung(f);
    for (const box of boxen) if (f.intersectsBox(box) && !test?.(box)) return true;
    return false;
  };
}
