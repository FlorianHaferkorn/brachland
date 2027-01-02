/** Sekundärbewegung am freien Tunika-Saum der quantisierten Quaternius-Gestalten. */
import * as THREE from 'three';
import { H, Kapsel, Saumpendel, setze } from '../figur/stoffgang.js';
import { FIGUR, G } from '../figur/werte.js';
import { bindeStoffknochen } from './lagenstoff.js';

export const stoffgangGewaehlt = (suche: string) => new URLSearchParams(suche).get('stoffgang') === '1';
export const STOFFGANG = typeof location !== 'undefined' && stoffgangGewaehlt(location.search);
const daten = FIGUR.stoffgang;

export interface Kleiderfall {
  schritt(dt: number, ort: THREE.Vector3, gier: number, wetter?: {windX: number; windZ: number}, nass?: number): void;
  loese(): void;
  verforme?(m: THREE.SkinnedMesh, i: number, p: THREE.Vector3): void;
  rechnung?: Stoffgang;
}

const an = typeof location === 'undefined' || new URLSearchParams(location.search).get('kleiderfall') !== '0';
const formen = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** Erster Index der beiden zusätzlichen Kimodo-Formen für Stoffdruck. */
export const druckformen = new WeakMap<THREE.BufferGeometry, number>();
/** Maximale Auslenkung in der Bindepose für die bewegte Sicht- und Schattenhülle. */
export const saumRadius = new WeakMap<THREE.BufferGeometry, number>();

function saumGeometrie(original: THREE.BufferGeometry): THREE.BufferGeometry {
  const vorhanden = formen.get(original);
  if (vorhanden) return vorhanden;
  const geo = original.clone();
  geo.computeBoundingBox();
  const pos = geo.getAttribute('position'), normal = geo.getAttribute('normal');
  // D923: Liegt die Jacke mit Hose und Stiefeln in einem Netz, nennt `_saum`, was mitschwingt (über 0) und wonach sich der Saum bemisst (1, die Jacke).
  const saum = geo.getAttribute('_saum') as THREE.BufferAttribute | undefined;
  let box = geo.boundingBox!;
  if (saum) { box = new THREE.Box3(); const ecke = new THREE.Vector3(); for (let i = 0; i < pos.count; i++) if (saum.getX(i) > .99) box.expandByPoint(ecke.fromBufferAttribute(pos, i)); }
  const h = box.max.y - box.min.y;
  const rueck = new THREE.Vector3(), seite = new THREE.Vector3(), punkt = new THREE.Vector3();
  const n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3();
  const u = new THREE.Vector3(), v = new THREE.Vector3();
  const mitteX = (box.max.x + box.min.x) * .5, mitteZ = (box.max.z + box.min.z) * .5;
  // Bindekoordinaten sind je GLB anders quantisiert. Das freie untere Drittel relativ zur
  // Kleidungsstückhöhe bemessen. Alle vier gerichteten Formen lassen die Gegenseite anliegen.
  const versatz = (p: THREE.Vector3, art: number, aus: THREE.Vector3) => {
    const frei = 1 - THREE.MathUtils.smoothstep((p.y - box.min.y) / h, 0, .34);
    const x = p.x - mitteX, z = p.z - mitteZ;
    if (art === 5) return aus.set(0, .065 * h * frei, 0);
    if (art === 4) return aus.set(.20 * z * frei, 0, -.20 * x * frei);
    const dx = art === 0 ? 1 : art === 1 ? -1 : 0;
    const dz = art === 2 ? 1 : art === 3 ? -1 : 0;
    const anteil = THREE.MathUtils.smoothstep((dx * x + dz * z) / h, -.10, .12);
    const f = frei * anteil * h;
    return aus.set(dx * .115 * f, .035 * f, dz * .115 * f);
  };
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position ??= [];
  geo.morphAttributes.normal ??= [];
  if (druckformen.get(original) === 0) {
    // Beim erneuten Einhängen am selben Rig liegen die Druckformen
    // vor den sechs Saumformen. Ihre Indizes am Arm bleiben gültig.
    druckformen.set(geo, 0);
    while (geo.morphAttributes.normal.length < geo.morphAttributes.position.length)
      geo.morphAttributes.normal.push(new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3));
  }
  const maxima = new Float32Array(6);
  for (let art = 0; art < 6; art++) {
    const xyz = new Float32Array(pos.count * 3), normalen = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      if (saum && saum.getX(i) < .5) continue;
      punkt.fromBufferAttribute(pos, i);
      versatz(punkt, art, rueck).toArray(xyz, i * 3);
      maxima[art] = Math.max(maxima[art], rueck.length());
      if (rueck.lengthSq() === 0) continue;
      // Die exportierten weichen Normalen entlang zweier Tangenten mitbiegen, UV-Nähte bleiben glatt.
      n.fromBufferAttribute(normal, i).normalize();
      t.set(Math.abs(n.y) > .8 ? 1 : 0, Math.abs(n.y) > .8 ? 0 : 1, 0).cross(n).normalize();
      b.crossVectors(n, t);
      const schritt = h * .001;
      versatz(seite.copy(punkt).addScaledVector(t, schritt), art, u).sub(rueck).addScaledVector(t, schritt);
      versatz(seite.copy(punkt).addScaledVector(b, schritt), art, v).sub(rueck).addScaledVector(b, schritt);
      u.cross(v).normalize().sub(n).toArray(normalen, i * 3);
    }
    geo.morphAttributes.position.push(new THREE.BufferAttribute(xyz, 3));
    geo.morphAttributes.normal.push(new THREE.BufferAttribute(normalen, 3));
  }
  // Je Achse ist nur eine Richtung aktiv; die Drehung darf mit beiden zusammenfallen.
  saumRadius.set(geo, Math.max(maxima[0], maxima[1]) + Math.max(maxima[2], maxima[3]) + maxima[4] + maxima[5]);
  formen.set(original, geo);
  original.addEventListener('dispose', () => { geo.dispose(); formen.delete(original); });
  return geo;
}

