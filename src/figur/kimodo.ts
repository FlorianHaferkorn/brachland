/** D1338/1339 · Ein Schlüssel pro Aufnahmebild. Der Weg ist nach dem
 * Schrittlängenausgleich monoton, auch bei der Rückkehr einer Wende. */
import { GEHEN } from '../spieler/tempo.js';
import { kimodoGrenze, kimodoKraft, kimodoNeigung } from '../spieler/kimodokraft.js';
import { falte, klemme } from './feder.js';
import { FIGUR, GRAD } from './werte.js';

type Marke = [meter: number, phase: number, kontakt: number, drehung: number, lot: number];
type Bahn = readonly Marke[];
type Clip = 'Kim_Anlauf' | 'Kim_Lauf' | 'Kim_Auslauf' | 'Kim_AuslaufR' | 'Kim_Links' | 'Kim_Rechts';
type Aktion = { getClip(): { userData: Record<string, unknown> } };
const ende = (b: Bahn) => b[b.length - 1][0];

/** Bruchteil eines Bilds aus Weg oder Phase, beide Achsen steigen streng. */
function bild(b: Bahn, wert: number, achse: 0 | 1): number {
  let i = 0, j = b.length - 1;
  while (j > i + 1) {
    const m = (i + j) >> 1;
    if (b[m][achse] <= wert) i = m; else j = m;
  }
  return i + klemme((wert - b[i][achse]) / (b[j][achse] - b[i][achse]), 0, 1);
}
function lies(b: Bahn, t: number, spalte: number): number {
  const i = Math.min(Math.floor(t), b.length - 2);
  return b[i][spalte] + (b[i+1][spalte] - b[i][spalte]) * (t - i);
}

/** Dieselbe Fußphase, von allen möglichen Doppelschritten den mit dem
 * geringsten Unterschied zum physikalischen Restweg wählen. */
function einstieg(b: Bahn, phase: number, ziel: number, rest: number): number {
  let weg = -Infinity;
  for (let p = phase + Math.ceil(b[0][1] - phase); p <= b[b.length - 1][1]; p++) {
    const w = lies(b, bild(b, p, 1), 0);
    if (w < ziel && Math.abs(ziel - w - rest) < Math.abs(ziel - weg - rest)) weg = w;
  }
  return Math.max(0, weg);
}

export class Kimodoschritt {
  clip: Clip | null = null;
  zeit = 0;
  phase = 0;
  kontakt = 0;
  neigung = 0;
  rollen = 0;
  blick = 0;
  private weg = 0;
  private dt = 0;
  private ax = 0;
  private az = 0;
  private bremse = 0;
  private gegen = 0;
  private anfahrt = 0;
  private kehrwinkel = 0;
  private scheitel = 0;
  private bremsweg = 0;
  private kehrt = false;

  /** Vor der Kollision. Kraft und gewünschte Richtung gehören zur selben Eingabe. */
  lenke(lauf: {x: number; z: number}, vx: number, vz: number, dt: number, nass: boolean, lose: boolean) {
    const {x, z} = lauf;
    this.gegen = x || z ? falte(Math.atan2(-vx, -vz) - Math.atan2(-x, -z)) : 0;
    this.bremse = kimodoGrenze(true, nass, lose);
    this.dt = dt;
    kimodoKraft(lauf, vx, vz, dt, nass, lose);
    this.ax = dt ? (lauf.x - x) / dt : 0;
    this.az = dt ? (lauf.z - z) / dt : 0;
  }

