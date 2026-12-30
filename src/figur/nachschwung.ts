/**
 * BRACHLAND — Nachschwung (D1335): was Masse hat, folgt dem Körper verzögert.
 *
 * Speer und Axt am Rücken, die Klinge am Gürtel und die freien Hände hängen an einem Punkt und haben Trägheit. Jede
 * Richtung läuft in der Welt an einer Feder hinter der Richtung her, die der Knochen vorgibt; beschleunigt der Knochen,
 * bleibt sie zurück und schwingt nach. Gerechnet in Schritten von höchstens 8 ms, damit 30 und 120 Bilder/s gleich
 * aussehen. Nur Darstellung, kein Kampfwert. Werte: `content/figurlaufzeit.json` `nachschwung`.
 */
import { Object3D, Quaternion, Vector3 } from 'three';
import { neueFeder, federSchritt, type Feder } from './feder.js';
import type { Figurlaufzeit } from '../data/schema.js';

const GRAD = Math.PI / 180, SCHRITT = 0.008, TAU = 2 * Math.PI;

/** Weiche Grenze: um 0 unverändert, nähert sich `max`, ohne anzuschlagen. */
export const weichBegrenzt = (x: number, max: number): number => (max > 0 ? max * Math.tanh(x / max) : 0);

/** Ein Wert, der einem bewegten Ziel an einer Feder folgt. `x` ist der Rückstand gegen das Ziel. */
export interface Folger { x: number; v: number; ziel: number; da: boolean }
export const neuerFolger = (): Folger => ({ x: 0, v: 0, ziel: 0, da: false });

/** Rückstand nach `dt`: Die Feder zieht zum Ziel, die Dämpfung wirkt gegen die Geschwindigkeit **relativ** zum Ziel. */
export function folge(f: Folger, ziel: number, hz: number, daempfung: number, dt: number): number {
  if (!f.da || !(dt > 0)) { if (!f.da) { f.x = 0; f.v = 0; } f.ziel = ziel; f.da = true; return f.x; }
  const n = Math.max(1, Math.ceil(dt / SCHRITT)), h = dt / n, w = TAU * hz, tempo = (ziel - f.ziel) / dt;
  let ort = f.ziel + f.x, v = f.v;
  for (let i = 1; i <= n; i++) {
    const z = f.ziel + tempo * h * i;
    v += (w * w * (z - ort) + 2 * daempfung * w * (tempo - v)) * h;
    ort += v * h;
  }
  f.ziel = ziel; f.x = ort - ziel; f.v = v;
  return f.x;
}

const _d = new Vector3(), _p = new Vector3(), _a = new Vector3(), _b = new Vector3(), _e = new Vector3();
const _q = new Quaternion(), _r = new Quaternion(), _i = new Quaternion();

/** Drei Folger für eine Richtung in der Welt. */
class Richtung {
  private readonly f = [neuerFolger(), neuerFolger(), neuerFolger()];
  ruhe(): void { for (const f of this.f) f.da = false; }
  /** Schreibt den Rückstand der Richtung `d` nach `aus`. */
  folge(d: Vector3, hz: number, daempfung: number, dt: number, aus: Vector3): Vector3 {
    return aus.set(folge(this.f[0], d.x, hz, daempfung, dt), folge(this.f[1], d.y, hz, daempfung, dt), folge(this.f[2], d.z, hz, daempfung, dt));
  }
}

type Tragewerte = Figurlaufzeit['nachschwung']['ruecken'];

/** Eine getragene Waffe: kippt um ihren Tragepunkt und hüpft im Riemen. */
export class Traglast {
  private readonly richtung = new Richtung(); private readonly hoch = neuerFolger();
  private readonly tragepunkt = new Vector3(); private readonly quer = new Vector3(); private readonly tief = new Vector3();
  private readonly grundQ = new Quaternion(); private readonly grundP = new Vector3();
  private gelegt = false; private readonly letzter = new Vector3(NaN, 0, 0);

  /** `figur` steht beim Bau in der Ruhelage: Ihre Achsen (rechts, hinten) gelten danach im Raum des Trageknochens. */
  constructor(private readonly last: Object3D, figur: Object3D, auf: number, private readonly w: Tragewerte,
    private readonly gleitflaeche?: 'ruecken' | 'guertel') {
    const knochen = last.parent;
    if (!knochen) throw new Error('Die Last braucht einen Trageknochen.');
    this.tragepunkt.set(0, -auf, 0);
    figur.updateWorldMatrix(true, true);
    knochen.getWorldQuaternion(_q).invert().multiply(figur.getWorldQuaternion(_r));
    this.quer.set(1, 0, 0).applyQuaternion(_q); this.tief.set(0, 0, 1).applyQuaternion(_q);
  }

  /** Vor allem, was die Lage der Last selbst stellt (Speertragepose): nimmt den Nachschwung des letzten Bilds ab. */
  loese(): void {
    if (!this.gelegt) return;
    this.last.quaternion.copy(this.grundQ); this.last.position.copy(this.grundP); this.gelegt = false;
  }