function mitSaum(figur: THREE.Object3D): THREE.SkinnedMesh | undefined {
  let netz: THREE.SkinnedMesh | undefined;
  figur.traverse(o => { if (o instanceof THREE.SkinnedMesh && (o.geometry.getAttribute('_saum') || STOFFGANG && o.userData.stoffgang)) netz = o; });
  return netz;
}

// Bewohner ohne den passenden Schnitt gehen gar nicht erst in die Auswahl. Die
// beiden Plätze werden beim Verlassen der Reichweite wieder frei.
let belegt = 0;
export function naherKleiderfall(figur: THREE.Object3D, ziel: { current: THREE.Object3D | null }, aktiv = STOFFGANG): Kleiderfall | null {
  const netz = aktiv && mitSaum(figur);
  if (!netz || !passt(netz)) return baueKleiderfall(figur,false);
  const v = new THREE.Vector3();
  let fall = baueKleiderfall(figur,false), nah = false;
  return {
    get rechnung() { return fall?.rechnung; },
    schritt(dt,ort,gier,wetter,nass) {
      const an = !!ziel.current && (nah || belegt<2)
        && figur.getWorldPosition(v).distanceToSquared(ziel.current.position)<daten.naeheM**2;
      if (an!==nah) {
        fall?.loese();
        fall = an ? neuerFall(figur,netz) : baueKleiderfall(figur,false);
        belegt += an ? 1 : -1;
        nah = an;
      }
      fall?.schritt(dt,ort,gier,wetter,nass);
    },
    loese() { if (nah) belegt--; nah = false; fall?.loese(); fall = null; },
  };
}

