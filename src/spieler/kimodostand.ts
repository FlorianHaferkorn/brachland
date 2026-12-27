/** D1338/1339 · Der freie Stand ist ein eigener Clip. So kennt auch die
 * Inertialisierung die gerade belastete Seite, wenn der Anlauf beginnt. */
import * as T from 'three';
import { atemSchritt, neuerAtem } from '../figur/fortbewegung.js';
import { FIGUR, GRAD } from '../figur/werte.js';
import type { FeinEingabe } from '../figur/laufzeit.js';
import { laufhandAusStand } from './leerehaende.js';
import { gelenkclip } from './kimodogelenke.js';
import { zweiKnochen } from './fussik.js';

type Knoechel = NonNullable<FeinEingabe['knoechelhoehe']>;
const ebene = () => 0;
const w = FIGUR.kimodo.stand;
const atem = { ...FIGUR.atem, hubGrad: w.atemGrad, erholung: w.erholung };

/** Eine Sekunde Clipzeit je Wechsel. Das erste und letzte Zehntel
 * beider Wechsel lassen Spielraum für die Unruhe auf dem Standbein. */
function standclip(figur: T.Object3D, quelle: T.AnimationClip, hoehe: Knoechel, bewaffnet = false) {
  const kn = (name:string) => figur.getObjectByName(name)!;
  const becken = kn('pelvis'), ruecken = kn('spine_01');
  const q = figur.getWorldQuaternion(new T.Quaternion());
  const quer = new T.Vector3(1,0,0).applyQuaternion(q);
  const hoch = new T.Vector3(0,1,0).applyQuaternion(q);
  const vor = new T.Vector3(0,0,-1).applyQuaternion(q);
  const welt = (b:T.Object3D) => b.getWorldQuaternion(new T.Quaternion());
  const stelle = (b:T.Object3D, lage:T.Quaternion) => b.quaternion.copy(welt(b.parent!).invert().multiply(lage));
  const dreh = (achse:T.Vector3, grad:number) => new T.Quaternion().setFromAxisAngle(achse,grad*GRAD);
  const ort = (b:T.Object3D) => b.getWorldPosition(new T.Vector3());
  const richtung = (b:T.Object3D, ende:T.Object3D, ziel:T.Vector3) =>
    stelle(b,new T.Quaternion().setFromUnitVectors(ort(ende).sub(ort(b)).normalize(),ziel.normalize()).multiply(welt(b)));
  // Nur beim Laden. Am tatsächlichen Rig rechnen, die Bindepose danach
  // wiederherstellen, auch wenn drei den gleichen Stand schon verwendet.
  const spuren = quelle.tracks.map(t=>{
    const [name,art] = t.name.split('.'), b = kn(name);
    const wert = art==='position' ? b.position : b.quaternion;
    return {t,wert,alt:wert.toArray(),werte:[] as number[]};
  });
  const zeiten = Array.from({length:121},(_,i)=>i/60);
  try {
    for (const zeit of zeiten) {
      for (const s of spuren) s.wert.fromArray(s.t.values);
      const u = zeit < 1 ? zeit : zeit-1, zielseite = zeit < 1 ? 1 : -1;
      const last = zielseite*(2*u-1), kipp = last*w.kippenGrad;
      const seit = last*(w.versatz+w.schwanken);
      const fuesse = ['l','r'].map(s=>kn('foot_'+s));
      const fuss = fuesse.map(welt), ziele = fuesse.map(f=>figur.worldToLocal(ort(f)));
      const ballen = ['l','r'].map(s=>welt(kn('ball_'+s)));
      const brust = welt(ruecken);
      // Lokales −x ist rechts, z oben. Das entlastete Hüftgelenk sinkt,
      // die Wirbelsäule richtet sich über dem versetzten Becken auf.
      becken.position.x = -seit;
      becken.position.z -= w.senken + (bewaffnet ? FIGUR.kimodo.bereit.senken : 0);
      stelle(becken,dreh(vor,-kipp).multiply(welt(becken)));
      stelle(ruecken,brust);
      let senken = 0;
      const zieleWelt = [];
      for (const [j,s] of ['l','r'].entries()) {
        const seite = j ? 1 : -1;
        const [oben,unten,f,b,schulter,arm,elle,hand] =
          ['thigh','calf','foot','ball','clavicle','upperarm','lowerarm','hand'].map(n=>kn(n+'_'+s));
        const lage = fuss[j], spur = b.position.clone().applyQuaternion(lage);
        const gier = Math.atan2(spur.dot(quer),spur.dot(vor))/GRAD-seite*w.ausGrad;
        const aus = dreh(hoch,gier);
        const knoechel = ziele[j].setX(seite*w.breite/2);
        if (bewaffnet) knoechel.z += seite*FIGUR.kimodo.bereit.versatz;
        // Nach dem Verlagern hebt die freie Ferse kurz an. Der Ballen
        // bleibt am Ort, die Zehen behalten ihre Weltlage.
        const ferse = seite!==zielseite ? w.ferseGrad*Math.sin(Math.PI*T.MathUtils.clamp((u-.55)/.3,0,1))**2 : 0;
        const drehen = dreh(quer.clone().applyQuaternion(aus),-ferse);
        const hebel = spur.applyQuaternion(aus);
        knoechel.add(hebel.clone().sub(hebel.applyQuaternion(drehen)).applyQuaternion(q.clone().invert()));
        drehen.multiply(aus).multiply(lage);
        b.quaternion.copy(drehen.clone().invert().multiply(aus).multiply(ballen[j]));
        const y = hoehe(j,knoechel.x,knoechel.z,q.clone().invert().multiply(drehen),b,ebene);
        senken += (knoechel.y-y)/2;
        zieleWelt.push({oben,unten,f,ziel:figur.localToWorld(knoechel.setY(y)),drehen});
        stelle(schulter,dreh(hoch,seite*w.schulterGrad).multiply(welt(schulter)));
        const achse = hoch.clone().negate().applyQuaternion(dreh(vor,-seite*w.abGrad));
        richtung(arm,elle,achse.clone().applyQuaternion(dreh(quer,w.armGrad)));
        richtung(elle,hand,achse.applyQuaternion(dreh(quer,w.armGrad+w.elleGrad)));
      }
      becken.position.z -= senken;
      for (const {oben,unten,f,ziel,drehen} of zieleWelt) {
        zweiKnochen(oben,unten,f,ziel,vor);
        stelle(f,drehen);
      }
      for (const s of spuren) s.werte.push(...s.wert.toArray());
    }
  } finally {
    for (const s of spuren) s.wert.fromArray(s.alt);
  }
  return gelenkclip(new T.AnimationClip(bewaffnet ? 'Kim_Bereit' : 'Kim_Stand',2,spuren.map(({t,werte})=>t.getValueSize()===3 ?
    new T.VectorKeyframeTrack(t.name,zeiten,werte) : new T.QuaternionKeyframeTrack(t.name,zeiten,werte))),figur);
}

