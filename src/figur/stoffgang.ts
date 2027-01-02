/** D1840 · Saumpendel und XPBD für die Materialproben in m, kg, s. Die Quelle der Stützstellen kennt nur der Aufrufer.
 * Wie beim Zuschnitt (tools/stofffall.mjs) ist die gefallene Form die Ruhelage. */
import type { Stoffwert } from '../data/schema.js';
import { PHYSIK } from '../engine/physik.js';
import { FIGUR, G } from './werte.js';

export const H = 1 / 120;
const LUFT = .5 * PHYSIK.luftdichte * FIGUR.stoffgang.widerstand;
export const biegesteife = (s: Stoffwert) => s.masse * G * s.biegelaenge ** 3;
export type Ort = { x: number; y: number; z: number };
export const ort = (x = 0, y = 0, z = 0): Ort => ({ x, y, z });
export function setze(p: Ort, q: Ort) { p.x = q.x; p.y = q.y; p.z = q.z; }
export function mische(p: Ort, a: Ort, b: Ort, f: number) {
  p.x = a.x + f * (b.x - a.x); p.y = a.y + f * (b.y - a.y); p.z = a.z + f * (b.z - a.z);
}
const quadrat = (x: number, y: number, z: number) => x*x + y*y + z*z;
export const abstand2 = (a: Ort, b: Ort) => quadrat(b.x-a.x, b.y-a.y, b.z-a.z);
const laenge = (a: Ort, b: Ort) => Math.sqrt(abstand2(a, b));

export class Kapsel {
  readonly a = ort(); readonly b = ort();
  readonly altA = ort(); readonly altB = ort();
  constructor(public radius: number, readonly leder = false) {}
  merke() { setze(this.altA, this.a); setze(this.altB, this.b); }
  /** Projektion auf die Hülle. Coulomb wie D923, hier relativ zum bewegten Kontaktort. */
  stoss(p: Ort, dicke = 0, vorher?: Ort, reibung = 0) {
    if (!this.radius) return false;
    const { a, b } = this, r = this.radius + dicke;
    if (p.y > Math.max(a.y,b.y)+r || p.y < Math.min(a.y,b.y)-r) return false;
    const x = b.x-a.x, y = b.y-a.y, z = b.z-a.z;
    let u = p.x-a.x, v = p.y-a.y, w = p.z-a.z;
    const f = Math.max(0, Math.min(1, (u*x+v*y+w*z)/(quadrat(x,y,z) || 1)));
    u -= f*x; v -= f*y; w -= f*z;
    const d2 = quadrat(u,v,w);
    if (d2 >= r*r) return false;
    const d = Math.sqrt(d2), tief = r-d;
    if (d) { u /= d; v /= d; w /= d; } else u = 1;
    p.x += tief*u; p.y += tief*v; p.z += tief*w;
    if (!vorher || !reibung) return true;
    const l = this.altA, h = this.altB;
    let dx = p.x-vorher.x-(a.x-l.x)-f*(x-h.x+l.x);
    let dy = p.y-vorher.y-(a.y-l.y)-f*(y-h.y+l.y);
    let dz = p.z-vorher.z-(a.z-l.z)-f*(z-h.z+l.z);
    const n = dx*u+dy*v+dz*w;
    dx -= n*u; dy -= n*v; dz -= n*w;
    const k = Math.min(1, reibung*tief/(Math.sqrt(quadrat(dx,dy,dz)) || 1));
    p.x -= k*dx; p.y -= k*dy; p.z -= k*dz;
    return true;
  }
}

class Punkt {
  readonly p = ort(); readonly alt = ort(); readonly v = ort();
  readonly fuehrung = ort(); readonly mit = ort(); readonly ziel = ort(); readonly vorher = ort(); readonly normale = ort();
  // Der freie Weg endet vor der gemeinsamen Kontaktkorrektur am Steuernetz.
  weg = Infinity;
  w = 0;
  constructor(readonly ruhe: Ort, readonly flaeche: number, readonly fest: boolean) {
    setze(this.p, ruhe); setze(this.ziel, ruhe); setze(this.vorher, ruhe);
  }
}

/** Flächenzugsteife S [N/m] → Federsteife S · wirksame Breite / Länge.
 * Die Lagrange-Multiplikatoren bleiben bis zum Ende des Zeitschritts erhalten. */
