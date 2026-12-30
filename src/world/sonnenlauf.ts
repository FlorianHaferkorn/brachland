/**
 * D758: Sonne und Mond auf ihrer wirklichen Bahn. Vorher lief die Sonne geradlinig zwischen fünf gesetzten Punkten: nach
 * dem Vormittag rückwärts von 120° auf 39°, zur Dämmerung stand sie im Nordwesten, und mittags war sie nie im Süden.
 *
 * Breitengrad des Œntals, Tagundnachtgleiche im Herbst. Beides steckt schon im freigegebenen Tageslicht (`klartag`):
 * Azimut 120° bei 24,5° Höhe gibt es dort nur bei Deklination 0, um 8:32 Uhr Sonnenzeit. Die Uhr zeigt dann 9:22, also
 * 50 Minuten mehr. Echte Sommerzeit wäre am Ort gut eine Stunde voraus.
 */
import { PHYSIK, SONNENSTAND_AN } from '../engine/physik.js';

const GRAD = Math.PI / 180;
export const BREITENGRAD = PHYSIK.breitengrad;
/** Deklination der Sonne in Grad: 0 zur Tagundnachtgleiche, ±23,44 zu den Sonnenwenden. */
export const DEKLINATION = 0;
/** Um so viel eines Tages geht die Uhr der Sonne vor. */
const UHR_VOR = .0345;
/** D758, Tagundnachtgleiche ohne Refraktion. Beim Auf- und Untergang beträgt der Stundenwinkel ±90°. */
export function stundenBisTagesrand(zeit: number): number {
  const uhr = zeit - UHR_VOR;
  return 6 - 24 * Math.abs(uhr - Math.floor(uhr) - .5);
}
/** Abstand der Lichtquelle in Metern, wie bei `klartag`. */
const WEITE = 100;
/** In der Dämmerung kommt das Licht vom hellen Himmel über der Sonne, nicht von unten durch den Boden. */
const LICHT_AB = 4;
/** Bei dieser Sonnenhöhe übernimmt der Mond. Die bürgerliche Dämmerung endet bei −6°. */
const MOND_AB = -9;

const glatt = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Azimut von Nord im Uhrzeigersinn und Höhe in Grad. `stunde` ist der Stundenwinkel in Grad, 0 im Süden. */
function bahn(stunde: number, deklination: number): { azimut: number; hoehe: number } {
  const h = stunde * GRAD, d = deklination * GRAD, b = BREITENGRAD * GRAD;
  const ost = -Math.cos(d) * Math.sin(h);
  const nord = Math.cos(b) * Math.sin(d) - Math.sin(b) * Math.cos(d) * Math.cos(h);
  const hoch = Math.sin(b) * Math.sin(d) + Math.cos(b) * Math.cos(d) * Math.cos(h);
  return { azimut: (Math.atan2(ost, nord) / GRAD + 360) % 360, hoehe: Math.asin(hoch) / GRAD };
}

/** ISO-Datum ohne Umrechnung in die Zeitzone des Rechners. Tag 0 ist der erste Spieltag. */
function startdatum(): string {
  const d = typeof location !== 'undefined' && new URLSearchParams(location.search).get('datum');
  if (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d))
    && new Date(d).toISOString().slice(0, 10) === d) return d;
  return PHYSIK.startdatum;
}
const START = SONNENSTAND_AN ? startdatum() : PHYSIK.startdatum;

/**
 * Geometrische Höhen und Azimute in Grad. Näherung um J2000 mit den Haupttermen
 * aus Meeus, Astronomical Algorithms, Kap. 13, 25 und 47. Die Spieluhr zeigt wie
 * in D758 örtliche Sonnenzeit + 49,68 min. Für die langsamen Bahnelemente genügt
 * näherungsweise UT = Spieluhr − 1 h (Mitteleuropa), keine Sommerzeit.
 */