export class Kimodostand {
  readonly aktion: T.AnimationAction;
  readonly bereit: T.AnimationAction;
  private saat = FIGUR.kimodo.lauf.haltung.seed;
  private luft = neuerAtem();
  private uhr = 0;
  private beginn = this.zahl(w.warten);
  private dauer = this.zahl(w.wechsel);
  private rechts = false;
  private seit = 0;
  private bis = this.zahl(w.schwankzeit);
  private alt = 0;
  private ziel = this.zahl([-1,1]);
  hub = 0;
  zeit = 0;

  constructor(figur:T.Object3D, mixer:T.AnimationMixer, quelle:T.AnimationClip, hoehe:Knoechel) {
    this.aktion = mixer.clipAction(standclip(figur,laufhandAusStand(quelle),hoehe));
    this.bereit = mixer.clipAction(standclip(figur,quelle,hoehe,true));
  }

  private zahl([a,b]:[number,number]) {
    this.saat = (Math.imul(this.saat,1664525)+1013904223)>>>0;
    return a+(b-a)*this.saat/4294967296;
  }

  schritt(dt:number, frei:boolean, sprint:number, ausdauer=1, bewaffnet=false) {
    this.hub = atemSchritt(this.luft, Math.max(sprint,1-ausdauer), dt, atem);
    if (!frei) { this.uhr = 0; return; }
    this.uhr += dt;
    if (this.uhr>=this.beginn+this.dauer) {
      this.uhr -= this.beginn;
      this.beginn = this.zahl(w.warten);
      this.dauer = this.zahl(w.wechsel);
      this.rechts = !this.rechts;
    }
    this.seit += dt;
    if (this.seit>=this.bis) {
      this.seit -= this.bis;
      this.bis = this.zahl(w.schwankzeit);
      this.alt = this.ziel;
      this.ziel = this.zahl([-1,1]);
    }
    const drift = T.MathUtils.lerp(this.alt,this.ziel,T.MathUtils.smoothstep(this.seit,0,this.bis));
    const rand = w.schwanken/(w.versatz+w.schwanken);
    const t = T.MathUtils.smootherstep(this.uhr,this.beginn,this.beginn+this.dauer);
    this.zeit = Number(this.rechts)+rand/2+t*(1-rand)+drift*rand/2*(this.rechts?-1:1);
    return bewaffnet ? this.bereit : this.aktion;
  }
}
