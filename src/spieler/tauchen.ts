/** D411. Wirkliches Schwimmen und Tauchen mit Ausrüstung, Flaschenluft und realem Wasserlot. */
import { PHYSIK, PHYSIK_AKTIV } from '../engine/physik.js';
import { BEWEGUNG } from './tempo.js';

const TAUCHEN = BEWEGUNG.tauchen;
export const TAUCHLUFT_MAX = TAUCHEN.flascheLiter * (TAUCHEN.fuelldruckBar - TAUCHEN.reserveBar);
// Für den lokalen Auf- und Abstieg den unskalierten Wert des vorhandenen Tauchtempos verwenden.
const SENKRECHT = TAUCHEN.tempo / TAUCHEN.zeitfaktor;
const LITER_PRO_SEKUNDE = TAUCHEN.verbrauchArbeit * TAUCHEN.zeitfaktor / 60;

export interface Tauchluft {
  liter: number;
  /** Trennt eine bestätigte Füllung von davor eingereihten Positionsaufträgen. */
  fuellung: number;
}

export function neueTauchluft(alt?: Tauchluft): Tauchluft {
  return {
    liter: alt && Number.isFinite(alt.liter) ? Math.min(TAUCHLUFT_MAX, Math.max(0, alt.liter)) : TAUCHLUFT_MAX,
    fuellung: alt && Number.isSafeInteger(alt.fuellung) && alt.fuellung >= 0 ? alt.fuellung : 0,
  };
}

/** Nur für die vorbereitete Paar-Schreibung einer gültigen Zufluchtsrast. */
export function fuelleTauchluft(luft?: Tauchluft): Tauchluft {
  const alt = neueTauchluft(luft);
  return { liter: TAUCHLUFT_MAX, fuellung: alt.fuellung + 1 };
}

export function bestaetigteTauchluft(angefragt: Tauchluft | undefined, bestaetigt: Tauchluft | undefined): Tauchluft | undefined {
  return bestaetigt && bestaetigt.fuellung > (angefragt?.fuellung ?? -1) ? bestaetigt : angefragt;
}

export interface Tauchlot {
  sohle: number;
  /** Höhe des Figurenankers beim Atmen an der Oberfläche. */
  schwimmY: number;
}

/** Nur vorhandenes tiefes Wasser mit plausibler lokaler Sohle und Oberfläche. */
export function tauchlot(sohle: number, spiegel: number, tiefe: number, schwimmenAb: number, tiefgang: number): Tauchlot | null {
  if (![sohle, spiegel, tiefe, schwimmenAb, tiefgang].every(Number.isFinite)
      || schwimmenAb <= 0 || tiefgang < 0 || Math.min(tiefe, spiegel - sohle) < schwimmenAb
      || spiegel - tiefgang <= sohle) return null;
  return { sohle, schwimmY: spiegel - tiefgang };
}

/** Offene LOD0-Quellen auflösen, solange der gespeicherte X/Z-Punkt gehalten wird. */
export function tauchstartSchritt(bewegt: boolean, y: number, lot: Tauchlot | null | undefined):
  { stehtAn: boolean; y: number } {
  if (bewegt) return { stehtAn: false, y };
  if (lot === undefined) return { stehtAn: true, y };
  return { stehtAn: false, y: lot?.schwimmY ?? y };
}

/** Tauchfahrt darf weder in eine Sohle hinein noch waagerecht aus dem Wasser springen. */
export function tauchschrittFrei(lot: Tauchlot | null, y: number): boolean {
  return !!lot && y >= lot.sohle && y <= lot.schwimmY;
}

/** Eine fehlende Zielkachel stoppt den Querschritt wie ein Ufer, löst aber keinen Aufstieg aus. */
export function tauchschrittGrenze(lot: Tauchlot | null | undefined, y: number): 'unbekannt' | 'ufer' | null {
  if (lot === undefined) return 'unbekannt';
  return tauchschrittFrei(lot, y) ? null : 'ufer';
}

export type Tauchlage = Tauchgang['modus'] | 'land' | 'loslassen';

export interface Tauchgang {
  modus: 'oberflaeche' | 'taucht' | 'aufstieg';
  bereit: boolean;
  luft: Tauchluft;
}

export function neuerTauchgang(luft?: Tauchluft): Tauchgang {
  return { modus: 'oberflaeche', bereit: false, luft: neueTauchluft(luft) };
}