export function baueKleiderfall(figur: THREE.Object3D, aktiv = STOFFGANG): Kleiderfall | null {
  if (!an) return null;
  const rock = figur.getObjectByName('Female_Ranger_Body') ?? figur.getObjectByName('Male_Ranger_Body')
    ?? figur.getObjectByName('Female_Peasant_Body') ?? figur.getObjectByName('Male_Peasant_Body') ?? mitSaum(figur);
  if (!(rock instanceof THREE.SkinnedMesh)) return null;
  const original = rock.geometry;
  if (aktiv && passt(rock)) return neuerFall(figur, rock);
  if (passt(rock) && typeof location!=='undefined' && new URLSearchParams(location.search).get('stoffgang')==='0') return null;
  const anfang = original.morphAttributes.position?.length ?? 0;
  if (anfang && (anfang !== 2 || druckformen.get(original) !== 0)) return null;
  const alt = rock.morphTargetInfluences, namen = rock.morphTargetDictionary;
  rock.geometry = saumGeometrie(original);
  rock.updateMorphTargets();
  if (anfang && alt) {
    alt.push(0,0,0,0,0,0);
    rock.morphTargetInfluences = alt;
  }
  const gewicht = rock.morphTargetInfluences!;
  const links = figur.getObjectByName('thigh_l')?.quaternion, rechts = figur.getObjectByName('thigh_r')?.quaternion;
  let altX = NaN, altY = 0, altZ = 0, altGier = 0, altHubtempo = 0;
  const lage = [0, 0, 0, 0], tempo = [0, 0, 0, 0];
  return {
    schritt(dt: number, ort: THREE.Vector3, gier: number) {
      const { x, y, z } = ort;
      const dx = x - altX, dy = y - altY, dz = z - altZ, dreh = gier - altGier;
      altX = x; altY = y; altZ = z; altGier = gier;
      const weg = Math.hypot(dx, dz);
      if (!Number.isFinite(weg) || dt <= 0 || dt > .25 || weg > 2.5 || Math.abs(dy) > 2.5) {
        gewicht.fill(0, anfang, anfang + 6); lage.fill(0); tempo.fill(0); altHubtempo = 0; return;
      }
      if (weg === 0 && dy === 0 && dreh === 0 && !altHubtempo && !lage[0] && !lage[1] && !lage[2] && !lage[3]) return;
      const c = Math.cos(gier), s = Math.sin(gier);
      const druck = Math.min(1, weg / dt / 4);
      // Z-Komponente der beiden animierten Knochenachsen (lokal +Y). Damit kommt der seitliche
      // Impuls direkt vom vorgezogenen Bein, auch wenn der Mixer während eines Schritts überblendet.
      const schere = links && rechts ? 2 * (links.x * links.w + links.y * links.z - rechts.x * rechts.w - rechts.y * rechts.z) : 0;
      // Die Feder arbeitet in Weltkoordinaten: beim Wenden behält ein bereits
      // ausschwingender Saum seine Richtung. Nur der Schrittdruck wirkt lokal quer.
      const schrittdruck = druck * .32 * schere;
      const zugX = -dx / (dt * 4) + c * schrittdruck;
      const zugZ = -dz / (dt * 4) - s * schrittdruck;
      const norm = Math.max(1, Math.hypot(zugX, zugZ));
      // Beim schlagartigen Wenden wirkt der ganze Winkel als Impuls. Bei der Landung trägt
      // das Gewand sein letztes Falltempo noch kurz weiter, während der Körper schon bremst.
      tempo[2] -= 19 * Math.atan2(Math.sin(dreh), Math.cos(dreh));
      const hubtempo = dy / dt;
      tempo[3] -= 2.6 * THREE.MathUtils.clamp(hubtempo - altHubtempo, -8, 8);
      altHubtempo = hubtempo;
      // Gedämpfte Feder analytisch fortschreiben: gleicher Fall bei 30/60/120 Hz, Nachlauf beim Anhalten.
      const omega = 13, abfall = Math.exp(-omega * dt);
      for (let i = 0; i < 4; i++) {
        const ziel = THREE.MathUtils.clamp(i === 0 ? zugX / norm : i === 1 ? zugZ / norm : i === 3 ? -hubtempo * .12 : 0, -1, 1);
        const abstand = lage[i] - ziel, impuls = tempo[i] + omega * abstand;
        lage[i] = ziel + (abstand + impuls * dt) * abfall;
        tempo[i] = (tempo[i] - omega * impuls * dt) * abfall;
        if (!ziel && Math.abs(lage[i]) < .0001 && Math.abs(tempo[i]) < .001) lage[i] = tempo[i] = 0;
      }
      const quer = c * lage[0] - s * lage[1], laengs = s * lage[0] + c * lage[1];
      gewicht[anfang] = Math.max(0, quer); gewicht[anfang+1] = Math.max(0, -quer);
      gewicht[anfang+2] = Math.max(0, laengs); gewicht[anfang+3] = Math.max(0, -laengs);
      gewicht[anfang+4] = THREE.MathUtils.clamp(lage[2], -1, 1); gewicht[anfang+5] = THREE.MathUtils.clamp(lage[3], -1, 1);
    },
    loese() {
      rock.geometry = original;
      if (anfang && alt) alt.length = anfang;
      rock.morphTargetInfluences = alt;
      rock.morphTargetDictionary = namen;
    },
  };
}

