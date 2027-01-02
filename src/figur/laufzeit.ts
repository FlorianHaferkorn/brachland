/**
 * BRACHLAND — Laufzeit der Bewegung am Skelett (D457): die Brücke von den reinen Modulen dieses Verzeichnisses
 * zu three.js. **Einziges Modul in `src/figur/`, das three.js kennt** — die Formeln liegen daneben und sind
 * renderfrei geprüft (`tests/figurlaufzeit.test.ts`).
 *
 * Drei Bausteine, je Figur einmal angelegt, im Bild ohne neue Objekte:
 *
 * - `PosenTraegheit`: Inertialisierung nach dem Mixer (`inertial.ts`). `wechsel(dauer)` vor einem harten
 *   Clipwechsel, `nachMixer(dt)` nach `mixer.update`, `ende()` am Schluss des Bilds.
 * - `Koerperfein`: alles über den Clips — Drehkette, Neigen, Blick, Atem, Trefferantwort, Füsse am Boden.
 * - `teileClip`, `messeGang`: Ebenen (Ober-/Unterkörper als Teilclips) und das Tempo eines Gangclips.
 *
 * **Warum `ende()`:** Der `AnimationMixer` schreibt einen Knochen nur, wenn sich sein Wert seit dem letzten Bild
 * geändert hat. Steht ein Clip (Hieb im Trefferstopp, gehaltene Deckung), bleibt im Knochen, was das letzte Bild
 * daraufgelegt hat — jede additive Drehung würde sich Bild für Bild aufsummieren. `ende()` merkt sich, was am
 * Schluss im Knochen steht; findet `nachMixer` genau das wieder vor, hat der Mixer nicht geschrieben, und die
 * rohe Pose des Clips wird zurückgelegt, bevor irgendetwas darauf rechnet.
 *
 * Gebaut gegen einen `Rigplan` (`ebenen.ts`), nicht gegen feste Knochennamen: Hauptfigur, Axtmann und
 * Wegelagerer teilen `RIG_MENSCH`; ein Vierbeiner bringt einen Plan mit vier Beinen mit (D458).
 *
 * **D458 — Vierbeiner und Zusatz.** Mit Beinpaaren im Plan (`paar`) und `FeinOptionen.vier` trägt jedes Paar
 * seinen Gürtel (`vierbeiner.ts`): Der Rumpf liegt als Gerade zwischen Schulter und Becken, die Läufe bleiben, wo
 * der Clip sie hinsetzt, und der Kopf gleicht das Nicken aus. `FeinEingabe.zusatz` (`ansage.ts`) legt die
 * Körpersprache der Gegner darüber — Ansage, Taumeln, Schütteln: beim Tier bewegt sie den Rumpf **über stehenden
 * Läufen** (Gewicht zurück heisst: die Füsse bleiben), beim Menschen Wirbelsäule und Kopf.
 */
import * as THREE from 'three';
import { loescheVersatz, neueTraegheit, starteUebergang, wendeAn, type Traegheit } from './inertial.js';
import { RIG_MENSCH, teileSpuren, type Rigplan } from './ebenen.js';
import { paarHoehe, rumpfLage, seitLage, type Rumpflage, type RumpfWerte } from './vierbeiner.js';
import type { Zusatz } from './ansage.js';
import type { Figurlaufzeit } from '../data/schema.js';
import { beckenSenkung, begrenzeNormale, bodenNormale, fuehreStandfuss, neuerStandfuss, type Standfuss } from './fussboden.js';
import {
  atemSchritt, aufstandsTempo, blickWinkel, drehSchritt, kontaktMitte, kurvenNeigung, natuerlichesTempo, neueDrehkette, neuerAtem, schubNeigung,
  sohlenpunkte, standMitte, type Atem, type Bahnpunkt, type Drehkette, type Sohlenbahn, type Sohlenmass, type Standdrehung,
} from './fortbewegung.js';
import { federSchritt, klemme, neueFeder, type Feder } from './feder.js';
import { neueTrefferantwort, stosseFigur, stosseGrad, trefferSchritt, type Trefferantwort } from './trefferantwort.js';
import { FIGUR, G, GRAD } from './werte.js';
import { beinebene, schuh, begrenzeGrad } from '../spieler/kimodogelenke.js';
import { zweiKnochen } from '../spieler/fussik.js';
import type { baueSohlenkontakt } from '../spieler/sohlenkontakt.js';
import { BEWEGUNG, GEHEN } from '../spieler/tempo.js';
import type { Kimodoschritt } from './kimodo.js';

// ---- Trägheit am Skelett ---------------------------------------------------------------------------------------

/** Alle Knochen unter `wurzel`, Eltern vor Kindern. */
export function sammleKnochen(wurzel: THREE.Object3D): THREE.Object3D[] {
  const aus: THREE.Object3D[] = [];
  wurzel.traverse(o => { if ((o as THREE.Bone).isBone) aus.push(o); });
  return aus;
}

const antrittBeine = new Set(RIG_MENSCH.beine.flatMap(b => [b.ober, b.unter, b.fuss, b.ballen!]));

export class PosenTraegheit {
  readonly knochen: THREE.Object3D[];
  private z: Traegheit;
  /** Rohpose des Mixers in diesem Bild, die gezeigte Pose des letzten und vorletzten Bilds, und was `ende()` vorfand. */
  private roh: Float64Array; private vorher: Float64Array; private davor: Float64Array; private schluss: Float64Array;
  private lroh: Float64Array; private lvorher: Float64Array; private ldavor: Float64Array; private lschluss: Float64Array;
  private dtVor = 0;
  private offen = -1;
  private hart: ReadonlySet<string> | null = null;
  /** D1333: Diese Knochen wechseln langsamer (Hieb aus dem Lauf: Der Arm schlägt sofort, das Bein braucht einen Schritt). */
  private beine: { knochen: ReadonlySet<string>; dauer: number } | null = null;
  private bereit = false;
  private weiter = false;
  private erste?: { roh: Float64Array; lroh: Float64Array; dauer: number };

  constructor(knochen: THREE.Object3D[]) {
    const n = knochen.length;
    this.knochen = knochen;
    this.z = neueTraegheit(n);
    this.roh = new Float64Array(4 * n); this.vorher = new Float64Array(4 * n); this.davor = new Float64Array(4 * n); this.schluss = new Float64Array(4 * n);
    this.lroh = new Float64Array(3 * n); this.lvorher = new Float64Array(3 * n); this.ldavor = new Float64Array(3 * n); this.lschluss = new Float64Array(3 * n);
  }

  /**
   * Vor einem harten Clipwechsel: Der Versatz zur neuen Pose klingt über `dauer` Sekunden ab. D461, `hart`: Knochen
   * (nach Namen), die **ohne** Versatz wechseln — beim Wenden im Stand springt die Wurzel im Raum der Figur um den
   * Winkel, um den die Figurgruppe gegenläufig springt; ein abklingender Versatz liesse den Körper sichtbar kreiseln.
   */
  wechsel(dauer: number, hart?: ReadonlySet<string>, beine?: { knochen: ReadonlySet<string>; dauer: number }): void {
    this.offen = Math.max(this.offen, dauer); if (hart) this.hart = hart; this.beine = beine ?? null;
  }

  /** D1463, nach wechsel(): Beim Loslassen läuft der alte Armschwung ein Bild
   * weiter. Erst das zweite Bild des neuen Clips zeigt dessen Tempo. Aus der
   * ersten Pose allein ergibt sich ein Versatz, der den Arm ein Bild anhält. */
  insAuslauf(): void { this.weiter = this.bereit && this.offen >= 0; }

  /** Nach wechsel() die letzte belastete Stellung des Antritts mitnehmen.
   * Der neue Clip kennt den Versatz der Bein-IK nicht. Der letzte
   * Drehimpuls vor der IK bleibt erhalten. Beim langsamen Absprung
   * überdeckt der lange Ausklang von 143_03 den Armzug von 16_07.
   * Nur die Beine brauchen bis zum Lösen die volle Übergangszeit. */
  ausAntritt(absprungtempo?: number): void {
    if (!this.bereit) return;
    if (absprungtempo !== undefined && absprungtempo >= BEWEGUNG.sprung.standBis && absprungtempo <= FIGUR.kimodo.sprung.langsamBis) {
      this.beine = { knochen: antrittBeine, dauer: this.offen };
      this.offen = Math.min(this.offen, FIGUR.kimodo.antritt.ausklangAbsprung);
    }
    this.knochen.forEach((b,i)=>{
      if (!/^(thigh|calf|foot)_/.test(b.name)) return;
      const j=4*i;
      _q.fromArray(this.schluss,j).multiply(_qp.fromArray(this.vorher,j).invert());
      _qp.fromArray(this.davor,j).premultiply(_q).toArray(this.davor,j);
      _q.fromArray(this.schluss,j).toArray(this.vorher,j);
    });
  }

  /** D1463. Der Speergriff kann den rechten Unterarm gegenüber dem
   * Standclip weit verdrehen. Beim Ausweichen aus der gezeigten Lage
   * starten und wie beim Antritt die Relativbewegung beibehalten. */
  ausGriff(): void {
    if (!this.bereit) return;
    this.knochen.forEach((b,i)=>{
      if (!/^(clavicle|upperarm|lowerarm|hand)_r$/.test(b.name)) return;
      const j=4*i;
      _q.copy(b.quaternion).multiply(_qp.fromArray(this.vorher,j).invert());
      _qp.fromArray(this.davor,j).premultiply(_q).toArray(this.davor,j);
      b.quaternion.toArray(this.vorher,j);
    });
  }

  /** D1338: Beim Eintauchen in die Rolle zählt die erreichte Höhe
   * nach Bein-IK am Hang. Das Spielrig führt die Höhe auf lokal Z.
   * Der neue Clip misst sie senkrecht zur Auflagefläche. */
  rollbeginn(gruppe: THREE.Object3D, boden: Bodenprobe): void {
    if (!this.bereit) return;
    const i = this.knochen.findIndex(b => b.name === 'pelvis');
    if (i < 0) return;
    const ort = gruppe.getWorldPosition(_v), j = i*3+2;
    const hoehe = this.lschluss[j]*bodenNormale(boden,ort.x,ort.z)[1];
    this.ldavor[j] += hoehe-this.lvorher[j];
    this.lvorher[j] = hoehe;
  }

  /** Klingt gerade etwas ab? */
  get laeuft(): boolean { return this.z.laeuft; }

  /** Alles vergessen (Figur neu aufgestellt, Schalter aus) — das nächste Bild beginnt ohne Versatz. */
  ruhe(): void { this.bereit = this.weiter = false; this.erste = undefined; this.offen = -1; this.z.laeuft = false; }

  /**
   * Nach `mixer.update`: Rohpose sichern (und zurücklegen, wo der Mixer nicht geschrieben hat), einen offenen
   * Wechsel beginnen, den Versatz auflegen. Danach stehen die Knochen in der **gezeigten Clip-Pose**; alles
   * Weitere (Drehkette, Blick, Füsse) legt sich darauf.
   */
  nachMixer(dt: number): void {
    const { knochen, roh, lroh, schluss, lschluss } = this;
    const n = knochen.length;
    for (let i = 0; i < n; i++) {
      const q = knochen[i].quaternion, p = knochen[i].position, o = i * 4, l = i * 3;
      if (this.bereit && q.x === schluss[o] && q.y === schluss[o + 1] && q.z === schluss[o + 2] && q.w === schluss[o + 3]) {
        q.set(roh[o], roh[o + 1], roh[o + 2], roh[o + 3]);
      } else { roh[o] = q.x; roh[o + 1] = q.y; roh[o + 2] = q.z; roh[o + 3] = q.w; }
      if (this.bereit && p.x === lschluss[l] && p.y === lschluss[l + 1] && p.z === lschluss[l + 2]) {
        p.set(lroh[l], lroh[l + 1], lroh[l + 2]);
      } else { lroh[l] = p.x; lroh[l + 1] = p.y; lroh[l + 2] = p.z; }
    }
    const laeuftWeiter = this.weiter;
    if (this.erste && this.offen < 0) {
      // Zweites Bild: Der Versatz gilt gegen das erste, sein Tempo ist
      // der Unterschied zwischen altem Schwung und neuem Clip.
      const { roh: r, lroh: l, dauer } = this.erste;
      for (let o = 0; o < 4 * n; o += 4) {
        _q.fromArray(roh, o).invert().premultiply(_qp.fromArray(r, o)).multiply(_qp).invert();
        _q.premultiply(_dreh.fromArray(this.davor, o)).multiply(_qp).toArray(this.davor, o);
      }
      for (let o = 0; o < 3 * n; o++) this.ldavor[o] += lroh[o] - l[o];
      starteUebergang(this.z, this.vorher, this.davor, r, this.dtVor, dauer, this.lvorher, this.ldavor, l);
    }
    this.erste = laeuftWeiter ? { roh: roh.slice(), lroh: lroh.slice(), dauer: this.offen } : undefined;
    this.weiter = false;
    // Erstes Bild: Die Arme setzen ihre gezeigte Bewegung unverändert fort.
    const fort: [number, number[]][] = [];
    if (laeuftWeiter) for (let i = 0; i < n; i++) if (/^(clavicle|upperarm|lowerarm|hand)_/.test(knochen[i].name)) {
      _qp.fromArray(this.vorher, 4 * i);
      _q.fromArray(this.davor, 4 * i).invert().premultiply(_qp);
      fort.push([i, _dreh.identity().slerp(_q, this.dtVor > 0 ? dt / this.dtVor : 0).multiply(_qp).toArray()]);
    }
    if (this.offen >= 0 && this.bereit) {
      starteUebergang(this.z, this.vorher, this.davor, roh, this.dtVor, this.offen, this.lvorher, this.ldavor, lroh,
        this.beine ? i => this.beine!.knochen.has(knochen[i].name) ? Math.max(this.offen, this.beine!.dauer) : this.offen : undefined);
      if (this.hart) for (let i = 0; i < n; i++) if (this.hart.has(knochen[i].name)) loescheVersatz(this.z, i);
    }
    this.offen = -1; this.hart = null; this.beine = null;
    // Gezeigte Pose = Rohpose + Versatz. `vorher` wird zum Arbeitsfeld für dieses Bild.
    const t = this.davor; this.davor = this.vorher; this.vorher = t;
    const lt = this.ldavor; this.ldavor = this.lvorher; this.lvorher = lt;
    this.vorher.set(roh); this.lvorher.set(lroh);
    if (wendeAn(this.z, this.vorher, dt, this.lvorher)) {
      const v = this.vorher, lv = this.lvorher;
      for (let i = 0; i < n; i++) {
        const o = i * 4, l = i * 3;
        knochen[i].quaternion.set(v[o], v[o + 1], v[o + 2], v[o + 3]);
        knochen[i].position.set(lv[l], lv[l + 1], lv[l + 2]);
      }
    }
    for (const [i, q] of fort) { this.vorher.set(q, 4 * i); knochen[i].quaternion.fromArray(q); }
    if (!this.bereit) { this.davor.set(this.vorher); this.ldavor.set(this.lvorher); }
    this.dtVor = dt;
    this.bereit = true;
  }

  /** Am Schluss des Bilds, nach allem, was Knochen dreht (auch Sitzpose und Fuss-IK). */
  ende(bremsschritt = false): void {
    const { knochen, schluss, lschluss } = this;
    for (let i = 0; i < knochen.length; i++) {
      const q = knochen[i].quaternion, p = knochen[i].position, o = i * 4, l = i * 3;
      schluss[o] = q.x; schluss[o + 1] = q.y; schluss[o + 2] = q.z; schluss[o + 3] = q.w;
      // Beim Auslaufen zählen die beiden letzten Stellungen nach der
      // Stiefelbindung. Ihre Differenz liefert das Gelenktempo am Schnitt.
      if (bremsschritt && antrittBeine.has(knochen[i].name)) q.toArray(this.vorher,o);
      lschluss[l] = p.x; lschluss[l + 1] = p.y; lschluss[l + 2] = p.z;
    }
  }
}

// ---- Ebenen und Gang -------------------------------------------------------------------------------------------

/** Knochen → Elternknochen, für `nachfahren`. */
export function elternkarte(wurzel: THREE.Object3D): Map<string, string | null> {
  const k = new Map<string, string | null>();
  wurzel.traverse(o => { if ((o as THREE.Bone).isBone) k.set(o.name, (o.parent as THREE.Bone | null)?.isBone ? o.parent!.name : null); });
  return k;
}

/** Einen Clip in Oberkörper und Rest teilen (`ebenen.ts`). Die Teilclips teilen sich die Spuren des Originals. */
export function teileClip(clip: THREE.AnimationClip, ober: ReadonlySet<string>): { ober: THREE.AnimationClip; unter: THREE.AnimationClip } {
  const t = teileSpuren(clip.tracks.map(s => s.name), ober);
  return {
    ober: new THREE.AnimationClip(`${clip.name}#ober`, clip.duration, t.ober.map(i => clip.tracks[i])),
    unter: new THREE.AnimationClip(`${clip.name}#unter`, clip.duration, t.unter.map(i => clip.tracks[i])),
  };
}

const _mv = new THREE.Vector3();
/** D461: Sohle für `messeGang` — Ballenknochen je Fuss (Reihenfolge wie `fuesse`) und die Masse der Sohle. */
export interface Sohlenmessung { ballen: readonly THREE.Object3D[]; mass: Sohlenmass }
/**
 * Einen Gangclip am Skelett vermessen: der Clip wird einmal in `proben` Schritten durchgestellt und die Bahn
 * jedes Fusses im Raum der Figur gelesen. `tempo`: wie schnell der Clip bei Rate 1 über den Boden kommt
 * (`natuerlichesTempo`, Mittel über die Füsse; `null`, wenn keiner steht). `tief`: die tiefste Höhe jedes
 * Fussknochens — so hoch sitzt er über dem Boden, wenn der Fuss steht. `standMitte`: wo im Zyklus der erste Fuss
 * steht (zum Abgleich zweier Gangclips). Einmal beim Laden, nie im Bild.
 *
 * **D461, mit `sohle`:** Tempo am **Aufstandspunkt** (`aufstandsTempo`: Fersenkante oder Ballen, solange er aufliegt)
 * und die Mitte des Bodenkontakts an der Sohle (`kontaktMitte`) — für Clips, die abrollen, liest die Knöchelbahn
 * zu langsam. Rollt der Clip nicht ab (kein Punkt liegt zweimal hintereinander auf), gilt weiter die Knöchelmessung;
 * `amAufstand` sagt, welche griff, `tempoKnoechel` trägt die alte Messung zum Vergleich. Ohne `sohle` unverändert
 * (Tiere und Gegner, D458).
 */
