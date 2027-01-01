/**
 * BRACHLAND — Das Tier biegt sich in die Kurve (D1815, `?tiergang=1`)
 *
 * Ein Vierbeiner geht nicht als starrer Kasten um die Ecke. Kopf und Hals zeigen zuerst in die Kurve, die Brust folgt, das Becken kommt auf dem Weg nach, den das Tier schon gegangen ist, und der Schwanz
 * hängt noch weiter zurück und schwingt aus. Der Winkel ist keine freie Wahl: Ein Rumpf der Länge L auf einem Bogen mit Halbmesser R steht vorn und hinten um L/R verschieden. Nur die Obergrenze
 * kommt aus der Anatomie, je Art in `content/tierbiegung.json`. Rechnet nur, ohne Szene.
 */
import { folge, neuerFolger, type Folger } from '../figur/nachschwung.js';

export interface Biegewerte {
  /** Größte Biegung nach einer Seite in Grad: Rumpf vom Becken bis zur Brust, Hals bis zum Kopf, Schwanz bis zur Spitze. */
  rumpf: number; hals: number; schwanz: number;
  /** Meter vom Becken bis zur Brust bei Skala 1. */
  lang: number;
  /** So viele Sekunden der laufenden Drehung schaut der Kopf der Brust voraus. */
  voraus: number;
  /** Eigenschwingung des Schwanzes in Hertz und Dämpfungsgrad. */
  schwung: { hz: number; daempfung: number };
}
/** Winkel im Bogenmaß gegen den Kurs, links positiv; `hals` gegen die Brust, `schwanz` gegen das Becken. */
export interface Biegung { becken: number; brust: number; hals: number; schwanz: number }

const GRAD = Math.PI / 180, halb = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), /** Bis kurz vor die Grenze unverändert, darüber weich angehalten. */
  weich = (v: number, m: number) => v / (1 + (v / m) ** 4) ** .25;
/** So weit eilt die Brust höchstens voraus, in Sekunden der Drehung: Auf der Stelle und im Kriechen gäbe L/2v sonst jeden Wert her. */
const VORLAUF = .35;

export function baueBiegung(w: Biegewerte) {
  const N = 64, orte = new Float64Array(N), kurse = new Float64Array(N), aus: Biegung = { becken: 0, brust: 0, hals: 0, schwanz: 0 }, feder: Folger = neuerFolger();
  let n = 0, kopf = 0, s = 0, alt = 0, kurs = 0, roh = 0, rate = 0, tempo = 0, da = false;
  /** Kurs, den das Tier hatte, als es `zurueck` Meter weiter hinten war. */
  const kursVor = (zurueck: number) => {
    const z = s - zurueck; let sv = s, kv = kurs;
    for (let i = 0; i < n; i++) { const k = (kopf - i + N) % N; if (orte[k] <= z) return kurse[k] + (kv - kurse[k]) * (sv > orte[k] ? (z - orte[k]) / (sv - orte[k]) : 1); sv = orte[k]; kv = kurse[k]; }
    return kv;
  };
  return {
    /** Nach einem Sprung oder Neuladen: gerade stehen. */
    ruhe() { da = false; },
    /** `weg`: Meter seit dem letzten Bild bei Skala 1, rückwärts negativ. */
    schritt(kursRoh: number, weg: number, dt: number): Biegung {
      if (!da) { da = true; n = 0; s = roh = rate = tempo = 0; kurs = alt = kursRoh; feder.da = false; aus.becken = aus.brust = aus.hals = aus.schwanz = 0; return aus; }
      if (!(dt > 0)) return aus;
      const dreh = halb(kursRoh - alt), L = w.lang, g = 1 - Math.exp(-dt * 7); alt = kursRoh; kurs += dreh; /* Zwei Stufen: Der Kopf setzt sanft an, auch wenn der Kurs im selben Bild umschlägt. */ const g2 = 1 - Math.exp(-dt * 12); roh += (dreh / dt - roh) * g2; rate += (roh - rate) * g2; tempo += (Math.abs(weg) / dt - tempo) * g;
      // Dreht es auf der Stelle, treten die Füße einen Bogen um die Mitte; auch das ist Weg.
      s += Math.max(Math.abs(weg), Math.abs(dreh) * L / 2);
      if (!n || s - orte[kopf] >= L / 16) { kopf = (kopf + 1) % N; orte[kopf] = s; kurse[kopf] = kurs; n = Math.min(N, n + 1); }
      // Im Stand richtet es sich gerade: Der alte Weg verblasst.
      if (Math.abs(weg) < .03 * dt && Math.abs(dreh) < .05 * dt) { const r = Math.exp(-dt * 2.2); for (let i = 0; i < n; i++) kurse[i] = kurs + (kurse[i] - kurs) * r; }
      const grenze = w.rumpf * GRAD / 2, hinten = kursVor(L / 2) - kurs;
      aus.becken = weich(hinten, grenze); aus.brust = weich(rate * Math.min(VORLAUF, L / 2 / Math.max(tempo, .01)), grenze);
      aus.hals = weich(rate * w.voraus, w.hals * GRAD);
      // Der Schwanz liegt auf dem Weg hinter dem Becken; seine Masse schwingt an einer Feder nach.
      folge(feder, kurs + aus.becken, w.schwung.hz, w.schwung.daempfung, dt);
      aus.schwanz = weich(kursVor(L * 1.2) - kurs - hinten + feder.x, w.schwanz * GRAD);
      return aus;
    },
  };
}