/** Druckverhältnis zu 1 bar Bezugsdruck der Flaschenliter, Süßwasser. */
export function druckverhaeltnis(tiefe: number): number {
  return 1 + PHYSIK.wasserdichte * PHYSIK.schwerkraft * tiefe / 100000;
}

function luftbedarf(d0: number, d1: number, dt: number): number {
  if (PHYSIK_AKTIV) return LITER_PRO_SEKUNDE * druckverhaeltnis((d0 + d1) / 2) * dt;
  return LITER_PRO_SEKUNDE * (1 + (d0 + d1) / 20) * dt;
}

function aufstiegsluft(tiefe: number): number {
  return luftbedarf(tiefe, 0, tiefe / SENKRECHT);
}

/**
 * Bilanziert nur Flaschenatmung unter der belegten Wasserlinie. Abtauchen durch
 * frischen Halt an der Oberfläche; Loslassen, Ufer oder die Aufstiegsreserve
 * beenden den Abstieg. Die Aufstiegsreserve schützt die nutzbaren 300 l,
 * ohne die getrennte Flaschenreserve aus den Bewegungsdaten anzubrechen.
 */
export function tauchgangSchritt(alt: Tauchgang, y: number, dt: number, lot: Tauchlot | null | undefined, abtauchen: boolean):
  { gang: Tauchgang; y: number } {
  // Eine noch nicht veröffentlichte Quelle bestätigt weder Ufer noch Wasser.
  if (lot === undefined) return { gang: alt, y };
  if (!lot) return { gang: alt.modus === 'oberflaeche' && !alt.bereit ? alt : neuerTauchgang(alt.luft), y };
  if (!(dt > 0)) return { gang: alt, y };
  const tiefe = lot.schwimmY - y;
  if (tiefe < 0 || (tiefe > 0 && alt.modus === 'oberflaeche')) {
    // Die Füße können beim Übergang vom Waten noch unter der Schwimmhöhe
    // liegen. Erst ein begonnener Tauchgang verbraucht beim Aufsteigen Luft.
    const schritt = SENKRECHT * dt;
    const anOberflaeche = Math.abs(tiefe) <= schritt;
    const naechstesY = anOberflaeche ? lot.schwimmY : y + Math.sign(tiefe) * schritt;
    return { gang: { modus: 'oberflaeche', bereit: !abtauchen && anOberflaeche, luft: alt.luft }, y: naechstesY };
  }
  const unten = tiefe > 0;
  if (!unten && !abtauchen) return { gang: { modus: 'oberflaeche', bereit: true, luft: alt.luft }, y };

  if (abtauchen && (alt.bereit || alt.modus === 'taucht') && y >= lot.sohle) {
    const naechstesY = Math.max(lot.sohle, y - SENKRECHT * dt);
    const naechsteTiefe = lot.schwimmY - naechstesY;
    // Beim Erreichen der Sohle gilt für den Rest des Schritts der volle Druck.
    const sinkzeit = PHYSIK_AKTIV ? Math.min(dt, (naechsteTiefe - tiefe) / SENKRECHT) : dt;
    const bedarf = luftbedarf(tiefe, naechsteTiefe, sinkzeit)
      + (sinkzeit < dt ? luftbedarf(naechsteTiefe, naechsteTiefe, dt - sinkzeit) : 0);
    if (naechsteTiefe > 0 && alt.luft.liter >= bedarf + aufstiegsluft(naechsteTiefe)) {
      return { gang: { modus: 'taucht', bereit: false, luft: { ...alt.luft, liter: alt.luft.liter - bedarf } }, y: naechstesY };
    }
  }

  if (!unten) return { gang: { modus: 'oberflaeche', bereit: false, luft: alt.luft }, y };
  const nass = Math.min(dt, tiefe / SENKRECHT);
  const naechstesY = nass < dt ? lot.schwimmY : Math.min(lot.schwimmY, y + SENKRECHT * nass);
  const liter = Math.max(0, alt.luft.liter - luftbedarf(tiefe, lot.schwimmY - naechstesY, nass));
  return {
    gang: { modus: naechstesY < lot.schwimmY ? 'aufstieg' : 'oberflaeche', bereit: false, luft: { ...alt.luft, liter } },
    y: naechstesY,
  };
}

/** D411. An der Oberfläche trägt der Anzug die lange Strecke. Die Luft bleibt für Abstiege. */
export function schwimmtempo(mitTauchzeug: boolean, grundtempo: number, ausgeruht: boolean): number {
  return mitTauchzeug ? TAUCHEN.tempo : grundtempo * (ausgeruht ? 1 : 0.45);
}