class Faden {
  readonly l: number;
  private readonly alpha: number;
  lambda = 0;
  constructor(readonly a: Punkt, readonly b: Punkt, steife: number, breite: number) {
    this.l = laenge(a.ruhe, b.ruhe);
    this.alpha = this.l / (steife * breite * H*H);
  }
  loese() {
    const { a, b, alpha } = this, p = a.p, q = b.p;
    const x = q.x-p.x, y = q.y-p.y, z = q.z-p.z, l = Math.sqrt(quadrat(x,y,z));
    // Unter Druck legt der grobe Faden Falten unterhalb der Maschenweite.
    // Bei Zug trägt er wieder die volle Last.
    if (l < 1e-10 || (l<this.l && this.lambda===0 && !this.a.fest)) return;
    const dl = (this.l-l-alpha*this.lambda)/(a.w+b.w+alpha);
    this.lambda += dl;
    const u = dl*a.w/l, v = dl*b.w/l;
    p.x -= u*x; p.y -= u*y; p.z -= u*z;
    q.x += v*x; q.y += v*y; q.z += v*z;
  }
}

/** Diskrete Krümmung über drei Punkte. Energie ½ B · Breite/Länge · |ΔTangente|².
 * Linearisierung am gefallenen Schnitt. Die Ruhespannung dreht mit der Figur. */
class Biegung {
  private readonly u: number; private readonly v: number; private readonly w: number;
  private readonly alpha: number;
  private readonly lambda = ort();
  private nenner = 0;
  constructor(readonly a: Punkt, readonly b: Punkt, readonly c: Punkt, B: number, breite: number) {
    const l = laenge(a.ruhe,b.ruhe), r = laenge(b.ruhe,c.ruhe);
    this.u = 1/l; this.w = 1/r; this.v = -this.u-this.w;
    // Eingespannte Kante: die erste freie Tangente liegt eine halbe Masche hinter der Auflage.
    this.alpha = (b.fest ? r : l+r)*.5 / (B*breite*H*H);
  }
  beginne() {
    const { u,v,w,a,b,c,lambda } = this;
    lambda.x = lambda.y = lambda.z = 0;
    this.nenner = 1/(this.alpha + u*u*a.w + v*v*b.w + w*w*c.w);
  }
  loese() {
    const { a,b,c,u,v,w,lambda,alpha,nenner } = this;
    const x = (u*(a.ziel.x-a.p.x)+v*(b.ziel.x-b.p.x)+w*(c.ziel.x-c.p.x)-alpha*lambda.x)*nenner;
    const y = (u*(a.ziel.y-a.p.y)+v*(b.ziel.y-b.p.y)+w*(c.ziel.y-c.p.y)-alpha*lambda.y)*nenner;
    const z = (u*(a.ziel.z-a.p.z)+v*(b.ziel.z-b.p.z)+w*(c.ziel.z-c.p.z)-alpha*lambda.z)*nenner;
    lambda.x += x; lambda.y += y; lambda.z += z;
    const i = a.w*u, j = b.w*v, k = c.w*w;
    a.p.x += i*x; a.p.y += i*y; a.p.z += i*z;
    b.p.x += j*x; b.p.y += j*y; b.p.z += j*z;
    c.p.x += k*x; c.p.y += k*y; c.p.z += k*z;
  }
}

/** Kette in Zeilenrichtung nach unten, Schuss von links nach rechts. Für einen
 * Prüfstreifen mit nur einer Spalte ist die tatsächliche Streifenbreite nötig. */
export interface Steuernetz {
  spalten: number; punkte: Ort[]; stoff: Stoffwert; fest: number; breite?: number; getragen?: boolean;
}
const frei: Kapsel[] = [];

