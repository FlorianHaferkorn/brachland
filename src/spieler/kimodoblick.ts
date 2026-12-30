/** D1463 · Die Aufnahme führt den Rumpf. Das Ziel gehört der Spielerin.
 * Erst nach Fuß- und Waffenbindung steht das Bezugssystem der Brust fest. */
import * as T from 'three';
import A from '../../content/anatomie.json';
import { FIGUR, GRAD } from '../figur/werte.js';
import type { Bewegungsart } from '../figur/kette.js';

const { clamp } = T.MathUtils;
const neutral = (name:keyof typeof A.neutral) => new T.Quaternion().fromArray(A.neutral[name]).normalize();
const brust = neutral('spine_03'), hals = neutral('neck_01'), kopf = neutral('Head');
const ausHals = hals.clone().invert();
const ausBrust = brust.clone().invert(), ausKopf = kopf.clone().invert();
const bezug = ['pelvis',...A.mitbewegung.rumpf].map(name=>neutral(name as keyof typeof A.neutral));
const vorn = new T.Quaternion(0,1,0,0);

/** Stand Bild 30 ist der Nullpunkt. Weltachsen des Knochens * inverse
 * Neutralstellung, YXZ: X positiv Kinn abwärts, Y positiv nach links.
 * Die Figur läuft bei Gier 0 nach −Z, Head schaut lokal nach +Z. */
export function blickImRaum(welt:T.Quaternion, ziel=new T.Quaternion()) {
  return ziel.multiplyQuaternions(vorn,welt).multiply(ausKopf).normalize();
}

export function kopfGegenBrust(rumpf:T.Quaternion, welt:T.Quaternion) {
  return new T.Quaternion().multiplyQuaternions(brust,rumpf.clone().invert()).multiply(welt).multiply(ausKopf).normalize();
}

type Fokus = { x:number; y:number; z:number } | null;
const rahmen = (b:T.Object3D) => ({b,vor:new T.Quaternion()});
const winkel = new T.Euler(0,0,0,'YXZ');
const start = new T.Euler(0,0,0,'YXZ');
const ort = new T.Vector3(), lage = new T.Quaternion(), ziel = new T.Quaternion(), relativ = new T.Quaternion();
const q = new T.Quaternion(), rest = new T.Quaternion();
// Sicherheitsabstand nach innen für die Rundung in den Float32-Spuren.
const einheit = GRAD*(1-2**-19);
const rumpf = {heben:A.wirbel.strecken,senken:A.wirbel.beugen,drehen:A.wirbel.drehen,neigen:A.wirbel.neigen};

function grenze(a:typeof rumpf, faktor:number) {
  winkel.x = clamp(winkel.x,-a.heben*faktor,a.senken*faktor);
  winkel.y = clamp(winkel.y,-a.drehen*faktor,a.drehen*faktor);
  winkel.z = clamp(winkel.z,-a.neigen*faktor,a.neigen*faktor);
}

const halsgrenze={heben:A.hals.strecken,senken:A.hals.beugen,drehen:A.hals.drehen,neigen:A.hals.neigen};

