/** D1586/87. Darstellung aus der laufenden Simulation, ohne eigene Uhr. */
import { BETRIEB, konzentration, type Gurt } from './geraeteeinsatz.js';

const { rauch: R, loescher: L, schwaden: N } = BETRIEB;
export const KARTEN = 48;
type Karte = { x: number; y: number; z: number; sigma: number; tau: number; kalt: boolean; saat: number };

export function kartenpuffer(): Karte[] {
  return Array.from({ length: KARTEN }, () => ({ x: 0, y: 0, z: 0, sigma: 0, tau: 0, kalt: false, saat: 0 }));
}

/** Zentralsymmetrische Stichprobe. Die halbe Varianz steckt im Kartenkern,
 * die andere Hälfte in den Abständen. Gleiche Präfixe bei mehreren Stößen. */
function rauch(g: Gurt, karten: Karte[], platz: number): number {
  let n = 0, uebrig = g.wolken.length;
  for (const q of g.wolken) {
    const paare = Math.ceil((platz - n) / (2 * uebrig--));
    if (!paare) break;
    const sigma = Math.sqrt(q.varianz / 2);
    const c = konzentration(q, q);
    // Säulendichte im Zentrum = c · √(2π) σ. Auf kleinere Karten
    // flächentreu verteilen, am Ende bis zur Spielschwelle ausblenden.
    const saeule = c * Math.sqrt(2 * Math.PI * q.varianz) * 1e-6;
    const tau = N.rauchM2kg * saeule / paare * Math.max(0, Math.min(1, c / R.schwelleMgM3 - 1));
    for (let i = 0; i < paare; i++) {
      // Quasizufällige Richtungen und Radien aus zwei Normalverteilungen (Box-Muller).
      const a = i * Math.PI * (3 - Math.sqrt(5));
      const r = sigma * Math.sqrt(-2 * Math.log((.35 + i * Math.SQRT2) % 1));
      const y = sigma * Math.sin(2 * Math.PI * (.17 + i * Math.sqrt(3))) *
        Math.sqrt(-2 * Math.log((.46 + i * Math.sqrt(7)) % 1));
      const x = r * Math.cos(a) + y * q.scherX, z = r * Math.sin(a) + y * q.scherZ;
      for (let s = -1; s <= 1; s += 2) {
        const k = karten[n++];
        k.x = q.x + x * s; k.y = q.y + y * s; k.z = q.z + z * s;
        k.tau = tau; k.sigma = sigma; k.kalt = false; k.saat = s * (i + 1);
      }
    }
  }
  return n;
}

/** Zwölf Querschnitte im Kernstrahl und zwölf im Nachlauf.
 * Je Abschnitt zählt die tatsächlich ausgetretene Masse, auch nach Abbruch. */
function kaelte(g: Gurt, karten: Karte[], ab: number): number {
  const a = g.fach.loescher.aufsatz;
  const kernS = a.reichweite / L.strahlMs, streuung = Math.tan(a.einsatz!.halbwinkelGrad * Math.PI / 180);
  let n = ab, i = g.schnee.length - 1;
  for (let j = 1; j <= 24 && i >= 0; j++) {
    const bis = j <= 12 ? kernS * j / 12 : kernS + (N.nebelS - kernS) * (j - 12) / 12;
    let kg = 0, x = 0, y = 0, z = 0, t = 0;
    while (i >= 0 && g.schnee[i].alter <= bis + 1e-9) {
      const q = g.schnee[i--];
      kg += q.kg;
      x += q.x * q.kg; y += q.y * q.kg; z += q.z * q.kg; t += q.alter * q.kg;
    }
    if (!kg) continue;
    const k = karten[n++], alter = t / kg;
    k.x = x / kg; k.y = y / kg; k.z = z / kg;
    // Halber Öffnungswinkel umfasst zwei Standardabweichungen, danach Diffusion.
    const breite = N.dueseM + Math.min(alter * L.strahlMs, a.reichweite) * streuung / 2;
    const varianz = breite ** 2 + 2 * R.diffusionM2s * Math.max(0, alter - kernS);
    k.sigma = Math.sqrt(varianz); k.kalt = true; k.saat = j;
    k.tau = N.nebelM2kg * kg / (2 * Math.PI * varianz) * (1 - alter / N.nebelS);
  }
  return n;
}

export function verteileSchwaden(g: Gurt, karten: Karte[]): number {
  const n = g.wolken.length ? rauch(g, karten, g.schnee.length ? KARTEN / 2 : KARTEN) : 0;
  return g.schnee.length ? kaelte(g, karten, n) : n;
}