// D1840 · Erst D1845 bezeichnet auch die aufgesetzten Stücke eindeutig.
// Alle anderen Schnitte behalten die sechs Saumformen.
const { huefte, kapuze } = daten.ketten;
const glatt = THREE.MathUtils.smoothstep;
function passt(m: THREE.SkinnedMesh) {
  return !!m.geometry.attributes._stueck && m.userData.stuecke?.includes('Hemdschoss')
    && m.userData.stoffgang?.radius>0;
}

type Art = 'huefte' | 'tuch' | 'kapuze' | 'gurt' | 'tasche';
const teile = (name: string): Art | undefined => {
  if (/^(Feldjacke|Hemdschoss|Tasche|Klappe|Belege|Knopfloecher|Naehte|Knoepfe|Stiche)/.test(name)) return 'huefte';
  if (name==='Schultertuch') return 'tuch';
  if (/^(Kapuze|Kordel)/.test(name)) return 'kapuze';
  if (/^(BL_Taschenklappe|BL_Faltmass|Deckenrolle)/.test(name)) return 'tasche';
  if (name==='Riemen' || name==='Schnallen') return 'gurt';
};

const hoch = new THREE.Vector3(0,1,0);
class Stoffkette {
  readonly oben = new THREE.Bone();
  readonly unten?: THREE.Bone;
  readonly rahmen = new THREE.Matrix4();
  readonly ansatz = new THREE.Vector3();
  readonly sitz = new THREE.Matrix4();
  readonly aussen = new THREE.Vector3();
  readonly achse = new THREE.Vector3();
  readonly vorher = new THREE.Vector3();
  readonly tempo = new THREE.Vector3();
  readonly radial = new THREE.Vector3();
  readonly lot = new THREE.Vector3();
  readonly pendel: Saumpendel;
  readonly spitze?: Saumpendel;
  readonly ruhe: THREE.Matrix4;
  readonly mitte = new THREE.Matrix4();
  readonly drehung = new THREE.Matrix4();
  readonly glied = new THREE.Matrix4();
  readonly nummer: number;
  private readonly v = new THREE.Vector3();
  private readonly druck = new THREE.Vector3();
  private readonly ort = new THREE.Vector3();
  private readonly beschleunigung = new THREE.Vector3();
  kontakt = 0;
  ecke = -1;
  private basis = 0;
  private ruecklauf = 0;
  private nachlauf = 0;
  winkel = 0;
  ende = 0;
  constructor(readonly art: Art, readonly eltern: THREE.Bone, bindung: THREE.Matrix4,
    anfang: THREE.Vector3, ende: THREE.Vector3, richtung: THREE.Vector3,
    weg: number, last: number, knochen: THREE.Bone[]) {
    const {feldjacke,leinenhemd,schultertuch,kapuze} = daten.stoffe;
    const stoff = art==='tuch' ? schultertuch : art==='kapuze' ? kapuze : feldjacke;
    const innen = art==='huefte' ? leinenhemd : undefined;
    this.aussen.copy(richtung);
    this.achse.crossVectors(richtung,hoch);
    this.ansatz.copy(anfang);
    const l=anfang.distanceTo(ende), grenze=2*Math.asin(Math.min(1,weg/(2*l)));
    this.pendel=new Saumpendel(l,grenze,stoff,innen,last,last ? 4*weg*l : 1);
    this.nummer=knochen.length;
    this.sitz.copy(bindung);
    this.ruhe=bindung.clone().multiply(this.mitte.makeTranslation(anfang));
    this.oben.name='stoff_'+art+'_'+this.nummer;
    this.oben.matrixAutoUpdate=false;
    this.oben.matrix.copy(this.ruhe);
    eltern.add(this.oben);
    knochen.push(this.oben);
    if (!last) {
      this.spitze=new Saumpendel(l/2,grenze,stoff,innen);
      this.unten=new THREE.Bone();
      this.unten.name=this.oben.name+'_saum';
      this.unten.position.subVectors(ende,anfang).multiplyScalar(.5);
      this.oben.add(this.unten);
      knochen.push(this.unten);
    }
  }