export function messeGang(wurzel: THREE.Object3D, clip: THREE.AnimationClip, fuesse: readonly THREE.Object3D[], standHoehe: number, proben = 32,
  sohle?: Sohlenmessung): { tempo: number | null; tief: number[]; standMitte: number | null; tempoKnoechel: number | null; amAufstand: boolean } {
  if (!fuesse.length || !(clip.duration > 0)) return { tempo: null, tief: [], standMitte: null, tempoKnoechel: null, amAufstand: false };
  const mixer = new THREE.AnimationMixer(wurzel);
  const a = mixer.clipAction(clip);
  a.play();
  const bahnen: Bahnpunkt[][] = fuesse.map(() => []);
  const sohlen: Sohlenbahn[] | null = sohle && sohle.ballen.length === fuesse.length ? fuesse.map(() => ({ ferse: [], ballen: [] })) : null;
  for (let i = 0; i <= proben; i++) {
    a.time = Math.min(clip.duration * 0.9999, (clip.duration * i) / proben);
    mixer.update(0);
    wurzel.updateMatrixWorld(true);
    const t = (clip.duration * i) / proben;
    fuesse.forEach((f, k) => {
      wurzel.worldToLocal(f.getWorldPosition(_mv));
      const kn: Bahnpunkt = { t, x: _mv.x, y: _mv.y, z: _mv.z };
      bahnen[k].push(kn);
      if (sohlen) {
        wurzel.worldToLocal(sohle!.ballen[k].getWorldPosition(_mv));
        const s = sohlenpunkte(kn, { t, x: _mv.x, y: _mv.y, z: _mv.z }, sohle!.mass);
        sohlen[k].ferse.push(s.ferse); sohlen[k].ballen.push(s.ballen);
      }
    });
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(wurzel);
  const werte = bahnen.map(b => natuerlichesTempo(b, standHoehe)).filter((v): v is number => v !== null);
  const knoechel = werte.length ? werte.reduce((s, v) => s + v, 0) / werte.length : null;
  const aufstand = sohlen ? aufstandsTempo(sohlen, sohle!.mass.toleranz) : null;
  return {
    tempo: aufstand ?? knoechel,
    tief: bahnen.map(b => b.reduce((m, p) => Math.min(m, p.y), Infinity)),
    standMitte: (aufstand !== null ? kontaktMitte(sohlen![0], sohle!.mass.toleranz) : null) ?? standMitte(bahnen[0], standHoehe),
    tempoKnoechel: knoechel, amAufstand: aufstand !== null,
  };
}

// ---- Körper über den Clips -------------------------------------------------------------------------------------

interface Bein {
  kontakt?: number;
  ruheF?: THREE.Quaternion; ruheB?: THREE.Quaternion;
  haftung?: Haftung;
  ballen: THREE.Object3D | null; aufBallen: boolean;
  ober: THREE.Object3D; unter: THREE.Object3D; fuss: THREE.Object3D; ruhe: number; halt: Standfuss; versatz: number; wx: number; wz: number;
  /** D458: Gürtel des Beins und die Sohle aus dem Clip in diesem Bild (Welt). */
  paar?: 'vorn' | 'hinten'; spitze: boolean; cx: number; cy: number; cz: number;
  /** D458: gestreckte Länge des Beins (Ruhelage) und das Ziel der Sohle in diesem Bild. */
  lang: number; zx: number; zy: number; zz: number;
  /**
   * D1048: Pfote an einem eigenen Ast der Wurzel (`IKFrontLegL`…) statt unter dem Unterschenkel: der Ast, der Sohlenpunkt darin
   * (Ruhelage), Drehung und Lage aus dem Clip (Lage ab der Sohle) und das Ende des Unterschenkels, an dem sie sitzt.
   */
  pfote: THREE.Object3D | null; sohle: THREE.Vector3; pq: THREE.Quaternion; ab: THREE.Vector3; ende: THREE.Object3D;
  /** D1048: kürzester Abstand vom Ansatz zum Ende, enger faltet sich der Lauf nicht (0 ohne `pfote`). */
  eng: number;
}

/**
 * D458: Fussknoten eines Plans in dessen Reihenfolge. Für Läufe ohne Fussknochen (`spitze`) wird der Hilfspunkt
 * an der Sohle angelegt: am Ende von `unter`, in dessen Längsrichtung bis auf die Höhe der Wurzel — **in der
 * Ruhelage aufrufen** (vor dem ersten Mixer-Schritt), dort steht das Tier. Fehlt ein Knochen, steht `null`.
 */
export function fussKnoten(wurzel: THREE.Object3D, plan: Rigplan): (THREE.Object3D | null)[] {
  wurzel.updateMatrixWorld(true);
  const grund = wurzel.getWorldPosition(new THREE.Vector3()).y;
  return plan.beine.map(b => {
    const da = wurzel.getObjectByName(b.fuss);
    if (da || !b.spitze) return da ?? null;
    const unter = wurzel.getObjectByName(b.unter);
    if (!unter) return null;
    const kopf = unter.getWorldPosition(new THREE.Vector3());
    const laengs = new THREE.Vector3(0, 1, 0).applyQuaternion(unter.getWorldQuaternion(new THREE.Quaternion()));
    // Zeigt der Knochen kaum nach unten, liegt die Sohle lotrecht unter seinem Kopf.
    const sohle = laengs.y < -0.3 ? kopf.clone().addScaledVector(laengs, (kopf.y - grund) / -laengs.y) : new THREE.Vector3(kopf.x, grund, kopf.z);
    const punkt = new THREE.Object3D();
    punkt.name = b.fuss;
    punkt.position.copy(unter.worldToLocal(sohle));
    unter.add(punkt);
    punkt.updateMatrixWorld(true);
    return punkt;
  });
}

/** D458: Abweichungen vom Menschen — eigene Drehkette, und für Tiere die Rumpflage je Beinpaar. */
export interface FeinOptionen {
  drehen?: Figurlaufzeit['drehen'];
  vier?: RumpfWerte & { kopfAusgleich: number };
  /** D1048: Pfoten an einem eigenen Ast (`pfote` im Plan) mit ihrem Lauf führen. Ohne das reisst die Haut, sobald der Rumpf über stehenden Läufen wandert. */
  pfoten?: boolean;
}

/** D1048: So viel weiter als ganz gefaltet bleibt ein Tierlauf (m). */
const ENGE = 0.04;
const KEIN_ZUSATZ: Zusatz = { rumpfX: 0, rumpfY: 0, rumpfZ: 0, rumpfNick: 0, rumpfRoll: 0, rumpfGier: 0, kopfNick: 0, kopfGier: 0, kopfRoll: 0 };

export interface FeinEingabe {
  /** Begrenzt harte Bahnumkehr und den Übergang von Rolle zu Schritt auf eine sichtbare Wendung. */
  sanfteBahn?: boolean;
  /** Die Sprintbahn liefert bereits die träge, tatsächlich gelaufene Richtung. */
  huefteAufBahn?: boolean;
  /** Blickrichtung der Regel (rad, 0 = −Z, positiv links). */
  gier: number;
  /** Tempo über Grund in m/s und das Renntempo (für die Anstrengung). */
  tempo: number;
  rennen: number;
  /** 0…1: wie straff die Figur der Regel folgt (im Schlag, in der Rolle 1). */
  straff: number;
  /** Ziel des Blicks in der Welt, oder null. */
  fokus: { x: number; y: number; z: number } | null;
  /** Steht ruhig (Atem sichtbar). */
  steht: boolean;
  /** Geländehöhe; ohne sie bleiben die Füsse, wo der Clip sie hinsetzt. */
  hoeheAn?: (x: number, z: number) => number;
  /** Füsse dürfen auf den Boden (nicht im Sattel). */
  fuesse: boolean;
  /** Standfüsse dürfen halten (nicht in Rolle, Fall, Treffer). */
  halten: boolean;
  /** D957: So viel tiefer (m) steht das Becken, die Füsse bleiben: gebeugte Knie, Gewicht unten. Ohne Angabe wie der Clip. */
  tiefer?: number;
  /**
   * D1332: Am Hang trägt nur ein Fuss nahe am Boden das Becken, und die Füsse folgen dem Gelände ohne Nachlauf. Ohne
   * Angabe wie bisher: Auch das Bein in der Luft zieht das Becken auf seinen tieferen Boden, der Körper stösst je Schritt.
   */
  hang?: boolean;
  /** 0…1 — Einstellung für Bewegungsempfindliche skaliert Neigen und Wanken. */
  staerke: number;
  /** Schrittweite gegen den Clip (`gangMischung().weite`), 1 ausserhalb des Gangs. */
  weite: number;
  /** D458: Körpersprache über dem Clip (`ansage.ts`) — Ansage, Taumeln, Schütteln. */
  zusatz?: Zusatz;
  /**
   * D461, freier Stand (`wende.ts`): Blick − Standrichtung der Hüfte in rad. Gesetzt hält die Hüfte ihre
   * Standrichtung, Rumpf und Kopf drehen zum Blick; `undefined` = die Hüfte folgt dem Blick wie bisher.
   */
  standAbstand?: number;
  /** D1338: Atemhub in rad, nur im freien Kimodo-Stand. */
  standAtem?: number;
  schulterrolle?: boolean;
  /** D1463. Der Kopf folgt dem Clip. Nur Kimodoblick darf zum Ziel nachführen. */
  aufnahmeblick?: boolean;
  /** D1338: Kontaktbits (Ferse, Ballen je Seite) und Restneigung in rad. */
  knoechelhoehe?: NonNullable<ReturnType<typeof baueSohlenkontakt>>['knoechelhoehe'];
  kimodo?: Pick<Kimodoschritt, 'renntempo' | 'sprintarme' | 'rollversatz' | 'nickversatz' | 'angepassterSprint' | 'ausWende' | 'verzoegert' | 'senke' | 'antritt' | 'abbruch' | 'startzeit' | 'gleichlauf' | 'cmu' | 'beckenhub' | 'stuetze' | 'steigung' | 'ruhe' | 'sprintAnteil' | 'richtung' | 'clip' | 'kontakt' | 'hub' | 'tritt' | 'spuren' | 'knieQuelle' | 'zeit' | 'neigung' | 'rollen'>;
  /** D1335: Neigung nach Antritt und Bremsen; `steigung` des Wegs (Höhe je Meter, bergauf positiv). */
  lebendig?: boolean; steigung?: number;
  /** D1336: Beide Arme sind frei (Gehen, Laufen, Stehen ohne Last und ohne eigene Armbewegung). */
  armeFrei?: boolean;
  /** D1839 · Abweichung der freien Arme der Figur vom jeweiligen Standclip. */
  armweite?: Figurlaufzeit['nachschwung']['brachgaengerin']['Idle'];
  waffenarm?: boolean;
  /**
   * D1333, Schritte mit Blick auf ein Ziel (`schrittRichtung`): Drehung der Hüfte gegen den Blick, und der Winkel, um den
   * die Füsse zusätzlich quer gesetzt werden (rad). Schultern und Kopf bleiben beim Ziel.
   */
  schrittHuefte?: number;
  schrittQuer?: number;
}

export interface FeinAusgabe {
  /** Richtung der Hüfte: `rotation.y` der Figurgruppe. */
  huefte: number;
  /** Lage der ganzen Figur um ihren Fusspunkt: `rotation.z` (Kurve) und `rotation.x` (Schub), rad. */
  rollen: number;
  nicken: number;
}

const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _a = new THREE.Vector3();
const _blick = new THREE.Quaternion(), _kopf = new THREE.Quaternion(), _soll = new THREE.Quaternion(), _einheit = new THREE.Quaternion();
const _v = Object.assign(new THREE.Vector3(), { t: 0 }), _ziel = new THREE.Vector3(), _vor = new THREE.Vector3();
const _auf = new THREE.Vector3(0, 1, 0), _n = new THREE.Vector3();
const _ballen = Object.assign(new THREE.Vector3(), { t: 0 });
const _sohle = { ferse: { t: 0, x: 0, y: 0, z: 0 }, ballen: { t: 0, x: 0, y: 0, z: 0 } };
const _normale: [number, number, number] = [0, 1, 0];
const _hang = new THREE.Quaternion();
const _eu = new THREE.Euler();

/** Knochen um eine **Weltachse** drehen (Einheitsvektor), ohne seine Kinder vorher anzufassen. */
function dreheWelt(k: THREE.Object3D, ax: number, ay: number, az: number, winkel: number): void {
  if (Math.abs(winkel) < 1e-5) return;
  k.parent!.getWorldQuaternion(_qp);
  _a.set(ax, ay, az).applyQuaternion(_qp.invert());
  k.quaternion.premultiply(_q.setFromAxisAngle(_a, winkel));
}

/** D1338. Eingabe in Weltkoordinaten ist der Knöchel (_v, _q).
 * Ausgabe sind die Drehung b.pq und der Ballenort _ballen vor der IK. */
function richteStiefel(b: Bein, kontakt: number, x: number, z: number, grundY: number, dt: number,
  hoeheAn: (x: number, z: number) => number, rollen = 1,uebertragen=false): void {
  const zehe = b.ballen!, mass = FIGUR.gang.sohle;
  _ballen.copy(zehe.position).applyQuaternion(_q).add(_v);
  const flach = sohlenpunkte(_v, _ballen, mass, _sohle);
  const nah = kontakt ? 1 : klemme(1 - (Math.min(flach.ferse.y, flach.ballen.y) - grundY) / .15, 0, 1);
  if (nah > 0) begrenzeNormale(bodenNormale(hoeheAn, x, z, .12, _normale), FIGUR.fuss.neigungMaxGrad * GRAD, _normale);
  if (rollen<1) _zehe.copy(_q);
  if (kontakt === 3 && b.kontakt === 3) _q.copy(b.pq);
  else if (nah > 0) {
    // Der Stiefel rollt nur längs. Gegen die Flächennormale darf
    // weder die Außenkante noch die Zehenkappe in die Erde kippen.
    _hang.setFromUnitVectors(_auf, _n.fromArray(_normale));
    if (kontakt) {
      _n.subVectors(_ballen, _v);
      // Querachse bleibt auch bei senkrechter Spitze eindeutig.
      _a.set(1,0,0).applyQuaternion(_q);
      const quer=Math.atan2(_a.z,-_a.x);
      const vor=-_n.x*Math.sin(quer)-_n.z*Math.cos(quer);
      const gier = quer+Math.atan2(_n.z*Math.sin(quer)-_n.x*Math.cos(quer),vor)
        *THREE.MathUtils.smoothstep(vor,0,.085);
      const eben = Math.atan2(mass.ballenHoch - mass.ferseHoch, _n.length() + mass.ballenVor - mass.ferseVor);
      const winkel = Math.atan2(-_n.y,-_n.x*Math.sin(gier)-_n.z*Math.cos(gier));
      const alpha = kontakt === 3 ? Math.max(eben,2*Math.atan2(-b.ruheB!.z,b.ruheB!.y)+.003) : kontakt === 2 ? Math.max(eben, winkel) : Math.min(eben, winkel);
      const halb = Math.PI/4 - alpha/2;
      _hang.multiply(_qp.setFromAxisAngle(_auf, gier));
      _q.set(0, -Math.sin(halb), Math.cos(halb), 0).premultiply(_hang);
    } else _q.premultiply(_hang.slerp(_qp.identity(), 1 - nah));
  }
  if (rollen<1) _q.slerp(_zehe,1-rollen);
  if (kontakt === 2 && b.kontakt && !uebertragen) {
    // Der Stiefel darf auf dem Ballen mitdrehen. Beim Abheben der
    // Ferse den aufgelaufenen Winkel nicht in einem Bild nachholen.
    b.pq.rotateTowards(_q, Math.PI * dt / FIGUR.uebergang.gang);
    _q.copy(b.pq);
  } else b.pq.copy(_q);
  if (nah > 0) {
    // Bindepose des Ballenknochens: lokale +Y-Achse zeigt zur Spitze.
    // Beim Abrollen quer zum Hang ist auch die lokale X-Achse geneigt.
    // Die Projektion auf die YZ-Ebene bestimmt die Zehenbeugung.
    _a.fromArray(_normale).applyQuaternion(_qp.copy(_q).invert());
    const hang = Math.atan2(-_a.y,-_a.z);
    // Den Zehenhebel bereits für die erste Höhenprobe begrenzen.
    const ruhe=2*Math.atan2(-b.ruheB!.z,b.ruheB!.y);
    const halb = (ruhe+begrenzeGrad(hang-ruhe,0,FIGUR.kimodo.gelenke.ballen))/2;
    zehe.quaternion.slerp(_qp.set(0, Math.cos(halb), -Math.sin(halb), 0), nah*(1-(1-rollen)**3));
  }
  _ballen.copy(zehe.position).applyQuaternion(_q).add(_v);
}

// Holden, Code vs Data Driven Displacement. Im gebundenen Zustand
// klingt die Weltgeschwindigkeit am Anker ab, beim Lösen der Versatz
// zur Aufnahme samt seiner Geschwindigkeit. Beide in m bzw. m/s.
class Haftung {
  x = neueFeder(); z = neueFeder();
  altX = NaN; altZ = NaN;
  stand = new THREE.Vector3();
  lage = new THREE.Quaternion();
  ablage = new THREE.Quaternion();
  abhub = 0;
  hubVor = 0;
  hubImpuls = 0;
  versetzt = false;
  bereit = false;
  gier = 0;
  ausStand = false;
  punkt = new THREE.Vector3();
  ab = new THREE.Vector3();
  impuls = new THREE.Vector3();
  /** Versatz des Abdrucks gegen die Laufspur beim Lösen, in m, und ob er gilt. */
  los = new THREE.Vector3();
  geloest = false;
  drehImpuls = new THREE.Quaternion();
  ziel = new THREE.Vector3();
  u = 1;
  hub = 0;
  seit = Infinity;
  ballenHoch = 0;
  schuh = new THREE.Quaternion();
  schritt = new THREE.Quaternion();
  zeit = 0;
}
function halteAuflage(b: Bein, x: number, z: number, kontakt: number, dt: number, cmu: boolean, ruht: boolean, sprint: boolean, impuls:number) {
  const w = FIGUR.kimodo.lauf, h = b.halt, f = b.haftung ??= new Haftung();
  const bekannt = dt>0 && Number.isFinite(f.altX);
  if (!bekannt) h.fest = false;
  const vx = bekannt ? (x-f.altX)/dt : 0, vz = bekannt ? (z-f.altZ)/dt : 0;
  f.altX = x; f.altZ = z;
  const ruhig = ruht || bekannt && Math.hypot(vx,vz) <= w.ruhe;
  // In der Wende und beim Einblenden der Sprintbahn überstreicht
  // das Bein zwei Winkelsektoren. Im CMU-Lauf früher lösen.
  const rand = cmu && !sprint ? w.nachgeben*1.35 : b.lang * Math.sin(2*w.grenzeGrad*GRAD);
  if (h.fest && (!kontakt || Math.hypot(h.hx-x,h.hz-z) > rand)) {
    h.fest = false;
    f.x.x = h.ox; f.z.x = h.oz;
    // Von der Weltgeschwindigkeit zurück in das bewegte Bezugssystem.
    // Bei bereits abgehobenem Fuß nur den letzten Stützimpuls übernehmen.
    const anteil = kontakt ? 1 : Math.min(1, w.ruhe / (Math.hypot(vx,vz)||1));
    // Die Sprintbahn enthält bereits die Gegenbewegung zum
    // Laufweg. Beim Lösen keinen zweiten Stützimpuls addieren.
    // Beim Abbremsen bleibt der letzte Stützimpuls wirksam.
    const faktor=!kontakt && sprint ? impuls : 1;
    f.x.v = (f.x.v-vx*anteil)*faktor;
    f.z.v = (f.z.v-vz*anteil)*faktor;
  } else if (!h.fest && kontakt && ruhig && Math.hypot(h.ox,h.oz)<rand) {
    h.hx = x+h.ox; h.hz = z+h.oz;
    f.x.x = f.z.x = 0;
    const anteil = Math.min(1, w.ruhe / (Math.hypot(vx,vz)||1));
    // Der Sprint führt die Sohle bereits auf einen festen Punkt.
    // Den letzten Flugschritt dort nicht als Schlupf fortschreiben.
    if (cmu) f.x.v = f.z.v = 0;
    else { f.x.v += vx*anteil; f.z.v += vz*anteil; }
    h.fest = true;
  }
  if (h.fest) {
    h.ox = h.hx-x+federSchritt(f.x,0,FIGUR.fuss.loesen/6,dt);
    h.oz = h.hz-z+federSchritt(f.z,0,FIGUR.fuss.loesen/6,dt);
  } else {
    h.ox = federSchritt(f.x,0,FIGUR.fuss.loesen,dt);
    h.oz = federSchritt(f.z,0,FIGUR.fuss.loesen,dt);
  }
}

// D1338. Versatz zum Spieler in Weltachsen, Höhe über dem Boden unter
// dem Becken. Ein Winkel im Raum vermeidet den Sprung an der ±π-Naht.
class Beckenbahn {
  x = neueFeder(); y = neueFeder(); z = neueFeder();
  q = new THREE.Quaternion();
  omega = new THREE.Vector3();
  lauf = 0;
  ausGang = false;
  stand = new THREE.Vector3();
  letzteLage = new THREE.Vector3();
  letzteDrehung = new THREE.Quaternion();
  tempo = new THREE.Vector3();
  drehzahl = new THREE.Vector3();
  da = false;
}

const _ort = new THREE.Vector3(), _mitte = new THREE.Vector3(), _dreh = new THREE.Quaternion();
const _bein = new THREE.Vector3(), _ansatz = new THREE.Vector3();
const _zehe = new THREE.Quaternion(), _achse = new THREE.Vector3();

function fuehreBecken(bahn: Beckenbahn, kn: THREE.Object3D, dt: number, ziel: number, grund: (x:number,z:number)=>number, lauf: boolean, kim: Kimodo) {
  const w = FIGUR.kimodo, zeit = w.beckenHalbwert;
  _ort.setFromMatrixPosition(kn.matrixWorld);
  let x = _ort.x-_mitte.x, z = _ort.z-_mitte.z;
  const h = _ort.y-grund(_ort.x,_ort.z);
  const start = kim.startzeit;
  if (start && kim.gleichlauf<.45) {
    // Die Neigung dreht die Figurgruppe um den Boden. Diese Drehung
    // darf den Spielweg nicht ein zweites Mal beschleunigen.
    if (!bahn.da && !bahn.letzteLage.y) bahn.stand.set(x,h+Math.min(0,ziel-h),z);
    const frei = THREE.MathUtils.smoothstep(start,.87,1.14);
    const ruhe = THREE.MathUtils.smoothstep(kim.abbruch,0,FIGUR.uebergang.gang);
    const rest = 1-(1-ruhe)*THREE.MathUtils.smoothstep(start,0,.5);
    const quer = Math.max(kim.cmu?kim.sprintAnteil*(1-kim.sprintAnteil):0,THREE.MathUtils.smoothstep(kim.gleichlauf,0,.45));
    x = x*quer+bahn.stand.x*rest;
    z = z*quer+bahn.stand.z*rest;
    // Senkung relativ zum letzten Stand, unabhängig von der
    // absoluten Hüfthöhe und der Sohlendicke des Aufnahmerigs.
    ziel = THREE.MathUtils.lerp(bahn.stand.y+kim.senke*(1-ruhe),ziel,frei);
    if (!bahn.da && !bahn.letzteLage.y) ziel=bahn.stand.y;
    if (!bahn.da && bahn.letzteLage.y) {
      bahn.x.x=bahn.stand.x; bahn.z.x=bahn.stand.z; bahn.y.x=bahn.stand.y;
      bahn.x.v=bahn.z.v=bahn.y.v=0;
      bahn.q.copy(bahn.letzteDrehung); bahn.omega.setScalar(0);
      bahn.da=true;
    }
  }
  _dreh.setFromRotationMatrix(kn.matrixWorld).normalize();
  if (!bahn.da || !lauf) bahn.ausGang = !lauf;
  if (!bahn.da) {
    bahn.x.x = x; bahn.z.x = z; bahn.y.x = h + Math.min(0,ziel-h);
    bahn.q.copy(_dreh); bahn.omega.setScalar(0);
    bahn.x.v = bahn.y.v = bahn.z.v = 0;
    bahn.da = true;
  }

  // Kritische Dämpfung in kleinen Zeitschritten. Begrenzte Kraft pro
  // Masse, den Weg mit der mittleren Geschwindigkeit fortschreiben.
  // Vier Teilschritte bei 60 Hz. Für die Orientierung ist die
  // Halbwertszeit halb so lang, damit sie der Wende folgen kann.
  const n = Math.max(1, Math.ceil(dt * 240)), d = dt / n, f = 2 * Math.LN2 / zeit, r = f * 2;
  const vorher = bahn.lauf;
  bahn.lauf = lauf ? Math.min(1,vorher+dt/(2*FIGUR.uebergang.gang)) : 0;
  if (vorher && !lauf) {
    // Beim letzten Laufschritt übernehmen die Federn die erreichte Lage.
    bahn.x.x = bahn.letzteLage.x; bahn.y.x = bahn.letzteLage.y; bahn.z.x = bahn.letzteLage.z;
    bahn.q.copy(bahn.letzteDrehung);
    bahn.x.v = bahn.tempo.x; bahn.y.v = bahn.tempo.y; bahn.z.v = bahn.tempo.z;
    bahn.omega.copy(bahn.drehzahl);
  }
  _dreh.multiply(_q.copy(bahn.q).invert());
  _n.set(_dreh.x,_dreh.y,_dreh.z);
  const winkel = 2*Math.atan2(_n.length(),Math.abs(_dreh.w))*Math.sign(_dreh.w);
  _n.normalize().multiplyScalar(winkel);
  for (let i=0; i<n; i++) {
    const y = bahn.y, a = f*f*(ziel-y.x)-2*f*y.v, max = w.beckenBeschleunigung;
    const grenze = Math.max(w.beckenTempo,Math.abs(y.v)-max*d);
    const v = klemme(y.v+d*klemme(a,-max,max),-grenze,grenze);
    y.x += (v+y.v)*d/2; y.v = v;
    _a.set(f*f*(x-bahn.x.x)-2*f*bahn.x.v,0,f*f*(z-bahn.z.x)-2*f*bahn.z.v).clampLength(0,max);
    _a.multiplyScalar(d).add(_bein.set(bahn.x.v,0,bahn.z.v)).clampLength(0,w.beckenTempo);
    bahn.x.x += (bahn.x.v+_a.x)*d/2; bahn.z.x += (bahn.z.v+_a.z)*d/2;
    bahn.x.v = _a.x; bahn.z.v = _a.z;
    _a.copy(_n).multiplyScalar(r*r).addScaledVector(bahn.omega,-2*r).clampLength(0,w.winkelBeschleunigung);
    bahn.omega.addScaledVector(_a,d).clampLength(0,w.winkelTempo);
    _n.addScaledVector(bahn.omega,-d);
    const schritt = bahn.omega.length()*d;
    if (schritt) bahn.q.premultiply(_q.setFromAxisAngle(_a.copy(bahn.omega).normalize(),schritt));
  }
  bahn.q.normalize();
  const anteil = bahn.lauf**2*(3-2*bahn.lauf);
  _ansatz.copy(bahn.letzteLage);
  _zehe.copy(bahn.letzteDrehung).invert();
  // Seitlichen Impuls beim Übernehmen eines schrägen Anlaufs abfangen.
  const lage = bahn.letzteLage.set(bahn.x.x,bahn.y.x,bahn.z.x).lerp(_bein.set(x,ziel,z),anteil);
  if (lauf && dt && vorher) {
    // Nur beim Wechsel innerhalb der Gangarten den Eintrittsimpuls
    // begrenzen. Aus anderen Aktionen übernimmt die Posenträgheit.
    if (vorher < 1 && bahn.ausGang && !kim.sprintAnteil) {
      const prognose = _ansatz.y+bahn.tempo.y*dt, rand = dt*dt*w.beckenBeschleunigung;
      lage.y = prognose+klemme(lage.y-prognose,-rand,rand);
    }
    _bein.copy(bahn.tempo).setY(0).multiplyScalar(dt);
    _a.subVectors(lage,_ansatz).setY(0).sub(_bein).clampLength(0,dt*dt*w.beckenBeschleunigung)
      .add(_bein).clampLength(0,dt*w.beckenTempo);
    lage.x = _ansatz.x+_a.x; lage.z = _ansatz.z+_a.z;
  }
  bahn.letzteDrehung.copy(bahn.q).slerp(_dreh.setFromRotationMatrix(kn.matrixWorld).normalize(),anteil);
  if (dt) {
    bahn.tempo.subVectors(lage,_ansatz).divideScalar(dt);
    _zehe.premultiply(bahn.letzteDrehung);
    const v = bahn.drehzahl.set(_zehe.x,_zehe.y,_zehe.z);
    v.setLength(2*Math.atan2(v.length(),Math.abs(_zehe.w))*Math.sign(_zehe.w)/dt);
  }
  _ort.x = _mitte.x+lage.x; _ort.z = _mitte.z+lage.z;
  _ort.y = grund(_ort.x,_ort.z)+lage.y;
  kn.position.copy(kn.parent!.worldToLocal(_ort));
  kn.quaternion.copy(_q.setFromRotationMatrix(kn.parent!.matrixWorld).normalize().invert()).multiply(bahn.letzteDrehung);
  kn.updateWorldMatrix(false,false);
}

type Bodenprobe = (x: number, z: number) => number;
type Kimodo = NonNullable<FeinEingabe['kimodo']>;

/** _ansatz ist der Ballen aus der gemischten Pose. Beim Abheben
 * den Zielpunkt in der Welt festlegen und den Stiefel um _q drehen. */
function richteAntritt(b: Bein, i: number, kim: Kimodo, g: number, dt: number, kontakt: number, tempo:number) {
  const f = b.haftung ??= new Haftung(), plan = kim.antritt[i];
  if (!f.bereit) {
    f.punkt.copy(_ansatz);
    // Ohne vorangehende Standprobe enthält der erste Ansatz schon
    // den Weg dieses Bilds. Den Aufstandspunkt davor rekonstruieren.
    f.punkt.x+=Math.sin(kim.richtung)*tempo*dt; f.punkt.z+=Math.cos(kim.richtung)*tempo*dt;
    f.stand.copy(f.punkt).sub(_mitte).applyAxisAngle(_auf,-g);
    f.lage.copy(_q); f.gier=g;
    f.bereit = true;
  }
  if (kim.abbruch) {
    if (kim.abbruch<=dt) {
      f.ab.copy(f.punkt); f.ablage.copy(b.pq); f.abhub=f.hub; f.hubImpuls=f.hub-f.hubVor;
      if (kontakt || plan.u===0) f.drehImpuls.identity();
    }
    // Bei Abbruch in der Flugphase erst die Landung abwarten.
    if (kontakt && (kim.abbruch<=dt || plan.u===0)) {
      f.ab.copy(f.punkt); f.impuls.setScalar(0); f.abhub=f.hubImpuls=0;
    }
    const u = THREE.MathUtils.smoothstep(plan.u,0,1);
    _q.copy(f.ablage).multiply(_qp.identity().slerp(f.drehImpuls,1-Math.exp(-kim.abbruch/.02)));
    // Nach Abbruch die Spitze vor dem Aufsetzen in die Standrichtung
    // bringen. Der Ballen behält seine Bahn, das Knie fängt weicher ab.
    _q.slerp(_qp.copy(f.lage).premultiply(_hang.setFromAxisAngle(_auf,g-f.gier)),u*(2-u));
    f.ziel.copy(f.stand).applyAxisAngle(_auf,g).add(_mitte);
    const nachlauf=dt>0 ? 2*(1-Math.exp(-kim.abbruch/(2*dt))) : 0;
    plan.hub = kontakt ? 0 : (f.abhub+f.hubImpuls*nachlauf)*(1-u)+FIGUR.kimodo.wendefreiheit*Math.sin(Math.PI*plan.u)**2;
    if (!plan.u && !kontakt) plan.hub=f.abhub*(1-THREE.MathUtils.smoothstep(kim.abbruch,0,FIGUR.uebergang.gang/2));
    return;
  }
  if (plan.u<f.u || !f.u && plan.u>0) {
    f.ab.copy(f.punkt);
    f.ablage.copy(b.pq);
    const vor = plan.vor, spur = (i ? -1 : 1)*FIGUR.kimodo.sprint.spur;
    f.ziel.set(_mitte.x-Math.sin(kim.richtung)*vor-Math.cos(kim.richtung)*spur,
      0,_mitte.z-Math.cos(kim.richtung)*vor+Math.sin(kim.richtung)*spur);
  }
  if (kim.startzeit>.25 && plan.u>0)
    _q.slerp(f.ablage,1-THREE.MathUtils.smoothstep(plan.u,0,.32));
  if (kim.startzeit<.18 && f.ausStand) _q.slerp(f.lage,1-THREE.MathUtils.smoothstep(kim.startzeit,0,.18));
}

/** Höhe über dem künftigen Beckenlot, in m. Die Vorschau verwendet die
 * Beinlängen der Figur, dieselbe Wegtabelle und dieselbe Bodenabfrage. */
function stuetzhoehe(b: Bein, i: number, kim: Kimodo, e: FeinEingabe, hoeheAn: Bodenprobe): number {
  const m = kim.tritt[i];
  if (!kim.spuren || m.bild < 0 || m.weg >= e.tempo * FIGUR.kimodo.vorschau) return Infinity;
  // Auftritt schon im Schwung aus den drei Gelenken des künftigen
  // Schlüssels bestimmen. Beim Abdruck steht der Knöchel hinter
  // der um den Restweg weitergelaufenen Hüfte.
  const dx = -Math.sin(kim.richtung)*m.weg, dz = -Math.cos(kim.richtung)*m.weg;
  _dreh.setFromAxisAngle(_auf,m.winkel).multiply(_q.setFromAxisAngle(_a.set(1,0,0),-Math.PI/2));
  _ort.fromArray(kim.spuren.get('pelvis.position')!,3*m.bild).applyQuaternion(_dreh).add(_mitte);
  _ort.x += dx; _ort.z += dz;
  _dreh.multiply(_q.fromArray(kim.spuren.get('pelvis.quaternion')!,4*m.bild));
  _ansatz.copy(b.ober.position).applyQuaternion(_dreh);
  if (!b.kontakt) {
    _dreh.multiply(_q.fromArray(kim.spuren.get(b.ober.name+'.quaternion')!,4*m.bild));
    _bein.copy(b.unter.position).applyQuaternion(_dreh);
    _dreh.multiply(_q.fromArray(kim.spuren.get(b.unter.name+'.quaternion')!,4*m.bild));
    _bein.add(_a.copy(b.fuss.position).applyQuaternion(_dreh));
    const anteil = (e.weite-1)*(_bein.x*Math.sin(m.winkel)+_bein.z*Math.cos(m.winkel));
    _bein.x += anteil*Math.sin(m.winkel); _bein.z += anteil*Math.cos(m.winkel);
  } else _bein.set(b.zx-_ort.x-_ansatz.x,0,b.zz-_ort.z-_ansatz.z);
  const tiefe = hoeheAn(_ort.x+_ansatz.x+_bein.x,_ort.z+_ansatz.z+_bein.z)-hoeheAn(_ort.x,_ort.z);
  const hoch = Math.sqrt(Math.max(0,(b.lang-.002)**2-_bein.x**2-_bein.z**2));
  // Auch das Standbein muss während der Drehung noch federn können.
  // Reserve nach dem verbleibenden Bogen bis zum Ablösen.
  const reserve=b.kontakt ? (Math.abs(b.ober.position.x)+FIGUR.kimodo.kniereserve)*(1-Math.cos(m.winkel-e.gier)) : 0;
  return tiefe+b.ruhe+hoch-_ansatz.y-reserve-(b.kontakt ? 0 : FIGUR.kimodo.kniereserve)*Math.min(1,e.tempo);
}

/** Die Stützbahn gibt den Kniewinkel vor. Der Abstand zur Hüfte
 * ergibt sich aus den beiden Knochenlängen des tatsächlich geladenen
 * Rigs. Beim Abrollen zuerst den Ballen festhalten, im freien Schwung
 * darf auch die waagerechte Reichweite nachgeben. _ziel ist die Hüfte. */
function uebertrageStuetzbahn(b:Bein,i:number,e:FeinEingabe,hoeheAn:Bodenprobe,g:number,vx:number,vz:number,dt:number) {
  const k=e.kimodo!, auflage=e.knoechelhoehe;
  if (!b.ballen || !auflage) return;
  if (!k.cmu || !k.sprintAnteil) {
    if(!b.kontakt && k.angepassterSprint && !k.antritt[i].gewicht && k.verzoegert) {
      const h=b.zy-auflage(i,b.zx,b.zz,b.pq,b.ballen,hoeheAn);
      stuetzeStiefel(b,i,e,hoeheAn,h);
    }
    return;
  }
  const f=k.stuetze[i], plan=k.antritt[i], ab=f.luft;
  const {sprint:w,antritt:an}=FIGUR.kimodo, bremsen=w.bremsen;
  const rand=an.hubTempo*ab+an.hubBeschleunigung*Math.max(0,ab-dt)*ab;
  const o=b.unter.position.length(), u=b.fuss.position.length();
  const radius=(winkel:number)=>o*o+u*u+2*o*u*Math.cos(winkel);
  if(b.kontakt) return;
  const r=radius(f.beugung);
  const y=_ziel.y-Math.sqrt(Math.max(0,r-(b.zx-_ziel.x)**2-(b.zz-_ziel.z)**2));
  const grund=auflage(i,b.zx,b.zz,b.pq,b.ballen,hoeheAn);
  const frei=k.verzoegert ? Math.min(rand,an.hubTempo*ab*bremsen.hub+
    an.hubBeschleunigung*Math.max(0,ab-bremsen.warten*dt)*ab*bremsen.beschleunigung) : rand;
  const dy=klemme(y,grund+k.hub[i],grund+frei);
  b.zy=THREE.MathUtils.lerp(b.zy,dy,f.passung*(1-plan.gewicht));
  if(plan.gewicht) return;
  if(k.angepassterSprint && k.verzoegert) stuetzeStiefel(b,i,e,hoeheAn,b.zy-grund);
  const auf=auflage(i,b.zx,b.zz,b.pq,b.ballen,hoeheAn);
  if(k.verzoegert) {
    _a.copy(b.ballen.position).applyQuaternion(b.pq);
    const h=hoeheAn(b.zx+_a.x,b.zz+_a.z)-_a.y-FIGUR.gang.sohle.ballenHoch;
    b.zy=Math.max(auf,Math.min(b.zy,h+an.hubTempo*ab+an.hubBeschleunigung*Math.max(0,ab-dt)**2));
  }
  const dx=b.zx-_ziel.x,dz=b.zz-_ziel.z;
  const dist=Math.sqrt(Math.max(0,r-(b.zy-_ziel.y)**2));
  const j=f.abdruck?1:0, v=w.schwung;
  const anteil=k.verzoegert ? THREE.MathUtils.smoothstep(ab,0,bremsen.loesen[j])*bremsen.knie[j]
    : k.sprintAnteil**3*THREE.MathUtils.smoothstep(ab,0,v.loesen)
      *THREE.MathUtils.smoothstep(b.zy-auf,v.abstand[0],v.abstand[1])
      *(k.startzeit?k.gleichlauf/(k.gleichlauf+v.angleichen):1);
  const faktor=anteil*THREE.MathUtils.smoothstep(k.sprintAnteil,0,.25);
  const d=faktor*Math.min(0,dist/Math.max(1e-6,Math.hypot(dx,dz))-1);
  b.zx+=d*dx; b.zz+=d*dz;
  b.zy=Math.max(b.zy,auflage(i,b.zx,b.zz,b.pq,b.ballen,hoeheAn));
}

/** _ziel ist das Hüftgelenk nach der Gewichtsverlagerung. */
function stuetzeStiefel(b: Bein, i: number, e: FeinEingabe, hoeheAn: Bodenprobe, hub=0): void {
  const auf = e.knoechelhoehe, zehe = b.ballen, w = FIGUR.kimodo;
  if (!auf || !zehe) return;
  let lang = b.lang-.002;
  if (e.kimodo?.angepassterSprint && (e.kimodo.sprintAnteil || e.kimodo.verzoegert) && !e.kimodo.antritt[i].gewicht) {
    const l=_a.set(b.zx,b.zy,b.zz).distanceTo(_ziel);
    const rand=FIGUR.kimodo.antritt.kniereserve;
    if(l>lang-rand) lang-=rand*Math.exp((lang-rand-l)/rand);
  }
  // Der Ballen dreht um seine tatsächlich erreichte Stelle. Nach dem
  // Lösen darf kein alter Haltepunkt in die Reichweitenprüfung geraten.
  _a.copy(zehe.position).applyQuaternion(b.pq);
  const x = b.zx+_a.x, z = b.zz+_a.z;
  if (hub || b.kontakt && (b.kontakt & 2)) {
    // Über den Ballen abrollen. Zehen und Auflage bleiben in
    // Weltlage, der Knöchel steigt und rückt zum Ballen vor.
    _zehe.multiplyQuaternions(b.pq,zehe.quaternion);
    _achse.crossVectors(_auf,_a.copy(zehe.position).applyQuaternion(b.pq)).normalize();
    // Im Sprint zuerst um den ruhenden Ballen rollen, bevor
    // das Knie weiter als in der phasengleichen Aufnahme streckt.
    // Die Reichweite folgt aus dem Scharnierwinkel am Spielrig.
    let reichweite=lang;
    const k=e.kimodo;
    if(k?.cmu && k.sprintAnteil && !k.antritt[i].gewicht) {
      const o=b.unter.position.length(), u=b.fuss.position.length();
      const aufnahme=Math.sqrt(o*o+u*u+2*o*u*k.stuetze[i].knie);
      const l=_n.set(b.zx,b.zy,b.zz).distanceTo(_ziel);
      reichweite=Math.min(lang,THREE.MathUtils.lerp(l,aufnahme,k.sprintAnteil*k.stuetze[i].gewicht*w.sprint.knieAnteil));
    }
    for (let j=0; j<4; j++) {
      const fehlt = _n.set(b.zx,b.zy,b.zz).distanceTo(_ziel)-reichweite;
      if (fehlt <= 0) break;
      const grenze=k?.cmu && k.sprintAnteil && !k.antritt[i].gewicht && !k.stuetze[i].abdruck ? w.sprint.aufsatzGrad*GRAD-8*2**-23 : w.abrollenMax;
      const restwinkel = grenze-Math.asin(klemme(-_a.copy(zehe.position).applyQuaternion(b.pq).y/zehe.position.length(),-1,1));
      if (restwinkel<=0) break;
      const alpha = Math.min(restwinkel,(fehlt+.001)/zehe.position.length());
      b.pq.premultiply(_q.setFromAxisAngle(_achse,alpha));
      zehe.quaternion.copy(_q.copy(b.pq).invert().multiply(_zehe));
      _a.copy(zehe.position).applyQuaternion(b.pq);
      b.zx = x-_a.x; b.zz = z-_a.z;
      b.zy = hub+auf(i,b.zx,b.zz,b.pq,zehe,hoeheAn);
    }
  }
  // Weicher Streckungsrand. Die horizontale Reichweite geht schon
  // vor dem toten Punkt stetig in die maximal mögliche über.
  for (let j=0; j<5; j++) {
    const dx = b.zx-_ziel.x, dz = b.zz-_ziel.z, l = Math.hypot(dx,dz);
    const radius = Math.sqrt(Math.max(0,lang**2-(_ziel.y-b.zy)**2));
    const rand = j ? 0 : Math.min(radius,w.lauf.nachgeben/3);
    if (l <= radius-rand || !l) break;
    // Bergab steigt der Boden zum Spieler hin an. Den Schnitt mit
    // der geneigten Fläche suchen, sonst schnellt das Bein bis ins Lot.
    if (l > radius && hoeheAn(_ziel.x,_ziel.z) > hoeheAn(b.zx,b.zz)+l*w.lauf.hang) {
      let nah = 0, fern = 1;
      for (let k=0; k<10; k++) {
        const f = (nah+fern)/2;
        const y = auf(i,_ziel.x+f*dx,_ziel.z+f*dz,b.pq,zehe,hoeheAn);
        if ((f*l)**2+(_ziel.y-y)**2 <= lang**2) nah = f;
        else fern = f;
      }
      b.zx = _ziel.x+nah*dx; b.zz = _ziel.z+nah*dz;
      b.zy = hub+auf(i,b.zx,b.zz,b.pq,zehe,hoeheAn);
      break;
    }
    const ziel = rand ? radius-rand*Math.exp((radius-rand-l)/rand) : radius;
    b.zx += dx*(ziel-l)/l; b.zz += dz*(ziel-l)/l;
    b.zy = hub+auf(i,b.zx,b.zz,b.pq,zehe,hoeheAn);
  }
}

// D1338 · Die Gelände-IK dreht auch den freien Stiefel. Bei fast
// senkrechter Spitze ist die Gier aus der Projektion unbestimmt.
// Nur die erlaubten Gelenkachsen verwenden. Stützpunkt und Höhe nach
// jeder Änderung mit denselben Stiefelproben erneut lösen.
const _oben=new THREE.Quaternion(), _unten=new THREE.Quaternion(), _welt=new THREE.Quaternion();
const _gelenk=new THREE.Quaternion(), _wunsch=new THREE.Quaternion(), _anker=new THREE.Vector3();
const _fusswinkel=new THREE.Euler(0,0,0,'YXZ');
// Die lokale Knöcheldrehung addiert sich zur Beinebene. Zusätzlich
// den waagerechten Vektor Knöchel → Ballen gegen die Laufrichtung
// begrenzen. Bei senkrechtem Schuh nur den kurzen Hebel korrigieren.
function spitzeImAntritt(b:Bein,i:number,g:number,anteil:number) {
  const c=Math.cos(g), s=Math.sin(g), w=FIGUR.kimodo.gelenke;
  const ball=b.ballen!, ruhe=b.ruheF!, f=b.fuss.quaternion;
  _a.copy(ball.position).applyQuaternion(b.pq);
  const vor=-_a.x*s-_a.z*c, seit=-_a.x*c+_a.z*s;
  if(vor<=0) return;
  const a=Math.atan2(seit,vor);
  if(Math.abs(a)<=w.spitze*GRAD) return;
  // Erst bei Überschreitung eine Rundungsreserve für die Float32-Spur einplanen.
  const ziel=Math.sign(a)*(w.spitze*GRAD-8*2**-23);
  _n.set(-Math.cos(g+ziel),0,Math.sin(g+ziel));
  const winkel=_fusswinkel.setFromQuaternion(_qp.copy(f).multiply(_hang.copy(ruhe).invert()));
  // Newton-Schritte auf die Zielebene. Der Hebel um die jeweilige
  // Achse ist Achse × Fuß. Erst die Auswärtsdrehung, bei Anschlag
  // auch die Kantung nutzen. Die Beugung beim Abrollen bleibt fest.
  for(let n=0;n<3;n++) for(let k=0;k<2;k++) {
    const rest=_a.dot(_n);
    if(Math.abs(rest)<1e-11) return;
    if(k) _ansatz.set(0,0,1).applyQuaternion(_qp.setFromEuler(winkel));
    else _ansatz.copy(_auf);
    const hebel=_ansatz.applyQuaternion(_gelenk).cross(_a).dot(_n);
    if(Math.abs(hebel)<.01) continue;
    const schritt=anteil*rest/hebel;
    if(k) winkel.z=klemme(winkel.z-schritt,-w.seite*GRAD,w.seite*GRAD);
    else winkel.y=klemme(winkel.y-schritt,i?0:-w.spitze*GRAD,i?w.spitze*GRAD:0);
    f.setFromEuler(winkel).multiply(ruhe);
    b.pq.multiplyQuaternions(_gelenk,f);
    _a.copy(ball.position).applyQuaternion(b.pq);
  }
}
function bindeSchuh(b:Bein,i:number,e:FeinEingabe,grund:Bodenprobe,rest:number,flach:boolean,dt:number) {
  const ball=b.ballen, auf=e.knoechelhoehe;
  if (!ball || !auf || !b.ruheF || !b.ruheB) return;
  const o=b.ober.quaternion,u=b.unter.quaternion,f=b.fuss.quaternion,p=b.ober.parent!;
  const a=b.unter.position.length(), l=b.fuss.position.length();
  // Im Anschluss an Auf_Lauf mit der bisherigen Fußbindung ausblenden.
  const antritt=e.kimodo!.abbruch ? 0 : THREE.MathUtils.smoothstep(e.kimodo!.antritt[i].gewicht,.6,.85);
  _welt.setFromRotationMatrix(p.matrixWorld).normalize();
  _anker.copy(ball.position).applyQuaternion(b.pq).add(_a.set(b.zx,b.zy,b.zz));
  _wunsch.copy(b.pq);
  let x=b.zx,z=b.zz;
  // Die 6° aus D1338 gelten gegen Auf_Lauf einschließlich des
  // Scharnierfehlers. Zulässige Distanz Hüfte–Knöchel im freien
  // Schwung aus dem Skalarprodukt mit der Rohspur und dem Kosinussatz.
  let kurz=0,lang=a+l-.0011;
  const k=e.kimodo!;
  if(flach && !b.kontakt && k.cmu && k.knieQuelle) {
    const q=_dreh.fromArray(k.knieQuelle(k.zeit,i)).normalize();
    const winkel=2*Math.atan2(q.x*Math.sign(q.w),Math.abs(q.w));
    // Rundungsreserve für beide normalisierten Quaternionen der Float32-Spuren.
    const grenze=FIGUR.kimodo.lauf.grenzeGrad*GRAD-8*2**-23;
    const rand=2*Math.acos(Math.min(1,Math.cos(grenze/2)/Math.hypot(q.x,q.w)));
    const laenge=(w:number)=>Math.sqrt(a*a+l*l+2*a*l*Math.cos(w));
    lang=Math.min(lang,laenge(Math.max(0,winkel-rand)));
    kurz=Math.min(lang,laenge(winkel+rand));
  }
  if(b.kontakt===3) bodenNormale(grund,x,z,.12,_normale);
  for(let j=0;j<40;j++) {
    if(j) {
      o.copy(_oben); u.copy(_unten);
      zweiKnochen(b.ober,b.unter,b.fuss,_ziel,_vor,1e-8,_wunsch);
    }
    _gelenk.multiplyQuaternions(p.quaternion,o).normalize();
    beinebene(_gelenk,u,a,l);
    o.copy(p.quaternion).invert().multiply(_gelenk);
    _gelenk.copy(_welt).multiply(o).multiply(u);
    f.copy(_gelenk).invert().multiply(_wunsch);
    schuh(f,ball.quaternion,i?-1:1,b.ruheF,b.ruheB);
    b.pq.multiplyQuaternions(_gelenk,f);
    if(antritt) spitzeImAntritt(b,i,e.gier,antritt);
    if(b.kontakt===3) {
      // Bei voller Auflage liegt die Längsachse der Zehen in der
      // Hangfläche. Erst nach der neuen Schienbeinlage projizieren.
      _a.fromArray(_normale).applyQuaternion(_qp.copy(b.pq).invert());
      const hoch=Math.atan2(-_a.y,-_a.z)-2*Math.atan2(-b.ruheB.z,b.ruheB.y);
      ball.quaternion.setFromAxisAngle(_n.set(1,0,0),-begrenzeGrad(hoch,0,FIGUR.kimodo.gelenke.ballen)).multiply(b.ruheB);
      if(hoch<-.0005 || hoch>FIGUR.kimodo.gelenke.ballen*GRAD+.0005) {
        b.kontakt=2;
        e.kimodo!.kontakt &= ~(1<<(2*i));
      }
    }
    _a.copy(ball.position).applyQuaternion(b.pq);
    const sprint=k.cmu && k.sprintAnteil && !k.antritt[i].gewicht;
    const halten=b.kontakt || k.antritt[i].gewicht || sprint && k.stuetze[i].gewicht>0;
    const bx=halten ? _anker.x-_a.x : x, bz=halten ? _anker.z-_a.z : z;
    if(sprint && k.verzoegert && !b.kontakt && k.stuetze[i].luft<dt && k.stuetze[i].abdruck) {
      _n.copy(_auf).applyQuaternion(_qp.copy(b.pq).invert());
      const hang=Math.atan2(-_n.y,-_n.z);
      const ruhe=2*Math.atan2(-b.ruheB.z,b.ruheB.y);
      const halb=(ruhe+begrenzeGrad(hang-ruhe,0,FIGUR.kimodo.gelenke.ballen))/2;
      ball.quaternion.set(0, Math.cos(halb), -Math.sin(halb), 0);
    }
    const h=auf(i,_ziel.x,_ziel.z,b.pq,ball,grund)-rest;
    // Auch wenn sich der Knöchel beim Lösen noch dreht, die
    // Hubbegrenzung des Ballens und seine Auflage zusammen lösen.
    const frei=sprint ? Math.min(k.hub[i],FIGUR.kimodo.antritt.hubTempo*k.stuetze[i].luft) : 0;
    const by=b.kontakt ? h : Math.max(b.zy-rest,k.verzoegert ? h : h+frei);
    _n.setFromMatrixPosition(b.ober.matrixWorld);
    _a.set(bx,by,bz).sub(_n);
    const hoch=_a.y;
    _a.setY(0).clampLength(Math.sqrt(Math.max(0,kurz**2-hoch**2)),
      Math.sqrt(Math.max(0,lang**2-hoch**2))).setY(hoch).add(_n);
    if(!halten) { x=_a.x; z=_a.z; }
    if(_ziel.distanceToSquared(_a)<(kurz ? 1e-20 : 1e-10)) break;
    _ziel.lerp(_a,j ? .8 : 1);
  }
}

export class Koerperfein {
  private wurzel: THREE.Object3D;
  private wirbel: THREE.Object3D[] = [];
  private hals: THREE.Object3D[] = [];
  private kopf: THREE.Object3D | null;
  private beine: Bein[] = [];
  private kette: Drehkette = neueDrehkette();
  private atem: Atem = neuerAtem();
  private treffer: Trefferantwort = neueTrefferantwort();
  private rollen: Feder = neueFeder(); private nicken: Feder = neueFeder();
  private blickG: Feder = neueFeder(); private blickN: Feder = neueFeder();
  private stehen: Feder = neueFeder(); private straff: Feder = neueFeder(); private weite: Feder = neueFeder(1);
  private beckenbahn?: Beckenbahn;
  private ausSchritt = false;
  private gierVor = 0; private tempoGlatt: Feder = neueFeder(); private begonnen = false;
  private becken = 0; private an = 0; private hangFeder = neueFeder();
  private haltung = neueFeder(); private freieArme = neueFeder(); private arme: { seite: number; schluessel: THREE.Object3D; ober: THREE.Object3D; unter: THREE.Object3D; hand: THREE.Object3D }[] = []; private kopfHalt = 0; private bremsTief = 0;
  private hueftWeg = neueFeder(); private querWeg = neueFeder();
  private readonly gehend: Standdrehung = { abstand: 0, koerper: 0, blickMax: 0, rumpfAnteil: 0 }; private hoehe = { y: 0, v: 0, da: false };
  private schulter = 0; private kopfDreh = 0; private blickruhe = neueFeder();
  private aus: FeinAusgabe = { huefte: 0, rollen: 0, nicken: 0 };
  private versaetze: number[] = [];
  private drehen: Figurlaufzeit['drehen'];
  /** D458, Vierbeiner: Werte, Ruhelage der Wurzel, geglättete Rumpflage, Arbeitsfelder je Paar. */
  private vier: (RumpfWerte & { kopfAusgleich: number }) | null = null;
  private grundQ = new THREE.Quaternion(); private grundP = new THREE.Vector3();
  private nickVier = 0; private rollVier = 0;
  private paarV: number[] = []; private paarH: number[] = [];
  private lage: Rumpflage = { hub: 0, nick: 0 };
  /** D461: Gier der Hüftlinie (Oberschenkel links → rechts) im Raum der Wurzel in der Ruhelage — Nullpunkt für `clipGier`. */
  private hueftRuhe = 0; private standVor = false; private koerperVor = 0;
  private stand: Standdrehung = { abstand: 0, koerper: 0, blickMax: FIGUR.blick.gierMaxGrad * GRAD, rumpfAnteil: FIGUR.wenden.rumpfAnteil };

  /**
   * `wurzel`: Wurzel des Modells (wird um die Beckensenkung verschoben, wie `setzeFuesse` es tut).
   * `ruheHoehen`: Höhe jedes Fussknochens über dem Boden im ebenen Stand, in der Reihenfolge des Plans; ohne
   * Angabe wird sie beim Bau am Skelett gelesen (dann muss die Figur gerade stehen).
   */
  constructor(wurzel: THREE.Object3D, plan: Rigplan, ruheHoehen?: readonly number[], opt?: FeinOptionen) {
    const k = (n: string) => wurzel.getObjectByName(n) ?? null;
    this.wurzel = wurzel;
    for (const n of plan.wirbel) { const o = k(n); if (o) this.wirbel.push(o); }
    for (const n of plan.halsKette ?? [plan.hals]) { const o = k(n); if (o) this.hals.push(o); }
    this.kopf = k(plan.kopf);
    this.drehen = opt?.drehen ?? FIGUR.drehen;
    this.grundQ.copy(wurzel.quaternion); this.grundP.copy(wurzel.position);
    wurzel.updateMatrixWorld(true);
    const grund = wurzel.getWorldPosition(new THREE.Vector3()).y;
    const fuesse = fussKnoten(wurzel, plan);
    plan.beine.forEach((b, i) => {
      const ober = k(b.ober), unter = k(b.unter), fuss = fuesse[i];
      if (!ober || !unter || !fuss) return;
      const ruhe = ruheHoehen?.[i] ?? fuss.getWorldPosition(new THREE.Vector3()).y - grund;
      const pfote = opt?.pfoten && b.pfote ? k(b.pfote) : null;
      let ende = fuss;
      if (pfote) { ende = new THREE.Object3D(); ende.position.copy(unter.worldToLocal(pfote.getWorldPosition(new THREE.Vector3()))); unter.add(ende); ende.updateMatrixWorld(true); }
      const po = ober.getWorldPosition(new THREE.Vector3()), pu = unter.getWorldPosition(new THREE.Vector3()), pf = fuss.getWorldPosition(new THREE.Vector3());
      this.beine.push({ ober, unter, fuss, ballen: b.ballen ? k(b.ballen) : null, aufBallen: false, ruhe, halt: neuerStandfuss(), versatz: 0, wx: 0, wz: 0, paar: b.paar, spitze: !!b.spitze, cx: 0, cy: 0, cz: 0,
        lang: po.distanceTo(pu) + pu.distanceTo(ende.getWorldPosition(new THREE.Vector3())), zx: 0, zy: 0, zz: 0, pfote, sohle: pfote ? pfote.worldToLocal(pf.clone()) : new THREE.Vector3(), pq: new THREE.Quaternion(), ab: new THREE.Vector3(), ende,
        eng: pfote ? Math.abs(po.distanceTo(pu) - pu.distanceTo(ende.getWorldPosition(new THREE.Vector3()))) + ENGE : 0 });
    });
    for (const [s, seite] of [['l', -1], ['r', 1]] as const) {
      const [schluessel, ober, unter, hand] = ['clavicle_', 'upperarm_', 'lowerarm_', 'hand_'].map(n => wurzel.getObjectByName(n + s));
      if (schluessel && ober && unter && hand) this.arme.push({ seite, schluessel, ober, unter, hand });
    }
    for(const b of this.beine) if(b.ballen && b.fuss.name.startsWith('foot_')) {
      b.ruheF=b.fuss.quaternion.clone().normalize();
      b.ruheB=b.ballen.quaternion.clone().normalize();
    }
    this.versaetze = this.beine.map(() => 0);
    // Rumpflage je Beinpaar nur, wenn beide Paare da sind — sonst der Weg des Menschen.
    this.paarV = this.beine.filter(b => b.paar === 'vorn').map(() => 0);
    this.paarH = this.beine.filter(b => b.paar === 'hinten').map(() => 0);
    if (opt?.vier && this.paarV.length && this.paarH.length) this.vier = opt.vier;
    this.hueftRuhe = this.hueftGier();
  }

  /** D461: Gier der Hüftlinie im Raum der Wurzel (rad, positiv links); 0 ohne zwei Beine. */
  private hueftGier(): number {
    if (this.beine.length !== 2) return 0;
    this.wurzel.worldToLocal(this.beine[0].ober.getWorldPosition(_v));
    this.wurzel.worldToLocal(this.beine[1].ober.getWorldPosition(_ziel));
    return Math.atan2(-(_ziel.z - _v.z), _ziel.x - _v.x);
  }

  /** D461: Nullpunkt für die Gier des Clips neu lesen — rufen, während das Skelett im Stand steht (Szene, beim Laden). */
  eicheHuefte(): void { this.hueftRuhe = this.hueftGier(); }

  /**
   * D461: Die Hüfte um `winkel` springen lassen (rad) — im selben Bild, in dem ein Wendeclip beginnt, der um
   * diesen Winkel zurückgedreht anfängt (`wende.ts`). Vor `schritt` rufen.
   */
  dreheHuefte(winkel: number): void { this.kette.huefte.x += winkel; }

  /** Erlittener Treffer: Richtung vom Angreifer weg im Raum der Figur (`wegVomAngreifer`), Wucht = Schaden. */
  stoss(wegX: number, wegZ: number, schaden: number, faktor = 1): void {
    stosseFigur(this.treffer, wegX, wegZ, schaden, FIGUR.treffer, faktor);
  }

  /** D458: Treffer mit vorgegebener Kippung in Grad (Gegner: `gewicht.ts` `reaktion().neigung`, aus dem Impuls). */
  stossGrad(wegX: number, wegZ: number, grad: number): void {
    stosseGrad(this.treffer, wegX, wegZ, grad, FIGUR.treffer);
  }

  /** D458: geglättete Rumpflage des Vierbeiners (rad, m) — für Messung und Bildprüfung. */
  /** D1335: Wie stark sie gerade antritt, 0…1. */
  get antritt(): number { return klemme(this.nicken.x / (FIGUR.nachschwung.neigung.vorGrad * GRAD), 0, 1); }
  get rumpf(): { nick: number; roll: number; hub: number } { return { nick: this.nickVier, roll: this.rollVier, hub: this.becken }; }

  /** Alles auf Ruhe (Schalter aus, Figur versetzt). */
  ruhe(): void {
    this.beckenbahn = undefined;
    this.ausSchritt = false; this.begonnen = false; this.kette = neueDrehkette(); this.treffer = neueTrefferantwort();
    this.freieArme = neueFeder(); this.rollen = neueFeder(); this.nicken = neueFeder(); this.blickG = neueFeder(); this.blickN = neueFeder();
    this.becken = 0; this.an = 0; this.hangFeder = neueFeder(); this.hoehe.da = false; this.nickVier = 0; this.rollVier = 0; this.standVor = false;
    this.wurzel.position.copy(this.grundP); this.wurzel.quaternion.copy(this.grundQ);
    for (const b of this.beine) { b.haftung = undefined; b.halt = neuerStandfuss(); b.versatz = 0; b.kontakt = 0; }
  }

  /**
   * Schritt 1, **vor** dem Zeichnen der Gruppe und nach dem Mixer: Federn führen. Gibt zurück, wie die
   * Figurgruppe zu drehen ist; der Aufrufer setzt das und ruft dann `knochen`.
   */
  schritt(dt: number, e: FeinEingabe): FeinAusgabe {
    const d = Math.min(Math.max(dt, 0), 0.1);
    if (e.schulterrolle) {
      // Die Rolle führt Richtung und Auflage selbst. Keine gespannte
      // Blick- oder Hangfeder in die kopfüber gedrehte Pose mitnehmen.
      if (this.begonnen) this.ruhe();
      this.blickruhe.x = this.blickruhe.v = 0;
      const rest = e.gier - this.aus.huefte;
      const schritt = Math.PI*d/FIGUR.kimodo.rolle.einstieg;
      this.aus.huefte += klemme(Math.atan2(Math.sin(rest),Math.cos(rest)),-schritt,schritt);
      this.aus.nicken = this.aus.rollen = 0;
      return this.aus;
    }
    const erstmals = !this.begonnen;
    if (erstmals && e.standAtem !== undefined) this.blickruhe.x = 1;
    if (erstmals) { this.begonnen = true; this.gierVor = e.gier; this.tempoGlatt.x = e.tempo; }
    // Eine Kehrtwende bekommt mindestens die Zeit des vorhandenen Gangübergangs.
    // Auf einer stetigen Sprintbahn bleibt die Korrektur kleiner als dieser Grenzwert.
    const delta = e.gier - this.aus.huefte;
    const grenze = Math.PI * d / FIGUR.uebergang.gang;
    const weg = Math.atan2(Math.sin(delta), Math.cos(delta));
    const begrenzt = (!!e.sanfteBahn || this.ausSchritt) && !erstmals && Math.abs(weg) > grenze;
    this.ausSchritt = !!e.kimodo || (this.ausSchritt && begrenzt);
    const gier = begrenzt ? this.aus.huefte + klemme(weg, -grenze, grenze) : e.gier;
    // Straffheit weich führen: Springt sie (Hut → Hieb), holte die Hüfte ihren Rückstand sonst in einem Bild auf.
    const straff = klemme(federSchritt(this.straff, e.straff, 0.04, d), 0, 1);
    // D461: Im freien Stand hält die Hüfte ihre Standrichtung; wie weit der Clip den Körper dagegen dreht (Wendeclip),
    // steht in den Knochen und wird dort gelesen.
    let stand: Standdrehung | undefined;
    if (e.standAbstand !== undefined) {
      stand = this.stand;
      stand.abstand = e.standAbstand;
      let kg = this.hueftGier() - this.hueftRuhe;
      // Der Körper (Hüfte + Clip) dreht in der Welt stetig — auch wenn die Hüfte springt (`dreheHuefte`) und der Clip
      // gegenläufig beginnt. Der Winkel des Clips wird deshalb auf den Umlauf gelegt, der dem letzten Bild am nächsten ist
      // (ein Kehrt beginnt bei ±180°, das Vorzeichen stünde sonst auf der Rundung).
      const h = this.kette.huefte.x;
      if (this.standVor) kg += Math.round((this.koerperVor - (h + kg)) / (2 * Math.PI)) * 2 * Math.PI;
      else kg -= Math.round(kg / (2 * Math.PI)) * 2 * Math.PI;
      stand.koerper = kg;
    }
    this.standVor = !!stand;
    if (!stand && e.schrittHuefte !== undefined) {
      const w = FIGUR.schrittrichtung;
      stand = this.gehend; stand.abstand = -federSchritt(this.hueftWeg, e.schrittHuefte, w.halbwert, d);
      stand.blickMax = (w.huefteMaxGrad + 20) * GRAD; stand.rumpfAnteil = w.rumpfAnteil;
    } else { this.hueftWeg.x = this.hueftWeg.v = 0; }
    federSchritt(this.querWeg, e.schrittHuefte === undefined ? 0 : e.schrittQuer ?? 0, FIGUR.schrittrichtung.halbwert, d);
    const k = drehSchritt(this.kette, gier, d, this.drehen, straff, stand);
    if ((e.kimodo || e.huefteAufBahn || begrenzt) && !stand) {
      // Die Stützphase folgt der Bahnrichtung. Ein zweites Nachfedern der
      // Hüfte ließe das belastete Bein quer über den Boden laufen.
      k.schulter += k.huefte - this.kette.ziel;
      k.huefte = this.kette.huefte.x = this.kette.ziel;
      this.kette.huefte.v = 0;
      if (e.kimodo) {
        // Der Clip führt die Schultern selbst. Keine unsichtbare, bis
        // zu 35° gespannte Feder beim nächsten Schlag freigeben.
        this.kette.schulter.x = this.kette.kopf.x = this.kette.ziel;
        this.kette.schulter.v = this.kette.kopf.v = 0;
      }
    }
    if (stand && this.standVor) this.koerperVor = k.huefte + stand.koerper;
    // Drehrate und Beschleunigung aus dem, was die Regel tut; geglättet, weil beides von Bild zu Bild springt.
    let dg = gier - this.gierVor;
    dg -= Math.round(dg / (2 * Math.PI)) * 2 * Math.PI;
    const rate = d > 1e-4 ? dg / d : 0;
    const vVor = this.tempoGlatt.x;
    federSchritt(this.tempoGlatt, e.tempo, 0.08, d);
    const a = d > 1e-4 ? (this.tempoGlatt.x - vVor) / d : 0;
    this.gierVor = gier;
    const n = FIGUR.neigen, frei = e.staerke * (1 - straff);
    if (e.kimodo) federSchritt(this.rollen, e.kimodo.rollen * frei, FIGUR.kimodo.halbwert, d);
    else federSchritt(this.rollen, kurvenNeigung(e.tempo, rate, n) * frei, n.halbwert, d);
    // D1335: Beim Antritt legt sich der Körper nach vorn, beim Bremsen setzt er sich zurück und geht tiefer in die Knie.
    const lw = e.lebendig ? FIGUR.nachschwung.neigung : null;
    if (e.kimodo) {
      federSchritt(this.nicken, e.kimodo.neigung * frei, FIGUR.kimodo.halbwert, d);
    } else if (lw) {
      const vor = Math.atan(a / G) * lw.schub + klemme(e.steigung ?? 0, -.6, .6) * lw.hang * Math.min(1, e.tempo / 3);
      const h = FIGUR.nachschwung.laufhaltung, lauf = klemme((this.tempoGlatt.x - h.ab) / (h.voll - h.ab), 0, 1), zurueck = lw.zurueckGrad + (lw.imLaufGrad - lw.zurueckGrad) * lauf;
      const soll = klemme(vor, -zurueck * GRAD, lw.vorGrad * GRAD) * frei;
      // D1336: Im Lauf richtet sie sich langsamer auf, als sie sich hineinlegt; sonst ruckt das Becken nach dem Antritt zurück.
      federSchritt(this.nicken, soll, this.nicken.x > soll && lauf > .5 ? lw.ausklang : lw.halbwert, d);
      // Der obere Rücken kommt im Lauf nach vorn; im Sprint bringt der Clip schon mehr mit.
      const schnell = klemme((this.tempoGlatt.x - 4.3) / 4, 0, 1);
      federSchritt(this.haltung, h.vorGrad * GRAD * lauf * (1 + (h.imSprint - 1) * schnell) * e.staerke, 0.1, d);
    } else { federSchritt(this.haltung, 0, 0.1, d); federSchritt(this.nicken, schubNeigung(a, n) * frei, n.halbwert, d); }
    this.kopfHalt = lw ? this.nicken.x * lw.kopf + this.haltung.x * FIGUR.nachschwung.laufhaltung.kopf : 0;
    this.bremsTief = lw ? klemme(-this.nicken.x / (lw.zurueckGrad * GRAD), 0, 1) * lw.bremsTief : 0;
    federSchritt(this.stehen, e.steht ? 1 : 0, 0.25, d);
    this.aus.huefte = k.huefte; this.aus.rollen = this.rollen.x; this.aus.nicken = -this.nicken.x;
    this.schulter = e.kimodo ? 0 : k.schulter; this.kopfDreh = e.kimodo ? 0 : k.kopf;
    return this.aus;
  }

  /**
   * Schritt 2, nachdem die Figurgruppe gedreht ist: Knochen. Drehkette, Atem, Trefferantwort, Blick, dann die
   * Füsse. Rechnet auf der gezeigten Clip-Pose (`PosenTraegheit.nachMixer` lief davor).
   */
  knochen(dt: number, e: FeinEingabe): void {
    if (e.schulterrolle) return;
    const d = Math.min(Math.max(dt, 0), 0.1), g = this.aus.huefte;
    // Achsen der Figur in der Welt: rechts (lokal +X) und hinten (lokal +Z) bei Hüftrichtung g.
    const rx = Math.cos(g), rz = -Math.sin(g), hx = Math.sin(g), hz = Math.cos(g);
    const w = this.wirbel, nw = w.length;
    const [seit, rueck] = trefferSchritt(this.treffer, d, FIGUR.treffer);
    const atem = atemSchritt(this.atem, e.rennen > 0 ? e.tempo / e.rennen : 0, d, FIGUR.atem);
    const hub = (e.standAtem ?? atem) * this.stehen.x * e.staerke;
    if (e.standAtem !== undefined) for (const {seite,schluessel,ober} of this.arme) {
      dreheWelt(schluessel,hx,0,hz,seite*hub);
      dreheWelt(ober,hx,0,hz,-seite*hub);
    }
    // Blick: gegen die Richtung der Schultern (Hüfte + Verdrehung), geglättet; ohne Ziel zurück auf 0.
    const b = FIGUR.blick;
    let zg = 0, zn = 0;
    if (e.fokus && this.kopf && !e.aufnahmeblick) {
      this.kopf.getWorldPosition(_v);
      const bl = blickWinkel([_v.x, _v.y, _v.z], [e.fokus.x, e.fokus.y, e.fokus.z], g + this.schulter, b);
      if (bl.gilt) { zg = bl.gier; zn = bl.nick; }
    }
    federSchritt(this.blickG, zg, b.halbwert, d); federSchritt(this.blickN, zn, b.halbwert, d);
    const bg = e.aufnahmeblick ? 0 : this.blickG.x, bn = e.aufnahmeblick ? 0 : this.blickN.x;
    // Wirbel von unten nach oben: Verdrehung der Schultern gleichmässig, Kippung des Treffers unten am stärksten.
    // D458: Beim Vierbeiner kippen Treffer und Rumpf-Zusatz den **ganzen Rumpf** über stehenden Läufen
    // (`fuesseVier`) — die Wirbel bekommen nur die Verdrehung. Beim Menschen geht beides in die Wirbelsäule.
    const zu = e.zusatz ?? KEIN_ZUSATZ, vier = this.vier;
    const wRueck = vier ? 0 : rueck + zu.rumpfNick, wSeit = vier ? 0 : seit - zu.rumpfRoll;
    const kipp = nw === 3 ? [0.5, 0.3, 0.2] : w.map(() => 1 / Math.max(1, nw));
    // D1335: Laufhaltung, oben stärker als unten: unten steht der Clip schon weit genug vorn.
    const vor = vier ? 0 : this.haltung.x, oben = nw === 3 ? [0.15, 0.4, 0.45] : kipp;
    for (let i = 0; i < nw; i++) {
      dreheWelt(w[i], 0, 1, 0, (this.schulter + zu.rumpfGier) / nw + (i === nw - 1 ? bg * b.brust : 0));
      // Atem: beim Menschen hebt sich die Brust (zweiter Wirbel). Beim Vierbeiner hängen die Vorderläufe am zweiten —
      // dort schwängen sie mit jedem Atemzug über den Boden; er atmet deshalb am letzten Wirbel (Widerrist und Hals).
      const nick = wRueck * kipp[i] - vor * oben[i] + (i === nw - 1 ? bn * b.brust : 0) + (i === (vier ? nw - 1 : Math.min(1, nw - 1)) ? hub : 0);
      dreheWelt(w[i], rx, 0, rz, nick);
      dreheWelt(w[i], hx, 0, hz, -wSeit * kipp[i]);
    }
    // Kopf senken (positiv): Zusatz, und beim Vierbeiner der Ausgleich des Rumpfnickens — der Kopf bleibt waagerecht.
    const tief = zu.kopfNick - this.kopfHalt + (vier ? this.nickVier * this.an * vier.kopfAusgleich : 0);
    const nh = e.aufnahmeblick ? 0 : this.hals.length;
    for (let i = 0; i < nh; i++) {
      dreheWelt(this.hals[i], 0, 1, 0, (this.kopfDreh * 0.4 + bg * b.hals + zu.kopfGier * 0.5) / nh);
      dreheWelt(this.hals[i], rx, 0, rz, (bn * b.hals - hub * 0.5 - tief * 0.5) / nh);
    }
    if (e.kimodo?.startzeit && e.kimodo.startzeit<.25) {
      // Beim Eindrehen kippt die Brust schon in die Beschleunigungsrichtung.
      const k=e.kimodo, t=k.startzeit, quer=k.richtung-g;
      const anteil=THREE.MathUtils.smoothstep(t,0,.1)*(1-THREE.MathUtils.smoothstep(t,.1,.25));
      const vor=1-Math.cos(quer);
      dreheWelt(w[0],rx,0,rz,anteil*vor*.18);
      dreheWelt(w[0],Math.cos(k.richtung),0,-Math.sin(k.richtung),-anteil*vor*.08);
    }
    if (!vier && !e.kimodo?.cmu) this.stelleArme(d, e);
    if (this.kopf && !e.aufnahmeblick) {
      dreheWelt(this.kopf, 0, 1, 0, this.kopfDreh * 0.6 + bg * b.kopf + zu.kopfGier * 0.5);
      // Der Kopf bleibt beim Wanken ein Stück zurück (halbe Gegenkippung) — er ist das Schwerste am Hals.
      dreheWelt(this.kopf, rx, 0, rz, bn * b.kopf - wRueck * 0.25 - hub * 0.5 - tief * 0.5);
      dreheWelt(this.kopf, hx, 0, hz, wSeit * 0.25 + zu.kopfRoll);
    }
    this.standblick(d, e, bg * (b.brust + b.hals + b.kopf) + zu.kopfGier, bn * (b.brust + b.hals + b.kopf) - tief);
    if (vier) this.fuesseVier(d, e, vier, zu, seit, rueck);
    else if (e.hoeheAn) this.fuesse(d, e, e.hoeheAn);
    if (e.standAtem!==undefined && this.beine.length) {
      const bahn=this.beckenbahn ??= new Beckenbahn();
      const p=this.beine[0].ober.parent!;
      this.wurzel.getWorldPosition(_mitte);
      p.getWorldPosition(bahn.stand).sub(_mitte);
      bahn.letzteLage.copy(bahn.stand);
      p.getWorldQuaternion(bahn.letzteDrehung);
      for (const b of this.beine) {
        const f=b.haftung ??= new Haftung();
        b.ballen?.getWorldPosition(f.punkt);
        b.fuss.getWorldQuaternion(f.lage);
        f.stand.copy(f.punkt).sub(_mitte).applyAxisAngle(_auf,-g);
        f.u=1; f.bereit=true; f.ausStand=true; f.gier=g;
      }
    }
  }

  /** Nur im freien Stand den Atem ausgleichen. Beim ersten Schritt
   * gibt die Aufnahme wieder den gesamten Blick vor. */
  private standblick(d: number, e: FeinEingabe, gier: number, nick: number): void {
    if (e.standAtem === undefined || e.aufnahmeblick) {
      this.blickruhe.x = this.blickruhe.v = 0;
      return;
    }
    const h = FIGUR.kimodo.kopf;
    gier += this.schulter + this.kopfDreh;
    const f = federSchritt(this.blickruhe, 1, h.halbwert, d);
    if (!this.kopf || f < 1e-3) return;
    // Der Kopfknochen schaut entlang seiner z-Achse, die Figur läuft nach −z; `vorGrad` ist seine Vorlage bei waagerechtem Blick.
    _blick.setFromAxisAngle(_a.set(0, 1, 0), this.aus.huefte + gier + Math.PI)
      .multiply(_q.setFromAxisAngle(_a.set(1, 0, 0), h.vorGrad * GRAD - nick));
    this.kopf.getWorldQuaternion(_kopf);
    _soll.copy(_kopf).slerp(_blick, f);
    // Den halben Weg geht der Hals, sonst knickt nur der Kopf.
    for (const k of this.hals) {
      k.getWorldQuaternion(_blick); _q.copy(_soll).multiply(_kopf.invert()); _kopf.invert();
      _q.slerp(_einheit, 1 - h.hals / this.hals.length); _blick.premultiply(_q);
      k.quaternion.copy(k.parent!.getWorldQuaternion(_qp).invert().multiply(_blick));
    }
    this.kopf.quaternion.copy(this.kopf.parent!.getWorldQuaternion(_qp).invert().multiply(_soll));
  }

  /**
   * D1336: Schultern nach vorn, Oberarme vom Körper ab und nach vorn. Die Aufnahmen kommen von schwereren Figuren; am schmalen
   * Skelett liegen dieselben Winkel eng an. Achsen des Brustkorbs: Hüfte samt Verdrehung der Schultern.
   */
  private stelleArme(d: number, e: FeinEingabe): void {
    const a = FIGUR.nachschwung.arme, h = FIGUR.nachschwung.laufhaltung;
    const f = federSchritt(this.freieArme, (e.lebendig || e.armweite) && e.armeFrei ? e.staerke : 0, a.halbwert, d);
    if (f < 1e-3) return;
    const lauf = klemme((this.tempoGlatt.x - h.ab) / (h.voll - h.ab), 0, 1), schnell = klemme((this.tempoGlatt.x - 4.3) / 4, 0, 1);
    // Die Armweite des Standes bleibt im Schritt erhalten. Bis zum Lauf übernimmt die Haltung aus D1337.
    const m = f * (e.armweite ? lauf : a.stand + (1 - a.stand) * lauf) * (1 + (a.imSprint - 1) * schnell), g = this.aus.huefte + this.schulter;
    const rx = Math.cos(g), rz = -Math.sin(g), hx = Math.sin(g), hz = Math.cos(g), vor = a.vorGrad * GRAD * m * lauf + this.haltung.x * f;
    const stand = e.armweite ? GRAD * f * (1 - lauf) : 0;
    for (const { seite, schluessel, ober, unter, hand } of this.arme) {
      if (e.armweite && lauf < 1) {
        const winkel = seite * stand;
        dreheWelt(ober, hx, 0, hz, e.armweite.oberGrad * winkel);
        dreheWelt(unter, hx, 0, hz, e.armweite.unterGrad * winkel);
        dreheWelt(hand, hx, 0, hz, -e.armweite.handEinGrad * winkel);
      }
      dreheWelt(schluessel, 0, 1, 0, seite * a.schulterVorGrad * GRAD * m);
      dreheWelt(ober, 0, 1, 0, -seite * a.schulterVorGrad * GRAD * m); // der Arm selbst dreht nicht mit ein
      dreheWelt(ober, hx, 0, hz, seite * a.abspreizGrad * GRAD * m);
      dreheWelt(ober, rx, 0, rz, vor); dreheWelt(unter, rx, 0, rz, -vor * a.unterarm);
      // Der Oberarm dreht sich um die eigene Achse nach innen: Ellbogen aussen, Hände wieder vor dem Körper.
      _v.copy(unter.position).applyQuaternion(ober.getWorldQuaternion(_qp)).normalize();
      const aussen = (e.armweite?.auswaertsGrad ?? 0) * stand;
      dreheWelt(ober, _v.x, _v.y, _v.z, seite * (aussen - a.einwaertsGrad * GRAD * m));
      // Handfläche zum Körper, Daumen oben: Drehung um den Unterarm, nur im Lauf.
      _v.copy(hand.position).applyQuaternion(unter.getWorldQuaternion(_qp)).normalize();
      dreheWelt(hand, _v.x, _v.y, _v.z, seite * a.daumenGrad * GRAD * m * lauf);
    }
  }

  /**
   * D458, Vierbeiner: Rumpf je Beinpaar, Läufe bleiben auf dem Boden. Ablauf: (1) Sohlen lesen, wie der Clip sie
   * setzt (Rumpf in Ruhelage), Bodenversatz je Lauf; (2) Schulter über den Vorderläufen, Becken über den
   * Hinterläufen → Hub und Nicken des Rumpfs, dazu Zusatz (Ansage, Taumeln) und Trefferkippung; (3) jeden Lauf per
   * Zwei-Gelenk-IK zurück auf **seine** Stelle am Boden — der Rumpf bewegt sich über stehenden Füssen.
   */
  private fuesseVier(dt: number, e: FeinEingabe, vw: RumpfWerte, zu: Zusatz, seit: number, rueck: number): void {
    const figur = this.wurzel, beine = this.beine;
    figur.position.copy(this.grundP); figur.quaternion.copy(this.grundQ);
    figur.updateMatrixWorld(true);
    figur.getWorldPosition(_v);
    const gx = _v.x, grundY = _v.y, gz = _v.z, boden = e.hoeheAn, mitte = boden ? boden(gx, gz) : grundY;
    const amBoden = e.fuesse && Math.abs(grundY - mitte) < 0.18;
    this.an += ((amBoden ? 1 : 0) - this.an) * Math.min(1, dt * 6);
    if (this.an < 0.01) this.an = 0;
    const an = this.an, glatt = Math.min(1, dt * 12), fw = FIGUR.fuss, g = this.aus.huefte;
    const hx = Math.sin(g), hz = Math.cos(g), rx = Math.cos(g), rz = -Math.sin(g);
    let iv = 0, ih = 0, zv = 0, zh = 0, sl = 0, sr = 0, xl = 0, xr = 0, nl = 0, nr = 0, gurt = 0;
    let offen = false;
    for (const b of beine) {
      b.fuss.getWorldPosition(_v);
      // D1048: Die Pfote sagt, wo der Clip auftritt, nicht das Ende des Unterschenkels.
      if (b.pfote) {
        b.pfote.getWorldPosition(b.ab); b.pfote.getWorldQuaternion(b.pq); b.pfote.localToWorld(_v.copy(b.sohle));
        if (b.ab.distanceTo(b.ende.getWorldPosition(_ziel)) > 0.003) offen = true;
        b.ab.sub(_v);
      }
      b.cx = _v.x; b.cy = _v.y; b.cz = _v.z;
      fuehreStandfuss(b.halt, _v.x, _v.z, _v.y - grundY - b.ruhe, dt, fw, amBoden && e.halten);
      const zielV = boden && an > 0 ? klemme(boden(_v.x + b.halt.ox, _v.z + b.halt.oz) - mitte, -vw.hubMax, vw.hubMax) : 0;
      b.versatz += (zielV - b.versatz) * glatt;
      b.ober.getWorldPosition(_ziel); gurt += _ziel.y - grundY;
      // Lage der Sohle längs und quer im Raum der Figur: Die Rumpfgerade geht durch die **Füsse** der Paare.
      const laengs = (b.cx - gx) * hx + (b.cz - gz) * hz, quer = (b.cx - gx) * rx + (b.cz - gz) * rz;
      if (b.paar === 'vorn') { this.paarV[iv++] = b.versatz; zv += laengs; } else { this.paarH[ih++] = b.versatz; zh += laengs; }
      if (quer < 0) { sl += b.versatz; xl += quer; nl++; } else { sr += b.versatz; xr += quer; nr++; }
    }
    const lage = rumpfLage(paarHoehe(this.paarV, vw.streckReserve), paarHoehe(this.paarH, vw.streckReserve), zv / iv, zh / ih, vw, this.lage);
    const roll = nl && nr ? seitLage(sl / nl, sr / nr, xr / nr - xl / nl, vw) : 0;
    this.nickVier += (lage.nick - this.nickVier) * glatt;
    this.rollVier += (roll - this.rollVier) * glatt;
    this.becken += (lage.hub - this.becken) * glatt;
    // Rumpf: Hang (nur am Boden) + Zusatz + Treffer. `rueck` kippt nach hinten (vorn hoch), `seit` nach rechts.
    const nick = this.nickVier * an + zu.rumpfNick + rueck * 0.5, rollen = this.rollVier * an + zu.rumpfRoll - seit;
    const hub = this.becken * an + zu.rumpfY;
    if (Math.abs(nick) + Math.abs(rollen) + Math.abs(hub) + Math.abs(zu.rumpfX) + Math.abs(zu.rumpfZ) < 1e-4) {
      let ruhig = !offen;
      for (const b of beine) if (Math.abs(b.versatz) * an + Math.abs(b.halt.ox) + Math.abs(b.halt.oz) > 0.003 || b.cy - grundY < -0.003) { ruhig = false; break; }
      if (ruhig) return;
    }
    figur.quaternion.setFromEuler(_eu.set(nick, 0, rollen)).multiply(this.grundQ);
    // Der Hang dreht den Rumpf um seine **eigene Höhe** (Mittel der Gürtel), nicht um den Punkt am Boden: Schulter
    // und Becken bleiben über ihren Füssen, die Läufe lotrecht. (Der Zusatz dreht um den Bodenpunkt wie D169–D171.)
    const h = gurt / Math.max(1, beine.length), nh = this.nickVier * an, rh = this.rollVier * an;
    figur.position.set(this.grundP.x + zu.rumpfX + h * Math.sin(rh), this.grundP.y + hub + h * (1 - Math.cos(nh)), this.grundP.z + zu.rumpfZ - h * Math.sin(nh));
    figur.updateMatrixWorld(true);
    if (an <= 0) {
      // In der Luft gibt es keinen Boden zu halten, der Lauf reicht trotzdem bis zu seiner Pfote.
      if (offen) for (const b of beine) if (b.pfote) {
        _vor.set(0, 0, 1).applyQuaternion(figur.getWorldQuaternion(_q));
        b.pfote.getWorldQuaternion(b.pq); zweiKnochen(b.ober, b.unter, b.ende, b.pfote.getWorldPosition(_ziel), _vor, 1e-3); this.setzePfote(b);
      }
      return;
    }
    // Ziel je Lauf: seine Stelle aus dem Clip, auf seinem Boden. Höhe der Sohle über dem Boden wie im Clip, aber nie
    // darunter (ein Clip, der duckt, drückt keine Pfote in die Erde).
    let senken = 0, heben = 0, spiel = vw.hubMax;
    for (const b of beine) {
      b.zx = b.cx + b.halt.ox * an; b.zz = b.cz + b.halt.oz * an;
      b.zy = grundY + Math.max(0, b.cy - grundY) * an + (b.cy - grundY) * (1 - an) + b.versatz * an;
      if (b.pfote) {
        // Sohle auf die Fläche, wie beim Menschen: nur nah am Boden, im Schwung gehört sie dem Clip. Gekippt wird um den Auftritt.
        const nah = boden ? klemme(1 - (b.cy - grundY) / 0.15, 0, 1) * an : 0;
        if (nah > 0.02) {
          const nn = begrenzeNormale(bodenNormale(boden!, b.zx, b.zz), fw.neigungMaxGrad * GRAD);
          if (nn[1] < 0.9999) {
            _q.setFromUnitVectors(_auf, _n.set(nn[0], nn[1], nn[2]));
            if (nah < 1) _q.slerp(_qp.identity(), 1 - nah);
            b.pq.premultiply(_q); b.ab.applyQuaternion(_q);
          }
        }
        b.zx += b.ab.x; b.zy += b.ab.y; b.zz += b.ab.z;
      }
      // Reicht der Lauf nicht (Tierläufe stehen im Clip fast gestreckt), gibt der Rumpf nach unten nach — ein Lauf
      // kann sich beugen, aber nicht länger werden.
      b.ober.getWorldPosition(_v);
      const dy = _v.y - b.zy, quer2 = (_v.x - b.zx) ** 2 + (_v.z - b.zz) ** 2, reich = b.lang * 0.995;
      // D1048: Einem Lauf, der weit vorgreift, hilft Absenken nicht (seine Pfote kommt dann zu ihm, `setzePfote`).
      const nutzen = b.pfote ? klemme((1 - quer2 / (reich * reich)) * 5, 0, 1) : 1;
      if (dy > 0.02 && quer2 + dy * dy > reich * reich) senken = Math.max(senken, nutzen * (dy - Math.sqrt(Math.max(0, reich * reich - quer2))));
      // Tiefer, als ein Lauf sich falten kann, sinkt der Rumpf nicht: Der Lauf trägt ihn, statt die Pfote in die Erde zu drücken.
      if (b.eng > 0 && quer2 < b.eng * b.eng) { const frei = dy - Math.sqrt(b.eng * b.eng - quer2); spiel = Math.min(spiel, Math.max(0, frei)); heben = Math.max(heben, -frei); }
    }
    const nach = heben > 0 ? Math.min(heben, vw.hubMax) : -Math.min(senken, spiel);
    if (Math.abs(nach) > 1e-4) { figur.position.y += nach; figur.updateMatrixWorld(true); }
    _vor.set(0, 0, 1).applyQuaternion(figur.getWorldQuaternion(_q));
    for (const b of beine) {
      _ziel.set(b.zx, b.zy, b.zz);
      zweiKnochen(b.ober, b.unter, b.ende, _ziel, _vor, 1e-3);
      if (b.pfote) this.setzePfote(b);
    }
  }

  /** D1048: Pfote ans Ende ihres Laufs, gedreht wie im Clip. Reicht der Lauf nicht, kommt die Pfote zu ihm: Knochen werden nicht länger. */
  private setzePfote(b: Bein): void {
    const p = b.pfote!, eltern = p.parent!;
    p.quaternion.copy(eltern.getWorldQuaternion(_q).invert().multiply(b.pq));
    p.position.copy(eltern.worldToLocal(b.ende.getWorldPosition(_v))); p.updateMatrixWorld(true);
  }

  /** Füsse auf Höhe und Neigung des Geländes, Becken nach, Standfuss gehalten (`fussboden.ts`, D214). */
  private fuesse(dt: number, e: FeinEingabe, hoeheAn: (x: number, z: number) => number): void {
    const figur = this.wurzel, beine = this.beine;
    if (!beine.length) return;
    const davor = figur.position.y;
    figur.position.y = 0;
    const auslauf = !e.kimodo && this.beckenbahn?.da && e.steht;
    if (!e.kimodo && this.beckenbahn?.da) {
      // Beim letzten Bremsschritt übernimmt die Hangfeder Lage und
      // Steigrate. Die Gelände-Nachführung weiter unten nur einmal zählen.
      if (auslauf) {
        const pelvis = beine[0].ober.parent!;
        pelvis.getWorldPosition(_ort);
        this.hangFeder.x = this.beckenbahn.y.x + hoeheAn(_ort.x,_ort.z)-_ort.y;
        this.hangFeder.v = this.beckenbahn.y.v;
      }
      this.beckenbahn.da = false; this.beckenbahn.lauf = 0;
      for (const b of beine) b.haftung = undefined;
    }
    if (e.kimodo) {
      // Beide Oberschenkel hängen am Becken. Seine Eltern einmal von oben
      // durchgehen, die beiden Ketten darunter nur bis zum Knöchel.
      beine[0].ober.parent!.position.z += e.kimodo.beckenhub;
      beine[0].ober.parent!.updateWorldMatrix(true, false);
      _v.setFromMatrixPosition(figur.matrixWorld);
    } else {
      figur.updateMatrixWorld(true);
      figur.getWorldPosition(_v);
    }
    const grundY = _v.y, mitte = hoeheAn(_v.x, _v.z);
    const amBoden = e.fuesse && Math.abs(grundY - mitte) < 0.18;
    this.an += ((amBoden ? 1 : 0) - this.an) * Math.min(1, dt * 6);
    if (this.an < 0.01) { this.an = 0; this.becken = 0; this.hangFeder.x = this.hangFeder.v = 0; this.hoehe.da = false; for (const b of beine) { b.versatz = 0; b.kontakt = 0; b.halt.fest = false; b.halt.ox = b.halt.oz = 0; } return; }
    const glatt = Math.min(1, dt * 12), fw = FIGUR.fuss;
    // Schrittweite: Der Fuss wird in Laufrichtung um den Faktor weiter (oder kürzer) von seiner Hüfte weggesetzt, als
    // der Clip es tut — längere Schritte bei höherem Tempo, ohne die Beine schneller zu wirbeln (`gangMischung`).
    // Kimodoschritt federt die Projektion schon vor der Wegabfrage.
    const mehr = federSchritt(this.weite, e.weite, e.kimodo ? 0 : 0.1, dt) - 1, g = this.aus.huefte, vx = -Math.sin(g), vz = -Math.cos(g);
    let vorschau = Infinity;
    if (e.kimodo) _mitte.setFromMatrixPosition(figur.matrixWorld);
    for (let i = 0; i < beine.length; i++) {
      const b = beine[i], kim = e.kimodo;
      const wechsel = kim && !kim.abbruch && !kim.cmu && kim.clip!=='Kim_Anlauf' && !!e.knoechelhoehe;
      const bremslauf = kim?.verzoegert && kim.cmu && !kim.sprintAnteil;
      const rampe = kim?.cmu && (kim.angepassterSprint || kim.verzoegert || kim.startzeit && kim.gleichlauf<.45) && kim.sprintAnteil && !kim.antritt[i].gewicht
        ? kim.stuetze[i].luft : Infinity;
      let landet = false;
      let kontakt = kim && amBoden ? (kim.kontakt >> (2*i)) & 3 : 0;
      if (kim) {
        b.ober.updateWorldMatrix(false, false); b.unter.updateWorldMatrix(false, false); b.fuss.updateWorldMatrix(false, false);
        _v.setFromMatrixPosition(b.fuss.matrixWorld); _ziel.setFromMatrixPosition(b.ober.matrixWorld);
        _q.setFromRotationMatrix(b.fuss.matrixWorld).normalize();
      } else b.fuss.getWorldPosition(_v);
      // Beim Landen kann der Rumpf noch quer zur Bahn stehen. Wie bei
      // D1333 den Schritt in Fahrtrichtung setzen. Die Wende führt selbst.
      const quer = kim && kim.clip === 'Kim_Lauf' ? kim.richtung - g : this.querWeg.x;
      if (Math.abs(mehr) > (kim?.cmu ? 0 : 0.01) || Math.abs(quer) > 0.01) {
        if (!kim) b.ober.getWorldPosition(_ziel);
        const vorn = (_v.x - _ziel.x) * vx + (_v.z - _ziel.z) * vz, lang = vorn * (1 + mehr);
        // D1333: Der Weg des Fusses vor und hinter der Hüfte dreht um `quer` in die Laufrichtung.
        const c = Math.cos(g + quer), s = Math.sin(g + quer);
        b.wx = -s * lang - vx * vorn; b.wz = -c * lang - vz * vorn;
      } else { b.wx = 0; b.wz = 0; }
      if (kim && Math.cos(quer) < 0 && b.ballen) {
        // Bei einer Landung gegen die Blickrichtung auch die Strecke
        // Knöchel–Ballen in den ersten Rückwärtsschritt einrechnen.
        _n.copy(b.ballen.position).applyQuaternion(_q);
        const f = -Math.cos(quer) * klemme((_v.y - grundY - b.ruhe) / -.15 + 1, 0, 1);
        b.wx += f * (-Math.sin(g + quer) - vx) * Math.hypot(_n.x, _n.z);
        b.wz += f * (-Math.cos(g + quer) - vz) * Math.hypot(_n.x, _n.z);
      }
      // Bremsfuß vor den Schwerpunkt setzen (kleiner Winkel in rad).
      if (kim?.clip === 'Kim_Auslauf' || kim?.clip === 'Kim_AuslaufR') {
        const vor = Math.max(0,-this.nicken.x)*b.lang;
        b.wx += vor*vx; b.wz += vor*vz;
      }
      let x = _v.x + b.wx, z = _v.z + b.wz, hub = _v.y - grundY - b.ruhe;
      if (b.ballen) {
        const mass = FIGUR.gang.sohle;
        if (kim) {
          const schritt = FIGUR.kimodo.antritt.hubTempo*dt;
          // Beim Übergang aus dem Sprint kann der Ballen noch hoch
          // stehen. Erst binden, wenn die Sohle im nächsten Bild
          // tatsächlich aufsetzen kann. Die Bremskraft wirkt sofort.
          if ((wechsel || bremslauf) && kontakt && b.haftung &&
              (b.haftung.hub>schritt+1e-8 || b.haftung.ballenHoch> -mass.ballenHoch+schritt ||
               bremslauf && b.haftung.ballenHoch>2*schritt)) {
            landet=true;
            kontakt=0;
            kim.kontakt &= ~(3 << (2*i));
          }
          if (kim.angepassterSprint && kim.verzoegert && kontakt===3 && !kim.cmu) {
            kontakt=2;
            kim.kontakt &= ~(1<<(2*i));
          }
          const bergab = !b.kontakt && kim.steigung < -FIGUR.kimodo.lauf.hang;
          if (!kim.antritt[i].gewicht && kontakt && (kim.cmu && !kim.sprintAnteil || bergab) && e.knoechelhoehe) {
            // Nach einem Sprung kann der wirkliche Fuß noch im
            // Schwung sein, wenn der Laufclip schon steht.
            const hoehe = e.knoechelhoehe(i,x,z,_q,b.ballen,hoeheAn);
            // Bergab ist der erste Aufsatz aus der ebenen Vorlage oft
            // unerreichbar. Bis zum Schnitt mit dem Hang im Schwung bleiben.
            const fern = bergab && Math.hypot(x-_ziel.x,hoehe-_ziel.y,z-_ziel.z) > b.lang;
            if (fern || kim.cmu && !kim.sprintAnteil && _v.y-hoehe > FIGUR.kimodo.lauf.abheben) {
              kontakt = 0;
              kim.kontakt &= ~(3 << (2*i));
            }
          }
          // Beim Ausrichten des Schuhs dreht der Knöchel um den Ballen.
          _ansatz.copy(b.ballen.position).applyQuaternion(_q).add(_v);
          const plan = kim.antritt[i];
          if(kim.cmu && kim.sprintAnteil) {
            const f=kim.stuetze[i], halb=Math.PI/4-f.neigung/2;
            _qp.set(0,-Math.sin(halb),Math.cos(halb),0).premultiply(_hang.setFromAxisAngle(_auf,g));
            _q.slerp(_qp,f.passung*(1-plan.gewicht));
            _ansatz.copy(b.ballen.position).applyQuaternion(_q).add(_v);
          }
          if (plan.gewicht) richteAntritt(b,i,kim,g,dt,kontakt,e.tempo);
          const rollen = kontakt ? 0 : wechsel ? 1-THREE.MathUtils.smoothstep(b.haftung?.hub ?? Infinity,.035,.15)
            : 1-THREE.MathUtils.smoothstep(rampe,.018,.065);
          if (!kim.angepassterSprint && rampe<.10 && kim.sprintAnteil<.65 && !kontakt) {
            _qp.copy(b.pq).rotateTowards(_q,dt*(Math.PI/FIGUR.uebergang.gang+rampe*FIGUR.kimodo.antritt.drehBeschleunigung));
            _q.copy(_qp);
          }
          if (plan.gewicht && !kim.abbruch) b.haftung!.drehImpuls.copy(b.pq).invert().multiply(_q);
          richteStiefel(b, plan.gewicht || rollen ? 2 : kontakt, x, z, grundY, dt, hoeheAn, rollen || plan.gewicht || 1,!!(kim.cmu && kim.sprintAnteil && !plan.gewicht));
          if (kontakt & 2 || rollen) {
            b.wx += _ansatz.x-_ballen.x; b.wz += _ansatz.z-_ballen.z;
          }
          if (kim.cmu && kim.sprintAnteil) {
            // Der Ballen beschreibt im Stützfenster gegen die Figur
            // genau den zurückgelegten Weg. In den freien Schwung
            // gleitend ausblenden, bevor die Bein-IK den Knöchel setzt.
            // Die Antrittsneigung dreht um die Sohle. Ihr horizontaler
            // Versatz am Becken muss auch in die Schrittmitte eingehen.
            const f=kim.stuetze[i], {gewicht:stuetze,vor:weg}=f;
            const gewicht=plan.gewicht && plan.u===1 ? stuetze*FIGUR.kimodo.antritt.druck[i] : stuetze;
            const spur = (i ? -1 : 1)*FIGUR.kimodo.sprint.spur;
            const vor = weg+b.ober.parent!.position.z*Math.sin(this.nicken.x);
            {
              const ziel=f.weg+vor-weg;
              b.wx+=f.passung*(_mitte.x+vx*ziel+vz*spur-_ballen.x-b.wx);
              b.wz+=f.passung*(_mitte.z+vz*ziel-vx*spur-_ballen.z-b.wz);
            }
            b.wx += gewicht*(_mitte.x+vx*vor+vz*spur-_ballen.x-b.wx);
            b.wz += gewicht*(_mitte.z+vz*vor-vx*spur-_ballen.z-b.wz);
          }
        }
        else b.ballen.getWorldPosition(_ballen);
        const { ferse, ballen } = sohlenpunkte(_v, _ballen, mass, _sohle);
        // Beim Abrollen bewegt sich der Knöchel auch über einer ruhenden Ferse.
        // Innerhalb des Kontaktbandes den bisherigen Aufstandspunkt beibehalten.
        const aufBallen = kontakt ? !!(kontakt & 2) : ballen.y < ferse.y + (b.aufBallen ? mass.toleranz : -mass.toleranz);
        const punkt = aufBallen ? ballen : ferse;
        const anker = kontakt && aufBallen && e.knoechelhoehe ? _ballen : punkt;
        x = anker.x + b.wx; z = anker.z + b.wz; hub = punkt.y - grundY;
        if (!(kim && e.knoechelhoehe) && b.halt.fest && aufBallen !== b.aufBallen) {
          if (kontakt && b.kontakt === 3) {
            b.halt.hx = b.cx; b.halt.hz = b.cz;
          } else {
            b.halt.hx = x + b.halt.ox; b.halt.hz = z + b.halt.oz;
          }
        }
        b.aufBallen = aufBallen;
      }
      if (kim && e.knoechelhoehe) {
        const h = b.halt;
        const plan = kim.antritt[i];
        if (plan.gewicht) {
          const f=b.haftung!, u=kim.abbruch ? THREE.MathUtils.smootherstep(plan.u**1.25,0,1) : plan.u;
          if (!kim.abbruch) f.impuls.copy(f.punkt);
          if (!kim.abbruch || !kontakt || plan.u===1) f.punkt.copy(f.ab).lerp(f.ziel,u);
          if (!kim.abbruch) f.impuls.subVectors(f.punkt,f.impuls);
          else if (!kontakt) f.punkt.addScaledVector(f.impuls,(1-u)*(1-Math.exp(-kim.abbruch/.02)));
          f.u=plan.u;
          // Nach dem Abdruck schwingt der Fuß mit der Aufnahme weiter, nur
          // der Versatz klingt aus. Am Weltpunkt festgehalten zöge er das
          // Bein bis zur Streckung nach hinten und risse es dann herum.
          const los=!kim.abbruch && !kontakt && plan.u===1;
          if (!los) f.geloest=false;
          else if (!f.geloest) {
            f.geloest=true;
            f.los.set(f.punkt.x-_ballen.x-b.wx,0,f.punkt.z-_ballen.z-b.wz);
          }
          b.wx+=plan.gewicht*(los ? f.los.x : f.punkt.x-_ballen.x-b.wx);
          b.wz+=plan.gewicht*(los ? f.los.z : f.punkt.z-_ballen.z-b.wz);
          h.fest=false; h.ox=h.oz=0;
        } else halteAuflage(b, x, z, kontakt, dt, kim.cmu, !!(kim.ruhe & (2 << (2*i))), kim.cmu && kim.sprintAnteil>0,kim.verzoegert ? 1 : 0);
        if (kontakt === 3) { b.cx = _sohle.ferse.x + b.wx + h.ox; b.cz = _sohle.ferse.z + b.wz + h.oz; }
      } else if (kim && kontakt) {
        const h = b.halt;
        if (!b.kontakt) {
          h.hx = x + h.ox; h.hz = z + h.oz;
        }
        h.fest = true; h.ox = h.hx - x; h.oz = h.hz - z;
        if (kontakt === 3) { b.cx = _sohle.ferse.x + b.wx + h.ox; b.cz = _sohle.ferse.z + b.wz + h.oz; }
      } else fuehreStandfuss(b.halt, x, z, hub, dt, fw, !kim && amBoden && e.halten);
      if (kim || b.kontakt) b.kontakt = kontakt;
      if (kim) {
        b.zx = _v.x + b.wx + b.halt.ox; b.zz = _v.z + b.wz + b.halt.oz;
        const haft = b.haftung, plan = kim.antritt[i];
        if (haft && (kim.cmu || kim.clip==='Kim_Anlauf') && !(plan.gewicht && plan.u===1)) haft.seit=Infinity;
        if (haft && wechsel && b.ballen) {
          // In der engen Wende ist der erste theoretische Aufsatz
          // teils außer Reichweite. Den tatsächlich erreichten Punkt
          // weiterführen, auch wenn die Clipspur schon zurückschwingt.
          if (kontakt && (haft.versetzt || !b.halt.fest) && haft.seit===0 && (kim.clip==='Kim_Links'||kim.clip==='Kim_Rechts')) {
            _a.copy(b.ballen.position).applyQuaternion(b.pq);
            b.zx=haft.punkt.x-_a.x; b.zz=haft.punkt.z-_a.z;
          }
          if (kontakt) haft.seit=0;
          else {
            haft.seit+=dt;
            // Last erst vom Ballen nehmen. Der verbleibende Versatz
            // klingt in Weltkoordinaten aus, auch bei gedrehtem Fuß.
            const u=THREE.MathUtils.smoothstep(haft.seit,0,fw.loesen);
            _a.copy(b.ballen.position).applyQuaternion(b.pq);
            b.zx+=(1-u)*(haft.punkt.x-_a.x-b.zx);
            b.zz+=(1-u)*(haft.punkt.z-_a.z-b.zz);
          }
        }
        const auf = e.knoechelhoehe && b.ballen ? e.knoechelhoehe(i, b.zx, b.zz, b.pq, b.ballen, hoeheAn)
          : _v.y - hub + hoeheAn(x + b.halt.ox, z + b.halt.oz) - grundY;
        const frei = _v.y + hoeheAn(b.zx,b.zz)-grundY;
        b.zy = kontakt ? auf : Math.max(auf + kim.hub[i], frei);
        if (plan.gewicht) {
          b.zy+=plan.gewicht*(auf+plan.hub-b.zy);
          if(kim.startzeit<.2 && plan.hub && b.ballen && b.haftung?.ausStand) {
            _a.copy(b.ballen.position).applyQuaternion(b.pq);
            const hub=b.haftung.stand.y+grundY+plan.hub-_a.y;
            b.zy+=Math.max(0,hub-b.zy)*(1-THREE.MathUtils.smoothstep(kim.startzeit,.1,.2));
          }
        }
        const f=b.haftung;
        if (f && b.ballen) {
          if (plan.gewicht && !kontakt && !kim.abbruch && plan.u===1) {
            _a.copy(b.ballen.position).applyQuaternion(b.pq);
            b.zy=Math.min(b.zy,f.ballenHoch+hoeheAn(b.zx+_a.x,b.zz+_a.z)-_a.y+
              (FIGUR.kimodo.antritt.hubTempo+FIGUR.kimodo.antritt.hubBeschleunigung*f.seit)*dt);
            f.seit+=dt;
          }
          if (wechsel && !kontakt) {
            // Der nächste Bodenkontakt begrenzt schon vor dem Aufsatz
            // den Hub. Einen überraschenden Kontakt erst bei Ankunft binden.
            const v=FIGUR.kimodo.antritt.hubTempo, m=kim.tritt[i];
            const bis=m.bild<0 || !e.tempo ? Infinity : Math.max(0,m.weg/e.tempo-dt);
            const hub = landet ? 0 : Math.max(b.zy-auf,FIGUR.kimodo.wendefreiheit);
            b.zy=auf+Math.min(hub,Math.max(v*bis,v*dt*.8));
          }
          // Auch die Schuhrichtung verändert die Höhe des Ballens.
          _a.copy(b.ballen.position).applyQuaternion(b.pq);
          const versatz = _a.y-hoeheAn(b.zx+_a.x,b.zz+_a.z);
          if ((wechsel || bremslauf && landet) && !kontakt && f.ballenHoch) {
            const schritt=FIGUR.kimodo.antritt.hubTempo*dt;
            b.zy=Math.max(auf,klemme(b.zy+versatz,f.ballenHoch-schritt,f.ballenHoch+schritt)-versatz);
          }
          if (rampe<Infinity && !kontakt) {
            b.zy=Math.min(b.zy,auf+FIGUR.kimodo.antritt.hubBeschleunigung*rampe**2/2);
          }
          f.ballenHoch=b.zy+versatz;
          f.hubVor=f.hub; f.hub=b.zy-auf;
        }
        if (kim.cmu && kim.sprintAnteil && !kontakt) {
          const schuh=kim.stuetze[i];
          const ab=schuh.luft;
          const grenze=FIGUR.kimodo.antritt.hubTempo*ab+FIGUR.kimodo.antritt.hubBeschleunigung*Math.max(0,ab-dt)**2/2;
          b.zy=THREE.MathUtils.lerp(b.zy,auf+Math.max(kim.hub[i],Math.min(grenze,schuh.hoch)),schuh.passung*(1-plan.gewicht));
        }
        vorschau = Math.min(vorschau, stuetzhoehe(b, i, kim, e, hoeheAn));
      }
      const zielV = klemme(hoeheAn(_v.x + b.wx + b.halt.ox, _v.z + b.wz + b.halt.oz) - mitte, -0.6, 0.6);
      b.versatz += (zielV - b.versatz) * (e.hang ? 1 - 2 ** (-dt / fw.hang.fuss) : glatt);
      this.versaetze[i] = e.hang ? b.versatz * klemme(1 - hub / fw.hang.traegtBis, 0, 1) : b.versatz;
    }
    const senkZiel = beckenSenkung(this.versaetze, 0.35);
    if (auslauf) {
      this.hangFeder.x += this.hangFeder.v*dt;
      this.becken = this.hangFeder.x;
    } else if (e.hang) this.becken = federSchritt(this.hangFeder, senkZiel, fw.hang.becken, dt);
    else { this.becken += (senkZiel - this.becken) * glatt; this.hangFeder.x = this.becken; this.hangFeder.v = 0; }
    // Unebenheiten federt der Körper ab, eine gleichmässige Steigung nimmt er ohne Rückstand mit (Höhe und Steigrate).
    let federn = 0;
    if (e.hang && amBoden && dt > 0) {
      const h = this.hoehe, k = 2 ** (-dt / fw.hang.koerper);
      if (!h.da) { h.y = grundY; h.v = 0; h.da = true; }
      h.y += h.v * dt;
      const rest = grundY - h.y;
      h.y += rest * (1 - k * k); h.v += rest * (1 - k) ** 2 / dt;
      h.y = klemme(h.y, grundY - fw.hang.federMax, grundY + fw.hang.federMax);
      federn = h.y - grundY;
      if (auslauf) {
        this.hangFeder.x -= federn;
        this.becken = this.hangFeder.x;
      }
    } else this.hoehe.da = false;
    const senk = (this.becken - (e.tiefer ?? 0) - this.bremsTief + federn) * this.an;
    if (e.kimodo) {
      const pelvis = beine[0].ober.parent!, bahn = this.beckenbahn ??= new Beckenbahn();
      _ort.setFromMatrixPosition(pelvis.matrixWorld);
      const h = _ort.y-hoeheAn(_ort.x,_ort.z);
      const ziel = bahn.da ? Math.min(h+senk,vorschau) : h+davor;
      // Für die Armspur zählt die Laufebene vor der seitlichen
      // Gewichtsverlagerung. Der Schulteransatz folgt weiter der Brust.
      const start=e.kimodo.clip==='Kim_Anlauf';
      const wende=e.kimodo.clip==='Kim_Links'||e.kimodo.clip==='Kim_Rechts';
      const kipp=start ? Math.asin(_a.set(1,0,0).transformDirection(pelvis.matrixWorld).y) : 0;
      fuehreBecken(bahn,pelvis,dt,ziel,hoeheAn,e.kimodo.cmu,e.kimodo);
      if(e.kimodo.cmu && e.kimodo.sprintAnteil<1) {
        // Die Rumpfachse auf den Median von CMU 09 zurückführen.
        // Gegenrotation an der Brust erhält Arm- und Blickrichtung.
        const ausgleich=FIGUR.kimodo.lauf.haltung.vorGrad*GRAD*THREE.MathUtils.smoothstep(bahn.lauf,0,1)*(1-e.kimodo.sprintAnteil);
        dreheWelt(this.wirbel[0],Math.cos(g),0,-Math.sin(g),ausgleich);
        dreheWelt(this.wirbel[2],Math.cos(g),0,-Math.sin(g),-ausgleich);
      }
      if(e.kimodo.cmu && e.kimodo.sprintAnteil) {
        const a=e.kimodo.sprintAnteil;
        const vor=a*FIGUR.kimodo.sprint.vorlageGrad*GRAD-e.kimodo.nickversatz*FIGUR.kimodo.sprint.glaettung.hebel;
        dreheWelt(pelvis,Math.sin(g),0,Math.cos(g),-e.kimodo.rollversatz);
        dreheWelt(this.wirbel[0],Math.cos(g),0,-Math.sin(g),vor);
        dreheWelt(this.wirbel[2],Math.cos(g),0,-Math.sin(g),-vor);
        dreheWelt(this.wirbel[0],Math.sin(g),0,Math.cos(g),e.kimodo.rollversatz);
        pelvis.updateWorldMatrix(true,false);
        e.kimodo.sprintarme?.(e.kimodo.zeit,a,g,this.arme,pelvis,!!e.waffenarm);
      }
      if(start || wende) {
        const ausgleich=start ? Math.asin(_a.set(1,0,0).transformDirection(pelvis.matrixWorld).y)-kipp : -this.rollen.x/3;
        for(const {ober} of this.arme) dreheWelt(ober,Math.sin(g),0,Math.cos(g),ausgleich);
      }
      // Bei Drehung um einen gebundenen Ballen reicht das Standbein
      // kürzer. Die Reichweitenreserve der IK nur bis zum Abrollen nutzen.
      if(e.kimodo.antritt[0].gewicht && e.kimodo.startzeit<.7){
        const dreh=e.kimodo.richtung-(beine[0].haftung?.gier??e.gier);
        const winkel=Math.min(1,1-Math.cos(dreh));
        const tiefe=FIGUR.kimodo.antritt.drehreserve*winkel*THREE.MathUtils.smoothstep(e.kimodo.startzeit,0,.16)*(1-THREE.MathUtils.smoothstep(e.kimodo.startzeit,.4,.7));
        pelvis.position.add(_a.set(0,-tiefe,0).applyQuaternion(_q.setFromRotationMatrix(pelvis.parent!.matrixWorld).invert()));
        pelvis.updateWorldMatrix(false,false);
      }
      let rest = 0;
      for (let i=0; i<beine.length; i++) {
        const b = beine[i];
        b.ober.updateWorldMatrix(false,false); b.unter.updateWorldMatrix(false,false); b.fuss.updateWorldMatrix(false,false);
        _ziel.setFromMatrixPosition(b.ober.matrixWorld);
        uebertrageStuetzbahn(b,i,e,hoeheAn,g,vx,vz,dt);
        if (!b.kontakt) {
          if(b.haftung) b.haftung.versetzt=false;
          const plan = e.kimodo.antritt[i];
          if (plan.gewicht) {
            // Im Schwung vor der Streckgrenze nachgeben, damit die
            // Kniebeugung nicht am Anschlag die Richtung wechselt.
            _a.set(b.zx,b.zy,b.zz).sub(_ziel);
            const rand=FIGUR.kimodo.kniereserve*3*THREE.MathUtils.smoothstep(e.kimodo.startzeit,0,.2)
              *plan.gewicht*(.53+.47*THREE.MathUtils.smoothstep(1-plan.u,0,.24))
              *THREE.MathUtils.smoothstep(plan.u,0,.18);
            const l=_a.length();
            const max=b.lang-.002;
            if (rand && l>max-rand) {
              _a.setLength(max-rand*Math.exp((max-rand-l)/rand)).add(_ziel);
              b.zx=_a.x; b.zy=_a.y; b.zz=_a.z;
            }
          }
          continue;
        }
        if(b.haftung && _a.set(b.zx,b.zy,b.zz).distanceTo(_ziel)>b.lang+FIGUR.kimodo.lauf.nachgeben)
          b.haftung.versetzt=true;
        stuetzeStiefel(b, i, e, hoeheAn);
        if (b.haftung && b.ballen) {
          b.haftung.punkt.copy(b.ballen.position).applyQuaternion(b.pq).add(_a.set(b.zx,b.zy,b.zz));
          b.haftung.seit=0;
        }
        // Anatomische Grenze der Zwei-Knochen-IK als Rückfall bei
        // unvorhersehbarer Stufe oder am Skelett ohne Stiefelproben.
        const lang = b.lang-.001;
        const hoch = Math.sqrt(Math.max(0,lang**2-(b.zx-_ziel.x)**2-(b.zz-_ziel.z)**2));
        rest = Math.min(rest,b.zy+hoch-_ziel.y);
      }
      if (rest < 0) {
        bahn.y.x += rest;
        pelvis.position.add(_a.set(0,rest,0).applyQuaternion(_q.setFromRotationMatrix(pelvis.parent!.matrixWorld).invert()));
      }
      _vor.set(vx,0,vz);
      const schutz = bahn.lauf === 1 && Math.abs(e.tempo-GEHEN) < 1e-5;
      for(let i=0;i<beine.length;i++) {
        const b=beine[i];
        _oben.copy(b.ober.quaternion); _unten.copy(b.unter.quaternion);
        const flach = schutz && Math.abs(hoeheAn(b.zx,b.zz)-grundY)<.001;
        if (flach) {
          _dreh.copy(b.ober.quaternion).normalize();
          _zehe.copy(b.unter.quaternion).normalize();
        }
        _ziel.set(b.zx,b.zy-rest,b.zz);
        zweiKnochen(b.ober,b.unter,b.fuss,_ziel,_vor,1e-8,b.pq);
        if (flach) {
          // Auch bei unerwartetem Versatz hat die Aufnahme Vorrang.
          // Die Stiefeldrehung bleibt beim Nachgeben im Raum erhalten.
          const rand = (FIGUR.kimodo.lauf.grenzeGrad-.1)*GRAD;
          const oben = _dreh.angleTo(b.ober.quaternion.normalize());
          const unten = _zehe.angleTo(b.unter.quaternion.normalize());
          if (Math.max(oben,unten) > rand) {
            b.halt.fest = false;
            b.haftung = undefined;
            b.halt.ox = b.halt.oz = 0;
            b.ober.quaternion.copy(_dreh.rotateTowards(b.ober.quaternion,rand));
            b.unter.quaternion.copy(_zehe.rotateTowards(b.unter.quaternion,rand));
            b.fuss.quaternion.copy(_q.setFromRotationMatrix(pelvis.matrixWorld).normalize()
              .multiply(b.ober.quaternion).multiply(b.unter.quaternion).invert().multiply(b.pq));
            // Das Nachgeben änderte den Zielpunkt. Auch hier die
            // Auflage am tatsächlich erreichten Knöchel prüfen.
            _qp.setFromRotationMatrix(pelvis.matrixWorld).normalize().multiply(b.ober.quaternion);
            _ziel.setFromMatrixPosition(b.ober.matrixWorld).add(_a.copy(b.unter.position).applyQuaternion(_qp));
            _ziel.add(_a.copy(b.fuss.position).applyQuaternion(_qp.multiply(b.unter.quaternion)));
            b.zx=_ziel.x; b.zy=_ziel.y+rest; b.zz=_ziel.z;
          }
        }
        const vorher=b.haftung;
        if (vorher && e.kimodo.angepassterSprint && e.kimodo.verzoegert && !b.kontakt && vorher.zeit) {
          _q.copy(vorher.schuh).multiply(_qp.identity().slerp(vorher.schritt,dt/vorher.zeit));
          // Den Drehschritt aus dem vorigen Bild bis zur Stütze
          // mitnehmen. Bei Bodenberührung gilt allein die Auflage.
          const frei=THREE.MathUtils.smoothstep(vorher.hub,0,FIGUR.kimodo.wendefreiheit);
          b.pq.slerp(_q,.5*(1-e.kimodo.sprintAnteil)*frei*THREE.MathUtils.smoothstep(e.kimodo.stuetze[i].luft,0,.08));
        }
        bindeSchuh(b,i,e,hoeheAn,rest,flach,dt);
        if (vorher && e.kimodo.angepassterSprint && e.kimodo.verzoegert) {
          if (vorher.zeit) vorher.schritt.copy(vorher.schuh).invert().multiply(b.pq);
          else vorher.schritt.identity();
          vorher.schuh.copy(b.pq);
          vorher.zeit=dt;
        } else if (vorher) vorher.zeit=0;
        if(b.kontakt && b.haftung && b.ballen && (e.kimodo.clip==='Kim_Links'||e.kimodo.clip==='Kim_Rechts'))
          b.haftung.punkt.copy(b.ballen.position).applyQuaternion(b.pq).add(_ziel);
      }
      return;
    }
    figur.position.y = senk;
    figur.updateMatrixWorld(true);
    _vor.set(0, 0, 1).applyQuaternion(figur.getWorldQuaternion(_q));
    const maxKipp = fw.neigungMaxGrad * GRAD;
    for (const b of beine) {
      b.fuss.getWorldPosition(_ziel);
      const hoch = _ziel.y - (grundY + senk) - b.ruhe;
      const hub = b.versatz * this.an - senk, ox = (b.halt.ox + b.wx) * this.an, oz = (b.halt.oz + b.wz) * this.an;
      if (Math.abs(hub) + Math.abs(ox) + Math.abs(oz) >= 0.004) {
        _ziel.x += ox; _ziel.y += hub; _ziel.z += oz;
        zweiKnochen(b.ober, b.unter, b.fuss, _ziel, _vor);
      }
      // Sohle auf die Fläche: nur, solange der Fuss nah am Boden ist — im Schwung gehört er dem Clip.
      const nah = klemme(1 - hoch / 0.15, 0, 1) * this.an;
      if (nah > 0.02) {
        const nn = begrenzeNormale(bodenNormale(hoeheAn, _ziel.x, _ziel.z), maxKipp);
        if (nn[1] < 0.9999) {
          _q.setFromUnitVectors(_auf, _n.set(nn[0], nn[1], nn[2]));
          if (nah < 1) _q.slerp(_qp.identity(), 1 - nah);
          b.fuss.parent!.getWorldQuaternion(_qp);
          // lokal = Eltern⁻¹ · Kippung · Eltern · lokal
          b.fuss.quaternion.premultiply(_qp).premultiply(_q).premultiply(_qp.invert());
        }
      }
    }
  }
}

/** D1845 · Messbild und Schnittprobe. Den unveränderten Clip halten und dieselbe
 * Feder wie im Spiel einschwingen lassen. Hiebe und Kampfstand behalten ihre Pose. */
export function stelleGangarme(scene: THREE.Object3D, clip: string, frei = true) {
  const stand = clip.startsWith('Auf_') ? 'Auf_Stand' : 'Idle';
  const stufen = stand === 'Idle' ? FIGUR.gang.stufen : FIGUR.gang.aufnahmen;
  const tempo = clip === stand ? 0 : stufen.find(s => s.clip === clip)?.tempo;
  if (tempo === undefined) { scene.updateMatrixWorld(true); return; }
  const fein = new Koerperfein(scene, RIG_MENSCH);
  const pose = sammleKnochen(scene).map(k => ({ k, q: k.quaternion.clone() }));
  const e: FeinEingabe = { gier: 0, tempo, rennen: FIGUR.gang.rennen, straff: 0, fokus: null, steht: !tempo, fuesse: false, halten: false,
    staerke: 1, weite: 1, armeFrei: frei, armweite: FIGUR.nachschwung.brachgaengerin[stand] };
  for (let i = 0; i < 120; i++) {
    for (const { k, q } of pose) k.quaternion.copy(q);
    fein.schritt(1 / 60, e); fein.knochen(1 / 60, e);
  }
  scene.updateMatrixWorld(true);
}

/**
 * D1845 · Die Klinge ist einhändig. Griff und Finger werden auf der ursprünglichen
 * Aufnahme gelöst. Anschliessend folgt die geschlossene Faust samt Klinge dem
 * freien Ober- und Unterarm. Vor dem Lösen die Griffpose wiederherstellen, damit
 * weder der Griff noch die Inertialisierung die Korrektur ins nächste Bild tragen.
 */
export class Klingenarm {
  private readonly teile;
  private gesetzt = false;
  constructor(figur: THREE.Object3D) {
    this.teile = ['upperarm_r', 'lowerarm_r', 'hand_r'].map(name => ({
      q: figur.getObjectByName(name)!.quaternion, roh: new THREE.Quaternion(),
      weit: new THREE.Quaternion(), griff: new THREE.Quaternion(),
    }));
  }
  vorPose() {
    for (const t of this.teile) t.roh.copy(t.q);
  }
  vorGriff() {
    for (const t of this.teile) { t.weit.copy(t.q); t.q.copy(t.roh); }
  }
  nachGriff() {
    for (const t of this.teile) { t.griff.copy(t.q); t.q.copy(t.weit); }
    this.gesetzt = true;
  }
  loese() {
    if (!this.gesetzt) return;
    for (const t of this.teile) if (t.q.equals(t.weit)) t.q.copy(t.griff);
    this.gesetzt = false;
  }
}