  /** Nach der Kollision. tempo = wirklicher Weg / dt, einschließlich Zeitlupe.
   * Beim Gegenkurs bleibt die Ausrichtung bis zum Scheitel in der Aufnahme.
   * In genau einem Bild ohne Weg am Scheitel bleibt auch die Pose stehen. */
  pose<T extends Aktion>(bank: (name: Clip) => T | null, frei: boolean, tempo: number, blick: number, bremst: boolean, gangphase = 0) {
    const wendet = this.clip === 'Kim_Links' || this.clip === 'Kim_Rechts';
    if (!frei || tempo > GEHEN + 1e-6 || (!tempo && (!wendet || bremst))) {
      this.clip = null;
      this.phase = gangphase;
      return null;
    }
    const bahn = (n: Clip) => bank(n)?.getClip().userData.bahn as Bahn;
    const ds = tempo * this.dt;
    // Endgeschwindigkeit je Bild wie in Spieler. Das letzte halbe Rechteck
    // der kontinuierlichen Bremsparabel entfällt.
    const rest = Math.max(0, tempo * tempo / (2 * this.bremse) - ds / 2);
    const alt = this.clip;
    const rueck = !bremst && Math.abs(this.gegen) >= FIGUR.kimodo.wendeGrad * GRAD;
    if (rueck && !wendet) {
      // Bei exakt entgegengesetztem Wunsch entscheidet der Stützfuß.
      const links = Math.abs(this.gegen) > Math.PI - 1e-6 ? this.phase % 1 < .5 : this.gegen > 0;
      const name = links ? 'Kim_Links' : 'Kim_Rechts', b = bahn(name);
      this.scheitel = Number(bank(name)!.getClip().userData.scheitel);
      const einstiegWeg = einstieg(b, this.phase, this.scheitel, rest + ds);
      if (rest <= this.scheitel - einstiegWeg) {
        this.clip = name; this.anfahrt = blick; this.kehrwinkel = Math.abs(this.gegen); this.kehrt = false;
        this.weg = einstiegWeg;
      }
    }
    if (bremst && alt !== 'Kim_Auslauf' && alt !== 'Kim_AuslaufR') {
      this.bremsweg = rest + ds;
      let fehler = Infinity;
      for (const name of ['Kim_Auslauf', 'Kim_AuslaufR'] as const) {
        const b = bahn(name), w = einstieg(b, this.phase, ende(b), rest + ds);
        const delta = Math.abs(ende(b) - w - rest - ds);
        if (delta < fehler) { this.clip = name; this.weg = w; fehler = delta; }
      }
    } else if (!bremst && !this.clip && tempo <= Math.hypot(this.ax, this.az) * this.dt + 1e-6) {
      this.clip = 'Kim_Anlauf'; this.weg = 0;
    } else if (!bremst && (!this.clip || this.clip === 'Kim_Auslauf' || this.clip === 'Kim_AuslaufR')) {
      this.clip = 'Kim_Lauf';
      this.weg = einstieg(bahn(this.clip), this.phase, ende(bahn(this.clip)), 0);
    }
    if (!this.clip) return null;
    let b = bahn(this.clip);
    if (this.clip === 'Kim_Links' || this.clip === 'Kim_Rechts') {
      if (!tempo || this.weg >= this.scheitel) this.kehrt = true;
      if (!this.kehrt && !rueck) {
        this.clip = 'Kim_Lauf'; b = bahn(this.clip);
        this.weg = einstieg(b, this.phase, ende(b), 0);
      }
    }
    const dreht = this.clip === 'Kim_Links' || this.clip === 'Kim_Rechts';
    if (bremst || (dreht && !this.kehrt)) {
      if (ds) {
        const fehlt = (bremst ? ende(b) : this.scheitel) - this.weg;
        // Phasenversatz vorzugsweise früh ausgleichen. Im letzten, langen
        // Doppelstand müssen die Meter der Aufnahme wieder Weltmeter sein.
        const faktor = bremst ? 1 + rest / this.bremsweg : 1;
        const abgleich = Math.min(1, faktor * ds / (ds + rest));
        this.weg += klemme(ds + (fehlt - ds - rest) * abgleich, 0, fehlt);
      }
    } else this.weg += ds;
    if (!bremst && this.weg >= ende(b)) {
      const ueber = this.weg - ende(b);
      this.clip = 'Kim_Lauf';
      const lauf = bahn(this.clip);
      this.weg = (einstieg(lauf, b[b.length-1][1], ende(lauf), ende(lauf)) + ueber) % ende(lauf);
      b = lauf;
    }
    const t = bild(b, this.weg, 0);
    this.zeit = t / 30;
    this.phase = lies(b, t, 1);
    this.kontakt = b[Math.round(t)][2];
    this.blick = dreht && this.clip !== 'Kim_Lauf' ? this.anfahrt + lies(b, t, 3) * this.kehrwinkel / Math.PI : blick;
    const s = Math.sin(this.blick), c = Math.cos(this.blick);
    const vor = -this.ax * s - this.az * c;
    this.rollen = kimodoNeigung(-this.ax * c + this.az * s);
    // Stützphasenmittel der Vorlage abziehen. Im gleichmäßigen Lauf bleiben
    // die natürliche Rumpfvorlage und die Schwingung um das Lot erhalten.
    // Nur ein Anteil davon kippt den Körper: Den Rest leistet beim Menschen der
    // Fuß, der beim Bremsen vor und beim Antritt hinter dem Schwerpunkt aufsetzt.
    const kipp = kimodoNeigung(vor) - lies(b, t, 4);
    this.neigung = kipp * (kipp < 0 ? FIGUR.kimodo.kippZurueck : FIGUR.kimodo.kippVor);
    return bank(this.clip);
  }
}
