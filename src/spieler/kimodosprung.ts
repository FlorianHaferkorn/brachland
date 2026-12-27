/** D1338/1339 · Sprung am Spielrig. Nur die Pose folgt der Wurfbahn.
 * Der Spielanker und der tatsächliche Aufprall kommen aus der Szene. */
import * as T from 'three';
import type { Luft } from '../figur/sprung.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import { zweiKnochen } from './fussik.js';
import type { baueSohlenkontakt } from './sohlenkontakt.js';
import { BEWEGUNG, SCHWERKRAFT } from './tempo.js';

type Boden = (x:number,z:number)=>number;
type Sohle = NonNullable<ReturnType<typeof baueSohlenkontakt>>;
const { smoothstep, lerp } = T.MathUtils;
const x = new T.Vector3(1,0,0), y = new T.Vector3(0,1,0), z = new T.Vector3(0,0,1);
const bein = new T.Quaternion(0,0,1,0), arm = new T.Quaternion(1,0,0,0);
const q = new T.Quaternion(), dreh = new T.Quaternion(), eltern = new T.Quaternion();
const vor = new T.Vector3(), lage = new T.Vector3(), ziel = new T.Vector3(), ort = new T.Vector3();
const flugzeit = 2*BEWEGUNG.sprung.kimodo/SCHWERKRAFT;
// Setzung nur für die Darstellung im Stand. 5 Bilder bei 60 Hz zum
// Einfedern und Abdrücken, dabei hebt sich das Lot zuletzt um 14 mm.
// Die Eingabe wirkt sofort. Wegen der verkürzten sichtbaren Flugzeit
// sinkt der sichtbare Hub. Die Landung erfolgt zum gleichen Zeitpunkt.
const w = FIGUR.kimodo.sprung, { abdruck, hub } = w;
const rest = flugzeit-abdruck, start = SCHWERKRAFT*rest/2-hub/rest;
function versatz(t:number) {
  // Hermite bis zum Abdruck, danach Differenz zweier Wurfparabeln
  // mit identischer Schwerebeschleunigung, auch über eine Kante hinaus.
  const u = t/abdruck;
  const h = u<1 ? u*u*(hub*(3-2*u)+abdruck*start*(u-1))
    : hub+(t-abdruck)*(start-.5*SCHWERKRAFT*(t-abdruck));
  return h-t*(BEWEGUNG.sprung.kimodo-.5*SCHWERKRAFT*t);
}

function glieder(figur:T.Object3D, s:string) {
  const kn = (n:string)=>figur.getObjectByName(n+'_'+s)!;
  return { huefte:kn('thigh'), knie:kn('calf'), fuss:kn('foot'), ballen:kn('ball'),
    schulter:kn('upperarm'), elle:kn('lowerarm'), hand:kn('hand') };
}

export class Kimodosprung {
  private readonly becken: T.Object3D;
  private readonly seiten: ReturnType<typeof glieder>[];
  private readonly anteile: [T.Object3D,number][];
  private readonly kette = new Set<T.Object3D>();
  private readonly last = new T.Vector3();
  private readonly vorAusgleich = new T.Vector3();
  private ausgeglichen = false;
  private freiSeit = 0;
  private readonly aufsatz = [new T.Vector3(),new T.Vector3()];
  private readonly kurs = new T.Quaternion();
  private richtung = 0;
  private tempo = 0;
  private gier = 0;
  private stuetze = 0;
  private flug = false;
  private lauf = false;
  private seit = Infinity;

  constructor(private figur:T.Object3D, private sohle?:Sohle) {
    this.becken = figur.getObjectByName('pelvis')!;
    this.seiten = ['l','r'].map(s=>glieder(figur,s));
    // Segmentmitten und Massenanteile wie in der Standprobe D1339.
    // Summiert je Gelenk, ohne Gepäck. In der Luft darf das Anziehen
    // der Beine nicht zusätzlich den Schwerpunkt heben.
    this.anteile = [[this.becken,.25],[figur.getObjectByName('neck_01')!,.25],[figur.getObjectByName('Head')!,.08]];
    for (const b of this.seiten) this.anteile.push(
      [b.schulter,.015],[b.elle,.025],[b.hand,.010],[b.huefte,.05],[b.knie,.0725],[b.fuss,.03],[b.ballen,.0075]);
    // Jede Matrix zwischen Wurzel und gemessenem Gelenk genau einmal.
    const merke = (k:T.Object3D) => {
      if (k===figur || this.kette.has(k)) return;
      if (k.parent) merke(k.parent);
      this.kette.add(k);
    };
    for (const [k] of this.anteile) merke(k);
  }

