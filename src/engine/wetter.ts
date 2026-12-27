/** D1596–D1597. Keine Wanduhr und kein fortlaufender Zufallsstrom. */
import type { Wetterdaten } from '../data/schema.js';
import werte from '../../content/wetter.json';
import { TAG_SEKUNDEN } from '../bewohner/uhr.js';
import { PHYSIK } from './physik.js';
import { pollenflug } from './wetterelemente.js';

export const WETTERWERTE: Wetterdaten = werte;
type Lage = keyof typeof werte.lagen;
const lagen = Object.keys(werte.lagen) as Lage[];
const wasser = werte.wasser;
const mische = (a: number, b: number, t: number) => a + (b - a) * t;
const anteil = (x: number) => Math.min(1, Math.max(0, x));

/** Auch Abschnitte vor dem Spielbeginn speisen die beiden Speicher.
 * 32-Bit-Mischer wie Mulberry32, je Abschnitt separat adressiert. */
function wurf(saat: number, n: number): number {
  let a = (saat + Math.imul(n, 0x6d2b79f5)) | 0;
  a = Math.imul(a ^ a >>> 15, a | 1);
  a ^= a + Math.imul(a ^ a >>> 7, a | 61);
  return ((a ^ a >>> 14) >>> 0) / 4294967296;
}

function lage(saat: number, n: number): Lage {
  let rest = wurf(saat, 2 * (n + werte.startAbschnitt) + 1) * 100;
  for (const art of lagen) {
    rest -= werte.lagen[art].gewicht;
    if (rest < 0) return art;
  }
  return 'trocken';
}

function wechsel(h: number, n: number): number {
  const x = anteil((h - n * werte.abschnittH) / werte.wechselH);
  return x * x * (3 - 2 * x);
}

export function regen(saat: number, h: number): number {
  const n = Math.floor(h / werte.abschnittH);
  return mische(werte.lagen[lage(saat, n - 1)].regenMmH, werte.lagen[lage(saat, n)].regenMmH, wechsel(h, n));
}

/** dS/dt = R - S/τ. Exakte Lösung für konstante Rate je Teilintervall.
 * Faltung über 12 Zeitkonstanten (Rest < 0,00062 % des Vollspeichers).
 * Zeit in Kalenderstunden, Rückgabe mm Wassersäule. */
export function speicherMm(rate: (h: number) => number, endeH: number, tauH: number): number {
  const schritte = 12 * Math.ceil(12 * tauH / werte.wechselH);
  const dh = 12 * tauH / schritte, rest = Math.exp(-dh / tauH);
  let mm = 0;
  for (let i = schritte; i > 0; i--)
    mm = mm * rest + rate(endeH - (i - .5) * dh) * tauH * (1 - rest);
  return mm;
}

export function wasserstand(rate: (h: number) => number, h: number) {
  const bodenMm = (1 - wasser.abfluss) * speicherMm(rate, h, wasser.bodenH);
  const bachMm = wasser.abfluss * speicherMm(rate, h - wasser.laufzeitH, wasser.bachH);
  return { bodennaesse: -Math.expm1(-bodenMm / wasser.filmMm), bachPlusM: bachMm * wasser.pegelMJeMm };
}

/** Einzige Übergabe an Teil zwei. Zeit in Spielsekunden ab Tag 0, Höhen über NN.
 * von → nach mit weichem Anteil 0…1. Wind zeigt MIT der Strömung (+x Ost,
 * +z Süd), schon einschließlich Böe. Feuchte und Bodennässe sind Anteile.
 * bachPlusM ist der Hub über Normalpegel, pollen der Driftweg in einer Sekunde. */
export function wetterBei(saat: number, sekunden: number, hoeheM: number) {
  const h = sekunden * 24 / TAG_SEKUNDEN, n = Math.floor(h / werte.abschnittH);
  const von = lage(saat, n - 1), nach = lage(saat, n), wechselanteil = wechsel(h, n);
  const a = werte.lagen[von], b = werte.lagen[nach];
  const wert = (k: keyof typeof a) => mische(a[k], b[k], wechselanteil);
  // Meteorologische Herkunft im Uhrzeigersinn ab Nord. Komponenten mischen,
  // damit auch der Wechsel über Nord und Gegenwind stetig bleiben.
  const winkel = (grad: number, i: number) =>
    (grad + (2 * wurf(saat, 2 * (i + werte.startAbschnitt)) - 1) * werte.streuungGrad) * Math.PI / 180;
  const alt = winkel(a.ausGrad, n - 1), neu = winkel(b.ausGrad, n);
  const boe = 1 + wert('boe') * Math.sin(2 * Math.PI * (sekunden / werte.boeS + wurf(saat, 0)));
  const windX = -boe * mische(a.windMs * Math.sin(alt), b.windMs * Math.sin(neu), wechselanteil);
  const windZ = boe * mische(a.windMs * Math.cos(alt), b.windMs * Math.cos(neu), wechselanteil);
  const regenMmH = wert('regenMmH');
  const bezugC = wert('gradC') + werte.tageshubK * Math.cos(2 * Math.PI * (h - werte.maximumUhr) / 24);
  return {
    sekunden, von, nach, wechselanteil, lage: wechselanteil < .5 ? von : nach,
    regenMmH, feuchte: wert('feuchte'), bezugC, temperaturC: temperatur(bezugC, hoeheM),
    windX, windZ, windMs: Math.hypot(windX, windZ), boe,
    pollen: pollenflug({ windX, windZ, regenMmH }, 1),
    ...wasserstand(stunde => regen(saat, stunde), h),
    schutzSuchen: regenMmH >= werte.schutz.abMmH,
  };
}
export type Wetterzustand = ReturnType<typeof wetterBei>;

export function temperatur(bezugC: number, hoeheM: number) {
  return bezugC - werte.abnahmeKProKm * (hoeheM - werte.bezugM) / 1000;
}

/** Coulomb-Grenze in der Ebene, m/s². Der weichere Boden kostet zusätzlich Wegarbeit. */
export function trittBeiNaesse(nass: number, biom: string) {
  const t = werte.tritt;
  const weich = biom === 'acker' || biom === 'moor' || biom === 'wald' || biom === 'wiese' || biom === 'gebuesch';
  const schlamm = weich ? anteil((nass - t.matschAb) / (1 - t.matschAb)) : 0;
  const mu = mische(mische(t.trocken, t.nass, nass), t.schlamm, schlamm);
  return { schlamm, grenze: mu * PHYSIK.schwerkraft, tempo: mische(mische(1, t.tempoNass, nass), t.tempoSchlamm, schlamm) };
}

/** Erholung außerhalb des Kampfs. Ohne ausgerüstetes Stück gilt die Grundkleidung. */
export function erholungImFreien(w: Wetterzustand, wasserKg: number | undefined, kaelte = 1) {
  const s = werte.stoff;
  const kalt = anteil((s.kuehlC - w.temperaturC) / s.spanneK);
  const nass = wasserKg === undefined ? w.bodennaesse : anteil(wasserKg / s.bezugKg);
  return 1 - s.verlust * kaelte * (kalt + nass + kalt * nass) / 3;
}
