/** D1338/1339 · Ein Schlüssel pro Aufnahmebild. Der Weg ist nach dem
 * Schrittlängenausgleich monoton, auch bei der Rückkehr einer Wende. */
import { GEHEN, RENNEN } from '../spieler/tempo.js';
import { kimodoGrenze, kimodoKraft, kimodoNeigung } from '../spieler/kimodokraft.js';
import { falte, klemme, federSchritt, neueFeder } from './feder.js';
import type { Bewegungsart } from './kette.js';
import { FIGUR, G, GRAD } from './werte.js';

type Marke = [meter: number, phase: number, kontakt: number, drehung: number, lot: number];
type Bahn = readonly Marke[];
type Clip = 'Kim_Anlauf' | 'Kim_Lauf' | 'Kim_Trab' | 'Kim_Auslauf' | 'Kim_AuslaufR' | 'Kim_Links' | 'Kim_Rechts';
type Aktion = { getClip(): { userData: Record<string, unknown> } };
const auslauf = ['Kim_Auslauf', 'Kim_AuslaufR'] as const;
function bahn(bank: (name: Clip) => Aktion | null, n: Clip): Bahn {
  return bank(n)!.getClip().userData.bahn as Bahn;
}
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

/** Die Aktion beginnt nach ihrer Regel. Nur beim Zurückkehren in den
 * freien Schritt hat das belastete Bein Zeit für den ganzen Gangwechsel. */
export function kimodoRueckkehr(von: Bewegungsart, dauer: number): number {
  return von === 'luft' || von === 'rolle' || von === 'block' || von === 'hieb' ? FIGUR.uebergang.gang : dauer;
}

/** Zeit ab Stützmitte (s). Im Flug ist die Beschleunigung −g.
 * Im Stand geht die konstante Nettokraft des Laufs in einen halben
 * Kosinusbogen über. Beide liefern denselben Impuls je kg, 2v.
 * Höhe und Steigrate sind am Aufsatz und Abdruck stetig. */
function federhub(t: number, schritt: number, stand: number, a: number) {
  const flug = schritt-stand, v = G*flug/2;
  const u = Math.min(t/stand,.5);
  const stoss = v*stand*((1-a)*u*u+a*(1-Math.cos(Math.PI*u))/Math.PI);
  return t<=stand/2 ? stoss : stoss+G*(flug**2/4-(schritt/2-t)**2)/2;
}

export class Kimodoschritt {
  clip: Clip | null = null;
  zeit = 0;
  cmu = false;
  phase = 0;
  kontakt = 0;
  ruhe = 0;
  readonly hub = [0, 0];
  // Weg und Winkel zum nächsten Aufsatz bzw. bis zum Abdruck. Die
  // Knöchellage im Aufsatzbild liest die Laufzeit am jeweiligen Rig.
  readonly tritt = [0,1].map(() => ({ bild: -1, weg: 0, winkel: 0 }));
  spuren?: ReadonlyMap<string, ArrayLike<number>>;
  neigung = 0;
  rollen = 0;
  blick = 0;
  richtung = 0;
  steigung = 0;
  quersteigung = 0;
  sprintAnteil = 0;
  beckenhub = 0;
  readonly stuetze = [0,1].map(()=>({gewicht:0,vor:0}));
  private laufzeit = 0;
  arm = 0;
  kopf = 0;
  private schritt = neueFeder(1);
  get weite() { return this.schritt.x; }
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
  private rollBallen = 0;
  private rollweg = { x: 0, z: 0, sekunden: 0 };

  /** Spieler läuft vor Kampfplatz. Erst beim nächsten Aufruf ist der
   * tatsächliche Rollweg bekannt. Bei 30 Hz belegt die Rolle nur die
   * Hälfte des letzten Bilds. Nur unmittelbar danach Schwung übernehmen. */
  rollenschritt(lauf: {x: number; z: number}, ort: {x: number; z: number},
    rollzeit: number, weiter: boolean, linksVorn: boolean): boolean {
    const w = this.rollweg;
    this.rollBallen = 0;
    if (weiter && w.sekunden > 0) this.ausRolle(lauf, (ort.x - w.x) / w.sekunden, (ort.z - w.z) / w.sekunden, linksVorn);
    w.sekunden = rollzeit;
    if (rollzeit > 0) { w.x = ort.x; w.z = ort.z; }
    return !!this.rollBallen;
  }