  /** Nach allen Knochen. `anteil` 0…1: wie viel davon zu sehen ist (in der Rolle 0). */
  schritt(dt: number, anteil: number): void {
    this.loese();
    const { last, w } = this, knochen = last.parent;
    if (!knochen || !last.visible || !(anteil > 0)) { this.ruhe(); return; }
    this.grundQ.copy(last.quaternion); this.grundP.copy(last.position);
    knochen.updateWorldMatrix(true, false);
    _p.copy(this.tragepunkt).multiply(last.scale).applyQuaternion(last.quaternion).add(last.position);
    const punkt = _a.copy(_p).applyMatrix4(knochen.matrixWorld);
    if (!(punkt.distanceToSquared(this.letzter) < 1)) this.ruhe();
    this.letzter.copy(punkt);
    knochen.getWorldQuaternion(_q);
    const hub = weichBegrenzt(folge(this.hoch, punkt.y, w.hubHz, w.hubDaempfung, dt), w.hubMax) * anteil;
    // Achse der Last in der Welt; der Rückstand wird im Raum des Knochens nach quer und tief getrennt begrenzt, damit
    // sie nicht in den Rücken kippt.
    _d.set(0, -1, 0).applyQuaternion(last.quaternion);
    _b.copy(_d).applyQuaternion(_q);
    this.richtung.folge(_b, w.hz, w.daempfung, dt, _e).applyQuaternion(_i.copy(_q).invert());
    const x = weichBegrenzt(_e.dot(this.quer), Math.sin(w.querGrad * GRAD)) * anteil;
    const z = weichBegrenzt(_e.dot(this.tief), Math.sin(w.tiefGrad * GRAD)) * anteil;
    _b.copy(_d).addScaledVector(this.quer, x).addScaledVector(this.tief, z).normalize();
    _r.setFromUnitVectors(_d, _b);
    _e.set(0, hub, 0).applyQuaternion(_i);
    if (this.gleitflaeche) {
      // D1338: Der Riemen lässt nur Drehung und Hub parallel zum Rücken bzw. zur linken Hüfte zu.
      // Damit behält jeder Punkt der Last seinen Abstand zur Trageebene, auch bei Vorlage des Rumpfs.
      const n = this.gleitflaeche === 'ruecken' ? this.tief : this.quer;
      const d = _r.x * n.x + _r.y * n.y + _r.z * n.z;
      _r.set(n.x * d, n.y * d, n.z * d, _r.w).normalize();
      _e.projectOnPlane(n);
    }
    last.quaternion.premultiply(_r);
    last.position.sub(_p).applyQuaternion(_r).add(_p).add(_e);
    this.gelegt = true;
  }

  private ruhe(): void { this.richtung.ruhe(); this.hoch.da = false; }
}

/** Eine freie Hand: Das Handgelenk gibt nach, die Finger noch einmal um einen Teil davon. */
export class Handschwung {
  private readonly richtung = new Richtung(); private readonly finger: Object3D[];
  constructor(private readonly hand: Object3D, private readonly w: Figurlaufzeit['nachschwung']['hand']) {
    this.finger = hand.children.filter(o => /^(index|middle|ring|pinky)_/.test(o.name));
  }
  schritt(dt: number, anteil: number, nurFinger = false): void {
    const { hand, w, finger } = this, mitte = finger[1] ?? finger[0], arm = hand.parent;
    if (!mitte || !arm || !(anteil > 0)) { this.richtung.ruhe(); return; }
    arm.updateWorldMatrix(true, false);
    arm.getWorldQuaternion(_q);
    _d.copy(mitte.position).normalize().applyQuaternion(hand.quaternion);
    _b.copy(_d).applyQuaternion(_q);
    this.richtung.folge(_b, w.hz, w.daempfung, dt, _e).applyQuaternion(_i.copy(_q).invert());
    const l = _e.length();
    if (l < 1e-6) return;
    _e.multiplyScalar(weichBegrenzt(l, Math.sin(w.maxGrad * GRAD)) / l * anteil);
    _r.setFromUnitVectors(_d, _b.copy(_d).add(_e).normalize());
    // Finger: dieselbe Drehung, umgerechnet in den Raum der Hand.
    _q.copy(hand.quaternion).invert().multiply(_r).multiply(hand.quaternion);
    if (!nurFinger) hand.quaternion.premultiply(_r);
    _i.identity().slerp(_q, w.finger);
    for (const f of finger) f.quaternion.premultiply(_i);
  }
}

// ---- Schrittwahl ---------------------------------------------------------------------------------------------

export interface Schrittwahl { nr: number; ziel: number; feder: Feder }
export const neueSchrittwahl = (): Schrittwahl => ({ nr: 0, ziel: 1, feder: neueFeder(1) });

/** Feste Streuung je Schritt, −1…1: gleiche Schrittzahl, gleicher Wert. */
export const streuung = (nr: number): number => { const s = Math.sin(nr * 127.1 + 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };

/**
 * Faktor auf die Schrittlänge. `nr` zählt Einzelschritte; je Schritt gilt ein neuer Wert. Bergauf werden Schritte kürzer
 * und schneller, auf unebenem Boden ungleicher. Die Schrittzahl gleicht der Aufrufer aus (Rate / Faktor), das Tempo bleibt.
 */
export function schrittWahl(s: Schrittwahl, nr: number, steigung: number, uneben: number, w: Figurlaufzeit['nachschwung']['schritt'], dt: number): number {
  if (nr !== s.nr) {
    s.nr = nr;
    const streu = w.streuung + (w.streuungUneben - w.streuung) * Math.min(1, Math.max(0, uneben) / w.unebenAb);
    s.ziel = Math.max(w.min, 1 - w.bergauf * Math.max(0, steigung) + streu * streuung(nr));
  }
  return federSchritt(s.feder, s.ziel, w.halbwert, dt);
}