  get flugrichtung() {
    return this.flug ? this.richtung : undefined;
  }

  /** Bit der Wegtabelle für den ersten Laufschritt nach der Landung. */
  get landeballen() {
    return this.lauf && this.flug ? (this.stuetze ? 2 : 8) : 0;
  }

  private schwerpunkt(out:T.Vector3) {
    out.set(0,0,0);
    this.figur.updateWorldMatrix(true,false);
    for (const k of this.kette) k.updateWorldMatrix(false,false);
    for (const [k,m] of this.anteile) out.addScaledVector(ort.setFromMatrixPosition(k.matrixWorld),m);
    return out.sub(ort.setFromMatrixPosition((this.figur.parent ?? this.figur).matrixWorld));
  }

  /** Erst am Ende sind Griff und begrenzte Gelenkwege bekannt. Die
   * dabei entstandene Schwerpunktverschiebung im freien Flug aufheben.
   * Beim ersten Bodenkontakt hat die Stiefelauflage Vorrang. */
  ausgleich() {
    if (!this.flug || !this.lauf && this.freiSeit<=abdruck) return;
    this.schwerpunkt(lage);
    ziel.copy(this.last).sub(lage);
    if (!this.lauf) ziel.y += versatz(this.freiSeit);
    if (this.freiSeit>flugzeit/2) ziel.y = Math.max(0,ziel.y);
    this.vorAusgleich.copy(this.becken.position);
    this.becken.getWorldPosition(ort).add(ziel);
    this.becken.position.copy(this.becken.parent!.worldToLocal(ort));
    this.ausgeglichen = true;
  }

  loese() {
    if (this.ausgeglichen) this.becken.position.copy(this.vorAusgleich);
    this.ausgeglichen = false;
  }

