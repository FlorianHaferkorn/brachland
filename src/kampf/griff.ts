/**
 * D1327, D1329 — Hände greifen die Waffe wirklich: Je Figur und Waffe liegt der Stiel im Handteller, und jedes Fingerglied berührt ihn
 * (`griffe.json`, gerechnet an der Haut mit `tools/griffe.ts`). Bis dahin hielt jede Hand dieselbe Faust aus zwei fremden Clips: Der Stiel ging
 * durch die Finger, der Daumen stand daneben, und an der Axt schloss sich die linke Hand 7 cm neben dem Stiel.
 * Die linke Hand folgt dem Clip: Liegt ihr Handgelenk dort am Stiel, wird sie über Ellbogen und Schulter ganz herangeführt; löst der Clip
 * sie (Rolle, Gang), bleibt sie frei. `?griff=0` zeigt den alten Stand.
 * D1329, nach Fotos je Waffe (`docs/design/BRACHLAND_Waffenbewegungen_v1.md` §4.6): Beide Arme richten sich nach der Waffe, nicht umgekehrt. Sie behält
 * ihre Richtung; nur der Speer rückt bis 16 cm quer vor den Körper, damit die Fäuste schulterbreit greifen. Treffer rechnen die Kampfregeln, nicht das Modell.
 */
import * as THREE from 'three';
import DATEN from './griffe.json';
import { zweiKnochen } from '../spieler/fussik.js';
import { WAFFENFEIN } from './waffenfein.js';

interface Hand { ort: number[]; vorn: number[]; finger: number[][] }
/** Zwei Lagen je Hand: Stiel schräg entlang der Knöchel und (`quer`) quer durch die Faust. */
interface Lagen extends Hand { quer?: Hand }
const GRIFFE = DATEN.griffe as Record<string, Record<string, { r?: Lagen; l?: Lagen }>>;
const GELENKE = DATEN.gelenke as Record<string, { r: number[][]; l: number[][] }>;
export const GRIFF_AN = WAFFENFEIN && !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('griff') === '0');

/**
 * Wann die linke Hand am Stiel liegt: Abstand des Handgelenks von der Geraden durch das rechte, quer zum Stiel, Meter. Bis `fest` ganz, ab `los` gar nicht.
 * Gemessen über alle Clips an beiden Körpern: in Axt- und Speerclips höchstens 23 cm (Mann im Lauf), in Gang, Rolle und Treffer fast immer über 30 cm.
 */
export const GREIFT = { fest: 0.24, los: 0.34 };
/** Wo die linke Faust am Stiel sitzt, vom Griffpunkt der rechten aus (+ = zum Stielende). Hinten die Axt, vorn der Speer; nie näher als eine Faustbreite an der rechten. */
const LINKS: Record<string, { hinten: boolean; ende: number }> = { axt: { hinten: true, ende: 0.58 }, einsatzaxt: { hinten: true, ende: 0.58 }, speer: { hinten: false, ende: -0.9 }, jagdspiess: { hinten: false, ende: -0.9 } };
/** Breite einer Faust am Stiel; so weit bringt die rechte Hand den Stiel höchstens entgegen (Meter). */
const FAUSTBREITE = 0.105, ENTGEGEN = 0.2;
/** Abstand der Fäuste am Speer, Meter: auf den Fotos gut schulterbreit, der vordere Arm fast gestreckt. */
const ABSTAND = 0.55;
/** So weit rückt der Speer dafür vor den Körper, Meter: Auf den Fotos liegt die hintere Hand an der Hüfte und der Schaft vor dem Bauch, im Clip lag er eine Armlänge neben der linken Schulter. */
const HEREIN = 0.16;
/** So weit bleibt die Schaftmitte vor der Achse des Rumpfs, Meter: An der Hüfte reicht die Jacke 19 bis 22 cm vor die Wirbelsäule. War der Schaft im Clip näher, gilt dessen Abstand. */
const RUMPF = 0.235;
/** Reicht der linke Arm sonst nicht, darf der Schaft um so viel näher: Das kommt nur in Stössen auf Brusthöhe vor, dort trägt die Jacke weniger auf. */
const RUMPF_NOT = 0.06;
/** Näher kommt ein Handgelenk der Schulter nicht, Meter: Ellbogen ganz gebeugt, rund 140°. */
const ENG = 0.17;
/**
 * D1329, nach Fotos je Waffe: wie schräg der Stiel im Handteller liegt, wenn der Arm es erlaubt (0 quer, 1 = 34° zum Ballen), und wie fest die rechte Hand
 * ihn gegen Rollen hält. Am Lenker sitzt der Handschutz vor den Knöcheln, dort rollt nichts; ein runder Schaft dreht sich in der Faust.
 */
const HALTUNG: Record<string, { schraeg: number; rollt: number }> = {
  klinge: { schraeg: 0.8, rollt: 6 }, gatterblatt: { schraeg: 0.8, rollt: 6 }, axt: { schraeg: 0.6, rollt: 0.12 }, einsatzaxt: { schraeg: 0.6, rollt: 0.12 }, speer: { schraeg: 0.6, rollt: 0.03 }, jagdspiess: { schraeg: 0.6, rollt: 0.03 },
};
/**
 * Was ein Handgelenk mitmacht, rad: zur Daumenseite, zur Kleinfingerseite, Beugen und Strecken, Drehen des Unterarms aus der Mitte. Bis hierher bequem, darüber teuer.
 * Anatomische Endlagen: 20°, 35–40°, 70–80°, 80–90°.
 */
const BEQUEM = { daumen: 0.2, klein: 0.42, beugen: 0.6, drehen: 1.3, schulter: 1.1 };

const _rahmen = new THREE.Matrix4();
const gerichtet = new WeakSet<THREE.Skeleton>();
/**
 * Die Männerkleidung wurde für ein anderes Skelett gebaut (`heldbau.py` `binde`): Ihre Fingergelenke liegen 2–4 cm vor den Knöcheln der Haut. Hier rücken
 * sie an die Stelle, an der die Haut knickt; die Ruhelage der Haut bleibt gleich, weil die Bindung mitgeht.
 */
