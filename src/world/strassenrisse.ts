import vorlage from '../../content/strassenrisse.json';
import { mulberry } from './props.js';

/**
 * D1852: Risse der Fahrbahndecke. Die alten Fugen teilten die Decke in gleich große Vielecke; Asphalt reißt anders: lang an Baunaht, Radspur und
 * Rand, quer im Abstand von Metern, als feines Netz nur über nachgebendem Unterbau. Verlauf und Breite der Risse sind an zwei Aufnahmen abgenommen
 * (`tools/strassenrisse.py`), ihre Lage auf der Straße kommt aus der Saat.
 *
 * Der Streifen liegt in Straßenkoordinaten in Metern: s läuft mit der Straße, v quer von der Mitte. Anfang und Ende sind rissfrei. So schließt er
 * auch gespiegelt an, und erst nach 131 m kehrt dasselbe Bild wieder.
 */
export const STREIFEN = { lang: 32.768, breit: 8.192, schritt: .008, halb: 2.5 } as const;
type Punkt = readonly [s: number, v: number, halb: number];
export interface Riss { punkte: Punkt[]; netz: boolean }
const weich = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** Querlage auf der Straße zu Querlage im Streifen: Breitere Straßen dehnen ihn bis 1,3-fach, damit Randrisse am Rand bleiben. */
export const streifenmass = (halbeBreite: number) => Math.min(1.3, Math.max(.8, halbeBreite / STREIFEN.halb));
/** Gespiegelte Wiederholung, im Shader gleich gerechnet. */
export function streifenort(s: number, v: number): [number, number] {
  const n = Math.floor(s / STREIFEN.lang), t = s - n * STREIFEN.lang, u = ((n % 4) + 4) % 4;
  return [u > 1 ? STREIFEN.lang - t : t, u % 2 ? -v : v];
}