// Die Halslänge ist fest. An einem Anschlag das Kopfzentrum mit
// den noch freien Achsen möglichst am Ort der Aufnahme halten. Die
// Änderung pro Radiant ist das Kreuzprodukt der Achse mit dem Hebel.
function halsort(original:T.Quaternion) {
  const achse=new T.Vector3(0,1,0).applyQuaternion(hals);
  const ziel=achse.clone().applyQuaternion(original);
  winkel.setFromQuaternion(original);
  grenze(halsgrenze,einheit);
  const lage=new T.Quaternion().setFromEuler(winkel);
  if(lage.angleTo(original)<1e-7) return;
  const arm=new T.Vector3(), fehler=new T.Vector3(), ableitung=new T.Vector3();
  for(let i=0;i<80;i++) {
    arm.copy(achse).applyQuaternion(lage);
    fehler.subVectors(ziel,arm);
    if(fehler.lengthSq()<1e-8) break;
    const c=Math.cos(winkel.y), s=Math.sin(winkel.y);
    const x=ableitung.set(c,0,-s).cross(arm).dot(fehler);
    const y=ableitung.set(0,1,0).cross(arm).dot(fehler);
    const z=ableitung.set(0,0,1).applyQuaternion(lage).cross(arm).dot(fehler);
    const a=winkel.x,b=winkel.y,d=winkel.z;
    winkel.set(a+x/2,b+y/2,d+z/2);
    grenze(halsgrenze,einheit);
    if(Math.max(Math.abs(a-winkel.x),Math.abs(b-winkel.y),Math.abs(d-winkel.z))<1e-8) break;
    lage.setFromEuler(winkel);
  }
}

/** Beim Übertragen von 102_24 und 102_25 kommt die gepackte Spur
 * bereits über den vollen Umfang hinaus. Den Überschuss je Achse
 * vor der Eintrittsblende abtragen. Die Originalspuren bleiben erhalten. */
export function schrittkopf(spuren:T.KeyframeTrack[], dauer:number) {
  const namen=['neck_01.quaternion','Head.quaternion'];
  const index=namen.map(n=>spuren.findIndex(t=>t.name===n));
  const lese=index.map(i=>spuren[i].InterpolantFactoryMethodLinear(new Float32Array(4)));
  const werte:number[][]=[[],[]];
  const n=Math.round(dauer*60);
  const zeiten=Array.from({length:n+1},(_,i)=>i*dauer/n);
  for(const t of zeiten) {
    const [unten,oben]=lese.map(k=>new T.Quaternion().fromArray(k.evaluate(t)).normalize());
    winkel.setFromQuaternion(relativ.copy(brust).multiply(unten).multiply(oben).multiply(ausKopf));
    grenze(A.kopf,einheit);
    relativ.setFromEuler(winkel);
    halsort(q.copy(brust).multiply(unten).multiply(ausHals));
    unten.setFromEuler(winkel).premultiply(ausBrust).multiply(hals);
    oben.copy(unten).invert().multiply(ausBrust).multiply(relativ).multiply(kopf);
    werte[0].push(...unten.toArray());
    werte[1].push(...oben.toArray());
  }
  index.forEach((j,i)=>{ spuren[j]=new T.QuaternionKeyframeTrack(namen[i],zeiten,werte[i]); });
}

function zielrichtung(h:T.Object3D, fokus:Fokus, richtung:number) {
  let nick = 0;
  if (fokus) {
    h.getWorldPosition(ort);
    const x = fokus.x-ort.x, z = fokus.z-ort.z, d = Math.hypot(x,z);
    if (d>0) richtung = Math.atan2(-x,-z);
    nick = Math.atan2(ort.y-fokus.y,d);
  }
  ziel.setFromEuler(winkel.set(nick,richtung,0));
}

// Die kürzeste Drehung zwischen zwei erlaubten Haltungen kann die
// Winkelgrenze unterwegs verlassen. Bei begrenztem Tempo deshalb im
// YXZ-Bereich interpolieren. |ω|² = dx² + dy² + dz² − 2 sin(x) dy dz.
// Bei ±45° liegt das Maximum entlang der Strecke an einem der Enden.
function mitTempo(von:T.Quaternion, schritt:number) {
  start.setFromQuaternion(von);
  const x = winkel.x-start.x, y = winkel.y-start.y, z = winkel.z-start.z;
  const weg = Math.max(Math.abs(x),Math.abs(y),Math.abs(z),
    Math.sqrt(x*x+y*y+z*z-2*Math.min(Math.sin(start.x)*y*z,Math.sin(winkel.x)*y*z)));
  if (weg<=schritt) return;
  const f = schritt/weg;
  relativ.setFromEuler(winkel.set(start.x+x*f,start.y+y*f,start.z+z*f));
}