  treibe(netz: THREE.SkinnedMesh, dt: number, n: number, windX: number, windZ: number, nass: number, kapseln: Kapsel[]) {
    const {rahmen,ort,radial,tempo,vorher,v,pendel,spitze,lot,beschleunigung}=this;
    rahmen.multiplyMatrices(this.eltern.matrixWorld,this.ruhe);
    ort.setFromMatrixPosition(rahmen);
    radial.copy(this.aussen).transformDirection(rahmen);
    lot.copy(hoch).transformDirection(rahmen);
    // Kontakt am angehobenen Saum nach der ersten Haut, einschließlich
    // der Hüftkorrektur, vor beiden Pendeln. Die Grundhaut trägt die
    // Auflage im Stand bereits, nur zusätzlicher Druck treibt die Kette.
    let druck=0;
    if(this.art==='huefte') {
      netz.getVertexPosition(this.ecke,v).applyMatrix4(netz.matrixWorld);
      this.druck.copy(v);
      for(let j=1;j<=2;j++) kapseln[j].stoss(this.druck);
      druck=Math.max(0,this.druck.sub(v).dot(radial));
    }
    if (!dt) {
      this.basis=druck;
      this.ruecklauf=this.nachlauf=0;
      pendel.ruecksetzen(); spitze?.ruecksetzen();
      vorher.copy(ort); tempo.setScalar(0); this.kontakt=0; return;
    }
    v.subVectors(ort,vorher).multiplyScalar(1/dt);
    beschleunigung.subVectors(v,tempo).multiplyScalar(1/dt);
    tempo.copy(v); vorher.copy(ort);
    const luft=windX*radial.x+windZ*radial.z-tempo.dot(radial);
    // In einer ruhenden Pose enthält die erste Haut schon die statische
    // Auflage unter Eigengewicht. Ohne Luftzug oder bewegte Aufhängung
    // bleibt nur die Rückstellkraft (Lot) mit dem gespeicherten Schwung.
    const ruht=tempo.lengthSq()===0 && beschleunigung.lengthSq()===0 && !windX && !windZ;
    const antrieb=ruht ? 0 : -beschleunigung.dot(radial)-G*radial.y;
    const g=G*lot.y+beschleunigung.dot(lot);
    const l=pendel.laenge;
    // Druck am Knick und am freien Ende wird als Drehmoment um das
    // Scharnier wirksam. Die Hüfte berührt Becken und Beine, der
    // Schulterbereich den Rücken und die beiden Oberarme.
    const unten=this.art==='huefte' || this.art==='tasche';
    let anschlag=Math.asin(Math.min(1,Math.max(0,druck-this.basis)/l));
    if(this.art!=='huefte') for (let j=1; j<=2; j++) {
      const arm=l*j/2;
      v.copy(ort).addScaledVector(lot,-arm);
      this.druck.copy(v);
      for (let k=unten ? 0 : 3; k<(unten ? 3 : 6); k++) kapseln[k].stoss(this.druck);
      const hub=this.druck.sub(v).dot(radial);
      anschlag=Math.max(anschlag,Math.asin(Math.min(1,Math.max(0,hub/arm))));
    }
    if(ruht) anschlag=0;
    for (let i=1; i<=n; i++) {
      const grenze=this.kontakt+(anschlag-this.kontakt)*i/n;
      pendel.schritt(antrieb,g,luft,nass,grenze);
      spitze?.schritt(antrieb,g,luft,nass,grenze);
    }
    this.kontakt=anschlag;
    // Das innere Gleiten der Lagen baut die Biegung beim Entlasten
    // exponentiell ab. Beim Andrücken gilt der Anschlag sofort.
    const {jacke,hemd,tuch}=daten.ruecklaufS;
    this.ruecklauf=Math.max(pendel.winkel,this.ruecklauf*Math.exp(-dt/(unten?jacke:tuch)));
    this.nachlauf=Math.max(spitze?.winkel??0,this.nachlauf*Math.exp(-dt/(unten?hemd:tuch)));
  }

  get schub() { return this.ruecklauf; }
  get saum() { return this.nachlauf; }

  stelle(invers: THREE.Matrix4[], palette: THREE.Matrix4[], lokal: THREE.Matrix4) {
    const {oben,unten,spitze,nummer,glied,achse,drehung}=this;
    const w=this.winkel;
    oben.matrix.multiplyMatrices(this.ruhe,drehung.makeRotationAxis(achse,w));
    if (unten && spitze) {
      // Das Hemd hängt über die Jacke hinaus. Nach dem Knick läuft
      // die gemeinsame Bahn annähernd senkrecht weiter.
      const ende=this.ende;
      // Das Hemd kann auf dem zweiten Glied noch höchstens den
      // zugelassenen Anteil mitnehmen. Der gemeinsame Knick trägt beide.
      const weiter=this.art==='huefte' ? ende*daten.hemdMehr
        : this.art==='tuch' ? Math.min(ende,w)/2 : ende;
      unten.quaternion.setFromAxisAngle(achse,weiter-w);
    }
    oben.updateMatrixWorld(true);
    // Inverse der mitbewegten Bindepose. Die erste Haut bringt die
    // aufgezeichnete Körperbewegung bereits vollständig mit.
    glied.multiplyMatrices(lokal,this.rahmen);
    invers[nummer].copy(glied).invert();
    palette[nummer].multiplyMatrices(lokal,oben.matrixWorld).multiply(invers[nummer]);
    if (unten) {
      glied.multiply(this.mitte.makeTranslation(unten.position));
      invers[nummer+1].copy(glied).invert();
      palette[nummer+1].multiplyMatrices(lokal,unten.matrixWorld).multiply(invers[nummer+1]);
    }
  }
}

