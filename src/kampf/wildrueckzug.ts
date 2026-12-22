/** G-144. Bestätigt räumlichen Verlust eines einzelnen freilaufenden Tiers. */
import { GEGNER_KI, ZIELEN, type Kaempfer, type Kampfwelt } from './echtzeit.js';

/** Zeit, in der Abstand und Kampfzustand über mehrere aktive Bilder bestätigt bleiben. */
const BESTAETIGUNG_S = 1;
/** Obergrenze des aktiven Kampf-Frames. Eine Unterbrechung zählt nie als beobachtete Zeit. */
const MAX_BILD_S = .1;

type Punkt = readonly [x: number, z: number];

/**
 * Eine Beobachtung pro instanzgebundener Wildbegegnung.
 * Der Aufrufer kennt Auslösepunkt und Sichtweite der freilaufenden Kreaturen.
 * Nur Main kann anschließend den Kampf neutral abschließen.
 */
export function neuerWildrueckzug(ausloeseort: Punkt, sichtweite: number) {
  const ausserReichweite = Math.max(GEGNER_KI.wachAb, ZIELEN.reichweite * 1.3);
  const gepruefterRahmen = ausloeseort.every(Number.isFinite)
    && Number.isFinite(sichtweite) && sichtweite > ausserReichweite;
  let kampf: Kampfwelt | undefined;
  let tier: Kaempfer | undefined;
  let fernSeit = 0;
  /** D791: War die Spielerin schon jenseits der Wachlinie? Erst dann heisst hinaustreten: Rückzug. */
  let drin = false;

  function verloren(welt: Kampfwelt, gegner: Kaempfer | undefined): boolean {
    const s = welt.spielerin;
    if (!gepruefterRahmen || !gegner || welt.gegner.length !== 1 || gegner.werte.mensch || welt.friedlich) return false;
    if (s.phase !== 'bereit' || s.puffer || gegner.phase !== 'bereit'
      || gegner.ausgang !== undefined || gegner.aufgegeben !== undefined || gegner.zustand === 'rueckgefuehrt') return false;
    if (!Number.isFinite(s.leben) || s.leben <= 0 || !Number.isFinite(gegner.leben) || gegner.leben <= 0
      || welt.ziel != null || welt.recht != null || welt.marke?.ziel != null || welt.marke?.loest !== undefined) return false;
    // Es zählen ausschließlich echte Weltkoordinaten. Blick, Kamera und LOD können
    // ein nahes Tier unsichtbar machen, ohne dass es verloren ist.
    if (![s.x, s.z, gegner.x, gegner.z].every(Number.isFinite)) return false;
    const wache = gegner.werte.wache, posten = gegner.posten;
    if (wache && posten && drin && Math.hypot(s.x - posten.x, s.z - posten.z) > wache.ab) return true;
    return Math.hypot(s.x - gegner.x, s.z - gegner.z) > sichtweite
      && Math.hypot(s.x - ausloeseort[0], s.z - ausloeseort[1]) > sichtweite;
  }

  function bestaetigt(welt: Kampfwelt): boolean {
    return welt === kampf && welt.gegner[0] === tier
      && fernSeit >= BESTAETIGUNG_S - 1e-9 && verloren(welt, tier);
  }

  return {
    /** Nach dem normalen Kampf-Teilschritt abtasten. */
    beobachte(welt: Kampfwelt, dt: number): boolean {
      const gegner = welt.gegner[0];
      if (welt !== kampf || gegner !== tier) {
        kampf = welt;
        tier = gegner;
        fernSeit = 0;
        drin = false;
      }
      const wache = gegner?.werte.wache, posten = gegner?.posten;
      if (wache && posten && Math.hypot(welt.spielerin.x - posten.x, welt.spielerin.z - posten.z) <= wache.linie) drin = true;
      if (!Number.isFinite(dt) || dt <= 0 || dt > MAX_BILD_S || !verloren(welt, gegner)) fernSeit = 0;
      else fernSeit += dt;
      return bestaetigt(welt);
    },
    /** Vor dem Abschluss erneut prüfen, ohne weitere Beobachtungszeit gutzuschreiben. */
    bestaetigt,
  };
}