export class Stoffbahn {
  readonly punkte: Punkt[] = [];
  readonly kette: Faden[] = [];
  readonly schuss: Faden[] = [];
  private readonly biegung: Biegung[] = [];
  private readonly abfall: number;
  private readonly lot = ort();
  tempo2 = 0;
  private ruhezeit = 0;
  private gespeichert = 0;
  private schlief = false;
  merkeRuhe() { this.gespeichert = this.ruhezeit; this.schlief = this.schlaeft; }
  holeRuhe() { this.ruhezeit = this.gespeichert; this.schlaeft = this.schlief; }
  schlaeft = false;
  constructor(readonly netz: Steuernetz) {
    const { spalten: n, punkte: p, stoff: s, fest, breite } = netz;
    this.abfall = Math.exp(-H*s.daempfung);
    for (let i=0; i<p.length; i++) {
      const links = i%n, oben = i>=n;
      const quer = breite ?? .5*((links ? laenge(p[i-1],p[i]) : 0)+(links<n-1 ? laenge(p[i+1],p[i]) : 0));
      const hoch = .5*((oben ? laenge(p[i-n],p[i]) : 0)+(i+n<p.length ? laenge(p[i+n],p[i]) : 0));
      const b = new Punkt(p[i], quer*hoch, i<fest), a = this.punkte[i-n];
      if (!(b.flaeche > 0)) throw new Error('Stoffbahn ohne Fläche');
      this.punkte.push(b);
      if (b.fest) continue;
      if (oben) this.kette.push(new Faden(a,b,s.laengs,quer));
      if (i>=2*n) this.biegung.push(new Biegung(this.punkte[i-2*n],a,b,biegesteife(s),quer));
      if (links) {
        this.schuss.push(new Faden(this.punkte[i-1],b,s.quer,hoch));
        if (links>=2) this.biegung.push(new Biegung(this.punkte[i-2],this.punkte[i-1],b,biegesteife(s),hoch));
        if (oben) {
          this.schuss.push(new Faden(this.punkte[i-n-1],b,s.schraeg,hoch));
          this.schuss.push(new Faden(a,this.punkte[i-1],s.schraeg,hoch));
        }
      }
    }
  }

  ruhe() {
    this.ruhezeit = 0; this.schlaeft = false;
    for (const q of this.punkte) {
      setze(q.p,q.ziel); setze(q.vorher,q.ziel);
      q.v.x = q.v.y = q.v.z = 0;
    }
    this.tempo2 = 0;
  }

  /** Flächennormale aus den beiden Sekanten, auch für den Luftdruck. */
  normale(i: number, soll: boolean, aus: Ort) {
    const n = this.netz.spalten, p = this.punkte;
    if (n===1) { aus.x = aus.y = 0; aus.z = 1; return; }
    const feld = soll ? 'ziel' : 'p';
    const a = p[i%n ? i-1 : i][feld], b = p[i%n<n-1 ? i+1 : i][feld];
    const c = p[i>=n ? i-n : i][feld], d = p[i+n<p.length ? i+n : i][feld];
    const x = b.x-a.x, y = b.y-a.y, z = b.z-a.z, u = d.x-c.x, v = d.y-c.y, w = d.z-c.z;
    const nx = y*w-z*v, ny = z*u-x*w, nz = x*v-y*u, l = Math.sqrt(quadrat(nx,ny,nz)) || 1;
    aus.x = nx/l; aus.y = ny/l; aus.z = nz/l;
  }

