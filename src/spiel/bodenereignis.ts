/**
 * BRACHLAND — Bodenereignisse (D579): Fussaufsatz, Rolle, Landung und Abbremsen einer Figur, je mit Ort, Richtung und
 * **Stärke nach Physik** (D398). Renderfrei; die Szene meldet Bewegung und Aufsätze, `scenes/Bodenwirkung.tsx` holt
 * die Ereignisse ab und macht sie hör- und sichtbar.
 *
 * Stärke = √(Masse / Bezugsmasse) · v / v_Bezug — Schalldruck wächst mit der Wurzel der Aufprallenergie ½ m v².
 *  * Schritt: v = Aufsetzgeschwindigkeit des Fusses ≈ grund + jeTempo · Lauftempo.
 *  * Landung: v = √(2 g h) aus der Fallhöhe (D412 `fallhoeheAus`).
 *  * Rolle: v = Lauftempo beim Abrollen.  * Abbremsen: v = abgebautes Tempo.
 *
 * Quelle der Schritte: die Fuss-IK von D457 (`Koerperfein` meldet den Aufsatz der Sohle, `figurfein`); läuft sie
 * nicht oder meldet sie nichts, zählt die zurückgelegte Strecke nach Schrittlänge über Tempo.
 */
import ROH from '../../content/bodenwirkung.json';
import type { Bodenwirkung } from '../data/schema.js';
import { einstellungen } from './einstellungen.js';

/** Geprüft von `npm run validate`. */
export const BODENWIRKUNG = ROH as unknown as Bodenwirkung;

export type BodenArt = 'schritt' | 'rolle' | 'landung' | 'bremsen';
export interface Bodenereignis {
  art: BodenArt;
  x: number; z: number;
  /** Blickrichtung (Gier, rad) — für den Abdruck. */
  richtung: number;
  staerke: number;
  /** Masse der Figur (kg) — tiefer und schwerer klingt, was schwerer ist. */
  masse: number;
  /** 0 links, 1 rechts; −1 unbekannt. */
  bein: number;
}

const G = 9.81;
const begrenze = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

/** Stärke eines Ereignisses; `groesse` ist Tempo (m/s) bzw. bei der Landung die Fallhöhe (m). */
export function staerkeVon(art: BodenArt, groesse: number, masse: number, w: Bodenwirkung['staerke'] = BODENWIRKUNG.staerke): number {
  const m = Math.sqrt(Math.max(0, masse) / w.masseBezug);
  let v: number, bezug: number;
  switch (art) {
    case 'schritt': v = w.fuss.grund + w.fuss.jeTempo * Math.max(0, groesse); bezug = w.fuss.bezug; break;
    case 'landung': v = Math.sqrt(2 * G * Math.max(0, groesse)); bezug = w.landungBezug; break;
    case 'rolle': v = Math.max(0, groesse); bezug = w.rolleBezug; break;
    default: v = Math.max(0, groesse); bezug = w.bremsenBezug;
  }
  return begrenze(m * v / bezug, w.min, w.max);
}

/** Schrittlänge (m) bei Tempo (m/s), linear zwischen den Stützstellen. */
export function schrittlaenge(tempo: number, tabelle: readonly (readonly [number, number])[] = BODENWIRKUNG.ereignis.schrittlaenge): number {
  if (tempo <= tabelle[0][0]) return tabelle[0][1];
  for (let i = 1; i < tabelle.length; i++) {
    const [t1, l1] = tabelle[i];
    if (tempo <= t1) { const [t0, l0] = tabelle[i - 1]; return l0 + (l1 - l0) * (tempo - t0) / (t1 - t0); }
  }
  return tabelle[tabelle.length - 1][1];
}

/** Alle Ereignisse dieses Bildes; `Bodenwirkung.tsx` leert die Liste. Höchstens 64 (Schutz gegen Aufstau). */
export const WARTESCHLANGE: Bodenereignis[] = [];
/** Messhilfe (`window.__bodenwirkung.quellen`): woher die Schritte kamen — Fuss-IK oder Strecke. */
export const QUELLEN = { ik: 0, strecke: 0 };
function melde(e: Bodenereignis): void {
  if (!bodenwirkungAn()) return;
  if (WARTESCHLANGE.length >= 64) WARTESCHLANGE.shift();
  WARTESCHLANGE.push(e);
}