class Stoffgang {
  readonly ketten: Stoffkette[]=[];
  readonly skelett: THREE.Skeleton;
  readonly palette: THREE.Matrix4[];
  readonly kapseln: Kapsel[]=[];
  readonly sitz=[new THREE.Matrix4(),new THREE.Matrix4()];
  readonly schnitt: THREE.Vector4[]=[];
  readonly weite=new THREE.Vector4();
  readonly anfang: Record<Art,number>={huefte:0,tuch:0,kapuze:0,gurt:0,tasche:0};
  private readonly enden: THREE.Object3D[]=[];
  private readonly v=new THREE.Vector3();
  private readonly raum=new THREE.Matrix4();
  private readonly vorher=new THREE.Vector3();
  private rest=0;
  private da=false;
  private zeit=0;
  readonly mitte=new THREE.Vector3();
  readonly gurt=new THREE.Vector3();
  readonly tasche=new THREE.Vector3();
  constructor(readonly figur: THREE.Object3D, readonly m: THREE.SkinnedMesh) {
    const {position:p,_stueck:id}=m.geometry.attributes;
    const namen:string[]=m.userData.stuecke, knochen: THREE.Bone[]=[];
    const teile=['Feldjacke','Schultertuch','Kapuzensack'];
    const grenzen=teile.map(()=>new THREE.Box3());
    for (let i=0;i<p.count;i++) {
      const k=teile.indexOf(namen[id.getX(i)]);
      if (k>=0) grenzen[k].expandByPoint(this.v.fromBufferAttribute(p,i));
    }
    grenzen[0].getCenter(this.mitte);
    const binde=(art: Art, a: THREE.Vector3,b: THREE.Vector3,r: THREE.Vector3, weg: number, last=0)=>{
      const eltern=figur.getObjectByName(art==='huefte' || art==='tasche' ? 'pelvis' : 'spine_03') as THREE.Bone;
      const bindung=m.skeleton.boneInverses[m.skeleton.bones.indexOf(eltern)].clone().multiply(m.bindMatrix);
      this.ketten.push(new Stoffkette(art,eltern,bindung,a,b,r,weg,last,knochen));
    };
    for (const [k,art] of (['huefte','tuch','kapuze'] as const).entries()) {
      const {zahl,ansatz,saum,weg}=daten.ketten[art];
      this.anfang[art]=knochen.length;
      for(let j=0;j<zahl;j++) {
        const winkel=2*Math.PI*j/zahl, r=new THREE.Vector3(Math.sin(winkel),0,Math.cos(winkel));
        // Am offenen Vorderteil zählt der nächste tatsächlich vorhandene
        // Saum. Keine Hilfsfläche über den Zwischenraum spannen.
        let min=Infinity, ecke=-1;
        for(let i=0;i<p.count;i++) if(namen[id.getX(i)]===teile[k]) {
          const v=this.v.fromBufferAttribute(p,i).sub(this.mitte);
          v.y=0;
          const d=v.normalize().distanceToSquared(r)+((p.getY(i)-saum)/(ansatz-saum))**2;
          if(d<min) { min=d; ecke=i; }
        }
        const b=new THREE.Vector3().fromBufferAttribute(p,ecke).setY(saum);
        binde(art,b.clone().setY(ansatz),b,r,weg);
        this.ketten[this.ketten.length-1].ecke=ecke;
      }
    }
    const beutel=m.userData.stoffgang;
    this.gurt.fromBufferAttribute(p,beutel.schulter);
    this.tasche.fromBufferAttribute(p,beutel.tasche);
    const r=this.tasche.clone().sub(this.mitte).setY(0).normalize();
    const oese=this.tasche.clone().setY(huefte.ansatz);
    // Hintere freie Breite in der Höhe des jeweiligen Saums. Die
    // Kapuze bewegt sich erst hinter dem Hals, nicht am Umschlag vorne.
    this.weite.set(this.mitte.x,this.mitte.z,grenzen[1].max.z-this.mitte.z,grenzen[2].max.z-this.mitte.z);
    for(const art of ['huefte','tuch','kapuze'] as const) {
      const d=daten.ketten[art];
      this.schnitt.push(new THREE.Vector4(this.anfang[art],d.zahl,d.saum,d.ansatz));
    }
    this.anfang.gurt=knochen.length;
    binde('gurt',this.gurt,oese,r,beutel.radius,daten.tascheKg);
    this.anfang.tasche=knochen.length;
    binde('tasche',oese,this.tasche,r,beutel.radius,daten.tascheKg);
    this.skelett=new THREE.Skeleton(knochen,knochen.map(()=>new THREE.Matrix4()));
    this.palette=knochen.map(()=>new THREE.Matrix4());
    const kapsel=(a:string,b:string,r:number)=>{
      this.enden.push(figur.getObjectByName(a)!,figur.getObjectByName(b)!);
      this.kapseln.push(new Kapsel(r));
    };
    const rad=daten.radienM;
    kapsel('thigh_l','thigh_r',rad.becken);
    for(const s of ['l','r']) kapsel('thigh_'+s,'calf_'+s,rad.schenkel);
    kapsel('spine_01','spine_03',rad.rumpf);
    for(const s of ['l','r']) kapsel('upperarm_'+s,'lowerarm_'+s,rad.oberarm);
  }