export function baueRisse(saat = 1852): Riss[] {
  const wurf = mulberry(saat), aus: Riss[] = [], zwischen = (a: number, b: number) => a + (b - a) * wurf();
  /** Kette aus abgenommenen Stücken. Zu beiden Enden läuft sie in einen Haarriss aus. */
  const kette = (s: number, v: number, richtung: number, lang: number, staerke: number, aeste: number) => {
    const roh: [number, number, number][] = []; let t = 0, q = 0;
    while (t < lang) {
      const p = vorlage.lang[Math.floor(wurf() * vorlage.lang.length)], spiegel = wurf() < .5 ? -1 : 1, rueck = wurf() < .5, l = p[p.length - 1][0], ende = p[p.length - 1][1];
      const a = zwischen(0, .35) * l, b = l - zwischen(0, .2) * l; let q0: number | undefined;
      // Die Schräge der Vorlage wird herausgedreht, ihr Zittern bleibt.
      for (const z of rueck ? [...p].reverse() : p) {
        const x = rueck ? l - z[0] : z[0]; if (x < a || x > b) continue;
        const y = spiegel * (z[1] - ende * z[0] / l); q0 ??= y; roh.push([t + x - a, q + y - q0, z[2]]);
      }
      if (roh.length) { t = roh[roh.length - 1][0] + .012; q = roh[roh.length - 1][1]; }
    }
    const c = Math.cos(richtung), n = Math.sin(richtung), welle = zwischen(0, 6.28), auslauf = Math.min(.45 * lang, 1.1);
    // Die Breite schwankt an der Aufnahme von Bildpunkt zu Bildpunkt; über 15 cm gemittelt bleibt ihr Verlauf, ohne Klumpen.
    const breit = (i: number, x: number) => { let summe = 0, n = 0; for (let d = -8; d <= 8; d++) { const r = roh[i + d]; if (r && Math.abs(r[0] - x) < .075) { summe += r[2]; n++; } } return summe / n; };
    const punkte = roh.filter(r => r[0] <= lang).map(([x, y], i): Punkt => {
      const h = breit(i, x);
      const quer = y + .07 * Math.sin(welle + x * .9) + .035 * Math.sin(2.3 * welle + x * 2.3);
      const an = weich(0, auslauf, x) * weich(0, auslauf, lang - x), atem = .55 + .75 * (.5 + .5 * Math.sin(welle * 3.1 + x * 1.7 + 1.3 * Math.sin(x * .61 + welle)));
      const ort = [s + c * x - n * quer, v + n * x + c * quer] as const;
      if (aeste > 0 && i % 9 === 4 && wurf() < .055) kette(ort[0], ort[1], richtung + (wurf() < .5 ? -1 : 1) * zwischen(.5, 1.35), zwischen(.3, 1.3), staerke * .55, aeste - 1);
      return [ort[0], ort[1], Math.min(.02, Math.max(.0004, h * staerke * an * atem))];
    });
    if (punkte.length > 2) aus.push({ punkte, netz: false });
  };
  const netz = (s: number, v: number, dreh: number, mass: number, staerke: number) => {
    const c = Math.cos(dreh) * mass, n = Math.sin(dreh) * mass, spiegel = wurf() < .5 ? -1 : 1;
    for (const z of vorlage.netz) {
      // Dicht nur in der Mitte; nach außen werden die Risse schmaler und enden in heiler Decke.
      const punkte = z.map(([x, y, h]): Punkt => [s + c * x * spiegel - n * y, v + n * x * spiegel + c * y, h * staerke * (1 - weich(.55, 1.15, Math.hypot(x / .85, y / .62)))]).filter(p => p[2] > .0005);
      if (punkte.length > 1) aus.push({ punkte, netz: true });
    }
  };
  // Baunaht in der Mitte, mit heiler Decke dazwischen.
  kette(.7, .10, .006, 12.4, 1.5, 2); kette(16.2, -.06, -.008, 9.5, 1.15, 2); kette(27.6, .14, .01, 4.0, .8, 1);
  // Radspuren, dann Ränder: Ort, halbe Breite gegen die Aufnahme.
  for (const [s, v, l, b] of [[3.1, -1.0, 5.4, .8], [12.4, -.9, 3.6, .6], [21, -1.05, 6.3, .95], [7.6, .98, 4.4, .7], [18.3, 1.1, 5.2, .85], [28.2, .95, 3, .55],
    [1, -2.02, 6.2, 1.1], [13.8, -2.12, 4.7, .9], [24.6, -1.98, 5.6, 1], [4.9, 2.08, 5.1, 1], [15.3, 1.98, 6.4, 1.15], [26.4, 2.1, 4, .9]] as const) kette(s, v + zwischen(-.1, .1), zwischen(-.03, .03), l, b, 1);
  // Querrisse im Abstand von Metern; die meisten enden in der Fahrbahn.
  for (const [s, seite, l, b] of [[2.6, 1, 4.9, 1.05], [8.7, -1, 2.6, .8], [13.1, 1, 2, .6], [19.4, -1, 5, 1.1], [23.8, 1, 2.9, .75], [29.3, -1, 2.1, .7]] as const) kette(s, -seite * 2.5, seite * 1.571 + zwischen(-.16, .16), l, b, 1);
  // Netz nur in Radspur und Rand, in versetzten Feldern.
  for (const [s, v, zahl] of [[4.2, -1.05, 4], [9.4, 1.9, 5], [19.6, 1.05, 3], [22, -1.85, 6], [28.4, -.95, 2], [15.6, -2.05, 2], [29.2, 2, 2]] as const) for (let i = 0; i < zahl; i++)
    netz(s + i * zwischen(.48, .62), v + zwischen(-.28, .28), zwischen(-.5, .5) + (wurf() < .5 ? Math.PI : 0), zwischen(.8, 1.25), zwischen(.7, 1.3) * (i === 0 || i === zahl - 1 ? .7 : 1));
  const frei = (s: number) => weich(.15, .8, s) * weich(.15, .8, STREIFEN.lang - s);
  return aus.map(r => ({ ...r, punkte: r.punkte.map(([s, v, h]): Punkt => [s, v, h * frei(s)]).filter(p => p[2] > 0) })).filter(r => r.punkte.length > 1);
}

/** Kartenausschnitt: Größe in Metern, `v0` ist die Querlage der ersten Zeile, `s0` die Station der ersten Spalte. */
export interface Rissblatt { lang: number; breit: number; schritt: number; s0: number; v0: number }
/** Reichweite des Abstands und größte halbe Breite in der Karte, in Metern. */
const ABSTAND = .048, WEITE = .024, SAUM = .028;
/**
 * Rot und Grün tragen den Weg zur Rissmitte, Alpha die halbe Breite dort. Der Weg ist quer zum Riss linear und bleibt zwischen zwei Bildpunkten
 * genau; ein gespeicherter Abstand hätte dort eine Spitze, und jeder Riss unter Bildpunktbreite zerfiele in Perlen. Blau ist die Deckung für die Ferne.
 */