  schritt(dt:number, luft:Luft|undefined, tempo:number, gier:number, erlaubt:boolean, boden?:Boden) {
    if (!erlaubt || !luft || (luft.inLuft && !luft.absprung)) {
      this.flug = false;
      this.seit = Infinity;
      this.tempo = 0;
      this.last.set(0,0,0);
      return;
    }
    if (luft.inLuft) {
      if (!this.flug) {
        this.lauf = this.tempo >= .15;
        if (!this.last.lengthSq()) {
          this.schwerpunkt(this.last);
          this.gier = gier;
          this.seiten.forEach((b,i)=>this.aufsatz[i].setFromMatrixPosition(b.ballen.matrixWorld));
        }
        this.richtung = this.gier;
        this.kurs.setFromAxisAngle(y,this.richtung);
      }
      this.seit = Infinity;
    } else {
      this.seit = this.flug ? 0 : this.seit+dt;
      this.tempo = tempo;
      this.gier = gier;
    }
    this.flug = luft.inLuft;
    // Setzungen zur Darstellung. Am Boden drückt das Gewicht auf den
    // Vorfuß, die Knie geben 0,10 s nach. Im Lauf übernimmt schon im
    // nächsten Schritt die vorhandene Stützphase des anderen Fußes.
    const ab = this.lauf ? w.anschluss : w.landung;
    if (!this.flug && this.seit>=ab) {
      this.schwerpunkt(this.last);
      const links = this.aufsatz[0].setFromMatrixPosition(this.seiten[0].ballen.matrixWorld).y;
      const rechts = this.aufsatz[1].setFromMatrixPosition(this.seiten[1].ballen.matrixWorld).y;
      if (Math.abs(links-rechts)>.005) this.stuetze = links<rechts ? 0 : 1;
      return;
    }
    const t = this.freiSeit = this.flug ? luft.seit+dt : flugzeit;
    const u = this.lauf ? Math.min(1,t/flugzeit) : T.MathUtils.clamp((t-abdruck)/rest,0,1);
    const auf = this.flug ? 1 : 1-smoothstep(this.seit,0,ab);
    const gewicht = auf*smoothstep(t,0,this.lauf ? .15 : .075);
    const senken = this.flug ? 0 : smoothstep(this.seit,0,w.fangen);
    const scheitel = smoothstep(u,.2,.53)*(1-smoothstep(u,.53,.94));
    const strecken = smoothstep(u,.5,1);
    const feder = 1-smoothstep(t,abdruck/2,abdruck+.02);
    const ausholen = smoothstep(t,.06,.29)*(1-smoothstep(t,.29,.62));
    // Die Kamera darf in der Luft weiterdrehen. Erst die Stütze bei
    // Bodenkontakt liefert wieder ein Drehmoment um die Hochachse.
    const diff = this.richtung-gier;
    if (diff) {
      this.becken.getWorldQuaternion(q);
      const winkel = Math.atan2(Math.sin(diff),Math.cos(diff))*auf;
      q.premultiply(dreh.setFromAxisAngle(y,winkel));
      this.becken.quaternion.copy(this.becken.parent!.getWorldQuaternion(eltern).invert().multiply(q));
    }
    const drehen = (k:T.Object3D, winkel:number, ab:number, basis:T.Quaternion) => {
      q.copy(this.kurs).multiply(dreh.setFromAxisAngle(z,ab*GRAD))
        .multiply(dreh.setFromAxisAngle(x,winkel*GRAD)).multiply(basis);
      k.parent!.getWorldQuaternion(eltern).invert();
      k.quaternion.slerp(q.premultiply(eltern),gewicht);
    };
    for (const [i,b] of this.seiten.entries()) {
      const seite = i ? 1 : -1;
      const schub = i===this.stuetze;
      // Winkel in Grad gegen die Lotrechte, positiv nach vorn. Beim
      // Abdruck bleibt das Stützbein hinten, das Gegenknie führt.
      const oben = this.lauf ? (schub ? -13+26*scheitel : 51+15*scheitel-28*strecken)
        : 5+22*feder+31*scheitel+10*strecken;
      const beugung = this.lauf ? (schub ? 9+49*scheitel+35*strecken : 68+9*scheitel-48*strecken)
        : 9+43*feder+45*scheitel+16*strecken;
      drehen(b.huefte,oben,seite*2,bein);
      drehen(b.knie,oben-beugung,seite*2,bein);
      // Am Rig liegt die Sohle bei rund 67° flach. Beim Aufsatz steht
      // die Ferse noch hoch und rollt dann unter Last ab.
      const ferse = this.lauf ? 0 : 24*(1-smoothstep(t,.075,.19));
      const sohlenwinkel = this.lauf && schub ? 35 : 40+18*strecken+7*senken+ferse;
      drehen(b.fuss,sohlenwinkel,0,bein);
      const schwung = this.lauf ? (schub ? 53-59*strecken : -47+44*strecken)
        : -22+94*ausholen+39*strecken;
      drehen(b.schulter,schwung,seite*13,arm);
      drehen(b.elle,schwung+(this.lauf ? 69 : 24),-seite*4,arm);
    }
    this.schwerpunkt(lage);
    ziel.copy(this.last).sub(lage);
    if (!this.flug) ziel.y -= senken*(this.lauf ? w.laufTiefe : w.standTiefe);
    else if (!this.lauf) ziel.y += versatz(t);
    this.becken.getWorldPosition(ort).addScaledVector(ziel,auf);
    this.becken.position.copy(this.becken.parent!.worldToLocal(ort));
    if (boden && this.sohle) {
      vor.set(0,0,-1).applyQuaternion(this.kurs);
      for (const [i,b] of this.seiten.entries()) {
        const traegt = this.flug ? !this.lauf && t<=abdruck : !this.lauf || i!==this.stuetze;
        if (traegt) {
          b.ballen.getWorldPosition(lage);
          if (this.seit===0) this.aufsatz[i].copy(lage);
          lage.sub(this.aufsatz[i]).setY(0);
        }
        b.fuss.getWorldPosition(ziel);
        if (traegt) ziel.addScaledVector(lage,-auf);
        const h = this.sohle.knoechelhoehe(i,ziel.x,ziel.z,b.fuss.getWorldQuaternion(q),b.ballen,boden);
        if (!traegt && ziel.y>h) continue;
        ziel.y = Math.max(h,lerp(ziel.y,h,auf));
        zweiKnochen(b.huefte,b.knie,b.fuss,ziel,vor);
      }
    }
  }
}
