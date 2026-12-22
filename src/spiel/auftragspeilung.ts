import type { Auftrag } from '../data/schema.js';
import { lage, type Auftragsstand, type Taten } from './auftraege.js';

interface Zielort {
  region: string;
  ort: readonly [number, number];
}

interface Zielorte {
  geber: (id: string) => (Zielort & { name: string; abends?: string }) | undefined;
  fund: (id: string) => Zielort | undefined;
  regent: (id: string) => Zielort | undefined;
  abends?: boolean;
}

export interface Auftragsmarke extends Zielort {
  auftrag: string;
  art: 'ziel' | 'abholen';
  name: string;
}

/** Nur auf dieser Karte markierbare Ziele. Die Reihenfolge bleibt die Reihenfolge der Inhalte. */
export function auftragsmarke(
  auftraege: readonly Auftrag[],
  staende: Readonly<Record<string, Auftragsstand>>,
  taten: Taten,
  region: string,
  orte: Zielorte,
  manuell?: string,
): Auftragsmarke | undefined {
  function marke(a: Auftrag): Auftragsmarke | undefined {
    if (a.region !== region) return undefined;
    const zustand = lage(a, staende, taten);
    if (zustand === 'erfuellt') {
      const o = orte.geber(a.geber);
      // Ein erledigtes Ziel bleibt erledigt, auch wenn der Geber gerade nicht auf dieser Karte steht.
      if (o?.region !== region) return undefined;
      const gastort = orte.abends && o.abends ? orte.geber(o.abends) : undefined;
      const abendziel = gastort?.region === region ? gastort : undefined;
      const name = `Abholen · ${o.name}`;
      return {
        region, ort: abendziel?.ort ?? o.ort, auftrag: a.id, art: 'abholen',
        name: abendziel ? `${name} · Abendziel ${abendziel.name}` : name,
      };
    }
    if (zustand !== 'angenommen') return undefined;
    const ziel = a.ziel;
    const o = ziel.art === 'finde' ? orte.fund(ziel.fragment)
      : ziel.art === 'regent' ? orte.regent(ziel.regent) : undefined;
    return o?.region === region ? { region, ort: o.ort, auftrag: a.id, art: 'ziel', name: a.titel } : undefined;
  }

  if (manuell) {
    const gewaehlt = auftraege.find(a => a.id === manuell);
    const ziel = gewaehlt && marke(gewaehlt);
    if (ziel) return ziel;
  }
  for (const a of auftraege) {
    if (a.id === manuell) continue;
    const ziel = marke(a);
    if (ziel) return ziel;
  }
  return undefined;
}