export function maleRisszuege(zuege: readonly { punkte: readonly (readonly [number, number, number])[] }[], blatt: Rissblatt): { daten: Uint8Array; breite: number; hoehe: number } {
  const { lang, breit, schritt, s0, v0 } = blatt, B = Math.round(lang / schritt), H = Math.round(breit / schritt), tief = new Float32Array(B * H).fill(-1), daten = new Uint8Array(B * H * 4);
  for (let o = 0; o < daten.length; o += 4) daten[o] = daten[o + 1] = 255;
  const wert = (x: number) => x < 0 ? 0 : x > 255 ? 255 : x + .5;
  for (const { punkte } of zuege) for (let i = 1; i < punkte.length; i++) {
    const [ax, ay, ab] = punkte[i - 1], [bx, by, bb] = punkte[i], ex = bx - ax, ey = by - ay, q = 1 / Math.max(1e-9, ex * ex + ey * ey), r = SAUM + Math.max(ab, bb);
    const y0 = Math.max(0, Math.floor((Math.min(ay, by) - r - v0) / schritt)), y1 = Math.min(H - 1, Math.ceil((Math.max(ay, by) + r - v0) / schritt));
    const x0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - s0) / schritt)), x1 = Math.min(B - 1, Math.ceil((Math.max(ax, bx) + r - s0) / schritt));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = s0 + (x + .5) * schritt - ax, py = v0 + (y + .5) * schritt - ay, t = Math.max(0, Math.min(1, (px * ex + py * ey) * q)), u = ex * t - px, v = ey * t - py, h = ab + (bb - ab) * t, l = Math.sqrt(u * u + v * v), w = h - l, k = y * B + x;
      if (w <= tief[k] || l > r) continue; tief[k] = w; const o = k * 4;
      daten[o] = wert(127.5 + 127.5 / ABSTAND * u); daten[o + 1] = wert(127.5 + 127.5 / ABSTAND * v); daten[o + 2] = wert(127.5 + 255 / (1.6 * schritt) * w); daten[o + 3] = wert(255 / WEITE * h);
    }
  }
  return { daten, breite: B, hoehe: H };
}
let karte: ReturnType<typeof maleRisszuege> | undefined;
/** Einmal gerechnet; Belag und Graswurzeln lesen dieselben Werte. */
export const rissKarte = () => karte ??= maleRisszuege(baueRisse(), { lang: STREIFEN.lang, breit: STREIFEN.breit, schritt: STREIFEN.schritt, s0: 0, v0: -STREIFEN.breit / 2 });

/** Abstand zur Kante des nächsten langen Risses in Metern (positiv im Riss, ab 2,8 cm Entfernung fest) und wie weit er klafft, 0 bis 1. */
export function rissBei(s: number, v: number, halbeBreite: number): { tiefe: number; weit: number } {
  const { daten, breite, hoehe } = rissKarte(), [a, b] = streifenort(s, v / streifenmass(halbeBreite));
  const x = Math.min(breite - 1, Math.max(0, Math.floor(a / STREIFEN.schritt))), y = Math.floor((b + STREIFEN.breit / 2) / STREIFEN.schritt);
  if (y < 0 || y >= hoehe) return { tiefe: -SAUM, weit: 0 };
  const o = (y * breite + x) * 4, h = daten[o + 3] / 255 * WEITE; if (!h) return { tiefe: -SAUM, weit: 0 };
  return { tiefe: h - Math.hypot(daten[o] - 127.5, daten[o + 1] - 127.5) / 127.5 * ABSTAND, weit: weich(.005, .014, h) };
}

/** Liest den Streifen an der Straßenstelle: Station in Metern, Querlage von -1 bis 1. Eine Texturprobe. */
/** Liest eine Zeile der Karte: Weg zur Mitte, Abstand zur Kante (innen positiv), Anteil weiter Riss. */
export const RISSWERT_GLSL = /* glsl */ `
struct Rissstelle { vec2 hin; float tief; float weit; float deckung; };
Rissstelle rissstelle(vec4 k) {
  vec2 weg = (k.rg * 2. - 1.) * ${ABSTAND.toFixed(3)}; float l = length(weg), halb = k.a * ${WEITE.toFixed(3)};
  // In der Mitte zwischen zwei Rissen heben sich ihre Wege auf; ohne Deckung ist dort kein Riss.
  float tief = min(halb - l, mix(-.0064, .03, smoothstep(.0, .05, k.b)));
  return Rissstelle(weg / max(l, .004), tief, smoothstep(.005, .014, halb), k.b);
}
`;
export const RISSKARTE_GLSL = /* glsl */ `${RISSWERT_GLSL}uniform sampler2D uStrassenrisse;
vec4 rissprobe(vec2 bahn, vec2 dx, vec2 dy, float halbeBreite) {
  float quer = halbeBreite / clamp(halbeBreite / ${STREIFEN.halb.toFixed(1)}, .8, 1.3);
  float n = floor(bahn.x / ${STREIFEN.lang}), t = bahn.x / ${STREIFEN.lang} - n, u = mod(n, 4.);
  vec2 ort = vec2(u > 1.5 ? 1. - t : t, .5 + (mod(u, 2.) > .5 ? -1. : 1.) * bahn.y * quer / ${STREIFEN.breit});
  vec2 mass = vec2(1. / ${STREIFEN.lang}, quer / ${STREIFEN.breit});
  return textureGrad(uStrassenrisse, ort, dx * mass, dy * mass);
}
`;