  /** Nur beim Übergang in einen gehaltenen, freien Schritt. Die Rolle liefert
   * die tatsächliche Geschwindigkeit nach Kollision (m/s). Beim Abfangen
   * mit dem vorderen Bein bleibt höchstens Lauftempo erhalten. */
  ausRolle(lauf: {x: number; z: number}, vx: number, vz: number, linksVorn: boolean) {
    const tempo = Math.hypot(vx, vz);
    if (!tempo) return;
    const anteil = Math.min(1, GEHEN / tempo);
    lauf.x = vx * anteil; lauf.z = vz * anteil;
    this.rollBallen = linksVorn ? 2 : 8;
  }

  /** Vor der Kollision. Kraft und gewünschte Richtung gehören zur selben Eingabe. */
  lenke(lauf: {x: number; z: number}, vx: number, vz: number, dt: number, nass: boolean, lose: boolean) {
    const {x, z} = lauf;
    // Auch mit Shift erst im nächsten Schritt über Lauftempo beschleunigen.
    if (this.rollBallen) {
      const f = GEHEN / Math.max(GEHEN, Math.hypot(vx, vz));
      vx *= f; vz *= f;
    }
    this.gegen = x || z ? falte(Math.atan2(-vx, -vz) - Math.atan2(-x, -z)) : 0;
    this.bremse = kimodoGrenze(true, nass, lose);
    this.dt = dt;
    kimodoKraft(lauf, vx, vz, dt, nass, lose);
    if (lauf.x || lauf.z) this.richtung = Math.atan2(-lauf.x, -lauf.z);
    this.ax = dt ? (lauf.x - x) / dt : 0;
    this.az = dt ? (lauf.z - z) / dt : 0;
  }