  schritt(dt:number, ort:THREE.Vector3, windX:number, windZ:number, nass:number) {
    this.figur.updateWorldMatrix(true,false);
    this.figur.updateMatrixWorld(true);
    if(!this.da || !(dt>0) || dt>.25 || this.vorher.distanceToSquared(ort)>2.5**2) {
      dt=0; this.rest=this.zeit=0; this.da=true;
    }
    this.vorher.copy(ort);
    this.raum.copy(this.m.matrixWorld).invert();
    for(let j=0;j<2;j++) {
      const k=this.ketten[j ? huefte.zahl : 0];
      this.sitz[j].multiplyMatrices(this.raum,k.eltern.matrixWorld).multiply(k.sitz).invert();
    }
    for(let i=0;i<this.kapseln.length;i++) {
      const k=this.kapseln[i];
      setze(k.a,this.v.setFromMatrixPosition(this.enden[2*i].matrixWorld));
      setze(k.b,this.v.setFromMatrixPosition(this.enden[2*i+1].matrixWorld));
    }
    this.rest+=Math.min(4,dt/H);
    const n=Math.floor(this.rest+1e-8);
    this.rest=Math.max(0,this.rest-n);
    this.zeit+=dt;
    for(let i=0;i<this.ketten.length;i++) {
      const k=this.ketten[i];
      if(n || !dt) k.treibe(this.m,this.zeit,n,windX,windZ,nass,this.kapseln);
      else k.rahmen.multiplyMatrices(k.eltern.matrixWorld,k.ruhe);
    }
    if(n) this.zeit=0;
    for(let i=0;i<this.ketten.length;i++) {
      const k=this.ketten[i];
      // Über die beiden halben Nachbarfelder mitteln. Kein unabhängiger
      // Anschlag eines Streifens darf die durchgehende Naht abknicken.
      const zahl=k.art==='huefte' || k.art==='tuch' ? daten.ketten[k.art].zahl : 1;
      const ring=zahl>1, von=ring ? this.anfang[k.art]/2 : i;
      k.winkel=k.ende=0;
      for(let j=ring?-1:0;j<=(ring?1:0);j++) {
        const feld=this.ketten[von+(i-von+j+zahl)%zahl];
        const f=ring ? (j ? .25 : .5) : 1;
        k.winkel+=f*feld.schub;
        k.ende+=f*feld.saum;
      }
      k.stelle(this.skelett.boneInverses,this.palette,this.raum);
    }
  }
  loese() {
    for(const k of this.ketten) k.oben.removeFromParent();
    this.skelett.dispose();
  }
}

/** Zwei benachbarte Ketten mit je zwei Gelenken. Das Hemd erhält
 * dieselbe Verteilung wie die Jacke und alle aufgenähten Stücke. */