  schritt(windX = 0, windZ = 0, nass = 0, kapseln = frei, luft = LUFT, durchgaenge = 4, still = false) {
    const { punkte, netz, kette, schuss, biegung } = this, s = netz.stoff;
    if (still && this.schlaeft) return;
    this.schlaeft = false;
    this.ruhezeit = still ? this.ruhezeit+H : 0;
    // Bei stehender Auflage gehen die letzten Falten wie im feinen
    // Baugang (D923) in Haftreibung über. Unter 1 % Restamplitude ruht
    // die Bahn. Die Zeit dafür folgt aus der gemessenen/gesetzten Dämpfung.
    const huelle = Math.exp(-.5*s.daempfung*this.ruhezeit);
    // Die grobe Fläche kann die Zwischenfalten und tragenden Unterlagen
    // des gebackenen Falls nicht auflösen. Elastische Bettung aus der
    // Biegeenergie einer Falte der Breite c: B/c⁴ pro Fläche (N/m³).
    const bettung = netz.getragen ? biegesteife(s)/s.biegelaenge**4 : 0;
    const zuschlag = 1 + FIGUR.stoffgang.nassZuschlag*Math.min(1,Math.max(0,nass));
    for (let i=netz.fest; i<punkte.length; i++) this.normale(i,false,punkte[i].normale);
    for (let i=0; i<punkte.length; i++) {
      const q = punkte[i], { p,v,ziel,vorher,normale: n } = q;
      setze(q.alt,p);
      q.mit.x = ziel.x-vorher.x; q.mit.y = ziel.y-vorher.y; q.mit.z = ziel.z-vorher.z;
      if (q.fest) setze(p,ziel);
      else {
        q.w = 1/(s.masse*q.flaeche*zuschlag);
        const an = (windX-v.x)*n.x-v.y*n.y+(windZ-v.z)*n.z;
        // Impliziter Luftstoß, auch bei einer Böe nicht über das Windtempo hinaus.
        const druck = H*luft*q.flaeche*q.w*Math.abs(an);
        const dv = an*druck/(1+druck), f = (1-this.abfall)/H;
        p.x += H*(this.abfall*v.x + f*(ziel.x-vorher.x) + dv*n.x);
        p.y += H*(this.abfall*v.y + f*(ziel.y-vorher.y) + dv*n.y - G*H);
        p.z += H*(this.abfall*v.z + f*(ziel.z-vorher.z) + dv*n.z);
      }
      setze(q.fuehrung,p);
      if (netz.getragen) {
        q.fuehrung.x -= q.mit.x; q.fuehrung.y -= q.mit.y; q.fuehrung.z -= q.mit.z;
      }
      setze(vorher,ziel);
    }
    for (let j=0; j<kette.length; j++) kette[j].lambda = 0;
    for (let j=0; j<schuss.length; j++) schuss[j].lambda = 0;
    for (let j=0; j<biegung.length; j++) biegung[j].beginne();
    for (let r=0; r<durchgaenge; r++) {
      for (let j=0; j<biegung.length; j++) biegung[j].loese();
      for (let j=0; j<schuss.length; j++) schuss[j].loese();
      for (let j=kette.length-1; j>=0; j--) kette[j].loese();
      if (netz.getragen) for (let i=netz.fest; i<punkte.length; i++) {
        const q = punkte[i], p = q.p, z = q.ziel;
        // Impliziter Rückhalt der Unterlage, auf die Iterationen verteilt.
        const k = H*H*bettung*q.w*q.flaeche/durchgaenge;
        mische(p,p,z,k/(1+k));
        if (q.weg<Infinity) {
          const d = laenge(z,p);
          if (d>q.weg) mische(p,z,p,q.weg/d);
        }
      }
      for (let i=0; i<punkte.length; i++) {
        const q = punkte[i];
        for (let k=kapseln.length-1; k>=0; k--) {
          const h = kapseln[k];
          if (q.fest && k>=4) continue;
          h.stoss(q.p,s.dicke*.5,q.fest ? undefined : q.alt,(h.leder ? s.reibungLeder : s.reibungStoff)*zuschlag);
        }
      }
    }
    // Wie in stofffall.mjs eine Kontaktfläche statt einer wechselnden
    // Austrittsrichtung: an der ruhenden Auflage nur die noch mögliche
    // Bewegung aus dem gedämpften Impuls zulassen.
    if (still) for (let i=netz.fest; i<punkte.length; i++) {
      const q = punkte[i];
      mische(q.p,q.alt,q.p,huelle);
    }
    // Bei schnellen Kontakten reicht der iterative Löser nicht immer. Die
    // Kette vom Bund aus nachspannen, eine Falte darf sich dabei schließen.
    if (kapseln.length) {
      // Eingespannte Ecken zuerst aus der Schnittmenge Becken/Bein
      // führen, bevor sie als Anschlag für die nächste Reihe dienen.
      for (let j=0; j<netz.fest; j++) this.kontakt(punkte[j].p,kapseln);
    }
    if (kapseln.length) for (let j=0; j<kette.length; j++) {
      const { a,b,l } = kette[j], p = b.p, r = a.p;
      if (abstand2(p,r) > l*l) mische(p,r,p,l/laenge(p,r));
      if (this.kontakt(p,kapseln) && abstand2(p,r)>l*l) {
        // Wiederholte Projektionen können zwischen zwei Oberschenkeln
        // die Seite wechseln. Auf der Verbindung zum freien Elternpunkt
        // die Grenze des zulässigen Weges halbieren.
        let min = 0, max = 1;
        for (let k=0; k<10; k++) {
          const f = (min+max)*.5;
          mische(this.lot,r,p,f);
          if (abstand2(this.lot,r)>l*l || this.kontakt(this.lot,kapseln)) max = f;
          else min = f;
        }
        mische(p,r,p,min);
      }
    }
    this.tempo2 = 0;
    for (let i=0; i<punkte.length; i++) {
      const { p,alt,v,fuehrung,mit } = punkte[i];
      v.x = (p.x-alt.x)/H; v.y = (p.y-alt.y)/H; v.z = (p.z-alt.z)/H;
      // Projektionen an mehreren gleichzeitig drückenden Kapseln sind
      // unelastisch. Ein Lagefehler allein darf keine kinetische Energie
      // zuführen. Die Stützgeschwindigkeit ist die bewegte Bezugsebene.
      if (netz.getragen) {
        v.x -= mit.x/H; v.y -= mit.y/H; v.z -= mit.z/H;
        const norm = quadrat(v.x,v.y,v.z);
        const max = abstand2(fuehrung,alt)/(H*H);
        if (norm>max) {
          const f = Math.sqrt(max/norm);
          v.x *= f; v.y *= f; v.z *= f;
        }
        v.x += mit.x/H; v.y += mit.y/H; v.z += mit.z/H;
      }
      this.tempo2 = Math.max(this.tempo2,quadrat(v.x,v.y,v.z));
    }
    this.schlaeft = huelle<.01;
  }