// Einzelgrenzen am Hals und am Kopfgelenk. Ein schneller Wechsel
// kann trotz langsamer Gesamtdrehung lokal zu viel verlangen.
function halteTeil(lage:T.Quaternion, alt:T.Quaternion, weg:number) {
  winkel.setFromQuaternion(lage);
  const {x,y,z}=winkel;
  grenze(halsgrenze,einheit);
  if(Number.isFinite(weg)) {
    start.setFromQuaternion(alt);
    winkel.x=clamp(winkel.x,start.x-weg,start.x+weg);
    winkel.y=clamp(winkel.y,start.y-weg,start.y+weg);
    winkel.z=clamp(winkel.z,start.z-weg,start.z+weg);
  }
  if(Math.max(Math.abs(x-winkel.x),Math.abs(y-winkel.y),Math.abs(z-winkel.z))<1e-10) return false;
  lage.setFromEuler(winkel);
  return true;
}

export class Kimodoblick {
  private readonly wirbel;
  private readonly hals;
  private readonly kopf;
  private readonly kette;
  private readonly vorher = new T.Quaternion();
  private readonly halsAlt = new T.Quaternion();
  private readonly kopfAlt = new T.Quaternion();
  private bereit = false;
  private vorlauf = 0;
  private standrest = 0;
  private gesetzt = false;

  constructor(figur:T.Object3D) {
    const kn = (name:string) => rahmen(figur.getObjectByName(name)!);
    this.wirbel = A.mitbewegung.rumpf.map(kn);
    this.hals = kn(A.mitbewegung.blick[1]);
    this.kopf = kn(A.mitbewegung.blick[2]);
    this.kette = [...this.wirbel,this.hals,this.kopf];
  }

  /** Vor allen anderen Rückstellungen, damit keine Korrektur in die
   * Trägheitsblende des nächsten Bildes zurückläuft. */
  loese() {
    if (this.gesetzt) for (const {b,vor} of this.kette) b.quaternion.copy(vor);
    this.gesetzt = false;
  }