export function richteGelenke(figur: THREE.Object3D, gestalt: string): void {
  const g = GELENKE[gestalt];
  if (!g) return;
  const netze: THREE.SkinnedMesh[] = [];
  figur.traverse(o => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) netze.push(o as THREE.SkinnedMesh); });
  const orte = new Map<string, number[]>((['r', 'l'] as const).flatMap(s => DATEN.reihe.map((n, i) => [`${n}_${s}`, g[s][i]] as const)));
  figur.traverse(o => { const v = orte.get(o.name); if (v) o.position.fromArray(v); });
  for (const { skeleton: sk } of netze) {
    if (gerichtet.has(sk)) continue;
    gerichtet.add(sk);
    const neu = sk.boneInverses.map(m => m.clone());
    for (const s of ['r', 'l'] as const) {
      const h = sk.bones.findIndex(b => b.name === `hand_${s}`);
      if (h < 0) continue;
      const hand = sk.boneInverses[h].clone().invert();
      sk.bones.forEach((b, i) => {
        if (!b.name.endsWith(`_${s}`) || !/^(index|middle|ring|pinky|thumb)_/.test(b.name)) return;
        // Ruhelage: Drehung aus der alten Bindung, Ort aus der neuen Kette.
        const kette = new THREE.Matrix4(); let k: THREE.Object3D | null = b;
        for (; k && k !== sk.bones[h]; k = k.parent) {
          const j = sk.bones.indexOf(k as THREE.Bone), e = sk.bones.indexOf(k.parent as THREE.Bone), rel = sk.boneInverses[e].clone().multiply(sk.boneInverses[j].clone().invert());
          rel.setPosition(k.position); kette.premultiply(rel);
        }
        neu[i] = hand.clone().multiply(kette).invert();
      });
    }
    sk.boneInverses = neu;
  }
}

const _r = new THREE.Vector3(), _l = new THREE.Vector3(), _h = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(), _e = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qe = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), HINTEN = new THREE.Vector3(0, 0, -1), UNTEN = new THREE.Vector3(0, -1, 0);
const ueber = (v: number, g: number) => Math.max(0, v - g);

/** Hängender Arm am Schlüsselbein, linke Seite (rechts mit −x): Richtung des Oberarms und seiner Beugeseite. Gleich bei Frau und Mann bis auf 4°. */
const HAENGT = { arm: [0.44, 0.9, 0], innen: [0.9, -0.44, 0] };
const _qs = new THREE.Quaternion(), _s1 = new THREE.Vector3(), _s2 = new THREE.Vector3();
/** Kosten, ab denen eine Lage als schlecht gilt: ein Winkel rund 20° über bequem. */
const FEST = 1.2;
/** So viele Bilder in Folge bleibt die linke Hand in einer schlechten Lage, bevor sie rundum sucht. */
const GEDULD = 12;
const dreheKurz = (w: number) => w - Math.round(w / (2 * Math.PI)) * 2 * Math.PI;
const _q0 = new THREE.Quaternion(), _n0 = new THREE.Vector3(), _b1 = new THREE.Vector3(), _b2 = new THREE.Vector3(), _b3 = new THREE.Quaternion();
/** Winkel, um den `knochen` sich um seine Länge (`_y`, Richtung zum Kind) drehen muss, damit seine Beugeseite +Z nach `innen` (Welt) zeigt. */
function beuge(knochen: THREE.Object3D, kind: THREE.Object3D, innen: THREE.Vector3): number {
  _y.copy(kind.position).normalize(); _b1.set(0, 0, 1).addScaledVector(_y, -_y.z).normalize();
  _b2.copy(innen).applyQuaternion(knochen.getWorldQuaternion(_b3).invert()); _b2.addScaledVector(_y, -_b2.dot(_y));
  return _b2.lengthSq() < 1e-8 ? 0 : Math.atan2(_s.crossVectors(_b1, _b2).dot(_y), _b1.dot(_b2));
}

/**
 * Eine Hand am Stiel. Gesucht sind drei Winkel, die ein Mensch wirklich frei hat: wo die Hand um den Stiel sitzt (`roll`), wie schräg er im Handteller liegt
 * (`schraeg`) und wo der Ellbogen steht (`arm`). Die Waffe bleibt dabei stehen. Gewählt wird, was Handgelenk und Unterarm am wenigsten verdreht.
 */
