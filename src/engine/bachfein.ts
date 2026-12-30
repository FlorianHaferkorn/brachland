/** D1705–D1708. Bachphysik in m und s, Einzugsgebiet in km² und Kalenderstunden. */
import daten from '../../content/wildbach.json';
import { Wildbachplan } from '../data/schema.js';
import { PHYSIK } from './physik.js';
import { fliessTempo, normalabfluss } from './wasserphysik.js';
import { WETTERWERTE } from './wetter.js';

export const BACHWERTE = Wildbachplan.parse(daten);
const { fein, abfluss, beckenbreite: b, beckengefaelle: I } = BACHWERTE;
const basis = normalabfluss(abfluss, b, I);
const hMax = basis.tiefe + fein.hubMaxM;
const qMax = b * hMax * fliessTempo(I, b, hMax);

/** Effektivregen R in mm/h. Nichtlinearer Speicher dS/dt = R − S²/K
 * (K in mm·h). Exakte Teilintervalle bei konstanter Rate, auch für R=0.
 * Mehr Füllung erhöht die Entleerungsrate, die trockene Flanke läuft langsam aus. */
export function speicherSchritt(mm: number, rate: number, stunden: number) {
  const k = fein.speicherMmH;
  if (!rate) return mm / (1 + mm * stunden / k);
  const ziel = Math.sqrt(rate * k), t = Math.tanh(stunden * ziel / k);
  return (mm + ziel * t) / (1 + mm * t / ziel);
}

/** Fester Rückblick von drei Tagen. Zeitraster am Kalender verankern,
 * das letzte Intervall nur bis zum verzögerten Zeitpunkt integrieren. */
export function zufluss(rate: (h: number) => number, h: number) {
  const { laufzeitH, abfluss: anteil } = WETTERWERTE.wasser;
  const ende = h - laufzeitH, schritt = 1 / 8;
  const n = Math.floor(ende / schritt);
  let mm = 0;
  for (let i = n - 72 / schritt; i <= n; i++) {
    const dt = Math.min(schritt, ende - i * schritt);
    if (dt > 0) mm = speicherSchritt(mm, anteil * rate(i * schritt + dt / 2), dt);
  }
  // 1 mm/h auf 1 km² = 1000 m³/h.
  return mm * mm / fein.speicherMmH * fein.gebietKm2 / 3.6;
}

export function bachabfluss(zusatzM3s: number) {
  const q = Math.min(qMax, abfluss + Math.max(0, zusatzM3s));
  const wasser = q === abfluss ? basis : normalabfluss(q, b, I);
  const hub = Math.min(fein.hubMaxM, wasser.tiefe - basis.tiefe);
  const truebung = (q - abfluss) / (qMax - abfluss);
  return { q, faktor: q / abfluss, hub, truebung, tempo: wasser.tempo,
    tempoFaktor: wasser.tempo / basis.tempo, welle: fein.welleM + truebung * (fein.welleMaxM - fein.welleM) };
}

/** Beer-Lambert im linearen RGB-Raum, Weg im Wasser in m. */
export function durchlass(weg: number, truebung: number) {
  return fein.absorptionProM.map(a =>
    Math.exp(-(a + fein.streuungProM + truebung * fein.schluffProM) * Math.max(0, weg)));
}

/** Transport längs einer Stromlinie. Gleiche Abwurfzeit bedeutet dieselbe
 * Flocke. Die Halbwertszeit beträgt ln(2) mal die Mischzeit. */
export function schaumspur(reiseS: number, zeitS: number, tempoFaktor: number, quelle: number) {
  const alter = reiseS / tempoFaktor;
  return { phase: alter - zeitS, rest: alter < 0 ? 0 : quelle * Math.exp(-alter / BACHWERTE.schaumSekunden) };
}

/** Kapillar-Schwerewellen im tiefen Becken. ω² = g k + σ k³/ρ im
 * mitbewegten Wasser. σ in N/m, k in rad/m, Höhe von Tal bis Kamm. */
export function beckenwellen() {
  return fein.wellen.map(([laenge, hoehe, grad]) => {
    const k = 2*Math.PI/laenge, winkel = grad*Math.PI/180;
    const omega = Math.sqrt(PHYSIK.schwerkraft*k + fein.spannungNProM*k**3/PHYSIK.wasserdichte);
    return { laenge, k, omega, steigung: k*hoehe/2, laengs: Math.cos(winkel), quer: Math.sin(winkel) };
  });
}

function weich(x: number) {
  const t = Math.max(0, Math.min(1,x));
  return t*t*(3-2*t);
}

/** Periodisches Feld über der Querkoordinate und der Abwurfzeit.
 * Vier Kanäle aus derselben Strömung, einmal beim Materialbau. In
 * Stromrichtung längere Korrelation, kleine Blasengruppen fast rund.
 * Seitenverhältnis bei Normalabfluss etwa ein cm je Rasterpunkt. */
export function schaumfeld(wurf: () => number) {
  const breite = 256, hoehe = 512, daten = new Uint8Array(4*breite*hoehe);
  function rauschen(nx: number, ny: number) {
    const gitter = Float32Array.from({ length: nx*ny }, wurf);
    return (x: number, y: number) => {
      const u = x*nx/breite + nx, v = y*ny/hoehe;
      const i = Math.floor(u), j = Math.floor(v);
      const a = i%nx, b = (i+1)%nx, l = j%ny*nx, r = (j+1)%ny*nx;
      const s = weich(u-i), t = weich(v-j);
      return (1-t)*((1-s)*gitter[l+a]+s*gitter[l+b]) + t*((1-s)*gitter[r+a]+s*gitter[r+b]);
    };
  }
  const drall = rauschen(9,13), faden = rauschen(29,17), bruch = rauschen(43,54);
  const mittel = rauschen(51,99), kleinst = rauschen(143,273);
  for (let y=0, i=0; y<hoehe; y++) for (let x=0; x<breite; x++) {
    const w = drall(x,y), q = x + 12*(w-.5);
    const gruppe = mittel(q,y), perle = kleinst(x,y), riss = bruch(q,y);
    const korn = .56*gruppe + .44*perle;
    const rand = Math.abs(faden(q,y)-.5 + .13*(korn-.5));
    const zug = (1-weich((rand-.018)/.115))*weich((riss+.25*korn-.46)/.28);
    const blasen = weich((korn-.57)/.19)*weich((riss-.23)/.33);
    daten[i++] = Math.round(255*Math.max(zug,blasen));
    const schlag = weich((korn-.26)/.46);
    daten[i++] = Math.round(255*schlag);
    daten[i++] = Math.round(255*w);
    // Die Eindringstrecke schwankt mit Wirbeln und kleinen Blasennestern.
    daten[i++] = Math.round(255*(.30*w+.35*riss+.35*schlag));
  }
  return { breite, hoehe, daten };
}