  schritt(dt:number, art:Bewegungsart, richtung:number, fokus:Fokus, tritt:boolean,
          lauf:boolean, bewaffnet:boolean, rollzeitS?:number, bahn?:number) {
    const oben = this.wirbel.at(-1)!.b;
    for (const {b,vor} of this.kette) vor.copy(b.quaternion);
    this.gesetzt = true;
    if (!bewaffnet || art!=='hieb') this.verteile();
    oben.getWorldQuaternion(lage).multiply(ausBrust).premultiply(vorn).normalize();
    const h = this.kopf.b;
    // Kimodo30. Die Aufnahme enthält bereits die Eigenbewegung des
    // Kopfes, auch beim Einrollen. Am eigenen Hals messen, sonst kippt
    // ein im Raum fixierter Blick die Brust gegen den Schritt.
    relativ.copy(brust).multiply(this.hals.vor).multiply(this.kopf.vor).multiply(ausKopf).normalize();
    const aufnahme = tritt || lauf || rollzeitS!==undefined || art==='rolle' || art==='luft' || art==='gang';
    if (aufnahme) {
      winkel.setFromQuaternion(relativ);
      // Nur den Kursvorlauf dämpfen, nie die Eigenbewegung. Beim
      // Ausweichschritt und in der Rolle bleiben alle drei Achsen frei.
      if (!tritt && art!=='rolle' && rollzeitS===undefined && bahn!==undefined) {
        const d=bahn-richtung, max=A.kopf.hilfe*einheit;
        const weg=clamp(Math.atan2(Math.sin(d),Math.cos(d)),-max,max);
        this.vorlauf += (weg-this.vorlauf)*(1-2**(-dt/FIGUR.kimodo.kopf.halbwert));
        winkel.y += this.vorlauf;
      } else this.vorlauf=0;
    } else {
      this.vorlauf=0;
      zielrichtung(h,fokus,richtung);
      q.copy(lage).invert().multiply(ziel);
      if (fokus && (art==='stand' || art==='hut')) q.copy(relativ.rotateTowards(q,A.kopf.hilfe*einheit));
      winkel.setFromQuaternion(q);
    }
    grenze(A.kopf,einheit);
    relativ.setFromEuler(winkel);
    // Winkelgeschwindigkeit gegen die Brust, nicht um den rollenden
    // Körper herum. Ein gemeinsames Budget für alle drei Freiheitsgrade.
    // Beim Antritt zuerst den Rest des Standblicks lösen. Sobald
    // die Kopfspur eingeholt ist, entfällt auch diese Überblendung.
    const halb=FIGUR.kimodo.kopf.halbwert;
    let tempo=A.kopf.tempo;
    if(art==='stand' && !aufnahme) this.standrest=halb;
    else if(this.standrest>0 && art==='gang' && !tritt) {
      tempo=T.MathUtils.lerp(tempo,A.kopf.hilfe/halb,T.MathUtils.smoothstep(this.standrest,0,halb));
      this.standrest=relativ.angleTo(this.vorher)>tempo*einheit*dt ? Math.max(0,this.standrest-dt):0;
    } else this.standrest=0;
    if (this.bereit) mitTempo(this.vorher,tempo*einheit*dt);
    const weg=this.bereit ? A.hals.tempo*einheit*dt : Infinity;
    // Nur einen echten Restweg teilen. Ist eine Teilstrecke erschöpft,
    // übernimmt die andere den noch offenen Winkel. Die Gesamtlage
    // bleibt erhalten, solange sie mit beiden Grenzen erreichbar ist.
    const delta=rest.copy(relativ).multiply(q.copy(brust).multiply(this.hals.vor)
      .multiply(this.kopf.vor).multiply(ausKopf).normalize().invert());
    const unten=q.identity().slerp(delta,FIGUR.kimodo.kopf.hals)
      .multiply(brust).multiply(this.hals.vor).multiply(ausHals).normalize();
    const obenTeil=rest;
    for(let i=0;i<8;i++) {
      halteTeil(unten,this.halsAlt,weg);
      obenTeil.copy(unten).invert().multiply(relativ);
      if (!halteTeil(obenTeil,this.kopfAlt,weg)) break;
      if(i<7) unten.copy(relativ).multiply(lage.copy(obenTeil).invert());
    }
    this.vorher.multiplyQuaternions(unten,obenTeil);
    this.halsAlt.copy(unten);
    this.kopfAlt.copy(obenTeil);
    this.bereit=true;
    this.hals.b.quaternion.copy(ausBrust).multiply(unten).multiply(hals);
    h.quaternion.copy(ausHals).multiply(obenTeil).multiply(kopf);
  }

  /** Die Brustlage aus der Aufnahme ist das Ziel. Bei Überstreckung
   * einer Teilstrecke führt der nächste Wirbel den offenen Drehweg
   * weiter. Das Produkt und damit die Blickvorgabe bleiben gleich. */
  private verteile() {
    for (let i=0;i<this.wirbel.length-1;i++) {
      const unten = this.wirbel[i].b.quaternion, oben = this.wirbel[i+1].b.quaternion;
      q.copy(bezug[i]).multiply(unten).multiply(rest.copy(bezug[i+1]).invert()).normalize();
      winkel.setFromQuaternion(q);
      grenze(rumpf,einheit);
      if (q.angleTo(rest.setFromEuler(winkel))<1e-7) continue;
      q.copy(unten).multiply(oben);
      unten.copy(bezug[i]).invert().multiply(rest).multiply(bezug[i+1]);
      oben.copy(unten).invert().multiply(q).normalize();
    }
  }

}
