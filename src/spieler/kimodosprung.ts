/** D1338/1339 · Ein CMU-Schnitt je Sprung. Die Spielregel bewegt die
 * Gruppe, der sichtbare Körper drückt länger ab und setzt früher auf. */
import * as T from 'three';
import type { Luft } from '../figur/sprung.js';
import { FIGUR } from '../figur/werte.js';
import type { baueSohlenkontakt } from './sohlenkontakt.js';
import { BEWEGUNG, SCHWERKRAFT } from './tempo.js';
import { schuhbindung } from './kimodogelenke.js';
import { zweiKnochen } from './fussik.js';
import { spiegle } from './leerehaende.js';

type Boden = (x:number,z:number)=>number;
type Sohle = NonNullable<ReturnType<typeof baueSohlenkontakt>>;
const { smoothstep, lerp } = T.MathUtils;
const vor = new T.Vector3();
const hoch = new T.Vector3(0,1,0), ort = new T.Vector3(), lot = new T.Vector3();
const q = new T.Quaternion(), eltern = new T.Quaternion(), dreh = new T.Quaternion();
const w = FIGUR.kimodo.sprung, regel = BEWEGUNG.sprung;
const flugzeit = 2*regel.kimodo/SCHWERKRAFT;
const wurf = (t:number) => t*(regel.kimodo-.5*SCHWERKRAFT*t);
const ebene = () => 0;

export class Kimodosprung {
  private readonly becken: T.Object3D;
  private readonly seiten;
  private readonly binde;
  private readonly abstand = [0,0];
  private readonly anteile: [T.Object3D,number][];
  private readonly kette = new Set<T.Object3D>();
  private readonly vorAusgleich = new T.Vector3();
  private ausgeglichen = false;
  private einstieg = 0;
  private dt = 0;
  private ersterSchritt = 0;
  private richtung = 0;
  private gier = 0;
  private tempo = 0;
  private links = false;
  private flug = false;
  private ausSprint = false;
  private seit = Infinity;
  private t = 0;
  private gewicht = 0;
  private fall = false;
  private kante = false;
  private boden: Boden = ebene;
  private readonly bank;
  private schnitt;
  private spiegel = false;

  constructor(private figur:T.Object3D, private sohle:Sohle, clips:T.AnimationClip[]) {
    const kn = (n:string)=>figur.getObjectByName(n)!;
    this.becken = kn('pelvis');
    this.binde=schuhbindung(figur);
    this.seiten = ['l','r'].map(s=>({ fuss:kn('foot_'+s), ballen:kn('ball_'+s) }));
    // Segmentmitten und Massenanteile wie in der Standprobe D1339.
    this.anteile = [[this.becken,.25],[kn('neck_01'),.25],[kn('Head'),.08]];
    for (const s of ['l','r']) this.anteile.push(
      [kn('upperarm_'+s),.015],[kn('lowerarm_'+s),.025],[kn('hand_'+s),.010],
      [kn('thigh_'+s),.05],[kn('calf_'+s),.0725],[kn('foot_'+s),.03],[kn('ball_'+s),.0075]);
    const merke = (k:T.Object3D) => {
      if (k===figur || this.kette.has(k)) return;
      if (k.parent) merke(k.parent);
      this.kette.add(k);
    };
    for (const [k] of this.anteile) merke(k);

    const lade = (daten:typeof w.stand) => {
      const quelle = clips.find(c=>c.name===daten.clip)!;
      // Die Translation entsteht aus den Stiefeln und dem Massenmodell.
      // Alle Drehungen folgen derselben Uhr, auch Wirbel und Hände.
      const spuren = quelle.tracks.filter(t=>t.name.endsWith('.quaternion')).map(t=>{
        const name = t.name.split('.')[0], b = kn(name);
        const partner = kn(name.replace(/_([lr])$/,(_,s)=>s==='l'?'_r':'_l'));
        return { b, partner, alt:b.quaternion.clone(), lese:t.InterpolantFactoryMethodLinear(new Float32Array(4)) };
      });
      // Höhe des Schwerpunkts über dem tiefsten Punkt am realen Rig
      // bei beiden Kontakten. Nur beim Laden, danach Bindepose zurück.
      const hoehe = (zeit:number) => {
        for (const s of spuren) s.b.quaternion.fromArray(s.lese.evaluate(zeit)).normalize();
        this.schwerpunkt();
        return lot.y - this.spalt(ebene);
      };
      try {
        return { daten, spuren, start:hoehe(daten.ab), ende:hoehe(daten.auf), dauer:(daten.auf-daten.ab)/daten.rate };
      } finally {
        for (const s of spuren) s.b.quaternion.copy(s.alt);
      }
    };
    this.bank = { stand:lade(w.stand), langsam:lade(w.langsam), lauf:lade(w.lauf) };
    this.schnitt = this.bank.stand;
  }

  get flugrichtung() { return this.flug ? this.richtung : undefined; }

  /** In 49_05 drückt rechts ab und links landet. */
  get landeballen() {
    return this.flug && this.schnitt===this.bank.lauf ? (this.spiegel ? 8 : 2) : 0;
  }