function bindeHaut(m: THREE.SkinnedMesh, r: Stoffgang, huelle: boolean) {
  const g=m.geometry, {position:p,_stueck:id}=g.attributes;
  const namen:string[]=m.userData.stuecke ?? [];
  const haut=new THREE.BufferGeometry();
  haut.index=g.index; haut.attributes={...g.attributes};
  haut.boundingBox=g.boundingBox; haut.boundingSphere=g.boundingSphere;
  haut.groups=g.groups; haut.drawRange=g.drawRange;
  // Nur die Zugehörigkeit zur Kette bleibt fest. Gleiche Orte der
  // bewegten Haut erhalten dieselbe Mischung bis in die enge Kniebeuge.
  const zone=new THREE.Float32BufferAttribute(new Float32Array(p.count*2),2);
  for(let i=0;i<p.count;i++) {
    const y=p.getY(i), z=p.getZ(i);
    const art=huelle ? (y<huefte.saum ? undefined : y<huefte.ansatz ? 'huefte'
      : y<kapuze.saum || y>kapuze.ansatz ? undefined : z>r.tasche.z ? 'kapuze' : 'tuch') : teile(namen[id.getX(i)]);
    if (!art) continue;
    if(art==='tasche' || art==='gurt') {
      zone.setXY(i,-1-r.anfang[art],art==='tasche' ? 1 : z>r.mitte.z ? 1-glatt(y,huefte.ansatz,r.gurt.y) : 0);
    } else if(art!=='huefte' || y<huefte.ansatz+(huefte.ansatz-huefte.saum)) {
      const fest=1-glatt(y,daten.ketten[art].ansatz-daten.festM,daten.ketten[art].ansatz);
      zone.setXY(i,art==='huefte' ? 1 : art==='tuch' ? 2 : 3,fest);
    }
  }
  haut.setAttribute('saumZone',zone);
  m.geometry=haut;
  const frei=bindeStoffknochen(m,r.palette,r.sitz,r.schnitt,r.weite,daten.radienM.becken,huelle);
  return ()=>{
    frei(); m.geometry=g; haut.dispose();
  };
}

function neuerFall(figur: THREE.Object3D, m: THREE.SkinnedMesh): Kleiderfall {
  const rechnung=new Stoffgang(figur,m), h=figur.getObjectByName('Schattenhuelle');
  const frei=bindeHaut(m,rechnung,false);
  const schatten=h instanceof THREE.SkinnedMesh ? bindeHaut(h,rechnung,true) : undefined;
  const v=new THREE.Vector3(), a=new THREE.Vector3();
  const mische=(p:THREE.Vector3,i:number,f:number)=>{
    if(f) p.addScaledVector(v.copy(a).applyMatrix4(rechnung.palette[i]).sub(a),f);
  };
  return {
    rechnung,
    schritt(dt,ort,_gier,wetter,nass=0) {
      rechnung.schritt(dt,ort,wetter?.windX ?? 0,wetter?.windZ ?? 0,nass);
    },
    // Gleiche zweite Haut wie in lagenstoff für Messwerkzeuge ohne Grafikkarte.
    verforme(netz,i,p) {
      if(netz!==m && netz!==h) return;
      const zone=netz.geometry.attributes.saumZone, art=zone.getX(i);
      if(!art) return;
      a.copy(p);
      if(art<0) { mische(p,-1-art,zone.getY(i)); return; }
      const {x:start,y:n,z:saum,w:ansatz}=rechnung.schnitt[art-1], w=rechnung.weite;
      v.copy(p).applyMatrix4(rechnung.sitz[art===1?0:1]);
      const x=v.x-w.x,z=v.z-w.y;
      const t=(1+Math.atan2(x,z)/(2*Math.PI))*n, j=Math.floor(t);
      const b=start+2*(j%n), c=start+2*((j+1)%n);
      const f=1-glatt(v.y,saum,ansatz);
      const frei=art===1 ? glatt(Math.sqrt(x*x+z*z),0,daten.radienM.becken) : glatt(z,0,art===2 ? w.z : w.w);
      const unten=glatt(f,0,1), rechts=glatt(t-j,0,1);
      const last=f*frei*zone.getY(i), l=last*(1-rechts), r=last*rechts;
      mische(p,b,l*(1-unten)); mische(p,b+1,l*unten);
      mische(p,c,r*(1-unten)); mische(p,c+1,r*unten);
    },
    loese() { frei(); schatten?.(); rechnung.loese(); },
  };
}
