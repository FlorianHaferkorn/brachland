/** D1596. Der Lichttakt bestimmt den Kalender, der Ort die Höhe und das feste Lehrwetter. */
import { WETTER_AN } from './region.js';
import { temperatur, wetterBei, WETTERWERTE, type Wetterzustand } from '../engine/wetter.js';
import { TAG_SEKUNDEN } from '../bewohner/uhr.js';

type Punkt = readonly number[];
export type Lehrwege = readonly (readonly Punkt[])[];

/** Einschließlich der Zwischenstücke, auch wenn man die Stationen umgeht. */
export function amLehrweg(x: number, z: number, wege: Lehrwege): boolean {
  for (const weg of wege) for (let i = 1; i < weg.length; i++) {
    const [ax, az] = weg[i - 1], dx = weg[i][0] - ax, dz = weg[i][1] - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
    if ((x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2 <= WETTERWERTE.schutz.lehrwegM ** 2) return true;
  }
  return false;
}

export class Wetterlauf {
  private welt?: Wetterzustand;
  private wege: Lehrwege = [];
  private nullM = 0;
  /** Teil zwei liest ausschließlich diesen Zustand. undefined = bisheriges festes Wetter. */
  aktuell?: Readonly<Wetterzustand>;

  constructor(private readonly an: boolean) {}

  stelle(tage: number, nullM: number, wege: Lehrwege, fest: boolean) {
    this.wege = wege;
    this.nullM = nullM;
    this.welt = this.an && !fest ? wetterBei(WETTERWERTE.saat, tage * TAG_SEKUNDEN, nullM) : undefined;
    if (!this.welt) this.aktuell = undefined;
  }

  amOrt(x: number, z: number, hoeheUeberNullpunktM: number) {
    const w = this.welt;
    if (!w || amLehrweg(x, z, this.wege)) return this.aktuell = undefined;
    w.temperaturC = temperatur(w.bezugC, this.nullM + hoeheUeberNullpunktM);
    return this.aktuell = w;
  }
}

export const WETTER = new Wetterlauf(WETTER_AN);
