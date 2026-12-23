/**
 * D758: Sonne und Mond auf ihrer wirklichen Bahn. Vorher lief die Sonne geradlinig zwischen fünf gesetzten Punkten: nach
 * dem Vormittag rückwärts von 120° auf 39°, zur Dämmerung stand sie im Nordwesten, und mittags war sie nie im Süden.
 *
 * Breitengrad des Œntals, Tagundnachtgleiche im Herbst. Beides steckt schon im freigegebenen Tageslicht (`klartag`):
 * Azimut 120° bei 24,5° Höhe gibt es dort nur bei Deklination 0, um 8:32 Uhr Sonnenzeit. Die Uhr zeigt dann 9:22, also
 * 50 Minuten mehr. Echte Sommerzeit wäre am Ort gut eine Stunde voraus.
 */
const GRAD = Math.PI / 180;
export const BREITENGRAD = 47.7;
/** Deklination der Sonne in Grad: 0 zur Tagundnachtgleiche, ±23,44 zu den Sonnenwenden. */
export const DEKLINATION = 0;
/** Um so viel eines Tages geht die Uhr der Sonne vor. */
const UHR_VOR = .0345;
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

export function sonnenbahn(zeit: number): { azimut: number; hoehe: number } {
  return bahn((zeit - UHR_VOR - .5) * 360, DEKLINATION);
}

export interface Himmelslicht {
  /** Weltlage der Lichtquelle relativ zum Betrachter: x Osten, y oben, z Süden. */
  stand: readonly [number, number, number];
  /** Anteil der Lichtstärke. Null nur im Wechsel zwischen Sonne und Mond. */
  staerke: number;
  /** Anteil der Himmelsscheibe. Unter dem Horizont ist keine zu sehen. */
  scheibe: number;
  mond: boolean;
}

/** Sonne bei Tag, nachts der Vollmond: Er steht ihr gegenüber und geht auf, wenn sie untergeht. */
export function himmelslicht(zeit: number): Himmelslicht {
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
