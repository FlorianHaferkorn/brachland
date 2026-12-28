/** D1338/1339 · Ein Schlüssel pro Aufnahmebild. Der Weg ist nach dem
 * Schrittlängenausgleich monoton, auch bei der Rückkehr einer Wende. */
import { BEWEGUNG, GEHEN, RENNEN } from '../spieler/tempo.js';
import { kimodoGrenze, kimodoKraft, kimodoNeigung } from '../spieler/kimodokraft.js';
import { falte, klemme, federSchritt, neueFeder } from './feder.js';
import type { Bewegungsart } from './kette.js';
import { FIGUR, G, GRAD } from './werte.js';

type Marke = [meter: number, phase: number, kontakt: number, drehung: number, lot: number];
type Bahn = readonly Marke[];
type Startspur = {
  weg: number[]; senke: number[]; referenz: [number,number][];
  schwung: {ab:number; auf:number; vor:number; bahn:[number,number][]}[];
};
type Ballenbahn = [vor:number, hoch:number][][];
type Clip = 'Kim_AntrittR' | 'Kim_Antritt' | 'Kim_Anlauf' | 'Kim_Lauf' | 'Kim_Trab' | 'Kim_Auslauf' | 'Kim_AuslaufR' | 'Kim_Links' | 'Kim_Rechts';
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

// Oberer Bezugspunkt der älteren Korrekturen für Stützzeit, Arme und
// Beinwinkel. Die Adressprobe verändert nur das erreichbare Tempo.
const bezug = BEWEGUNG.laufen.rennen.standard;
export class Kimodoschritt {
  constructor(readonly renntempo = RENNEN) {}
  // Die ersten drei Aufsätze stammen aus 143_03. Erst nach ihrem
  // Anschluss die Schleife von 16_45 und 16_46 weiter aufziehen.
  private angepasst = 0;
  get angepassterSprint() { return this.angepasst > 0; }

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
  verzoegert = false;
  ausWende = 0;
  private wendebeginn = false;
  beckenhub = 0;
  readonly stuetze = [0,1].map(()=>({gewicht:0,vor:0,luft:0,glatt:0,hoch:0,weg:0}));
  private laufzeit = 0;
  // Der erste Aufsatz gehört dem entlasteten Fuß. Der
  // tatsächliche Weg nach Kollision führt die Aufnahme.
  startzeit = 0;
  gleichlauf = 0;
  abbruch = 0;
  private dauer = 0;
  private tragend = 0;
  private aufsetzen = 0;
  private rechtsTraegt = true;
  private sprintwunsch = false;
  private startweg = 0;
  private wechselbild = 0;
  aufnahmebild = 0;
  senke = 0;
  kopfnick = 0;
  rate = 1;
  private ausStand = true;
  readonly antritt = [0,1].map(()=>({gewicht:0, u:0, vor:0, hub:0}));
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

  /** Clipuhr in Bildern bei 60 Hz. Die Spielbeschleunigung bleibt
   * unabhängig von der Übertragung auf das Skelett. */
  private spieleAntritt(daten: Startspur, tempo: number) {
    const an=FIGUR.kimodo.antritt;
    if (!this.dt) return;
    this.startweg+=tempo*this.dt;
    const strecke=this.startweg/an.weganteil;
    const w=daten.weg;
    let j=0;
    while(j<w.length-2 && w[j+1]<strecke) j++;
    const vorlauf=an.vorlauf;
    if (!this.aufnahmebild) this.aufnahmebild=vorlauf;
    // Im Vorlauf ist der horizontale Beckenweg kaum auflösbar.
    // Aus s = a·t·(t+dt)/2 (Endtempo je Spielbild) die Aufnahmezeit
    // bestimmen. Danach zählt auch die gemessene Wegkurve der Aufnahme.
    const soll=Math.max(j+(strecke-w[j])/(w[j+1]-w[j]),
      vorlauf+60*(Math.sqrt(2*strecke/an.beschleunigung+this.dt**2/4)-this.dt/2));
    // Unter der Haftgrenze erreicht die Figur den Weg der BVH erst
    // später. Am unteren Taktrand verkürzt sich dann die Schrittlänge.
    this.rate=klemme((soll-this.aufnahmebild)/(60*this.dt),an.rateMin,an.rateMax);
    this.aufnahmebild=Math.min(w.length-1,this.aufnahmebild+60*this.dt*this.rate);
    j=Math.min(Math.floor(this.aufnahmebild),daten.senke.length-2);
    const u=this.aufnahmebild-j;
    const kopf=daten.referenz[j][1]*(1-u)+daten.referenz[j+1][1]*u;
    const ab=daten.schwung[2].auf, bis=daten.schwung[3].auf;
    const aus=klemme((this.aufnahmebild-ab)/(bis-ab),0,1);
    this.kopfnick=(kopf-FIGUR.kimodo.kopf.vorGrad)*GRAD*(1-aus*aus*(3-2*aus));
    this.senke=daten.senke[j]+(daten.senke[j+1]-daten.senke[j])*u;
  }