class Halt {
  roll = 0; schraeg = 0.5; arm = 0; neu = true;
  /** Verschiebung der Faust am Stiel gegen den Clip, Meter (+ = zum Ende), und ihre Grenzen. */
  y = 0; yVon = 0; yBis = 0; yZiel = 0;
  readonly ober: THREE.Object3D; readonly unter: THREE.Object3D; readonly hand: THREE.Object3D;
  /** Ergebnis der letzten Rechnung: Drehung und Ort der Hand (Welt), Abstand zur Schulter, Reichweite. */
  readonly q = new THREE.Quaternion(); readonly p = new THREE.Vector3(); weit = 0; reicht = 0;
  /** Stiel (Welt): Ort der Faust, Drehung der Waffe; Schulter, Ellbogen des Clips, Massstab. */
  readonly faust = new THREE.Vector3(); readonly qWaffe = new THREE.Quaternion(); readonly schulter = new THREE.Vector3(); readonly ellbogen = new THREE.Vector3(); m = 1;
  private readonly rahmen: THREE.Quaternion[]; private readonly orte: THREE.Vector3[]; private readonly F: THREE.Vector3; private readonly I: THREE.Vector3; private readonly P: THREE.Vector3;
  /** So weit darf der Ellbogen von der Seite des hängenden Arms weg, rad. Die linke Hand greift am Stiel um und braucht mehr. */
  private readonly dreht: number; private readonly rollt: number; private readonly soll: number;
  constructor(figur: THREE.Object3D, s: 'r' | 'l', lagen: Hand[], haltung: { schraeg: number; rollt: number }, private readonly fest: boolean) {
    this.ober = figur.getObjectByName(`upperarm_${s}`)!; this.unter = figur.getObjectByName(`lowerarm_${s}`)!; this.hand = figur.getObjectByName(`hand_${s}`)!;
    this.dreht = fest ? 1.2 : 1.6; this.rollt = fest ? haltung.rollt : 0.02; this.soll = haltung.schraeg;
    this.orte = lagen.map(l => new THREE.Vector3().fromArray(l.ort));
    this.rahmen = lagen.map((l, i) => { const v = new THREE.Vector3().fromArray(l.vorn).normalize(), x = this.orte[i].clone().negate(); x.addScaledVector(v, -x.dot(v)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, v, new THREE.Vector3().crossVectors(x, v))).invert(); });
    // Achsen der Hand: Mittelhand, Zeigefingerseite, Handteller.
    const [a, b] = lagen.map(l => new THREE.Vector3().fromArray(l.vorn).normalize()), grund = this.orte[0].clone();
    this.P = new THREE.Vector3().crossVectors(a, b).normalize(); if (this.P.dot(grund) < 0) this.P.negate();
    this.F = MITTELHAND.clone().addScaledVector(this.P, -MITTELHAND.dot(this.P)).normalize(); this.I = a.clone().addScaledVector(this.F, -a.dot(this.F)).normalize();
  }
  /** Rollwinkel, bei dem das Handgelenk auf dieser Seite des Stiels liegt (Richtung im Raum der Waffe). */
  static winkel(x: number, z: number) { return Math.atan2(z, x); }
  /** Bilder in Folge in einer schlechten Lage; im Schlag ist sie kurz erlaubt. */
  private schlecht = 0;
  /** Hängender Arm und seine Beugeseite, wie das Schlüsselbein jetzt steht (Welt). */
  private readonly armHaengt = new THREE.Vector3(); private readonly innenHaengt = new THREE.Vector3();
  private merkeHang(): void {
    const q = this.ober.parent!.getWorldQuaternion(_q0), x = this.ober.name.endsWith('_l') ? 1 : -1;
    this.armHaengt.fromArray(HAENGT.arm).setX(x * HAENGT.arm[0]).normalize().applyQuaternion(q); this.innenHaengt.fromArray(HAENGT.innen).setX(x * HAENGT.innen[0]).normalize().applyQuaternion(q);
  }
  /** Stellt Hand und Arm für drei Winkel; Rückgabe: Kosten. `ruhe` ist der Rollwinkel, den der Griff behalten will. */
  stelle(roll: number, schraeg: number, arm: number, y: number, ruhe: number): number {
    const { q, p, F, I, P, schulter: S } = this;
    _m.makeBasis(_x.set(Math.cos(roll), 0, Math.sin(roll)), UNTEN, _y.crossVectors(_x, UNTEN));
    q.setFromRotationMatrix(_m).multiply(_q.slerpQuaternions(this.rahmen[0], this.rahmen[1], schraeg)).premultiply(this.qWaffe);
    p.lerpVectors(this.orte[0], this.orte[1], schraeg).multiplyScalar(-this.m).applyQuaternion(q).add(this.faust).addScaledVector(_x.set(0, 1, 0).applyQuaternion(this.qWaffe), y);
    const l1 = this.m * this.unter.position.length(), l2 = this.m * this.hand.position.length();
    _u.subVectors(p, S); this.weit = _u.length(); this.reicht = 0.985 * (l1 + l2);
    const d = Math.min(Math.max(this.weit, 0.05), l1 + l2 - 0.001); _u.multiplyScalar(1 / this.weit);
    // Ellbogen: auf dem Kreis um Schulter–Hand, um `arm` gedreht gegen die Seite des hängenden Arms, der auf kürzestem Weg zur Hand geschwenkt wird. Der Ellbogen des Clips kann genau auf der Linie zur neuen Hand liegen, dann hat er keine Seite.
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    _e.copy(this.innenHaengt).negate().applyQuaternion(_qs.setFromUnitVectors(this.armHaengt, _u));
    _e.addScaledVector(_u, -_e.dot(_u)).normalize().applyAxisAngle(_u, arm);
    const zuE = this.zuE.copy(_e); _e.multiplyScalar(h).addScaledVector(_u, a);                 // Ellbogen von der Schulter aus
    // Drehung des Oberarms in der Schulter: gegen den hängenden Arm, auf kürzestem Weg hierher geschwenkt. Zu weit, und der Ärmel schnürt an der Schulter ein.
    _s1.copy(_e).normalize(); _s2.copy(this.innenHaengt).applyQuaternion(_qs.setFromUnitVectors(this.armHaengt, _s1)); _x.copy(zuE).negate().addScaledVector(_s1, zuE.dot(_s1)).normalize();
    const schulter = this.masse[3] = Math.acos(Math.max(-1, Math.min(1, _s2.dot(_x))));
    _y.copy(_u).multiplyScalar(d).sub(_e).normalize();                                     // Unterarm
    // Zur Schulter hin, quer zum Unterarm: Dorthin zeigt der Daumen bei unverdrehtem Unterarm.
    _s.copy(_e).negate(); _s.addScaledVector(_y, -_s.dot(_y)); if (_s.lengthSq() < 1e-8) _s.copy(zuE).negate(); _s.normalize();
    _qe.copy(q).invert(); _y.applyQuaternion(_qe); _s.applyQuaternion(_qe);
    const seit = Math.asin(Math.max(-1, Math.min(1, _y.dot(I)))), beuge = Math.atan2(_y.dot(P), _y.dot(F));   // + = Hand knickt zur Kleinfingerseite / vom Handteller weg
    _x.copy(I).addScaledVector(_y, -I.dot(_y)).normalize(); const dreh = Math.acos(Math.max(-1, Math.min(1, _x.dot(_s))));
    this.masse[0] = seit; this.masse[1] = beuge; this.masse[2] = dreh;
    let r = roll - ruhe; r -= Math.round(r / (2 * Math.PI)) * 2 * Math.PI;
    return 12 * (ueber(seit, BEQUEM.klein) ** 2 + ueber(-seit, BEQUEM.daumen) ** 2 + ueber(Math.abs(beuge), BEQUEM.beugen) ** 2) + 5 * ueber(dreh, BEQUEM.drehen) ** 2
      + 1.2 * seit * seit + 0.6 * beuge * beuge + 0.12 * dreh * dreh + 5 * ueber(schulter, BEQUEM.schulter) ** 2 + 0.1 * schulter * schulter + this.rollt * r * r + 0.25 * (schraeg - this.soll) ** 2 + 0.1 * arm * arm + 8 * (y - this.yZiel) ** 2 + 400 * ueber(this.weit, this.reicht) ** 2 + 40 * ueber(this.weit / this.reicht, 0.95) ** 2;
  }
  readonly masse = [0, 0, 0]; private readonly zuE = new THREE.Vector3();
  /** Sucht von der vorigen Lage aus weiter; höchstens `SCHNELL` je Bild, damit die Hand nicht springt. */
  suche(ruhe: number): void {
    if (this.neu) this.schlecht = 0;
    const x = this.x; x[0] = this.roll; x[1] = this.schraeg; x[2] = this.arm; x[3] = this.y = Math.min(this.yBis, Math.max(this.yVon, this.y));
    this.merkeHang();
    if (this.neu) {
      this.rundum(ruhe); this.roll = x[0]; this.schraeg = x[1]; this.arm = x[2]; this.y = x[3]; this.neu = false; this.ziel = null;
    } else {
      const hier = this.stelle(x[0], x[1], x[2], x[3], ruhe); let dort: number;
      if (this.ziel) {
        // Unterwegs zu einer besseren Lage: Das Ziel bleibt, sonst rutscht die Suche auf halbem Weg in die alte zurück.
        const z = this.ziel; for (let i = 0; i < 4; i++) x[i] = z[i]; x[3] = Math.min(this.yBis, Math.max(this.yVon, x[3]));
        dort = this.lauf(this.stelle(x[0], x[1], x[2], x[3], ruhe), 0.24, ruhe); for (let i = 0; i < 4; i++) z[i] = x[i];
        if (Math.abs(x[0] - this.roll) + Math.abs(x[1] - this.schraeg) + Math.abs(x[2] - this.arm) < 0.15) this.ziel = null;
      } else {
        dort = this.lauf(hier, 0.24, ruhe);
        // Steckt die linke Hand länger in einer schlechten Lage fest, sucht sie rundum und wandert hinüber, wenn es dort deutlich besser ist.
        this.schlecht = dort > FEST ? this.schlecht + 1 : 0;
        if (this.schlecht > GEDULD && !this.fest) {
          const alt = [x[0], x[1], x[2], x[3]], k = this.rundum(ruhe, 2); this.schlecht = 0;
          if (k < dort * 0.6) { dort = k; x[0] = this.roll + dreheKurz(x[0] - this.roll); this.ziel = [x[0], x[1], x[2], x[3]]; } else for (let i = 0; i < 4; i++) x[i] = alt[i];
        }
      }
      // Steht das Handgelenk weit über seine Grenze, fasst die Hand schneller nach.
      const zu = (a: number, b: number, g: number) => a + Math.min(g, Math.max(-g, b - a)), v = SCHNELL * (1 + Math.min(1.5, Math.max(0, hier - dort - 1)));
      this.roll = zu(this.roll, x[0], v); this.schraeg = zu(this.schraeg, x[1], v); this.arm = zu(this.arm, x[2], v); this.y = zu(this.y, x[3], 0.03);
    }
    this.stelle(this.roll, this.schraeg, this.arm, this.y, ruhe);
  }
  private readonly x = [0, 0, 0, 0];
  /** Lage, zu der die Hand gerade wandert (wie `x`), oder keine. */
  private ziel: number[] | null = null;
  /** Sucht rundum, mit mehreren Seiten für Hand und Ellbogen; das Beste steht danach in `x`. */
  private rundum(ruhe: number, runden = 3): number {
    const x = this.x; let kGut = Infinity; const gut = [ruhe, this.soll, 0, 0];
    for (const arm of this.fest ? [0] : [0, 1.2, -1.2]) for (const r of [0, 0.8, -0.8, 1.6, -1.6, 2.6]) {
      x[0] = ruhe + r; x[1] = this.soll; x[2] = arm; x[3] = Math.min(this.yBis, Math.max(this.yVon, 0)); let k = Infinity;
      for (let n = 0; n < runden; n++) k = this.lauf(this.stelle(x[0], x[1], x[2], x[3], ruhe), 0.4, ruhe);
      if (k < kGut) { kGut = k; for (let i = 0; i < 4; i++) gut[i] = x[i]; }
    }
    for (let i = 0; i < 4; i++) x[i] = gut[i]; return kGut;
  }
  private lauf(k: number, erst: number, ruhe: number): number {
    const x = this.x, n = this.yBis > this.yVon ? 4 : 3;
    for (let schritt = erst; schritt > 0.03; schritt *= 0.5) for (let i = 0; i < n; i++) for (let v = 1; v >= -1; v -= 2) {
      const alt = x[i], neu = alt + v * schritt * (i === 3 ? 0.3 : 1);
      x[i] = i === 0 ? neu : i === 1 ? Math.min(1, Math.max(0, neu)) : i === 2 ? Math.min(this.dreht, Math.max(-this.dreht, neu)) : Math.min(this.yBis, Math.max(this.yVon, neu));
      const kn = this.stelle(x[0], x[1], x[2], x[3], ruhe); if (kn < k - 1e-7) { k = kn; break; } x[i] = alt;
    }
    return k;
  }
  /** Bringt Arm und Hand an die gerechnete Stelle; `w` mischt mit dem Clip. */
  setze(w: number): void {
    const { ober, unter, hand } = this;
    const p = _p.copy(this.p), q = _qw.copy(this.q);
    if (w < 1) { p.lerp(hand.getWorldPosition(_v), 1 - w); q.slerp(hand.getWorldQuaternion(_qe), 1 - w); }
    // Zweimal: Bei grossen Wegen trifft der erste Durchgang bis zu 3 cm daneben.
    zweiKnochen(ober, unter, hand, p, HINTEN); ober.updateWorldMatrix(true, true); zweiKnochen(ober, unter, hand, p, HINTEN);
    // `zweiKnochen` streckt und zielt nur; der Ellbogen kommt um die Linie Schulter–Hand auf die gerechnete Seite.
    ober.updateWorldMatrix(true, true); ober.getWorldPosition(_v); _u.subVectors(p, _v).normalize();
    unter.getWorldPosition(_e).sub(_v); _e.addScaledVector(_u, -_e.dot(_u)); _s.copy(this.zuE).addScaledVector(_u, -this.zuE.dot(_u));
    if (_e.lengthSq() > 1e-8) { const w0 = Math.atan2(_x.crossVectors(_e, _s).dot(_u), _e.dot(_s)); ober.getWorldQuaternion(_q).invert(); ober.quaternion.multiply(_q.setFromAxisAngle(_u.applyQuaternion(_q), w0 * w)); }
    // Beide Armknochen drehen ihre Ellbeuge (+Z, bei allen Figuren gleich) dorthin, wo der Arm knickt; am Handgelenk bleibt nur die Drehung, die Elle und Speiche machen.
    ober.updateWorldMatrix(true, true); const innen = _n0.copy(this.zuE).negate();
    const o = beuge(ober, unter, innen) * w; ober.quaternion.multiply(_q.setFromAxisAngle(_y, o)); unter.quaternion.premultiply(_q.invert());
    ober.updateWorldMatrix(true, true); unter.quaternion.multiply(_q.setFromAxisAngle(_y, beuge(unter, hand, innen) * w));
    // Der Unterarm dreht sich in sich, nicht das Handgelenk: Die Hälfte der Drehung gegen die Ruhelage übernimmt sein Knochen, sonst schnürt die Haut am Gelenk ein.
    unter.updateWorldMatrix(true, false); hand.quaternion.copy(unter.getWorldQuaternion(_q).invert()).multiply(q);
    // Mit den Zwischenknochen aus `spieler/unterarm.ts` verteilt sich die Drehung dort über den ganzen Unterarm.
    if (unter.children.some(c => c.name === 'unterarm_ende_r' || c.name === 'unterarm_ende_l')) return;
    _u.copy(hand.position).normalize(); _qe.copy(hand.quaternion); if (_qe.w < 0) _qe.set(-_qe.x, -_qe.y, -_qe.z, -_qe.w);
    const drall = 2 * Math.atan2(_qe.x * _u.x + _qe.y * _u.y + _qe.z * _u.z, _qe.w); _qe.setFromAxisAngle(_u, drall / 2);
    unter.quaternion.multiply(_qe); hand.quaternion.premultiply(_qe.invert());
  }
}
/** Mittelhand im Raum der Hand (vom Handgelenk zum Mittelfingeransatz) und grösster Schritt der Winkel je Bild, rad. */
const MITTELHAND = new THREE.Vector3(0, 1, 0), SCHNELL = 0.24;