  private kontakt(p: Ort, kapseln: Kapsel[]) {
    let trifft = false;
    for (let j=0; j<12; j++) {
      let drin = false;
      for (let k=Math.min(4,kapseln.length)-1; k>=0; k--) {
        if (kapseln[k].stoss(p)) drin = true;
      }
      if (!drin) break;
      trifft = true;
    }
    return trifft;
  }
}

/** D1840 · Ein radialer Freiheitsgrad je Gelenk. Der freie Streifen hat
 * I = m L²/3, das Gepäck als Punktlast I = m L². Dessen Auflage an der
 * Hüfte begrenzt den Weg. Die Kragsteife B wirkt über B · Breite/L.
 * Zwei vernähte Lagen tragen gemeinsam, der Luftdruck greift nur außen an. */
export class Saumpendel {
  readonly masse: number;
  readonly biegung: number;
  readonly daempfung: number;
  winkel = 0;
  davor = 0;
  tempo = 0;
  constructor(readonly laenge: number, readonly grenze: number, a: Stoffwert, b?: Stoffwert,
    readonly lastKg = 0, readonly flaeche = 1) {
    this.masse = a.masse+(b?.masse ?? 0);
    this.biegung = biegesteife(a)+(b ? biegesteife(b) : 0);
    this.daempfung = (a.masse*a.daempfung+(b ? b.masse*b.daempfung : 0))/this.masse;
  }
  ruecksetzen() { this.winkel=this.davor=this.tempo=0; }

  // Positive Drehrichtung vom Körper weg. Die Häutung trägt den
  // anliegenden Stoff, der innere Anschlag nimmt Druck ohne Rückprall auf.
  schritt(antrieb: number, lot: number, luft: number, nass: number, anschlag: number) {
    const l=this.laenge, f=1+FIGUR.stoffgang.nassZuschlag*Math.max(0,Math.min(1,nass));
    const m=this.lastKg+f*this.masse*this.flaeche;
    const arm=this.lastKg ? l : l/2, I=m*l*l/(this.lastKg ? 1 : 3);
    const v=luft-arm*this.tempo, w=this.davor=this.winkel;
    const kraft=m*antrieb+LUFT*v*Math.abs(v)*this.flaeche;
    const moment=arm*(Math.cos(w)*kraft-m*lot*Math.sin(w))-this.biegung*this.flaeche*w/(l*l);
    this.tempo=(this.tempo+H*moment/I)*Math.exp(-H*this.daempfung/f);
    const frei=w+H*this.tempo;
    this.winkel=Math.min(this.grenze,Math.max(anschlag,frei));
    if (frei!==this.winkel) this.tempo=0;
  }
}