  private schwerpunkt() {
    lot.setScalar(0);
    this.figur.updateWorldMatrix(true,false);
    for (const k of this.kette) k.updateWorldMatrix(false,false);
    for (const [k,m] of this.anteile) lot.addScaledVector(ort.setFromMatrixPosition(k.matrixWorld),m);
  }

  private spalt(boden:Boden) {
    let tief = Infinity;
    for (const [i,b] of this.seiten.entries()) {
      b.fuss.getWorldPosition(ort);
      const h = this.sohle.knoechelhoehe(i,ort.x,ort.z,b.fuss.getWorldQuaternion(q),b.ballen,boden);
      this.abstand[i] = ort.y-h;
      tief = Math.min(tief,this.abstand[i]);
    }
    return tief;
  }

  /** Bei 16_02 und 16_07 kommen beide Sohlen auf. Wegen abweichender
   * Stiefel und Beinlängen die tiefere Seite bis zur zweiten anheben.
   * Im Flug und beim Wechsel auf ein einzelnes Laufbein nicht binden. */
  private doppelt(anteil:number) {
    if (!anteil) return;
    this.spalt(this.boden);
    const j = this.abstand[0]<this.abstand[1] ? 0 : 1;
    const fuss = this.seiten[j].fuss, knie = fuss.parent!;
    fuss.getWorldPosition(ort);
    // Ein Fuß über einer Kante ist keine zweite Stütze.
    const delta = this.abstand[1-j]-this.abstand[j];
    if (delta>FIGUR.fuss.hang.traegtBis) return;
    ort.y += delta*anteil;
    vor.set(0,0,-1).applyAxisAngle(hoch,this.richtung);
    zweiKnochen(knie.parent!,knie,fuss,ort,vor);
  }

  /** Erst nach Griff und Gelenkgrenze ist der Schwerpunkt bekannt.
   * In der Luft ist die Differenz der zwei Wurfparabeln linear, auch
   * im längeren Fall. Die Knie fangen erst bei erreichbarem Boden ab. */
  ausgleich() {
    if (!this.gewicht) return;
    this.schwerpunkt();
    const anker = ort.setFromMatrixPosition((this.figur.parent ?? this.figur).matrixWorld);
    const { daten, dauer, start, ende } = this.schnitt;
    const u = this.t-daten.druck;
    const frei = this.flug && u>0 && (u<dauer || this.kante);
    const ziel = lerp(start,ende,u/dauer) + .5*SCHWERKRAFT*u*(dauer-u);
    const ankerY = anker.y;
    const dy = this.fall ? (ankerY+ende-lot.y)*this.gewicht : ankerY-wurf(this.t)+ziel-lot.y;
    // Das Lot folgt in der Ebene dem Weg der Spielergruppe.
    this.vorAusgleich.copy(this.becken.position);
    lot.sub(anker).setY(0);
    this.becken.getWorldPosition(ort).addScaledVector(lot,-this.gewicht);
    this.becken.position.copy(this.becken.parent!.worldToLocal(ort));
    const boden = -this.spalt(this.boden);
    this.becken.getWorldPosition(ort);
    // Ein Sprungwunsch in der Flugphase des Sprints darf den Körper
    // nicht in einem Bild um den gesamten Stiefelabstand absenken.
    const anlauf = u<=0 && this.schnitt===this.bank.lauf;
    const anfang = this.einstieg + ankerY-wurf(this.t);
    const loesen = !this.flug && this.tempo>regel.standBis ? smoothstep(this.seit,daten.aus/2,daten.aus) : 0;
    const druck = anlauf ? anfang-ort.y-w.senken*this.dt : boden*(1-loesen);
    ort.y += Math.max(boden, frei || this.fall ? dy : druck);
    this.einstieg = ort.y-ankerY+wurf(this.t);
    this.becken.position.copy(this.becken.parent!.worldToLocal(ort));
    this.ausgeglichen = true;
  }

  loese() {
    if (this.ausgeglichen) this.becken.position.copy(this.vorAusgleich);
    this.ausgeglichen = false;
  }

