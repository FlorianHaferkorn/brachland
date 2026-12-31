import { istStartsuche } from '../spieler/controller.js';
import wegRoh from '../../content/strecken/weg-nach-brannburg.json';
import { Strecke } from '../data/schema.js';
import { satzfassung } from './saetze.js';

export const WEG = Strecke.parse(satzfassung('content/strecken/weg-nach-brannburg.json', wegRoh));
const ERSTER_FUND = WEG.stationen.find(station => station.fragment)?.fragment;

export function istErsterLehrfund(id: string | null): boolean {
  return id !== null && id === ERSTER_FUND;
}

/** Der Startblick gilt beim regulären Neubeginn einschließlich der Figurenauswahl. */
export function lehrbeginn(
  region: string,
  adresse: Pick<Location, 'pathname' | 'search' | 'hash'>,
  leererPlatz: boolean,
): { ort: [number, number]; blick: number } | undefined {
  const standardadresse = adresse.pathname === '/' && istStartsuche(adresse.search) && !adresse.hash;
  if (!leererPlatz || region !== WEG.region || !standardadresse) return undefined;
  return { ort: WEG.start.ort, blick: WEG.start.blick * Math.PI / 180 };
}

/** Die Ankunft bleibt erreichbar, auch wenn man die Stationen umgeht. */
export function lehrankunft(region: string, ort: string, besucht: readonly string[]): string | undefined {
  if (region === WEG.region && ort === WEG.ankunft.bewohner && !besucht.includes(ort)) return WEG.ankunft.text;
  return undefined;
}