/** Je Figur einer: zählt Strecke, merkt Tempo, erkennt Abbremsen, meldet Ereignisse. */
export class Bodenmelder {
  private strecke = 0;
  private bein = 0;
  private ikZuletzt = -Infinity;
  private uhr = 0;
  private tempo = 0;
  /** Verlauf für das Abbremsen: (Zeit, Tempo) der letzten Bilder. */
  private verlauf: { t: number; v: number }[] = [];
  private gebremst = -Infinity;
  constructor(public masse: number, private w: Bodenwirkung = BODENWIRKUNG) {}

  /** Je Bild aus der Bewegung. `amBoden` false (Sprung, Schwimmen, Klettern, Sattel) zählt keine Schritte. */
  bewegung(x: number, z: number, tempo: number, richtung: number, amBoden: boolean, dt: number): void {
    this.uhr += dt; this.tempo = tempo;
    const e = this.w.ereignis;
    if (!amBoden) { this.strecke = 0; this.verlauf.length = 0; return; }
    // Abbremsen: von ≥ ab auf < auf binnen `binnen` s, höchstens einmal je `binnen`.
    this.verlauf.push({ t: this.uhr, v: tempo });
    while (this.verlauf.length && this.verlauf[0].t < this.uhr - e.bremsen.binnen) this.verlauf.shift();
    if (tempo < e.bremsen.auf && this.uhr - this.gebremst > e.bremsen.binnen) {
      let hoechst = 0;
      for (const p of this.verlauf) hoechst = Math.max(hoechst, p.v);
      if (hoechst >= e.bremsen.ab) {
        this.gebremst = this.uhr; this.verlauf.length = 0;
        melde({ art: 'bremsen', x, z, richtung, staerke: staerkeVon('bremsen', hoechst - tempo, this.masse, this.w.staerke), masse: this.masse, bein: -1 });
      }
    }
    if (this.uhr - this.ikZuletzt < e.ikGilt) { this.strecke = 0; return; }
    if (tempo < e.tempoMin) { this.strecke = 0; return; }
    this.strecke += tempo * dt;
    const l = schrittlaenge(tempo, e.schrittlaenge);
    if (this.strecke >= l) {
      this.strecke -= l;
      this.bein ^= 1;
      // Ohne IK: der Fuss liegt eine halbe Spurbreite (rund 9 cm) neben der Mitte.
      const seite = this.bein ? -0.09 : 0.09;
      QUELLEN.strecke++;
      melde({ art: 'schritt', x: x + Math.cos(richtung) * seite, z: z - Math.sin(richtung) * seite, richtung,
        staerke: staerkeVon('schritt', tempo, this.masse, this.w.staerke), masse: this.masse, bein: this.bein });
    }
  }
  /** Sohle hat aufgesetzt (Fuss-IK, D457). */
  aufsatz(x: number, z: number, richtung: number, bein: number): void {
    this.ikZuletzt = this.uhr;
    if (this.tempo < this.w.ereignis.tempoMin) return;
    QUELLEN.ik++;
    melde({ art: 'schritt', x, z, richtung, staerke: staerkeVon('schritt', this.tempo, this.masse, this.w.staerke), masse: this.masse, bein });
  }
  landung(x: number, z: number, fallhoehe: number, richtung: number): void {
    if (fallhoehe < this.w.ereignis.landungAb) return;
    this.strecke = 0;
    melde({ art: 'landung', x, z, richtung, staerke: staerkeVon('landung', fallhoehe, this.masse, this.w.staerke), masse: this.masse, bein: -1 });
  }
  rolle(x: number, z: number, tempo: number, richtung: number): void {
    this.strecke = 0;
    melde({ art: 'rolle', x, z, richtung, staerke: staerkeVon('rolle', Math.max(tempo, 1.5), this.masse, this.w.staerke), masse: this.masse, bein: -1 });
  }
}

// ---------------------------------------------------------------- Schalter

let stand: boolean | null = null;
/** Einstellung `bodenwirkung` (Adresse `?bodenwirkung=0`). Aus: keine Ereignisse, kein Ton, kein Effekt. */
export function bodenwirkungAn(): boolean {
  if (stand === null) {
    const e = einstellungen();
    stand = e.wert('bodenwirkung') !== false;
    e.abonniere('bodenwirkung', (_id, w) => { stand = w !== false; if (!stand) WARTESCHLANGE.length = 0; });
  }
  return stand;
}
/** Nur für Tests: Schalter fest setzen (null = wieder aus den Einstellungen). */
export function setzeBodenwirkung(an: boolean | null): void { stand = an; }

/** Die Spielfigur (Masse `staerke.spielfigurMasse`). `RegionsSzene` meldet Bewegung, Landung, Rolle und IK-Aufsätze. */
export const SPIELER_BODEN = new Bodenmelder(BODENWIRKUNG.staerke.spielfigurMasse);