  schritt(dt:number, luft:Luft|undefined, tempo:number, gier:number, erlaubt:boolean, boden?:Boden) {
    this.dt = dt;
    this.gewicht = 0;
    if (!erlaubt || !luft) {
      this.flug = false;
      this.seit = Infinity;
      this.tempo = 0;
      this.gier = gier;
      return;
    }
    const fall = this.fall = luft.inLuft && !luft.absprung;
    if (this.kante && !luft.inLuft) {
      this.flug = false;
      this.seit = Infinity;
      this.kante = false;
    }
    const hocke = luft.einfedern!==undefined;
    const aktiv = luft.inLuft || hocke;
    if (aktiv && !this.flug) {
      this.kante = fall;
      this.schnitt = hocke || this.tempo<regel.standBis ? this.bank.stand
        : this.tempo<=w.langsamBis ? this.bank.langsam : this.bank.lauf;
      this.ausSprint = this.schnitt===this.bank.lauf && this.tempo>BEWEGUNG.laufen.gehen+1e-6;
      this.spiegel = this.schnitt===this.bank.lauf && this.links;
      this.richtung = this.gier;
    }
    if (!aktiv) {
      this.seit = this.flug ? (this.t>0 ? 0 : Infinity) : this.seit+dt;
      this.tempo = tempo;
      this.gier = gier;
      this.einstieg = this.becken.getWorldPosition(ort).y - (this.figur.parent ?? this.figur).matrixWorld.elements[13];
      // Bei gekippter Sohle kann die Ferse näher am Grund sein als
      // der Ballen des anderen Fußes. 49_05 am tieferen Stiefel spiegeln.
      if (tempo>w.langsamBis) {
        this.spalt(boden ?? ebene);
        this.links=this.abstand[0]<this.abstand[1];
      }
    }
    this.flug = aktiv;
    const { daten, spuren, dauer } = this.schnitt;
    if (!aktiv && this.seit>=daten.aus) return;
    this.boden = boden ?? ebene;
    const vorlauf = this.schnitt===this.bank.stand ? regel.vorlaufStand : 0;
    // Luft.seit beginnt nach dem ersten Schritt bei null. Seine
    // Dauer festhalten, auch wenn die folgenden Bilder länger dauern.
    if (luft.inLuft && !luft.seit) this.ersterSchritt=dt;
    this.t = hocke ? luft.einfedern!-vorlauf : aktiv ? luft.seit+this.ersterSchritt : flugzeit+this.seit;
    const ein = fall ? luft.seit-FIGUR.sprung.fallAb : this.t+vorlauf;
    // Beim Sprint die Kniebeugung von 49_05 bis zum tiefsten Bild
    // des Abfangens erhalten (BVH-Bild 121, 0,967 s nach Bild 5).
    const auf = aktiv ? 1 : 1-smoothstep(this.seit,this.ausSprint ? daten.aus/2 : 0,daten.aus);
    // Bei 16_07 läuft der Abdruck mit 1,1-fachem Tempo. Entsprechend
    // länger aus der Antrittsbewegung überblenden, damit die Hand beim
    // gemeinsamen Vorschwingen nicht schon vor dem Abdruck umkehrt.
    this.gewicht = auf*smoothstep(ein,0,w.ein*Math.max(1,daten.rate));
    if (!this.gewicht) return;
    const u = this.t-daten.druck;
    let zeit = daten.ab + u*daten.rate;
    if (aktiv && u>dauer-w.ein && this.ueberKante()) this.kante = true;
    if (this.kante) {
      // Im Fall nur den letzten Teil der Streckung ausspielen.
      const rest = fall ? ein : u-dauer+w.ein;
      zeit = daten.auf - w.ein*daten.rate*Math.exp(-rest/w.fall);
    }
    for (const s of spuren) {
      q.fromArray(s.lese.evaluate(zeit)).normalize();
      if (this.spiegel) spiegle(q);
      const knochen=this.spiegel ? s.partner : s.b;
      // Den Längsdrall aus 49_05 ab dem ersten Bild des Abdrucks
      // übernehmen. Kimodowechsel verteilt ihn über die verfügbare Zeit.
      const arm=aktiv && !fall && this.schnitt===this.bank.lauf && knochen.name.startsWith('upperarm');
      // Kimodowechsel begrenzt den Weg der Beine zur Aufnahme bereits.
      // Zwei Blenden nacheinander verschieben den Abdruck in den Flug.
      if (this.ausSprint && aktiv && !fall && /^(thigh|calf|foot|ball)_/.test(knochen.name))
        knochen.quaternion.copy(q);
      else knochen.quaternion.slerp(q,this.gewicht);
      if (arm && this.gewicht<1) {
        dreh.copy(knochen.quaternion).invert().multiply(q);
        knochen.quaternion.multiply(dreh.setFromAxisAngle(hoch,2*Math.atan2(dreh.y,dreh.w)));
      }
    }
    // Erst am Boden kann die Figur um die Hochachse umlenken.
    const diff = this.richtung-gier;
    if (diff) {
      this.becken.getWorldQuaternion(q);
      q.premultiply(dreh.setFromAxisAngle(hoch,Math.atan2(Math.sin(diff),Math.cos(diff))*auf));
      this.becken.quaternion.copy(this.becken.parent!.getWorldQuaternion(eltern).invert().multiply(q));
    }
    if (!this.kante && this.schnitt!==this.bank.lauf && (u<=0 || u>=dauer)) {
      const bindung = u<=0 ? smoothstep(-u,0,w.ein/2) : smoothstep(u-dauer,0,w.ein/2);
      this.doppelt((this.schnitt===this.bank.stand ? auf : this.gewicht)*bindung);
      this.binde(0); this.binde(1);
    }
  }

  private ueberKante() {
    (this.figur.parent ?? this.figur).getWorldPosition(ort);
    return ort.y-wurf(this.t)>this.boden(ort.x,ort.z)+FIGUR.fuss.standHoehe;
  }
}
