/** D1463 · Die Aufnahme führt den Rumpf. Das Ziel gehört der Spielerin.
 * Erst nach Fuß- und Waffenbindung steht das Bezugssystem der Brust fest. */
import * as T from 'three';
import A from '../../content/anatomie.json';
import { FIGUR, GRAD } from '../figur/werte.js';
import type { Bewegungsart } from '../figur/kette.js';
import { rollzeit } from './kimodorolle.js';

const { clamp, lerp } = T.MathUtils;
const neutral = (name:keyof typeof A.neutral) => new T.Quaternion().fromArray(A.neutral[name]).normalize();
const brust = neutral('spine_03'), hals = neutral('neck_01'), kopf = neutral('Head');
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

// 127_24, Spine1 → Head. Den Weg des Kinns vom gestrecktesten Bild
// am Handaufsatz übernehmen. Dieselbe Zeitabbildung wie die Roll-GLB.
const streckung = Math.min(...A.rollnicken);
const aufsatz = A.rollnicken.indexOf(streckung);
function kinn(zeit:number) {
  const bild = 5+120*rollzeit(zeit*60);
  const x = clamp((bild-57)/4,aufsatz,A.rollnicken.length-1);
  return (lerp(A.rollnicken[Math.floor(x)],A.rollnicken[Math.ceil(x)],x-Math.floor(x))-streckung)*GRAD;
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

function grenze(a:typeof A.ausweichen, faktor:number) {
  winkel.x = clamp(winkel.x,-a.heben*faktor,a.senken*faktor);
  winkel.y = clamp(winkel.y,-a.drehen*faktor,a.drehen*faktor);
  winkel.z = clamp(winkel.z,-a.neigen*faktor,a.neigen*faktor);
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

export class Kimodoblick {
  private readonly wirbel;
  private readonly hals;
  private readonly kopf;
  private readonly kette;
  private readonly vorher = new T.Quaternion();
  private bereit = false;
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
    blickImRaum(h.getWorldQuaternion(q),ziel);
    if (rollzeitS !== undefined) {
      // Während der Schulterrolle keine Stabilisierung gegen die Welt.
      // Drehung und seitliche Auslage bleiben aus der Aufnahme.
      winkel.setFromQuaternion(q.copy(lage).invert().multiply(ziel));
      winkel.x = kinn(rollzeitS);
      ziel.setFromEuler(winkel).premultiply(lage);
    } else if (fokus || tritt || art==='hieb') {
      // Auch bei Richtungswechsel ohne Gegner bleibt für den ganzen
      // Ausweichschritt der Kurs beim Tastendruck maßgeblich.
      zielrichtung(h,fokus,richtung);
    } else {
      // Im Lauf bleibt der in Koerperfein stabilisierte Rest von 143_03
      // und 16_45/46 mitsamt der Kopffolge beim Antritt erhalten. Den
      // gesamten Vorlauf zur Bahn ab der Körperrichtung begrenzen.
      if (lauf) winkel.setFromQuaternion(ziel);
      else winkel.set(0,richtung,0);
      // Koerperfein.halteBlick stabilisiert gegen die Hüfte (richtung).
      // Beide Differenzen einzeln falten, sonst kann der Rest bei einer
      // Kehrtwende den gewünschten Drehsinn wechseln.
      const kurs = (bahn ?? richtung)-richtung;
      const aufnahme = winkel.y-richtung;
      const weg = Math.atan2(Math.sin(kurs),Math.cos(kurs)) + Math.atan2(Math.sin(aufnahme),Math.cos(aufnahme));
      const max = A.ausweichen.drehen*einheit;
      winkel.y = richtung+clamp(weg,-max,max);
      ziel.setFromEuler(winkel);
    }
    const dauer = !tritt && (art==='stand' || art==='gang' || art==='hut');
    winkel.setFromQuaternion(q.copy(lage).invert().multiply(ziel));
    grenze(A.kopf,einheit*(dauer ? A.arbeit : 1));
    relativ.setFromEuler(winkel);
    // Winkelgeschwindigkeit gegen die Brust, nicht um den rollenden
    // Körper herum. Ein gemeinsames Budget für alle drei Freiheitsgrade.
    if (this.bereit) mitTempo(this.vorher,A.kopf.tempo*einheit*dt);
    this.vorher.copy(relativ);
    this.bereit = true;

    // Die vorhandene Blickregel verteilt den Zielblick bereits auf die
    // Brust. Den Rest ab spine_03 auf Hals und Kopf verteilen.
    this.hals.b.quaternion.copy(ausBrust).multiply(q.identity().slerp(relativ,FIGUR.kimodo.kopf.hals)).multiply(hals);
    h.quaternion.copy(this.hals.b.quaternion).invert().multiply(ausBrust).multiply(relativ).multiply(kopf);
    if (tritt) this.mitdrehen(fokus,richtung);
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

  /** Nur im Schritt. Bei starker Vorneigung übernimmt die Brust den
   * Restweg, wenn der Hals allein nicht mehr ausreicht. Im Schlag
   * bleibt die ganze Waffenkette unangetastet. Bei nahem Fokus wandert
   * der Strahlursprung mit, daher gegen den neuen Ort nachlösen. */
  private mitdrehen(fokus:Fokus, richtung:number) {
    const h = this.kopf.b;
    for (let n=0;n<8;n++) {
      if (fokus) zielrichtung(h,fokus,richtung);
      rest.copy(ziel).invert().multiply(blickImRaum(h.getWorldQuaternion(q),lage));
      winkel.setFromQuaternion(rest);
      grenze(A.ausweichen,einheit);
      q.setFromEuler(winkel);
      if (q.angleTo(rest)<1e-7) return;
      // Aus dem Zielrahmen über die Grundrichtung der Figur in die Welt.
      ziel.premultiply(vorn);
      rest.invert().premultiply(q).premultiply(ziel).multiply(ziel.invert());
      // Oben ist der letzte Wirbel. Gleiche Anteile der Weltdrehung,
      // von oben nach unten, solange die Eltern noch unverändert sind.
      q.copy(rest); rest.identity().slerp(q,1/this.wirbel.length);
      for (let i=this.wirbel.length-1;i>=0;i--) {
        const {b} = this.wirbel[i];
        b.parent!.getWorldQuaternion(q);
        b.quaternion.premultiply(ziel.copy(q).invert().multiply(rest).multiply(q));
      }
      if (!fokus) return;
    }
  }
}