  /** Nach der Kollision. tempo = wirklicher Weg / dt, einschließlich Zeitlupe.
   * Beim Gegenkurs bleibt die Ausrichtung bis zum Scheitel in der Aufnahme.
   * In genau einem Bild ohne Weg am Scheitel bleibt auch die Pose stehen. */
  pose<T extends Aktion>(bank: (name: Clip) => T | null, frei: boolean, tempo: number, blick: number, bremst: boolean, gangphase = 0,
    sprint?: { tempo: number; dauer: number }) {
    const warCMU = this.cmu;
    this.cmu = false;
    this.sprintAnteil = 0;
    const ballen = this.rollBallen;
    this.rollBallen = 0;
    const wendet = this.clip === 'Kim_Links' || this.clip === 'Kim_Rechts';
    if (!frei || (!sprint && tempo > GEHEN + 1e-6) || (!tempo && (!wendet || bremst))) {
      this.clip = null;
      this.phase = gangphase;
      return null;
    }
    // Waagerechte Projektion des Schritts. Bergauf zusätzlich die
    // Verkürzung aus D1335, ohne dessen zufällige Schrittstreuung.
    const hang = klemme(this.steigung, -.6, .6), w = FIGUR.nachschwung.schritt;
    const laufwert = FIGUR.kimodo.lauf, h = laufwert.haltung;
    this.laufzeit += this.dt;
    const zeit = (this.laufzeit + h.seed) * 2*Math.PI;
    const streu = warCMU && tempo >= GEHEN-1e-6 ? h.schritt*Math.sin(zeit/h.periode.schritt) : 0;
    federSchritt(this.schritt, Math.max(w.min, (1 + streu - w.bergauf * Math.max(0, hang)) / Math.hypot(1, hang)), w.halbwert, this.dt);
    let ds = tempo * this.dt / this.weite;
    const zyklen = Number(bank('Kim_Lauf')!.getClip().userData.cmuZyklen ?? 0), hybrid = zyklen > 0;
    const amHang = Math.hypot(hang,this.quersteigung) > laufwert.hang * (this.clip === 'Kim_Trab' ? .75 : 1);
    const schleife = hybrid && tempo <= GEHEN + 1e-6 && (amHang || tempo < (this.clip === 'Kim_Lauf' ? .8 : laufwert.ab)*GEHEN) ? 'Kim_Trab' : 'Kim_Lauf';
    if (ballen) {
      // Aufsetzen des vorderen Fußes in der Wegtabelle suchen. Dieser
      // erste Schritt hat seinen Weg ds schon zurückgelegt.
      this.clip = schleife;
      const auftritt = bahn(bank, this.clip).find(m => m[2] & ballen)!;
      this.weg = auftritt[0] - ds;
      this.phase = auftritt[1];
    }
    const losgelassen = bremst;
    if (sprint && tempo > GEHEN + 1e-6) {
      // Erst unterhalb des Lauftempos in die Bremsschritte wechseln.
      // Der Weg je Doppelschritt ändert sich stetig mit dem
      // Sprintanteil, auch beim Loslassen von Shift.
      bremst = false;
      const lauf = bahn(bank, 'Kim_Lauf'), laenge = ende(lauf);
      if (this.clip !== 'Kim_Lauf') {
        // Shift kann schon mitten im Anlauf gedrückt sein.
        this.clip = schleife;
        this.weg = einstieg(lauf, this.phase, laenge, 0);
      }
      const a = this.sprintAnteil = klemme((tempo - GEHEN) / (RENNEN - GEHEN), 0, 1);
      ds *= laenge / (laenge + a * (sprint.tempo * sprint.dauer * (zyklen || 1) - laenge));
    }
    // Endgeschwindigkeit je Bild wie in Spieler. Das letzte halbe Rechteck
    // der kontinuierlichen Bremsparabel entfällt.
    const rest = Math.max(0, tempo * tempo / (2 * this.bremse * this.weite) - ds / 2);
    const alt = this.clip;
    const rueck = !losgelassen && Math.abs(this.gegen) + 1e-8 >= FIGUR.kimodo.wendeGrad * GRAD;
    if (rueck && !wendet) {
      // Bei exakt entgegengesetztem Wunsch entscheidet der Stützfuß.
      const links = Math.abs(this.gegen) > Math.PI - 1e-6 ? this.phase % 1 < .5 : this.gegen > 0;
      const name = links ? 'Kim_Links' : 'Kim_Rechts', b = bahn(bank, name);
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
      for (let i = 0; i < auslauf.length; i++) {
        const name = auslauf[i];
        const b = bahn(bank, name), w = einstieg(b, this.phase, ende(b), rest + ds);
        const delta = Math.abs(ende(b) - w - rest - ds);
        if (delta < fehler) { this.clip = name; this.weg = w; fehler = delta; }
      }
    } else if (!bremst && !this.clip && tempo <= Math.hypot(this.ax, this.az) * this.dt + 1e-6) {
      this.clip = 'Kim_Anlauf'; this.weg = 0;
    } else if (!bremst && (!this.clip || this.clip === 'Kim_Auslauf' || this.clip === 'Kim_AuslaufR')) {
      this.clip = schleife;
      const lauf = bahn(bank, this.clip);
      this.weg = einstieg(lauf, this.phase, ende(lauf), 0);
    }
    // Aus dem Anlauf und beim Wechsel der Steigung dieselbe Fußphase
    // nehmen. Wende und Auslauf haben Vorrang bis zu ihrem Ende.
    if (!bremst && ((this.clip === 'Kim_Anlauf' && !rueck && tempo >= laufwert.ab*GEHEN)
        || ((this.clip === 'Kim_Trab' || this.clip === 'Kim_Lauf') && this.clip !== schleife))) {
      this.clip = schleife;
      const lauf = bahn(bank,schleife);
      this.weg = einstieg(lauf,this.phase,ende(lauf),0);
    }
    if (!this.clip) return null;
    let b = bahn(bank, this.clip);
    if (this.clip === 'Kim_Links' || this.clip === 'Kim_Rechts') {
      if (!tempo || this.weg >= this.scheitel) this.kehrt = true;
      if (!this.kehrt && !rueck) {
        this.clip = schleife; b = bahn(bank, this.clip);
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
      this.clip = schleife;
      const lauf = bahn(bank, this.clip);
      // Wie beim Antritt in den letzten passenden Doppelschritt einsteigen.
      // Beim Umlauf selbst unmittelbar hinter der geschlossenen Naht lesen.
      this.weg = b === lauf ? ueber % ende(lauf)
        : (einstieg(lauf,b[b.length-1][1],ende(lauf),0) + ueber) % ende(lauf);
      b = lauf;
    }
    const t = bild(b, this.weg, 0);
    this.cmu = hybrid && this.clip === 'Kim_Lauf';
    this.arm = h.streuung*Math.sin(zeit/h.periode.arm)*(1-this.sprintAnteil);
    this.kopf = h.streuung*Math.sin(zeit/h.periode.kopf)*(1-this.sprintAnteil);
    this.zeit = t / (this.cmu ? 60 : 30);
    this.phase = lies(b, t, 1);
    this.beckenhub = 0;
    const nr = Math.round(t);
    // Beim Aufsetzen zwischen zwei Schlüsseln nicht auf den nächsten
    // Kontakt aufrunden. Das würde die Ferse zu früh flach ziehen.
    this.kontakt = this.cmu && !b[Math.floor(t)][2] ? 0 : b[nr][2];
    const ruhe = bank(this.clip)!.getClip().userData.ruhe as number[] | undefined;
    this.ruhe = ruhe?.[nr] ?? 0;
    if (ruhe && !dreht && !this.cmu) this.kontakt |= this.ruhe;
    this.hub[0] = this.hub[1] = 0;
    if (this.cmu && this.sprintAnteil && sprint) {
      const a = this.sprintAnteil, w = FIGUR.kimodo.sprint;
      const zyklus = (b.length-1)/zyklen, phase = t/zyklus-laufwert.mitteKim/24;
      // Dauer aus dem Weg des Doppelschritts. Die Anteile der
      // Stützzeit zwischen Lauf und Sprint stetig überblenden.
      const lang = sprint.tempo*sprint.dauer;
      const dauer = ((1-a)*zyklus/60*GEHEN+a*lang)*this.weite/tempo;
      const stand = dauer*((1-a)*laufwert.stand*60/zyklus+a*w.stand*RENNEN/lang);
      // Beide Clips tragen dieselbe Beckenhöhe. Den linear gelesenen
      // Hub einmal abziehen und durch die Bahn bei Isttempo ersetzen.
      const hub = bank(this.clip)!.getClip().userData.hub as number[];
      const j = Math.min(Math.floor(t),hub.length-2), altHub = hub[j]+(hub[j+1]-hub[j])*(t-j);
      const seit = Math.abs(phase-Math.round(2*phase)/2)*dauer;
      this.beckenhub = w.anheben*a+federhub(seit,dauer/2,stand,a)-altHub;
      const gewicht = klemme(a/w.binden,0,1);
      this.kontakt = this.ruhe = 0;
      for (let i=0;i<2;i++) {
        const d = phase-i/2, zeit = (d-Math.round(d))*dauer;
        const frei = Math.abs(zeit)-stand/2;
        // Beim Lösen weiter nach hinten führen. Erst wenn die Sohle
        // frei ist, geht der Fuß mit der Hüfte nach vorn.
        const rand = FIGUR.fuss.loesen, luft = Math.max(0,frei);
        const u = klemme(1-luft/rand,0,1);
        this.stuetze[i].gewicht = u*u*(3-2*u)*gewicht;
        this.stuetze[i].vor = w.ballenVor-tempo*(zeit-Math.sign(zeit)*luft*(1-u));
        if (frei<=0) this.kontakt = this.ruhe = 2 << (2*i);
        else this.hub[i] = gewicht*luft*u*u*tempo*w.abheben;
      }
    } else if (this.cmu) {
      // Die BVH hebt den Ballen beim Abdruck früher als die Sohlen-IK
      // von Auf_Lauf. Im Übergang über die Zehen die Kappe freigeben.
      const seit = (this.phase % .5) * (b.length-1)/(60*zyklen) - laufwert.stand;
      const u = klemme((seit+1/60) / FIGUR.fuss.loesen, 0, 1);
      this.hub[this.phase%1 < .5 ? 0 : 1] = laufwert.sohle*Math.sin(Math.PI*u)**2;
    }
    if (this.clip === 'Kim_Links' || this.clip === 'Kim_Rechts') {
      // Während der Drehung hebt die Ferse ab. Die Kontaktmarken der
      // Aufnahme verlieren dabei den tragenden Ballen (u.a. Bilder 38–46).
      const folge = FIGUR.kimodo.wendeBallen;
      for (let i = 0; i < folge.length; i++) {
        const m = folge[i];
        const bit = this.clip === 'Kim_Links' ? m[2] : 10 - m[2];
        if (nr >= m[0] && nr <= m[1]) this.kontakt |= bit;
        // Die Aufnahme streift im Umsetzen den Boden. Über den freien
        // Teil des Schritts das Knie anziehen, an beiden Enden mit Ruhe.
        const weiter = folge[i + 2];
        if (weiter && t > m[1] && t < weiter[0]) {
          const u = (t - m[1]) / (weiter[0] - m[1]);
          this.hub[bit === 2 ? 0 : 1] = FIGUR.kimodo.wendefreiheit * Math.sin(Math.PI * u) ** 2;
        }
      }
    }
    this.blick = (this.clip === 'Kim_Links' || this.clip === 'Kim_Rechts') ? this.anfahrt + lies(b, t, 3) * this.kehrwinkel / Math.PI : blick;
    this.spuren = bank(this.clip)!.getClip().userData.beinspuren as typeof this.spuren;
    for (let i = 0; i < 2; i++) {
      const m = this.tritt[i], bit = 2 << (2*i), steht = !!(this.kontakt & bit);
      m.bild = -1;
      if (this.cmu) continue;
      // Am vorderen Rand greift der Ballen bereits zwischen den
      // Schlüsseln. Von der ersten belasteten Marke aus weitersuchen.
      let j = steht && !dreht ? Math.ceil(t) : nr;
      for (; j < b.length; j++) {
        let trifft = !!(b[j][2] & bit);
        if (dreht) for (const [von,bis,fuss] of FIGUR.kimodo.wendeBallen) {
          if (j >= von && j <= bis && bit === (this.clip === 'Kim_Links' ? fuss : 10-fuss)) trifft = true;
        }
        if (trifft !== steht) break;
      }
      if (!steht && j === b.length) continue;
      m.bild = Math.min(j,b.length-1);
      const bis = steht && this.clip === 'Kim_Lauf' ? lies(b,Math.min(j+.5,b.length-1),0) : b[m.bild][0];
      const faktor = ds ? tempo*this.dt/ds : this.weite;
      m.weg = Math.max(0,bis-this.weg)*faktor;
      m.winkel = dreht ? this.anfahrt + b[m.bild][3]*this.kehrwinkel/Math.PI : blick;
    }
    const s = Math.sin(this.blick), c = Math.cos(this.blick);
    const vor = -this.ax * s - this.az * c;
    this.rollen = kimodoNeigung(-this.ax * c + this.az * s);
    // Stützphasenmittel der Vorlage abziehen. Im gleichmäßigen Lauf bleiben
    // die natürliche Rumpfvorlage und die Schwingung um das Lot erhalten.
    // Nur ein Anteil davon kippt den Körper: Den Rest leistet beim Menschen der
    // Fuß, der beim Bremsen vor und beim Antritt hinter dem Schwerpunkt aufsetzt.
    const kipp = kimodoNeigung(vor) - lies(b, t, 4) * (1 - this.sprintAnteil);
    this.neigung = kipp * (kipp < 0 ? FIGUR.kimodo.kippZurueck : FIGUR.kimodo.kippVor);
    this.neigung += Math.max(0, hang) * FIGUR.nachschwung.neigung.hang * Math.min(1, tempo / 3);
    return bank(this.clip);
  }
}
