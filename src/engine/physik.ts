/** D1528. Ausschließlich SI, keine Abhängigkeit von Szene, Uhr oder Renderer. */
import werte from '../../content/physik.json';
import type { Physik } from '../data/schema.js';

export const PHYSIK: Physik = werte;
export const physikAusAdresse = (suche: string): boolean => new URLSearchParams(suche).get('physik') === '1';
export const PHYSIK_AKTIV = typeof location !== 'undefined' && physikAusAdresse(location.search);
const adresse = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
export const SONNENSTAND_AN = adresse?.get('sonnenstand') === '1';
export const LICHTABFALL_AN = adresse?.get('lichtabfall') === '1';

/** Mathematisches Pendel für kleine Ausschläge. Konstantes Windmoment während
 * eines Schritts, exakte Lösung von θ″ + 2δθ′ + g/L θ = F/(mL). */
export function pendelSchritt(p: { winkel: number; rate: number }, laenge: number, dt: number,
  kraft = 0, masse = 1, daempfung = 0): void {
  const ruhe = kraft / (masse * PHYSIK.schwerkraft);
  const a = p.winkel - ruhe, b = p.rate + daempfung * a;
  const q = PHYSIK.schwerkraft / laenge - daempfung ** 2;
  const w = Math.sqrt(Math.abs(q)), h = w * dt;
  const c = q >= 0 ? Math.cos(h) : Math.cosh(h);
  const s = !w ? dt : (q > 0 ? Math.sin(h) : Math.sinh(h)) / w;
  const e = Math.exp(-daempfung * dt);
  const auslenkung = e * (a * c + b * s);
  p.winkel = ruhe + auslenkung;
  p.rate = e * (b * c - q * a * s) - daempfung * auslenkung;
}
