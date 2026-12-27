/** D1338/1339 · Ein Schlüssel pro Aufnahmebild. Der Weg ist nach dem
 * Schrittlängenausgleich monoton, auch bei der Rückkehr einer Wende. */
import { GEHEN, RENNEN } from '../spieler/tempo.js';
import { kimodoGrenze, kimodoKraft, kimodoNeigung } from '../spieler/kimodokraft.js';
import { falte, klemme, federSchritt, neueFeder } from './feder.js';
import type { Bewegungsart } from './kette.js';
import { FIGUR, G, GRAD } from './werte.js';

type Marke = [meter: number, phase: number, kontakt: number, drehung: number, lot: number];
type Bahn = readonly Marke[];
type Clip = 'Kim_Antritt' | 'Kim_Anlauf' | 'Kim_Lauf' | 'Kim_Trab' | 'Kim_Auslauf' | 'Kim_AuslaufR' | 'Kim_Links' | 'Kim_Rechts';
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
  readonly stuetze = [0,1].map(()=>({gewicht:0,vor:0,luft:0}));
  private laufzeit = 0;
  // Der erste Aufsatz gehört dem entlasteten Fuß. Die Zeit läuft
  // unabhängig von den ersten wenigen Zentimetern der Wegtabelle.
  startzeit = 0;
  gleichlauf = 0;
  abbruch = 0;
  private dauer = 0;
  private tragend = 0;
  private rechtsTraegt = true;
  private sprintwunsch = false;
  private readonly schrittdauer = 60/FIGUR.kimodo.antritt.takt;
  private ausStand = true;
  readonly antritt = [0,1].map(()=>({gewicht:0, u:0, vor:0, hub:0, ferse:0}));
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

  /** Im Kampf ohne Ziel und im Aufsetzbild gibt die Szene den Weg
   * direkt vor. Nur die Clipuhr und die Richtung übernehmen. */
  folgeWeg(dt: number, richtung: number) {
    this.dt = dt;
    this.richtung = richtung;
    this.ax = this.az = this.gegen = 0;
    this.bremse = kimodoGrenze(true, false, false);
  }

  /** Vor der Kollision. Kraft und gewünschte Richtung gehören zur selben Eingabe. */
  lenke(lauf: {x: number; z: number}, vx: number, vz: number, dt: number, nass: boolean, lose: boolean) {
    const {x, z} = lauf;
    // Auch mit Shift erst im nächsten Schritt über Lauftempo beschleunigen.
    if (this.rollBallen) {
      const f = GEHEN / Math.max(GEHEN, Math.hypot(vx, vz));
      vx *= f; vz *= f;
    }
    this.sprintwunsch = Math.hypot(vx,vz)>GEHEN+1e-6;
    this.gegen = x || z ? falte(Math.atan2(-vx, -vz) - Math.atan2(-x, -z)) : 0;
    this.bremse = kimodoGrenze(true, nass, lose);
    this.dt = dt;
    kimodoKraft(lauf, vx, vz, dt, nass, lose);
    if (lauf.x || lauf.z) this.richtung = Math.atan2(-lauf.x, -lauf.z);
    this.ax = dt ? (lauf.x - x) / dt : 0;
    this.az = dt ? (lauf.z - z) / dt : 0;
  }

  /** Im freien Stand ruht auch die Wegsteuerung. Die Clipzeit
   * zwischen den beiden Lastwechseln kennzeichnet die tragende Seite. */
  merkeStand(zeit: number) {
    this.ausStand = true;
    this.rechtsTraegt = zeit>.5 && zeit<1.5;
  }

  /** Nach der Kollision. tempo = wirklicher Weg / dt, einschließlich Zeitlupe.
   * Beim Gegenkurs bleibt die Ausrichtung bis zum Scheitel in der Aufnahme.
   * In genau einem Bild ohne Weg am Scheitel bleibt auch die Pose stehen. */
  pose<T extends Aktion>(bank: (name: Clip) => T | null, frei: boolean, tempo: number, blick: number, bremst: boolean, gangphase = 0,
    sprint?: { tempo: number; dauer: number }, stand?: {aktion:T; zeit:number}, dt = this.dt, landeballen = 0) {
    const warCMU = this.cmu;
    this.cmu = false;
    this.sprintAnteil = 0;
    const ballen = landeballen || this.rollBallen;
    this.rollBallen = 0;
    // Nach kurzem Antippen reicht der Bremsweg nicht für den
    // Auslaufclip. Seine Endpose anfahren und den freien Fuß einholen.
    if (stand && frei && bremst && !ballen && this.startzeit && this.startzeit<=this.schrittdauer+1e-8) {
      if (!this.abbruch) {
        this.dauer = Math.max(FIGUR.uebergang.gang,tempo/this.bremse+this.dt);
        this.tragend = this.kontakt;
        if (this.tragend===10 && this.startzeit>=this.schrittdauer-this.dt) this.tragend=this.rechtsTraegt ? 2 : 8;
      }
      const nachsetzen = this.tragend===10 ? 0 : FIGUR.uebergang.gang;
      if (this.abbruch<this.dauer+nachsetzen || tempo) {
        this.abbruch+=dt;
        this.clip='Kim_Auslauf';
        this.zeit=stand.zeit;
        this.blick=blick;
        this.neigung=this.rollen=0;
        this.kontakt=this.abbruch>=this.dauer+nachsetzen ? 10 :
          this.abbruch>this.dauer ? 10-this.tragend : this.tragend;
        this.ruhe=this.kontakt;
        this.spuren=undefined;
        for (let i=0;i<2;i++) {
          const plan=this.antritt[i];
          plan.gewicht=1;
          plan.u=nachsetzen && (this.tragend & (2<<(2*i))) ? klemme((this.abbruch-this.dauer)/nachsetzen,0,1)
            : Math.min(1,this.abbruch/this.dauer);
        }
        return stand.aktion;
      }
    }
    if (this.abbruch && !bremst) {
      this.clip = null;
      this.startzeit = 0;
    }
    this.abbruch=0;
    const wendet = this.clip === 'Kim_Links' || this.clip === 'Kim_Rechts';
    if (!frei || (!sprint && tempo > GEHEN + 1e-6) || (!tempo && (!wendet || bremst))) {
      this.ausStand = !tempo && bremst;
      this.startzeit = this.gleichlauf = 0;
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
      if (this.startzeit && alt==='Kim_Anlauf' && schleife==='Kim_Lauf') this.weg %= ende(lauf);
      else this.weg = einstieg(lauf,this.phase,ende(lauf),0);
    }
    if (!this.clip) return null;
    const start = hybrid && this.ausStand && this.clip === 'Kim_Anlauf';
    if (start || this.startzeit && this.clip==='Kim_Lauf' && !losgelassen) this.startzeit += this.dt;
    else this.startzeit = 0;
    this.gleichlauf = this.startzeit && (this.gleichlauf || tempo>=(this.sprintwunsch ? RENNEN : GEHEN)-1e-6)
      ? this.gleichlauf+this.dt : 0;
    if (this.gleichlauf>=.45 && this.startzeit>=5*this.schrittdauer) this.startzeit=this.gleichlauf=0;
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
    if (!start && !bremst && this.weg >= ende(b)) {
      const ueber = this.weg - ende(b);
      this.clip = schleife;
      const lauf = bahn(bank, this.clip);
      // Wie beim Antritt in den letzten passenden Doppelschritt einsteigen.
      // Beim Umlauf selbst unmittelbar hinter der geschlossenen Naht lesen.
      this.weg = b === lauf ? ueber % ende(lauf)
        : (einstieg(lauf,b[b.length-1][1],ende(lauf),0) + ueber) % ende(lauf);
      b = lauf;
    }
    const an = FIGUR.kimodo.antritt;
    if (start) {
      // Eine durchgehende Pose vom Antritt bis zum Sprint. Vor dem
      // Lauftempo ändert sich die Schrittlänge statt der Frequenz.
      b = bahn(bank,'Kim_Lauf');
      const hoch = klemme(this.startzeit/FIGUR.uebergang.gang,0,1);
      const zeit = this.startzeit+FIGUR.uebergang.gang*(1-hoch)**2/2;
      const phase = (zeit-this.schrittdauer-an.verzug-an.bogen*Math.sin(Math.PI*Math.min(1,this.startzeit))**2)/(2*this.schrittdauer) + (this.rechtsTraegt ? 1 : .5);
      const p = phase + zyklen*Math.ceil((b[0][1]-phase)/zyklen);
      this.weg = lies(b,bild(b,p,1),0);
    }
    const t = bild(b, this.weg, 0);
    this.cmu = hybrid && this.clip === 'Kim_Lauf';
    this.arm = h.streuung*Math.sin(zeit/h.periode.arm)*(1-this.sprintAnteil);
    this.kopf = h.streuung*Math.sin(zeit/h.periode.kopf)*(1-this.sprintAnteil);
    this.zeit = t / (this.cmu || start ? 60 : 30);
    this.phase = lies(b, t, 1);
    this.beckenhub = 0;
    const nr = Math.round(t);
    // Beim Aufsetzen zwischen zwei Schlüsseln nicht auf den nächsten
    // Kontakt aufrunden. Das würde die Ferse zu früh flach ziehen.
    this.kontakt = this.cmu && !b[Math.floor(t)][2] ? 0 : b[nr][2];
    const quelle = start ? 'Kim_Antritt' : this.clip;
    const ruhe = bank(quelle)!.getClip().userData.ruhe as number[] | undefined;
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
      // Beim Beschleunigen ist die Hüfte beim frühen Aufsatz noch zu
      // weit hinten. Stützzeit und Flugparabel gemeinsam verschieben.
      // Ein Achtel des Wegunterschieds geht in den kürzeren Vorgriff.
      const spaeter = an.aufschub*klemme((this.startzeit-3*this.schrittdauer)/.2,0,1)*klemme(1-this.gleichlauf/.1,0,1);
      const stand = dauer*((1-a)*laufwert.stand*60/zyklus+a*w.stand*RENNEN/lang)-spaeter;
      // Beide Clips tragen dieselbe Beckenhöhe. Den linear gelesenen
      // Hub einmal abziehen und durch die Bahn bei Isttempo ersetzen.
      const hub = bank(this.clip)!.getClip().userData.hub as number[];
      const j = Math.min(Math.floor(t),hub.length-2), altHub = hub[j]+(hub[j+1]-hub[j])*(t-j);
      const mitte = phase-spaeter/(2*dauer);
      const seit = Math.abs(mitte-Math.round(2*mitte)/2)*dauer;
      this.beckenhub = w.anheben*a+federhub(seit,dauer/2,stand,a)-altHub;
      const gewicht = klemme(a/w.binden,0,1);
      this.kontakt = this.ruhe = 0;
      for (let i=0;i<2;i++) {
        const d = mitte-i/2, zeit = (d-Math.round(d))*dauer;
        const frei = Math.abs(zeit)-stand/2;
        // Beim Lösen weiter nach hinten führen. Erst wenn die Sohle
        // frei ist, geht der Fuß mit der Hüfte nach vorn.
        const rand = FIGUR.fuss.loesen, luft = Math.max(0,frei);
        const u = klemme(1-luft/rand,0,1);
        this.stuetze[i].luft = luft;
        this.stuetze[i].gewicht = u*u*(3-2*u)*gewicht;
        this.stuetze[i].vor = w.ballenVor-tempo*(zeit+spaeter/8-Math.sign(zeit)*luft*(1-u));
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
    // Ab dem vierten Schritt geht jede Seite während des Schwungs
    // zur Wegtabelle zurück. Im Kontakt bleibt die Weltposition fest.
    for (let i=0;i<2;i++) {
      const plan = this.antritt[i], zeit = this.startzeit;
      plan.gewicht = 0;
      if (!zeit) continue;
      const seite = this.rechtsTraegt ? i : 1-i;
      const vierter = an.abdruck[3]+this.schrittdauer;
      const nr = !seite && zeit>vierter ? 4 : seite + (zeit>an.abdruck[seite+2] ? 2 : 0);
      const ab = an.abdruck[nr] ?? vierter, bis = (nr+1)*this.schrittdauer;
      const u = plan.u = klemme((zeit-ab)/(bis-ab),0,1);
      const frei = zeit>ab && zeit<bis-1e-8;
      const bit = 2<<(2*i);
      if (nr>=3) {
        const f = klemme(nr===3 ? (u-.27)/.56 : u/.5,0,1);
        plan.gewicht = 1-f*f*(3-2*f);
        if (!plan.gewicht) continue;
      } else plan.gewicht = 1;
      this.kontakt &= ~(3<<(2*i));
      if (!frei && nr<3) this.kontakt |= bit;
      // Vorschau mit derselben Endgeschwindigkeit je Zeitschritt wie
      // lenke(). Bei geradem Antritt bleibt der Zielpunkt in der Welt.
      const rest = Math.max(0,bis-zeit);
      const a = Math.hypot(this.ax,this.az);
      plan.vor = rest*(tempo+a*(rest+this.dt)/2)+(an.vor[nr] ?? an.vor[2]);
      const naechster = an.abdruck[nr+2] ?? vierter;
      const ende = zeit>bis ? naechster : ab;
      const d = (zeit-ende)/this.schrittdauer;
      plan.ferse = (nr || zeit>bis ? 1 : 0)*Math.cos(Math.PI*klemme((d-.14)/1.24,-.5,.5))**2;
      plan.hub = (an.frei[nr] ?? an.frei[2])*Math.sin(Math.PI*u)**2;
    }
    this.spuren = bank(quelle)!.getClip().userData.beinspuren as typeof this.spuren;
    for (let i = 0; i < 2; i++) {
      const m = this.tritt[i], bit = 2 << (2*i), steht = !!(this.kontakt & bit);
      m.bild = -1;
      if (this.cmu || start) continue;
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
    if (start) {
      const faktor = this.sprintwunsch ? FIGUR.kimodo.kippVor : FIGUR.kimodo.kippVor*.75;
      this.neigung = kimodoNeigung(vor)*faktor*(1-.5*klemme(this.startzeit,0,1));
    }
    return bank(quelle);
  }
}