export function gestirne(datum: string, spielzeit: number) {
  const tage = (Date.parse(datum) - Date.UTC(2000, 0, 1, 12)) / 86400000 + spielzeit - 1 / 24;
  const sin = (a: number) => Math.sin(a * GRAD);
  const cos = (a: number) => Math.cos(a * GRAD);
  const schiefe = 23.4393 - .000000356 * tage;
  const aequator = (laenge: number, breite: number) => ({
    rektaszension: Math.atan2(sin(laenge) * cos(schiefe) - Math.tan(breite * GRAD) * sin(schiefe), cos(laenge)) / GRAD,
    deklination: Math.asin(sin(breite) * cos(schiefe) + cos(breite) * sin(schiefe) * sin(laenge)) / GRAD,
  });
  const m = 357.5291 + .98560028 * tage;
  const sonnenlaenge = 280.4665 + .98564736 * tage + 1.9146 * sin(m) + .0200 * sin(2 * m);
  const sonne = aequator(sonnenlaenge, 0);
  const stunde = (spielzeit % 1 - UHR_VOR - .5) * 360;

  // Mittlere Länge, Elongation, Anomalie und Breitenargument des Mondes.
  const l = 218.31645 + 13.17639648 * tage, d = 297.85019 + 12.19074912 * tage;
  const p = 134.96340 + 13.06499295 * tage, f = 93.27210 + 13.22935024 * tage;
  const laenge = l + 6.289 * sin(p) + 1.274 * sin(2 * d - p) + .658 * sin(2 * d)
    + .214 * sin(2 * p) - .186 * sin(m) - .114 * sin(2 * f);
  const breite = 5.128 * sin(f) + .280 * sin(p + f) + .277 * sin(p - f) + .173 * sin(2 * d - f);
  const mond = aequator(laenge, breite);
  const ort = bahn(stunde + sonne.rektaszension - mond.rektaszension, mond.deklination);
  // Beobachter auf der Erdoberfläche statt im Mittelpunkt, Entfernungen in km.
  const abstand = 385001 - 20905 * cos(p) - 3699 * cos(2 * d - p) - 2956 * cos(2 * d);
  const hoehe = Math.atan2(sin(ort.hoehe) - 6371 / abstand, cos(ort.hoehe)) / GRAD;
  return {
    sonne: bahn(stunde, sonne.deklination),
    mond: { azimut: ort.azimut, hoehe, beleuchtet: (1 - cos(breite) * cos(laenge - sonnenlaenge)) / 2 },
  };
}

/** Ein Schatten existiert nur oberhalb des ebenen Horizonts. */
export function schattenlaenge(hoeheM: number, winkelGrad: number): number | null {
  return winkelGrad <= 0 ? null : hoeheM / Math.tan(winkelGrad * GRAD);
}

export function sonnenbahn(zeit: number): { azimut: number; hoehe: number } {
  if (SONNENSTAND_AN) return gestirne(START, zeit).sonne;
  return bahn((zeit - UHR_VOR - .5) * 360, DEKLINATION);
}

export interface Himmelslicht {
  /** Weltlage der Lichtquelle relativ zum Betrachter: x Osten, y oben, z Süden. */
  stand: readonly [number, number, number];
  /** Anteil der Lichtstärke. Im Kalender auch null, wenn beide Gestirne unter dem Horizont stehen. */
  staerke: number;
  /** Anteil der Himmelsscheibe. Unter dem Horizont ist keine zu sehen. */
  scheibe: number;
  mond: boolean;
  /** Das Streulicht folgt auch bei Mondschein der Sonne unter dem Horizont. */
  sonne?: { azimut: number; hoehe: number };
}

/** Ohne Kalender bleibt das Nachtlicht vollmondartig genau gegenüber der Sonne. */
export function himmelslicht(zeit: number): Himmelslicht {
  if (SONNENSTAND_AN) return kalenderlicht(START, zeit);
  const sonne = sonnenbahn(zeit);
  const mond = sonne.hoehe < MOND_AB;
  const ort = mond ? bahn((zeit - UHR_VOR) * 360, -DEKLINATION) : sonne;
  const h = Math.max(LICHT_AB, ort.hoehe) * GRAD, a = ort.azimut * GRAD;
  return {
    stand: [WEITE * Math.sin(a) * Math.cos(h), WEITE * Math.sin(h), -WEITE * Math.cos(a) * Math.cos(h)],
    staerke: glatt(0, 2, Math.abs(sonne.hoehe - MOND_AB)),
    scheibe: glatt(-1, .5, ort.hoehe),
    mond,
  };
}

/** Ein Richtlicht. Die Sonne hat Vorrang, bis ihr Mittelpunkt
 * unter dem Horizont liegt. Im Übergang ist das direkte Licht null. */
export function kalenderlicht(datum: string, spielzeit: number): Himmelslicht {
  const himmel = gestirne(datum, spielzeit);
  const mond = himmel.sonne.hoehe <= 0;
  const ort = mond ? himmel.mond : himmel.sonne;
  const h = Math.max(0, ort.hoehe) * GRAD, a = ort.azimut * GRAD;
  const anteil = glatt(0, 2, ort.hoehe) * (mond ? himmel.mond.beleuchtet * glatt(0, 6, -himmel.sonne.hoehe) : 1);
  return {
    stand: [WEITE * Math.sin(a) * Math.cos(h), WEITE * Math.sin(h), -WEITE * Math.cos(a) * Math.cos(h)],
    staerke: anteil, scheibe: anteil, mond, sonne: himmel.sonne,
  };
}
