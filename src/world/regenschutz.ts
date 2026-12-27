/** D1601. Lokale Aufsicht aus den fertigen Hausdreiecken. Kein Kamerapass.
 * R = Höhe × Deckung, G = Deckung, B = Kronendichte. Bei linearer Filterung
 * bleibt die Traufe so auch neben einem leeren Texel auf der richtigen Höhe. */
import * as THREE from 'three';
import type { BaumRaster } from './streukarten.js';
import { fuelleMulden } from '../engine/regenbild.js';
import { hoeheAufFlaeche, type HoehenFeld, FELDWEG_TEILE, LOD_STUFEN } from './lod.js';

const halb = THREE.DataUtils.toHalfFloat, lies = THREE.DataUtils.fromHalfFloat;
const seite = 96, n = 384, schritt = seite/n;
type Traufe = { x: number; y: number; z: number; dx: number; dz: number };
const raster = 65, abstand = LOD_STUFEN[0].schritt / FELDWEG_TEILE;

function karte(daten: Uint16Array, breite: number, format: THREE.PixelFormat) {
  const t = new THREE.DataTexture(daten, breite, breite, format, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export class Regenschutz {
  private readonly daten = new Uint16Array(4*n*n);
  readonly karte = karte(this.daten, n, THREE.RGBAFormat);
  readonly rahmen = new THREE.Vector3(Infinity, Infinity, 1/seite);
  traufen: Traufe[] = [];
  private readonly daecher = new Map<string, { punkte: Float32Array; grenze: THREE.Box3 }>();
  private neu = true;
  private readonly hoehen = new Float32Array(raster*raster);
  private readonly tiefen = new Uint16Array(raster*raster);
  readonly mulden = karte(this.tiefen, raster, THREE.RedFormat);
  readonly ausschnitt = new THREE.Vector3(0, 0, 1/(raster*abstand));
  private mx = Infinity;
  private mz = Infinity;
  private zeile = raster;
  private fuellung?: ReturnType<typeof fuelleMulden>;

  dispose() {
    this.karte.dispose();
    this.mulden.dispose();
  }

  private imBild(b: THREE.Box3) {
    return b.max.x >= this.rahmen.x-seite/2 && b.min.x <= this.rahmen.x+seite/2
      && b.max.z >= this.rahmen.y-seite/2 && b.min.z <= this.rahmen.y+seite/2;
  }

  /** Wie D1508 in Weltmetern, hier allein die Oberseite der Dachhaut
   * (Rolle 2) und größere Abdeckungen aus Holz oder Reparaturblech.
   * Keine Rechtecke über Hof, Durchgang oder offenem Dachbruch. */
  erfasse(g: THREE.BufferGeometry | null, id: string) {
    const p = g?.getAttribute('position'), rolle = g?.getAttribute('rolle');
    const alt = this.daecher.get(id);
    if (alt && this.imBild(alt.grenze)) this.neu = true;
    this.daecher.delete(id);
    if (!g || !p || !rolle) return;
    const stellen: number[] = [];
    const index = g.index;
    for (let i=0; i<(index?.count ?? p.count); i+=3) {
      const a = index ? index.getX(i) : i;
      const art = rolle.getX(a);
      if (art !== 2 && art !== 4 && art !== 1 && Math.abs(art-3.72)>.02) continue;
      const b = index ? index.getX(i+1) : i+1, c = index ? index.getX(i+2) : i+2;
      const x = p.getX(a), z = p.getZ(a);
      const doppelflaeche = (p.getZ(b)-z)*(p.getX(c)-x)-(p.getX(b)-x)*(p.getZ(c)-z);
      if (doppelflaeche <= (art === 2 ? 0 : 2*schritt*schritt)) continue;
      stellen.push(x, p.getY(a), z, p.getX(b), p.getY(b), p.getZ(b), p.getX(c), p.getY(c), p.getZ(c));
    }
    if (stellen.length) {
      const grenze = new THREE.Box3().setFromArray(stellen);
      this.daecher.set(id, { punkte: new Float32Array(stellen), grenze });
      if (this.imBild(grenze)) this.neu = true;
    }
  }

  dach(x: number, z: number) {
    const u = Math.floor((x-this.rahmen.x+seite/2)/schritt), v = Math.floor((z-this.rahmen.y+seite/2)/schritt);
    const i = 4*(u+n*v);
    return u>=0 && v>=0 && u<n && v<n && this.daten[i+1] ? lies(this.daten[i]) : -Infinity;
  }

  aktualisiere(x: number, z: number, kronen: BaumRaster | null) {
    const mx = 8*Math.round(x/8), mz = 8*Math.round(z/8);
    if (!this.neu && this.rahmen.x === mx && this.rahmen.y === mz) return;
    this.rahmen.set(mx,mz,1/seite);
    this.neu = false;
    const x0 = mx-seite/2+schritt/2, z0 = mz-seite/2+schritt/2;
    const daten = this.daten;
    daten.fill(0);
    const kanten: Traufe[] = [];
    for (const { punkte: p, grenze } of this.daecher.values()) {
      if (!this.imBild(grenze)) continue;
      for (let i=0; i<p.length; i+=9) {
        const ax=p[i], ay=p[i+1], az=p[i+2], bx=p[i+3], bz=p[i+5], cx=p[i+6], cz=p[i+8];
        const links = Math.max(0, Math.ceil((Math.min(ax,bx,cx)-x0)/schritt));
        const rechts = Math.min(n-1, Math.floor((Math.max(ax,bx,cx)-x0)/schritt));
        const oben = Math.max(0, Math.ceil((Math.min(az,bz,cz)-z0)/schritt));
        const unten = Math.min(n-1, Math.floor((Math.max(az,bz,cz)-z0)/schritt));
        if (links>rechts || oben>unten) continue;
        const det=(bx-ax)*(cz-az)-(cx-ax)*(bz-az);
        for (let v=oben; v<=unten; v++) for (let u=links; u<=rechts; u++) {
          const dx = x0+u*schritt-ax, dz = z0+v*schritt-az;
          const b = (dx*(cz-az)-dz*(cx-ax))/det, c = (dz*(bx-ax)-dx*(bz-az))/det;
          if (b<0 || c<0 || b+c>1) continue;
          const y = ay+b*(p[i+4]-ay)+c*(p[i+7]-ay), j=4*(u+v*n);
          if (!daten[j+1] || y>lies(daten[j])) {
            daten[j]=halb(y);
            daten[j+1]=halb(1);
          }
        }
        // Waagerechte Unterkante eines geneigten Feldes. Grat und First
        // liegen höher als die dritte Ecke, innenliegende Fugen fallen unten weg.
        for (let j=0; j<3; j++) {
          const a=i+3*j, b=i+3*((j+1)%3), c=i+3*((j+2)%3);
          if (Math.abs(p[a+1]-p[b+1])>.015 || p[c+1]<=p[a+1]+.03) continue;
          const dx=p[b]-p[a], dz=p[b+2]-p[a+2];
          if (dx*dx+dz*dz>.25) kanten.push({x:p[a], y:p[a+1], z:p[a+2], dx, dz});
        }
      }
    }
    this.traufen = kanten.filter(k => {
      const d = schritt/Math.hypot(k.dx,k.dz);
      return this.dach(k.x+k.dx/2-d*k.dz,k.z+k.dz/2+d*k.dx) < k.y-.2;
    });
    if (kronen) for (let a=mx/8-7; a<=mx/8+6; a++) for (let b=mz/8-7; b<=mz/8+6; b++) {
      const baeume = kronen.get(a)?.get(b);
      if (!baeume) continue;
      for (const baum of baeume) {
        if (Math.floor(baum.x/8)!==a || Math.floor(baum.z/8)!==b) continue;
        const u=(baum.x-x0)/schritt, v=(baum.z-z0)/schritt, r=baum.krone/schritt;
        for (let j=Math.max(0,Math.ceil(v-r)); j<=Math.min(n-1,v+r); j++)
          for (let i=Math.max(0,Math.ceil(u-r)); i<=Math.min(n-1,u+r); i++) {
            const deckung = Math.min(1, 2*(1-((i-u)**2+(j-v)**2)/(r*r)));
            const k = 4*(i+n*j)+2;
            if (deckung>0) daten[k]=Math.max(daten[k], halb(deckung));
          }
      }
    }
    this.karte.needsUpdate = true;
  }

  /** Teure Höhenabfragen verteilen. Bis zur letzten Zeile bleiben Karte
   * und Rahmen des vorigen Ausschnitts zusammen gültig. */
  sammleMulden(feld: HoehenFeld, x: number, z: number) {
    if (this.fuellung) {
      const stand = this.fuellung.next();
      if (!stand.done) return;
      this.fuellung = undefined;
      const t = stand.value;
      for (let i=0; i<t.length; i++) this.tiefen[i]=halb(t[i]);
      this.ausschnitt.set(this.mx,this.mz,1/(raster*abstand));
      this.mulden.needsUpdate = true;
      return;
    }
    if (this.zeile===raster) {
      if (Math.max(Math.abs(x-this.mx), Math.abs(z-this.mz)) < 4) return;
      const mitte = (p: number, breite: number) => Math.round((p+breite/2)/abstand)*abstand-breite/2;
      this.mx=mitte(x,feld.breiteMeter);
      this.mz=mitte(z,feld.tiefeMeter);
      this.zeile=0;
    }
    const rand = (raster-1)/2;
    for (let ende=Math.min(raster,this.zeile+4); this.zeile<ende; this.zeile++) {
      const z = this.mz+(this.zeile-rand)*abstand;
      for (let i=0; i<raster; i++)
        this.hoehen[this.zeile*raster+i] = hoeheAufFlaeche(feld,this.mx+(i-rand)*abstand,z);
    }
    if (this.zeile===raster) this.fuellung = fuelleMulden(this.hoehen,raster);
  }
}