export interface Griff {
  readonly waffe: THREE.Object3D;
  /** D1463. Dieselben Kontaktpunkte und Fingerglieder wie beim Greifen. */
  readonly endeLinks: number;
  readonly schraegLinks: number;
  readonly schraegRechts: number;
  readonly lagen: { r: Hand[]; l?: Hand[] };
  readonly kimodoLagen: Griff['lagen'];
  finger(rechts: number, links: number, gewicht: number, oeffnen?: number, maxWeg?: number, probe?: boolean): void;
  /** Gibt dem Mixer die Bewegung des Clips zurück. */
  loese(): void;
  /** Liefert nach Mixer und Gleiten das Gewicht der linken Hand von 0 bis 1. */
  schritt(einhaendig?:boolean, holz?:boolean, ebene?:readonly [number,number,number]): number;
  weg(): void;
}

/** D1348: Schlüssel in `griffe.json` ist der Dateiname der Figur. Die feine Fassung hat andere Hände als die alte gleicher Gestalt. */
export const griffgestalt = (pfad: string): string => pfad.replace(/^.*\/|\.glb$/g, '');

/** Ein Gelenk, das der Griff stellt: Drehung, Zielwerte, was der Clip wollte und was zuletzt gesetzt wurde. */
const teil = (k: THREE.Object3D, lagen: number[][] = []) => ({ q: k.quaternion, soll: lagen.map(l => new THREE.Quaternion().fromArray(l).normalize()), frei: k.quaternion.clone(), gesetzt: new THREE.Quaternion(NaN, NaN, NaN, NaN) });
type Teil = ReturnType<typeof teil>;
const finger = (figur: THREE.Object3D, s: 'r' | 'l', h?: Hand[]): Teil[] => (h ? DATEN.reihe.flatMap((n, i) => { const k = figur.getObjectByName(`${n}_${s}`); return k ? [teil(k, h.map(l => l.finger[i]))] : []; }) : []);
const lege = (t: Teil, schraeg: number, w: number): void => { _q.slerpQuaternions(t.soll[0], t.soll[1], schraeg); if (w >= 1) t.q.copy(_q); else t.q.slerpQuaternions(t.frei, _q, w); t.gesetzt.copy(t.q); };
const beide = (h?: Lagen): Hand[] | undefined => h && [h.quer ?? h, h];

