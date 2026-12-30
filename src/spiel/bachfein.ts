/** D1705. Unabhängige Messgruppen für die Kaskade im Œntal. */
import { TAG_SEKUNDEN } from '../bewohner/uhr.js';
import { bachabfluss, zufluss } from '../engine/bachfein.js';
import { regen, WETTERWERTE } from '../engine/wetter.js';
import { WETTER } from './wetter.js';
import { ORTSPARAMETER } from './zielort.js';

export function bachgruppen(p: URLSearchParams) {
  const an = p.get('bachfein') === '1' && p.get('wildbach') !== '0' && (!p.get('region') || p.get('region') === 'oental');
  const gruppe = (name: string) => an && p.get('bach' + name) !== '0';
  return { licht: gruppe('licht'), schaum: gruppe('schaum'), rand: gruppe('rand'),
    pegel: gruppe('pegel'), ufer: gruppe('ufer'), ton: gruppe('ton') };
}
export const BACHFEIN = bachgruppen(ORTSPARAMETER);

const grund = bachabfluss(0);
let zuletzt: typeof WETTER.aktuell;
let stand = grund;
/** Ein neuer Kalenderstand reicht für alle Lote, Materialien und den Ton. */
export function bachstand() {
  const wetter = BACHFEIN.pegel ? WETTER.aktuell : undefined;
  if (!wetter) return grund;
  if (zuletzt !== wetter) {
    zuletzt = wetter;
    stand = bachabfluss(zufluss(h => regen(WETTERWERTE.saat, h), wetter.sekunden * 24 / TAG_SEKUNDEN));
  }
  return stand;
}