  /** Nach der Kollision. tempo = wirklicher Weg / dt, einschließlich Zeitlupe.
   * Beim Gegenkurs bleibt die Ausrichtung bis zum Scheitel in der Aufnahme.
   * In genau einem Bild ohne Weg am Scheitel bleibt auch die Pose stehen. */
  pose<T extends Aktion>(bank: (name: Clip) => T | null, frei: boolean, tempo: number, blick: number, bremst: boolean, gangphase = 0,
    sprint?: { tempo: number; dauer: number }, stand?: {aktion:T; zeit:number}, dt = this.dt, landeballen = 0) {
    const warCMU = this.cmu;
    this.cmu = false;
    this.verzoegert = false;
    this.sprintAnteil = 0;
    const ballen = landeballen || this.rollBallen;
    this.rollBallen = 0;
    // Nach kurzem Antippen reicht der Bremsweg nicht für den
    // Auslaufclip. Seine Endpose anfahren und den freien Fuß einholen.
    if (stand && frei && bremst && !ballen && this.startzeit && this.startzeit<=FIGUR.kimodo.antritt.abbruch+1e-8) {
      if (!this.abbruch) {
        this.dauer = Math.max(FIGUR.uebergang.gang,tempo/this.bremse+this.dt);
        this.tragend = this.kontakt;
        // Steht der Aufsatz unmittelbar bevor, auf dem vorderen
        // Ballen abfangen. Der hintere Fuß kann dann nachsetzen.
        if (this.antritt[Number(!this.rechtsTraegt)].u>.85 ||
            this.tragend===10 && this.startzeit>=FIGUR.kimodo.antritt.abbruch-this.dt)
          this.tragend=this.rechtsTraegt ? 2 : 8;
        this.aufsetzen=this.kontakt===0 ? FIGUR.uebergang.gang/2 : 0;
      }
      const nachsetzen = this.tragend===10 ? 0 : FIGUR.uebergang.gang;
      if (this.abbruch<this.dauer+nachsetzen || tempo) {
        this.abbruch+=dt;
        this.clip='Kim_Auslauf';
        this.zeit=stand.zeit;
        this.blick=blick;
        this.neigung=this.rollen=0;
        this.kontakt=this.abbruch<this.aufsetzen ? 0 : this.abbruch>=this.dauer+nachsetzen ? 10 :
          this.abbruch>this.dauer ? 10-this.tragend : this.tragend;
        this.ruhe=this.kontakt;
        this.spuren=undefined;
        for (let i=0;i<2;i++) {
          const plan=this.antritt[i];
          plan.gewicht=1;
          plan.u=nachsetzen && (this.tragend & (2<<(2*i))) ? klemme((this.abbruch-this.dauer)/nachsetzen,0,1)
            : Math.min(1,this.abbruch/this.dauer);
        }
        // Den Schwung erst abbremsen. Sonst verliert die Hand im
        // ersten Bild der Rückkehr ihre gesamte Geschwindigkeit.
        const aus=1-this.abbruch/FIGUR.uebergang.abbruch;
        if (aus>0 && nachsetzen) {
          this.aufnahmebild+=60*dt*this.rate*aus;
          this.zeit=this.aufnahmebild/60;
          return bank(this.rechtsTraegt ? 'Kim_Antritt' : 'Kim_AntrittR');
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
      this.angepasst = 0;
      this.wendebeginn = false;
      this.ausWende = 0;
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
    const ziel = FIGUR.kimodo.sprint;
    if (this.renntempo < bezug && tempo > GEHEN) {
      this.angepasst = this.startzeit && !losgelassen
        ? klemme(this.gleichlauf / FIGUR.uebergang.gang,0,1) : 1;
    } else if (!bremst && !this.gegen) this.angepasst = 0;
    const mischung = this.angepasst**2*(3-2*this.angepasst);
    const anteil = klemme((tempo-GEHEN)/(bezug-GEHEN),0,1);
    let doppelschritt = 0;
    // Die Sprintanforderung wächst bereits mit dem Tempo. Eine
    // Laufspur erst nach der dritten Stütze in derselben Phase starten.
    const anschluss = FIGUR.kimodo.antritt.anschluss;
    const imAntritt = this.startzeit && this.clip==='Kim_Anlauf' &&
      this.aufnahmebild+1e-8 < (bank('Kim_Antritt')!.getClip().userData as Startspur).schwung[2].auf+(this.sprintwunsch ? anschluss.nachlaufSprint : anschluss.nachlauf);
    if (sprint && tempo>GEHEN && imAntritt) this.sprintAnteil=anteil;
    if (sprint && tempo > GEHEN + 1e-6 && !imAntritt) {
      // Erst unterhalb des Lauftempos in die Bremsschritte wechseln.
      // Der Weg je Doppelschritt ändert sich stetig mit dem
      // Sprintanteil, auch beim Loslassen von Shift.
      bremst = false;
      const lauf = bahn(bank, 'Kim_Lauf'), laenge = ende(lauf);
      if (this.clip !== 'Kim_Lauf') {
        // Shift kann schon mitten im Anlauf gedrückt sein.
        const anlauf=this.clip==='Kim_Anlauf' && this.startzeit;
        this.clip = schleife;
        this.weg = einstieg(lauf, this.phase, laenge, 0);
        if (anlauf) this.weg=(this.weg+laenge/2)%laenge;
      }
      this.sprintAnteil = anteil*(1-mischung*(1-ziel.korrektur));
      const basis = laenge/(zyklen || 1);
      const alt = basis+anteil*(sprint.tempo*sprint.dauer-basis);
      doppelschritt = alt+mischung*(basis*(tempo/GEHEN)**ziel.weganteil-alt);
      // Nur die Aufnahme läuft beim Beschleunigen etwas schneller.
      // Weg und Tempo der Figur bleiben bei der Kraft aus lenke().
      if (this.startzeit && !this.gleichlauf) ds*=anschluss.takt;
      ds *= basis/doppelschritt;
      if (losgelassen && this.angepassterSprint && this.bremse>0 && this.dt>0) {
        // Bis zum Auslauf in die nächste Stützmitte von Auf_Lauf
        // bremsen. Integral der Schrittfrequenz v / Doppelschritt
        // über die verbleibende Zeit bis GEHEN bei konstanter Bremse.
        const rate=2-ziel.weganteil;
        const phasen=GEHEN**2*((tempo/GEHEN)**rate-1)/(rate*this.bremse*basis*this.weite);
        const delta=lauf[0][1]+laufwert.mitteKim/24-this.phase-phasen-ds/(2*basis);
        // Beide Füße sind möglich. Den kürzeren Phasenfehler beim
        // Loslassen allmählich aufnehmen und zum Schnitt hin abbauen.
        const bilder=(tempo-GEHEN)/(this.bremse*this.dt);
        const abgleich=klemme((this.renntempo-tempo)/(this.renntempo-GEHEN),0,1);
        const korrektur=basis*(delta-Math.round(2*delta)/2)*Math.min(1,2*abgleich/(bilder+1));
        ds+=klemme(korrektur,-ds,ds);
      }
    }
    // Endgeschwindigkeit je Bild wie in Spieler. Das letzte halbe Rechteck
    // der kontinuierlichen Bremsparabel entfällt.
    const rest = Math.max(0, tempo * tempo / (2 * this.bremse * this.weite) - ds / 2);
    const alt = this.clip;
    const rueck = !losgelassen && Math.abs(this.gegen) + 1e-8 >= FIGUR.kimodo.wendeGrad * GRAD;
    this.verzoegert = losgelassen || rueck;
    this.ausWende = wendet ? FIGUR.uebergang.gang : Math.max(0,this.ausWende-dt);
    if (rueck && !wendet) {
      // Bei exakt entgegengesetztem Wunsch entscheidet der Stützfuß.
      const gerade = Math.abs(this.gegen) > Math.PI - 1e-6;
      const links = gerade ? this.phase % 1 < .5 : this.gegen > 0;
      // Bei 180° passen beide Spiegelungen. Wenn der nächste
      // passende Schritt schon hinter dem Bremsweg liegt, auch die
      // andere Seite prüfen, sobald ein voller Aufnahmeschlüssel
      // (30 Hz) unterhalb der Trabgrenze liegt.
      const seiten=gerade && tempo+this.bremse/30<=.8*GEHEN ? 2 : 1;
      for (let i=0;i<seiten;i++) {
        const name = links !== !!i ? 'Kim_Links' : 'Kim_Rechts', b = bahn(bank, name);
        this.scheitel = Number(bank(name)!.getClip().userData.scheitel);
        const einstiegWeg = einstieg(b, this.phase, this.scheitel, rest + ds);
        if (rest <= this.scheitel - einstiegWeg) {
          this.clip = name; this.anfahrt = blick; this.kehrwinkel = Math.abs(this.gegen); this.kehrt = false;
          this.weg = einstiegWeg;
          break;
        }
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
    // Bei wenig Haftung kann der vierte Aufsatz vor dem Lauftempo
    // kommen. In derselben Phase weiterlaufen, bevor der Clip endet.
    const anlaufEnde = this.startzeit && this.clip==='Kim_Anlauf' &&
      this.aufnahmebild >= (bank('Kim_Antritt')!.getClip().userData as Startspur).schwung[3].auf-1;
    if (!bremst && ((this.clip === 'Kim_Anlauf' && !rueck && (anlaufEnde || !imAntritt && tempo >= (this.startzeit ? 1 : laufwert.ab)*GEHEN-1e-6))
        || ((this.clip === 'Kim_Trab' || this.clip === 'Kim_Lauf') && this.clip !== schleife))) {
      this.clip = schleife;
      const lauf = bahn(bank,schleife);
      this.weg = einstieg(lauf,this.phase,ende(lauf),0);
      // Kim_Sprint hat zwei Doppelschritte wie Auf_Lauf. Für den
      // direkten Sprint am ersten statt am letzten einsteigen, damit
      // das Schwungbein beim Hochlaufen mehr Streckreserve hat.
      if (this.startzeit && alt==='Kim_Anlauf' && schleife==='Kim_Lauf' && this.sprintwunsch)
        this.weg=(this.weg+ende(lauf)/2)%ende(lauf);
    }
    if (!this.clip) return null;
    const start = hybrid && this.ausStand && this.clip === 'Kim_Anlauf';
    if (!this.startzeit) this.startweg=this.aufnahmebild=0;
    if (start || this.startzeit && this.clip==='Kim_Lauf' && !losgelassen) this.startzeit += this.dt;
    else this.startzeit = 0;
    this.gleichlauf = !start && this.startzeit && (this.gleichlauf || tempo>=(this.sprintwunsch ? this.renntempo : GEHEN)-1e-6)
      ? this.gleichlauf+this.dt : 0;
    if (this.gleichlauf>=.45) this.startzeit=this.gleichlauf=0;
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
        let schritt=klemme(ds + (fehlt - ds - rest) * abgleich, 0, fehlt);
        // Beim Eintritt in die Sprintwende bewegen sich die Arme
        // zunächst noch mit dem Schwung des Trabs.
        // Wie im Antritt die Abspielrate begrenzen. Den Rest holt
        // der Wegabgleich bis zum Scheitel nach.
        if (dreht && this.wendebeginn && !bremst) {
          const t=bild(b,this.weg,0)+30*this.dt*FIGUR.kimodo.antritt.rateMax;
          schritt=Math.min(schritt,lies(b,Math.min(t,b.length-1),0)-this.weg);
        }
        this.weg+=schritt;
      }
    } else this.weg += ds;
    this.wendebeginn=dreht && !wendet && alt==='Kim_Trab' && this.sprintwunsch;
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
    const quelle = start ? (this.rechtsTraegt ? 'Kim_Antritt' : 'Kim_AntrittR') : this.clip;
    const daten = this.startzeit ? bank('Kim_Antritt')!.getClip().userData as Startspur : undefined;
    if (daten) {
      this.spieleAntritt(daten,tempo);
      if (start) this.wechselbild=this.aufnahmebild;
    }
    const t = bild(b, this.weg, 0);
    this.cmu = hybrid && this.clip === 'Kim_Lauf';
    this.arm = h.streuung*Math.sin(zeit/h.periode.arm)*(1-this.sprintAnteil);
    this.kopf = h.streuung*Math.sin(zeit/h.periode.kopf)*(1-this.sprintAnteil);
    this.zeit = start ? this.aufnahmebild/60 : t / (this.cmu ? 60 : 30);
    this.phase = lies(b, t, 1);
    this.beckenhub = 0;
    const nr = Math.round(t);
    // Beim Aufsetzen zwischen zwei Schlüsseln nicht auf den nächsten
    // Kontakt aufrunden. Das würde die Ferse zu früh flach ziehen.
    this.kontakt = this.cmu && !b[Math.floor(t)][2] ? 0 : b[nr][2];
    if (start && daten) {
      const m=daten.schwung;
      const i=this.aufnahmebild<m[0].auf ? 0 : this.aufnahmebild<m[1].auf ? 1 : this.aufnahmebild<m[2].auf ? 2 : 3;
      const ab=m[i-1]?.auf ?? 0;
      const x=this.aufnahmebild;
      const schritt=(x-ab)/(m[i].auf-ab);
      const grob=klemme(60*this.dt-1,0,1);
      const {vorlaufSprint,vorlaufLauf,vorlaufGrob}=an.anschluss;
      // Im Sprint liegt der Wechsel schon kurz nach Aufsatz drei.
      // Die Schleife muss gleich mit der passenden Fußphase beginnen.
      const versatz=i===3 ? (this.sprintwunsch ? vorlaufSprint : vorlaufLauf)*(1-grob)+vorlaufGrob*grob : 0;
      this.phase=(this.rechtsTraegt ? .5 : 1)+.5*(i+schritt-versatz*(this.sprintwunsch ? 1 : klemme(schritt*2,0,1))/(m[i].auf-ab));
      this.kontakt=0;
    }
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
      const dauer = doppelschritt*this.weite/tempo;
      // Beim Beschleunigen ist die Hüfte beim frühen Aufsatz noch zu
      // weit hinten. Stützzeit und Flugparabel gemeinsam verschieben.
      // Ein Achtel des Wegunterschieds geht in den kürzeren Vorgriff.
      const spaeter = an.aufschub*klemme((this.startzeit-1.2)/.2,0,1)*klemme(1-this.gleichlauf/.35,0,1);
      const alt = dauer*((1-anteil)*laufwert.stand*60/zyklus+anteil*w.stand*bezug/lang);
      const last = klemme((tempo-GEHEN)/(this.renntempo-GEHEN),0,1);
      const weg = laufwert.stand*GEHEN*(1-last)+w.stuetzweg*last;
      const stand = alt+mischung*(weg/tempo-alt)-spaeter;
      // Beide Clips tragen dieselbe Beckenhöhe. Den linear gelesenen
      // Hub einmal abziehen und durch die Bahn bei Isttempo ersetzen.
      const hub = bank(this.clip)!.getClip().userData.hub as number[];
      const j = Math.min(Math.floor(t),hub.length-2), altHub = hub[j]+(hub[j+1]-hub[j])*(t-j);
      const mitte = phase-spaeter/(2*dauer);
      const seit = Math.abs(mitte-Math.round(2*mitte)/2)*dauer;
      this.beckenhub = (1-mischung)*w.anheben*a+federhub(seit,dauer/2,stand,(1-mischung)*a)-altHub;
      const gewicht = klemme(a/w.binden,0,1);
      this.kontakt = this.ruhe = 0;
      for (let i=0;i<2;i++) {
        const d = mitte-i/2, zeit = (d-Math.round(d))*dauer;
        const frei = Math.abs(zeit)-stand/2;
        // Beim Lösen weiter nach hinten führen. Erst wenn die Sohle
        // frei ist, geht der Fuß mit der Hüfte nach vorn.
        const rand = FIGUR.fuss.loesen+mischung*(w.loesen-FIGUR.fuss.loesen), luft = Math.max(0,frei);
        const u = klemme(1-luft/rand,0,1);
        this.stuetze[i].luft = luft;
        this.stuetze[i].gewicht = u*u*(3-2*u)*gewicht;
        this.stuetze[i].vor = w.ballenVor+mischung*(w.vor-w.ballenVor)-tempo*(zeit+spaeter/8-Math.sign(zeit)*luft*(1-u));
        const f=this.stuetze[i];
        f.glatt=0;
        if (this.startzeit && frei>0) {
          // Erst bei gelöster Sohle zur geglätteten Bahn der Zielclips
          // wechseln. Den Rest der Reichweite als
          // Reserve gegen das Durchstrecken des Knies lassen.
          const bahnen=bank(this.clip)!.getClip().userData.ballenbahn as [Ballenbahn,Ballenbahn];
          const x=bahnen[0][i], y=bahnen[1][i], j=Math.min(Math.floor(t),x.length-1), k=(j+1)%x.length;
          const u=t-j;
          const v=(1-u)*((1-a)*x[j][0]+a*y[j][0])+u*((1-a)*x[k][0]+a*y[k][0]);
          const h=(1-u)*((1-a)*x[j][1]+a*y[j][1])+u*((1-a)*x[k][1]+a*y[k][1]);
          const g=klemme(luft/(.15-.035*a),0,1);
          const anteil=g*g*(3-2*g);
          f.glatt=gewicht*klemme(1-Math.max(0,this.gleichlauf-.35)/.1,0,1);
          // Nach dem Abdruck den Ballen bei höherem Tempo länger
          // nach hinten führen, bevor der Fuß wieder vorzieht.
          const loesen=.97-(.97-anschluss.abdruck)*a*a;
          const stuetze=w.ballenVor-tempo*(zeit+spaeter/8-Math.sign(zeit)*luft*g*(zeit<0 ? .9 : loesen));
          f.weg=v*anschluss.reichweite*anteil+(1-anteil)*stuetze;
          // Vor dem schnellen Aufsatz die Sohle schon zurückziehen.
          if (zeit<0) f.weg-=an.rueckzug*Math.max(0,tempo-an.rueckzugAb)*luft*Math.exp(-luft/an.rueckzugZeit);
          if(this.startzeit<an.ersteStuetzeBis && zeit<0) f.weg-=an.sprintreserve*(1-anteil);
          f.hoch=h;
        }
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
    if (start && daten) {
      // Den letzten Teil des Drehwegs schon im ersten Schritt übernehmen.
      const u=klemme(this.aufnahmebild/daten.schwung[0].auf,0,1);
      this.blick+=falte(this.richtung-blick)*u*u*(3-2*u);
    }
    // Die Bahn enthält den gemessenen Weganteil des Ballens und
    // seine freie Höhe. Nur den Zielort auf den Spielweg umrechnen.
    for (let i=0;i<2;i++) {
      const plan=this.antritt[i], bild=this.aufnahmebild;
      plan.gewicht=0;
      if (!daten) continue;
      const seite=this.rechtsTraegt ? i : 1-i;
      const nr=seite+(bild>daten.schwung[seite+2].ab ? 2 : 0);
      const {ab,auf,vor,bahn}=daten.schwung[nr];
      const loesen=ab+(nr===2 ? an.versatz : 0);
      const frei=bild>loesen && bild+1e-8<auf;
      const t=klemme(bild-loesen,0,bahn.length-1), j=Math.min(Math.floor(t),bahn.length-2);
      plan.u=bahn[j][0]+(bahn[j+1][0]-bahn[j][0])*(t-j);
      plan.hub=frei ? bahn[j][1]+(bahn[j+1][1]-bahn[j][1])*(t-j) : 0;
      // Beim Abheben den Abdruck in der Welt fixieren. Bis zur
      // nächsten Auflage fehlt nur der Rest des aufgenommenen Wegs.
      plan.vor=daten.weg[auf]*an.weganteil-this.startweg+
        (vor+(nr===0 ? an.vorgriff : 0))*this.weite;
      // Der tragende Fuß bleibt bis zum Abrollen gebunden. Die
      // freie Seite blendet bereits ab dem dritten Aufsatz über.
      const von=daten.schwung[2].auf+(seite ? 0 : an.stand);
      const blendstart=seite && this.sprintwunsch ? Math.min(this.wechselbild,daten.schwung[3].auf-1) : von;
      // Den vierten Aufsatz nur einmal ausführen. Beim Sprint
      // übernimmt schon die Zielschleife die letzte Stützphase.
      const bis=daten.schwung[3].auf-.5-(this.sprintwunsch && seite ? anschluss.aufsatzSprint : 0);
      const u=bis<=blendstart ? 1 : klemme((bild-blendstart)/(bis-blendstart),0,1);
      plan.gewicht=1-u*u*(3-2*u);
      if (!plan.gewicht || nr===3 && !start) continue;
      this.kontakt &= ~(3<<(2*i));
      if (!frei && bild<=von) this.kontakt |= 2<<(2*i);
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
      this.neigung = 0; // Die Aufnahme enthält bereits die ganze Vorlage.
    }
    return bank(quelle);
  }
}