/**
 * D1380: Die linke Hand an einem Pistolengriff, den sie allein führt (`abflammgeraet.ts`). Hier folgt die Hand dem Gerät, nicht das Gerät dem Clip.
 * Die Finger sind die des runden Stiels gleicher Stärke (`einsatzaxt`, 33 mm). Das Handgelenk liegt hinter dem Griff und rollt nicht.
 */
export function baueGeraethalt(figur: THREE.Object3D, gestalt: string) {
  const h = beide(GRIFFE[gestalt]?.einsatzaxt?.l);
  if (!h || ['hand_l', 'upperarm_l', 'lowerarm_l'].some(n => !figur.getObjectByName(n))) return null;
  richteGelenke(figur, gestalt);
  const L = new Halt(figur, 'l', h, { schraeg: 0.45, rollt: 3 }, true), glieder = finger(figur, 'l', h), arm = [L.ober, L.unter, L.hand].map(k => teil(k)), alle = [...glieder, ...arm];
  return {
    /** Knick zur Seite, Beugung und Drehung des Handgelenks aus dem letzten Schritt, rad; Abstand Hand–Schulter und Reichweite, Meter. */
    messe: () => ({ seit: L.masse[0], beuge: L.masse[1], dreh: L.masse[2], weit: L.weit, reicht: L.reicht }),
    arm: () => L.hand.getWorldScale(_s).x * (L.unter.position.length() + L.hand.position.length()),
    schulter: (v: THREE.Vector3) => { L.ober.updateWorldMatrix(true, false); return L.ober.getWorldPosition(v); },
    loese() { for (const t of alle) if (t.q.equals(t.gesetzt)) t.q.copy(t.frei); },
    /** `faust`: Mitte des Griffs, `qGeraet`: Drehung des Geräts (Welt), `w` 0…1 mischt mit dem Clip. */
    schritt(faust: THREE.Vector3, qGeraet: THREE.Quaternion, w: number) {
      for (const t of alle) { t.frei.copy(t.q); t.gesetzt.x = NaN; }
      if (w <= 0) { L.neu = true; return; }
      L.hand.updateWorldMatrix(true, false); L.ober.getWorldPosition(L.schulter); L.unter.getWorldPosition(L.ellbogen); L.m = L.hand.getWorldScale(_s).x;
      L.faust.copy(faust); L.qWaffe.copy(qGeraet); L.suche(Math.PI); L.setze(w);
      for (const t of arm) t.gesetzt.copy(t.q); for (const t of glieder) lege(t, L.schraeg, w);
    },
    /** Reichte der Arm nicht, sitzt die Hand weiter innen: schiebt `faust` dorthin, wo sie wirklich ist. */
    ort(faust: THREE.Vector3) { if (L.neu) return; L.hand.updateWorldMatrix(true, false); faust.add(L.hand.getWorldPosition(_v)).sub(L.p); },
  };
}

