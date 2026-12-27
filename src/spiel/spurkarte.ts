/** D1550–1551: Weltfestes Raster. Die Adresse eines Bodenpunkts ändert sich
 * beim Gehen nie. Erst jenseits der Ausblendung darf derselbe Platz neu belegt werden. */
import type { Fussspuren } from '../data/schema.js';
import { profil, SCHUH } from '../world/trittboden.js';
import { eindruck, type Sohle, type Spurgrund, type Spurmass } from './fussspuren.js';

export const KANTE_M = 8, SEITE = 1024, RASTER_M = KANTE_M / SEITE;
// RG = −∇H in m/m, B = Tiefe in m (Wulst negativ), jeweils Null bei Byte 128.
// A = Feuchte. Auflösung 0,32 mm, Neigung ±3,175. Kein Farbraumwechsel.
export const NEIGUNG = .025, TIEFE_M = .00032;
const byte = (v: number) => Math.min(255, Math.max(0, Math.round(v) + 128));

export interface Kontakt {
  x: number; z: number; kurs: number; seite: number; art: Spurmass; skala: number;
  sohle?: Sohle; nass: number; grund: Spurgrund;
}

/** Das Profil genau einmal je Kontakt rastern. Auch beim Zulaufen werden nur
 * diese Proben gewichtet. Eine Randzeile für den zentralen Differenzenquotienten. */
function stempel(w: Fussspuren, k: Kontakt) {
  const { x, z, kurs, seite, art, skala, sohle, nass, grund } = k;
  const lang = sohle?.lang ?? art.langM * skala;
  const quer = sohle ? sohle.breit * SCHUH.lang / SCHUH.ballen : lang;
  const c = Math.cos(kurs), s = Math.sin(kurs), r = w.relief;
  const wand = r.wandTrockenM + nass * (r.wandNassM - r.wandTrockenM);
  const px = RASTER_M, radius = .75 * Math.max(lang, quer) + 2 * px;
  const i0 = Math.floor((x - radius) / px), j0 = Math.floor((z - radius) / px);
  const n = Math.ceil(2 * radius / px) + 1, h = new Float32Array(n*n);
  let flaeche = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const dx = (i+i0+.5)*px - x, dz = (j+j0+.5)*px - z;
    const q = (dx*c - dz*s) * seite / quer, l = -(dx*s + dz*c) / lang;
    const d = profil(w, art.form, q, l, wand);
    h[j*n+i] = d;
    // d ist das Tiefenprofil, der lokale Druck wächst mit d².
    if (d > 0) flaeche += d*d * px*px;
  }
  if (!flaeche) return;
  // Das Raster misst die waagrechte Projektion, die Sohle liegt am Hang.
  const auflage = flaeche * Math.hypot(1, grund.steigung);
  const { tiefe, dauer } = eindruck(w, art, skala, auflage, nass, grund);
  // Je besetzter Probe nur Index und drei vorzeichenbehaftete Werte aufbewahren.
  const indizes: number[] = [], werte: number[] = [];
  for (let j = 1; j < n-1; j++) for (let i = 1; i < n-1; i++) {
    const a = j*n+i, d = h[a], dx = h[a+1]-h[a-1], dz = h[a+n]-h[a-n];
    if (!d && !dx && !dz) continue;
    const u = (i0+i) & (SEITE-1), v = (j0+j) & (SEITE-1);
    indizes.push(4 * (v*SEITE + u));
    werte.push(byte(dx*tiefe/(2*px*NEIGUNG))-128, byte(dz*tiefe/(2*px*NEIGUNG))-128, byte(d*tiefe/TIEFE_M)-128);
  }
  return { x, z, dauer, nass, indizes: Uint32Array.from(indizes), werte: Int8Array.from(werte), alter: 0, sichtbar: false };
}

export function spurkarte(w: Fussspuren) {
  const daten = new Uint8Array(SEITE * SEITE * 4);
  const tritte: NonNullable<ReturnType<typeof stempel>>[] = [];
  let seitPflege = 0, geaendert = false;
  // Ungestörter Boden. Auch an der Naht interpoliert der Filter gegen Null.
  daten.fill(128);
  function leere(t: typeof tritte[number]) {
    for (const i of t.indizes) daten.fill(128, i, i+4);
    geaendert = true;
  }
  return {
    daten,
    setze(k: Kontakt) {
      const t = stempel(w, k);
      if (!t) return;
      if (tritte.length === w.grenze) {
        const alt = tritte.shift()!;
        if (alt.sichtbar) leere(alt);
      }
      tritte.push(t);
    },
    weiter(x: number, z: number, dt: number) {
      seitPflege += dt;
      // Vier Aktualisierungen je Spielsekunde genügen für mindestens 28 s Standzeit.
      const pflege = seitPflege >= .25;
      if (pflege) seitPflege %= .25;
      for (let j = tritte.length-1; j >= 0; j--) {
        const t = tritte[j];
        t.alter += dt;
        // Halber Meter Reserve bis zur Ringnaht, auch wenn ein Schuh die Grenze schneidet.
        const nah = t.alter < t.dauer && (x-t.x)**2 + (z-t.z)**2 < (KANTE_M/2)**2;
        if (t.sichtbar && !nah) leere(t);
        if (nah && (pflege || !t.sichtbar)) geaendert = true;
        t.sichtbar = nah;
        if (t.alter >= t.dauer) tritte.splice(j, 1);
      }
      if (!geaendert) return false;
      geaendert = false;
      // Neuere Auflage überschreibt ältere an der Überlappung. Nach dem
      // Freigeben eines Ringabschnitts bleiben benachbarte Abdrücke erhalten.
      for (const t of tritte) {
        if (!t.sichtbar) continue;
        const a = t.alter / t.dauer, rest = 1 - a*a*(3-2*a);
        for (let j = 0; j < t.indizes.length; j++) {
          const i = t.indizes[j];
          for (let f = 0; f < 3; f++) daten[i+f] = byte(t.werte[3*j+f] * rest);
          daten[i+3] = Math.round(t.nass * 255);
        }
      }
      return true;
    },
  };
}
