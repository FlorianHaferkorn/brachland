/**
 * Schadenskarte eines Hauses (D1410): Wo Putz abgefallen ist, wie hoch das Wasser stand, wo es herunterläuft.
 *
 * Eine Karte je Haus, abgewickelt über den ganzen Umriss und rund 9 cm fein. Sie trägt nur weiche Verläufe; die scharfe
 * Bruchkante entsteht im Material aus dem Abstand zur Kante plus Feinzeichnung. Deshalb wiederholt sich kein Fleck, und die
 * Karte bleibt klein. Kein three.js.
 */

/** Fester Zufall je Saat (Mulberry32). Eigene Fassung, weil `props.ts` die halbe Welt nachzieht und `bauwerke.ts` dieses Modul braucht. */
export function mulberry(saat: number): () => number {
  let a = saat >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lage auf der abgewickelten Wand: `s` Meter entlang des Umrisses, `h` Meter über dem Boden. */
export interface Schadstelle { s: number; h: number; breit: number; hoch: number }
export interface Schadenskarte { daten: Uint8Array; breite: number; hoehe: number; umfang: number; hoch: number }
/** Abstand zur Bruchkante in Metern, den der erste Kanal von 0 bis 1 abdeckt. */
export const SCHADEN_SPANNE = .8;

export interface Wandlage { s: number; laenge: number; oben: number }
export interface Wandoeffnung { s: number; breite: number; unten: number; oben: number }

/** Weiches Wertrauschen; `saat` trennt die Lagen. */
export function wertrauschen(x: number, y: number, saat: number): number {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const w = (a: number, b: number) => { let h = Math.imul(a, 374761393) + Math.imul(b, 668265263) + Math.imul(saat, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return (w(i, j) * (1 - u) + w(i + 1, j) * u) * (1 - v) + (w(i, j + 1) * (1 - u) + w(i + 1, j + 1) * u) * v;
}
const wolke = (x: number, y: number, saat: number) => .55 * wertrauschen(x, y, saat) + .29 * wertrauschen(x * 2.1, y * 2.1, saat + 1) + .16 * wertrauschen(x * 4.3, y * 4.3, saat + 2) - .5;
const stufe = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Streut Abbrüche dort, wo sie am Bau entstehen: über und unter Öffnungen, am durchfeuchteten Fuß, an der Traufe. */
export function streueSchaeden(saat: number, waende: readonly Wandlage[], oeffnungen: readonly Wandoeffnung[], dichte = 1): Schadstelle[] {
  const wurf = mulberry(saat), aus: Schadstelle[] = [];
  for (const o of oeffnungen) {
    if (wurf() < .22 * dichte) aus.push({ s: o.s + (wurf() - .5) * .3, h: o.oben + .16, breit: o.breite * (.9 + .5 * wurf()), hoch: .22 + .2 * wurf() });
    if (wurf() < .20 * dichte) aus.push({ s: o.s + (wurf() < .5 ? -1 : 1) * (o.breite * .5 + .35), h: o.unten - .15, breit: .5 + .6 * wurf(), hoch: .3 + .35 * wurf() });
  }
  for (const w of waende) {
    for (let i = 0, n = Math.round(w.laenge * .16 * dichte); i < n; i++)
      aus.push({ s: w.s + wurf() * w.laenge, h: .35 + .7 * wurf(), breit: .6 + 1.3 * wurf(), hoch: .3 + .45 * wurf() });
    for (let i = 0, n = Math.round(w.laenge * Math.max(0, w.oben - 2.6) * .022 * dichte); i < n; i++)
      aus.push({ s: w.s + wurf() * w.laenge, h: 2.6 + wurf() * (w.oben - 2.8), breit: .7 + 1.5 * wurf(), hoch: .4 + .9 * wurf() });
  }
  return aus;
}

/** Kanäle: Abstand zur Bruchkante, Nässe und Spritzschmutz, Läufer, Helligkeit der Kalklagen. */
export function maleSchaeden(saat: number, umfang: number, hoch: number, stellen: readonly Schadstelle[], oeffnungen: readonly Wandoeffnung[],
  waende: readonly Wandlage[], wasserstand = .52): Schadenskarte {
  const breite = Math.min(2048, Math.ceil(umfang * 11.3)), hoehe = Math.min(256, Math.ceil(hoch * 14)), daten = new Uint8Array(breite * hoehe * 4);
  const ds = umfang / breite, dh = hoch / hoehe, abstand = new Float32Array(breite * hoehe).fill(-SCHADEN_SPANNE);
  for (const q of stellen) {
    const rs = q.breit / 2 + .5, rh = q.hoch / 2 + .5, a = q.breit / 2, b = q.hoch / 2, eigen = Math.floor(q.s * 31 + q.h * 17) & 1023;
    for (let j = Math.max(0, Math.floor((q.h - rh) / dh)); j <= Math.min(hoehe - 1, (q.h + rh) / dh); j++)
      for (let i0 = Math.floor((q.s - rs) / ds); i0 <= (q.s + rs) / ds; i0++) {
        const i = ((i0 % breite) + breite) % breite, s = (i0 + .5) * ds, h = (j + .5) * dh;
        // Verbogene Ellipse: Putz bricht in Schollen, nicht in Kreisen.
        const x = (s - q.s + .55 * a * wolke(s * 1.6, h * 1.6, saat + eigen)) / a, y = (h - q.h + .75 * b * wolke(s * 1.9 + 7, h * 1.9, saat + eigen + 5)) / b;
        const e = (1 - Math.hypot(x, y)) * Math.min(a, b) * 1.25 + .34 * wolke(s * 3.1, h * 3.1, saat + 40) * Math.min(1, Math.min(a, b) / .3);
        const k = j * breite + i;
        if (e > abstand[k]) abstand[k] = e;
      }
  }
  const spalte = new Float32Array(breite), laeufer = new Float32Array(breite * hoehe);
  // Läufer: an den Enden der Fensterbänke am stärksten, sonst einzeln unter der Traufe.
  const laeufe: { s: number; oben: number; lang: number; breit: number; stark: number }[] = [], wurf = mulberry(saat + 9);
  for (const o of oeffnungen) for (const seite of [-1, 1]) if (wurf() < .85) laeufe.push({ s: o.s + seite * (o.breite * .5 + .12), oben: o.unten - .12, lang: .5 + .6 * wurf(), breit: .05 + .05 * wurf(), stark: .5 + .5 * wurf() });
  for (const w of waende) for (let i = 0, n = Math.round(w.laenge * .7); i < n; i++)
    laeufe.push({ s: w.s + wurf() * w.laenge, oben: w.oben, lang: .4 + 1.7 * wurf() ** 2, breit: .05 + .12 * wurf(), stark: .25 + .45 * wurf() });
  for (const l of laeufe) for (let j = Math.max(0, Math.floor((l.oben - l.lang) / dh)); j < Math.min(hoehe, l.oben / dh); j++) {
    const fall = (l.oben - (j + .5) * dh) / l.lang, mitte = l.s + .05 * Math.sin(fall * 5 + l.s * 9);
    for (let i0 = Math.floor((mitte - l.breit * 2) / ds); i0 <= (mitte + l.breit * 2) / ds; i0++) {
      const q = ((i0 + .5) * ds - mitte) / l.breit, k = j * breite + ((i0 % breite) + breite) % breite;
      laeufer[k] = Math.max(laeufer[k], l.stark * Math.exp(-q * q) * (1 - fall) * stufe(0, .08, fall));
    }
  }
  for (let i = 0; i < breite; i++) spalte[i] = wasserstand + .16 * wolke(i * ds * .45, 3, saat + 60) + .07 * wolke(i * ds * 2.2, 9, saat + 63);
  for (let j = 0; j < hoehe; j++) for (let i = 0; i < breite; i++) {
    const s = (i + .5) * ds, h = (j + .5) * dh, k = j * breite + i, w = spalte[i];
    const nass = .74 * (1 - stufe(w - .10, w + .05, h)) + .26 * (1 - stufe(0, w * .8, h));
    // Unter der Dachkante bleibt der Kalk am hellsten, zur Mitte hin wechseln große ruhige Lagen.
    const lage = .5 + .62 * wolke(s * .33, h * .42, saat + 70) + .22 * wolke(s * 1.1, h * .8, saat + 74);
    daten[k * 4] = 255 * Math.max(0, Math.min(1, .5 + abstand[k] / SCHADEN_SPANNE));
    daten[k * 4 + 1] = 255 * Math.min(1, nass);
    daten[k * 4 + 2] = 255 * Math.min(1, laeufer[k]);
    daten[k * 4 + 3] = 255 * Math.max(0, Math.min(1, lage));
  }
  return { daten, breite, hoehe, umfang, hoch };
}