/** `waffe` hängt an `hand_r`; ihre Achse ist +Y zum Ende hin. `null`, wenn es für Figur oder Waffe keinen gerechneten Griff gibt. */
export function baueGriff(figur: THREE.Object3D, waffe: THREE.Object3D, art: string, gestalt: string): Griff | null {
  const roh = GRIFFE[gestalt]?.[art], g = { r: beide(roh?.r), l: beide(roh?.l) }, handR = figur.getObjectByName('hand_r');
  if (!g.r || !handR || ['hand_l', 'upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r'].some(n => !figur.getObjectByName(n)) || waffe.parent !== handR) return null;
  richteGelenke(figur, gestalt);
  // Der Stiel rückt quer zu seiner Achse in den Handteller; Richtung und Griffstelle bleiben.
  const achse = new THREE.Vector3(0, 1, 0).applyQuaternion(waffe.quaternion), quer = new THREE.Vector3().fromArray(g.r[0].ort).sub((waffe.userData.gleitBasis as THREE.Vector3 | undefined) ?? waffe.position);
  quer.addScaledVector(achse, -quer.dot(achse));
  const rueck = (f: number) => { waffe.position.addScaledVector(quer, f); (waffe.userData.gleitBasis as THREE.Vector3 | undefined)?.addScaledVector(quer, f); };
  rueck(1); waffe.userData.griff = true;

  const R = new Halt(figur, 'r', g.r, HALTUNG[art], true), L = g.l && LINKS[art] ? new Halt(figur, 'l', g.l, HALTUNG[art], false) : null, sitz = LINKS[art];
  const rechts = finger(figur, 'r', g.r), links = finger(figur, 'l', g.l), armR = [R.ober, R.unter, R.hand].map(k => teil(k)), arm = L ? [L.ober, L.unter, L.hand].map(k => teil(k)) : [], alle = [...rechts, ...links, ...arm, ...armR];
  // Lage der Waffe an der Hand des Clips; `gesetzt` erkennt, ob sie seither jemand anders gelegt hat.
  const lage = { p: new THREE.Vector3(), q: new THREE.Quaternion(), pg: new THREE.Vector3(NaN, 0, 0), qg: new THREE.Quaternion() };
  const zurueck = () => { if (waffe.position.equals(lage.pg) && waffe.quaternion.equals(lage.qg)) { waffe.position.copy(lage.p); waffe.quaternion.copy(lage.q); } lage.pg.x = NaN; };
  /** Rollwinkel der rechten Hand, wie die Waffe im Clip an ihr hängt. */
  const ruheR = (() => { const o = new THREE.Vector3().fromArray(g.r[0].ort).negate().applyQuaternion(waffe.quaternion.clone().invert()); return Halt.winkel(o.x, o.z); })();
  const lies = (H: Halt) => { H.ober.getWorldPosition(H.schulter); H.unter.getWorldPosition(H.ellbogen); H.m = H.hand.getWorldScale(_s).x; H.qWaffe.copy(_qW); };
  const becken = figur.getObjectByName('pelvis'), brust = figur.getObjectByName('spine_03'), _n = new THREE.Vector3(), _a = new THREE.Vector3(); let platz0 = Infinity;
  /** Richtung vom Rumpf zum Schaft und wie weit er in ihr noch zurück darf. Liegt der Schaft fast längs zum Rumpf, gibt es kein Davor. */
  const missRumpf = () => {
    platz0 = Infinity; if (!becken || !brust) return;
    _a.setFromMatrixPosition(becken.matrixWorld); _n.setFromMatrixPosition(brust.matrixWorld).sub(_a).normalize().cross(_w.set(0, 1, 0).applyQuaternion(_qW)); const quer = _n.length(); if (quer < 0.3) return;
    _n.divideScalar(quer); let d = _a.subVectors(pW, _a).dot(_n); if (d < 0) { _n.negate(); d = -d; }
    platz0 = Math.max(0, d - RUMPF * R.m) + Math.max(0, 0.6 - quer);
  };
  /** Nimmt aus `schub`, was den Schaft in den Rumpf drückte; gibt zurück, wie viel das war (längs `_n`). */
  const vorRumpf = (mehr = 0) => { const zuviel = -schub.dot(_n) - platz0 - mehr; if (!(zuviel > 0)) return 0; schub.addScaledVector(_n, zuviel); return zuviel; };
  const _qW = new THREE.Quaternion(), pW = new THREE.Vector3(), schub = new THREE.Vector3();

  // Erst bei Aufruf durch Kimodofuehrung die abweichenden Griffe laden.
  const lagen = { r: g.r, l: g.l };
  const offen = links.map((t, i) => DATEN.reihe[i].endsWith('_01') ? t.frei.clone().normalize() : new THREE.Quaternion());
  let kimodo: { lagen: Griff['lagen']; rechts: Teil[]; links: Teil[]; zuletzt: THREE.Quaternion[] } | undefined;
  function zusatz() {
    if (kimodo) return kimodo;
    const k = (DATEN as { kimodo?: typeof GRIFFE }).kimodo?.[gestalt]?.[art];
    const ziel = k?.r ? { r: beide(k.r)!, l: beide(k.l) } : lagen;
    const neu = (t: Teil[], h?: Hand[]) => t.map((teil, i) => ({
      ...teil, soll: h!.map(l => new THREE.Quaternion().fromArray(l.finger[i]).normalize()),
    }));
    return kimodo = { lagen: ziel, rechts: neu(rechts, ziel.r), links: neu(links, ziel.l),
      zuletzt: links.map(t => t.frei.clone().normalize()) };
  }
  return {
    waffe, lagen,
    get kimodoLagen() { return zusatz().lagen; },
    get endeLinks() { return sitz?.ende ?? 0; },
    get schraegLinks() { return L?.schraeg ?? 0; },
    get schraegRechts() { return R.schraeg; },
    finger(r, l, w, oeffnen = 0, maxWeg = Infinity, probe = false) {
      const k = zusatz();
      for (const t of k.rechts) lege(t, r, 1);
      for (const [i, t] of k.links.entries()) {
        _q.slerpQuaternions(t.soll[0], t.soll[1], l);
        const vorher = k.zuletzt[i];
        t.q.slerpQuaternions(t.frei, offen[i], oeffnen).slerp(_q, w);
        if (oeffnen > 0 && Number.isFinite(maxWeg)) {
          // Die Kontaktprobe darf den Weg dieses Bilds nur einmal verbrauchen.
          t.q.copy(_qe.copy(vorher).rotateTowards(t.q, maxWeg));
        }
        if (!probe) vorher.copy(t.q);
        t.gesetzt.copy(t.q);
      }
    },
    loese() { for (const t of alle) if (t.q.equals(t.gesetzt)) t.q.copy(t.frei); zurueck(); },
    schritt(einhaendig=false, holz=false, ebene=[1,0,0]) {
      if (!waffe.visible || waffe.parent !== handR) { R.neu = true; if (L) L.neu = true; return 0; }
      for (const t of alle) t.frei.copy(t.q);
      lage.p.copy(waffe.position); lage.q.copy(waffe.quaternion);
      if (holz && L && art==='axt') {
        // CMU hat beide Armspuren. Keine Arm-IK aus den alten Waffenclips.
        // +Y zum Ende, −X schneidet in der Schlagebene. `ebene` ist deren Normale.
        L.schraeg=R.schraeg=HALTUNG.axt.schraeg;
        L.neu=R.neu=true;
        const {r,l}=zusatz().lagen;
        const punkt=(v:THREE.Vector3,h:Hand[])=>v.fromArray(h[0].ort).lerp(_v.fromArray(h[1].ort),R.schraeg);
        punkt(_r,r);
        // Von der linken zur rechten Faust, wie `vorn` zum Axtkopf hin.
        handR.worldToLocal(L.hand.localToWorld(punkt(_l,l!))).sub(_r).negate();
        const vor=_u.fromArray(r[0].vorn).lerp(_v.fromArray(r[1].vorn),R.schraeg).normalize();
        const abstand=_l.dot(vor);
        // Beim Anlegen und bei abweichenden Körpermaßen führt vor dem
        // Schließen die rechte Faust. Nie die Klinge zur freien Hand reißen.
        if (_l.angleTo(vor)*FAUSTBREITE<.001) vor.copy(_l).normalize();
        const quer=_v.fromArray(ebene).applyQuaternion(figur.getWorldQuaternion(_q))
          .applyQuaternion(handR.getWorldQuaternion(_qe).invert());
        const y=_w.copy(vor).negate(),x=_e.crossVectors(y,quer).normalize();
        waffe.quaternion.setFromRotationMatrix(_rahmen.makeBasis(x,y,quer.crossVectors(x,y)));
        waffe.position.copy(_r).addScaledVector(y,Math.max(FAUSTBREITE,abstand)-sitz.ende*waffe.scale.y);
        lage.pg.copy(waffe.position); lage.qg.copy(waffe.quaternion);
        return 1;
      }
      handR.updateWorldMatrix(true, false); waffe.updateWorldMatrix(true, false); waffe.getWorldQuaternion(_qW); waffe.getWorldPosition(pW); schub.set(0, 0, 0);
      // Griffstelle der rechten Hand am Stiel, wie im Clip.
      waffe.worldToLocal(_r.fromArray(g.r![0].ort).applyMatrix4(handR.matrixWorld)); const yR = _r.y;
      let w = 0;
      // D1463. Das Kreuzen der Hände im aufgenommenen Ausweichschritt
      // ist kein Griffbefehl. Die zweite Hand bleibt an ihrer Spur.
      if (L && einhaendig) L.neu = true;
      else if (L) {
        L.hand.updateWorldMatrix(true, false);
        waffe.worldToLocal(handR.getWorldPosition(_h)); waffe.worldToLocal(L.hand.getWorldPosition(_l));
        const w0 = Math.min(1, Math.max(0, (GREIFT.los - Math.hypot(_l.x - _h.x, _l.z - _h.z)) / (GREIFT.los - GREIFT.fest))); w = w0 * w0 * (3 - 2 * w0);
        if (w <= 0) L.neu = true;
        else {
          lies(L); R.m = L.m; missRumpf(); waffe.worldToLocal(_w.copy(L.ellbogen)); const ruhe = Halt.winkel(_w.x, _w.z);
          // Reicht der Arm nicht, rutscht die Hand am Stiel bis zu 12 cm zur rechten hin.
          const nah = yR + (sitz.hinten ? FAUSTBREITE : -FAUSTBREITE), y0 = sitz.hinten ? Math.max(nah, Math.min(_l.y, sitz.ende)) : Math.min(nah, Math.max(_l.y, sitz.ende));
          const setzeY = (y: number) => waffe.localToWorld(L.faust.set(0, y, 0)).add(schub), rutsch = (i: number) => (sitz.hinten ? Math.max(nah, y0 - i * 0.02) : Math.min(nah, y0 + i * 0.02));
          if (!sitz.hinten) {
            // Schaft zur linken Schulter hin, quer zu sich selbst, bis die vordere Hand schulterbreit vor der hinteren greifen kann.
            schub.subVectors(L.schulter, setzeY(yR - ABSTAND)); _w.set(0, 1, 0).applyQuaternion(_qW); const laengs = schub.dot(_w); schub.addScaledVector(_w, -laengs);
            const quer = schub.length(), darf = Math.sqrt(Math.max(0, (0.93 * L.m * (L.unter.position.length() + L.hand.position.length())) ** 2 - laengs * laengs));
            schub.setLength(Math.min(HEREIN, Math.max(0, quer - darf)) * w); vorRumpf();
          }
          setzeY(y0);
          // Vorn am Speer gleitet die Hand frei, bis der Arm fast gestreckt am Schaft liegt; an der Axt bleibt sie am Stielende.
          L.yVon = sitz.hinten ? 0 : Math.min(0, sitz.ende - y0); L.yBis = sitz.hinten ? 0 : nah - y0; L.yZiel = sitz.hinten ? 0 : yR - ABSTAND - y0; L.suche(ruhe);
          const weit = (y: number) => { setzeY(y); L.stelle(L.roll, L.schraeg, L.arm, L.y, ruhe); return L.weit; };
          let d = L.weit;
          for (let i = 1; i <= 6 && d > L.reicht; i++) { const e = weit(rutsch(i)); if (e <= L.reicht) { d = weit(rutsch(i - 1 + (d - L.reicht) / (d - e))); break; } d = e; }
          // Fehlt dann noch etwas, bringt die rechte Hand den Stiel entgegen: Der Mann hat breitere Schultern als die Frau, für die die Clips gemacht sind.
          // Was der Rumpf davon nicht zulässt, holen die nächsten Runden an ihm entlang.
          for (let i = 0; i < 5 && (d = L.p.distanceTo(L.schulter)) > L.reicht + 1e-3; i++) { _w.subVectors(L.schulter, L.p).setLength(Math.min(d - L.reicht, ENTGEGEN) * w); schub.add(_w); L.p.add(_w).addScaledVector(_n, vorRumpf(RUMPF_NOT * R.m)); }
        }
      }
      lies(R); waffe.localToWorld(R.faust.set(0, yR, 0)).add(schub); R.suche(ruheR);
      // Kommt die rechte Hand dafür nicht mehr mit oder stiesse sie an die Schulter, rückt die Waffe zurück; die linke folgt mit.
      const fehlt = Math.min(R.weit, R.reicht) - R.weit || Math.max(R.weit, ENG * R.m) - R.weit;
      if (Math.abs(fehlt) > 1e-4) { _w.subVectors(R.p, R.schulter).setLength(1).multiplyScalar(Math.sign(fehlt) * Math.min(Math.abs(fehlt), Math.max(0.08, schub.length()))); schub.add(_w); R.p.add(_w); if (L) L.p.add(_w); }
      // Hat das die linke Hand vom Stiel gezogen, rutscht sie an ihm nach, zur rechten hin.
      if (L && w > 0 && L.p.distanceTo(L.schulter) > L.reicht + 2e-3) {
        waffe.localToWorld(_h.set(0, yR, 0)).add(schub); waffe.localToWorld(_l.set(0, 0, 0)); waffe.localToWorld(_w.set(0, sitz.hinten ? -0.01 : 0.01, 0)).sub(_l);
        const platz = Math.floor((Math.abs(L.faust.distanceTo(_h)) - FAUSTBREITE) / 0.01);
        for (let i = 0, d = L.p.distanceTo(L.schulter); i < Math.min(20, platz) && d > L.reicht; i++) { const n = L.p.add(_w).distanceTo(L.schulter); if (n >= d) { L.p.sub(_w); break; } d = n; }
      }
      R.setze(1);
      for (const t of armR) t.gesetzt.copy(t.q);
      for (const t of rechts) lege(t, R.schraeg, 1);
      // Die Waffe bleibt in der Welt, wo der Clip sie führt; nur ihre Lage an der Hand ist neu.
      handR.updateWorldMatrix(true, false); _m.copy(handR.matrixWorld).invert();
      waffe.position.copy(pW).add(schub).applyMatrix4(_m); waffe.quaternion.copy(handR.getWorldQuaternion(_q).invert()).multiply(_qW);
      lage.pg.copy(waffe.position); lage.qg.copy(waffe.quaternion); waffe.updateMatrixWorld(true);
      if (L && w > 0) { L.setze(w); for (const t of arm) t.gesetzt.copy(t.q); for (const t of links) lege(t, L.schraeg, w); }
      return w;
    },
    weg() { this.loese(); rueck(-1); delete waffe.userData.griff; },
  };
}
