type Punkt = readonly [x: number, z: number];
type Fangsteuerung = {
  lies: () => { x: number; z: number; zeitMs: number };
  vorwaerts: (aktiv: boolean) => void;
  drehen: (px: number) => number;
  warten: (ms: number) => void;
};
type Fangfahrt = {
  fertig: boolean;
  fehler: { art: string; text: string } | null;
  wegpunkte: { nr: number; x: number; z: number }[];
};

export function wehrfangRueckweg(punkte: readonly Punkt[], position: Punkt, erreicht: number): Punkt[];
export function fahreFangspur(steuerung: Fangsteuerung, punkte: readonly Punkt[], blick: number, signal: AbortSignal): Promise<Fangfahrt>;

type Lesefassung = { spiel: import('../../src/spiel/spielstand.js').Spielstand };
type Fangweg = { id: string; punkte: Punkt[] };
export function ladeFangwege(): Promise<Fangweg[]>;
export function bereiteWehrfaengeVor<Seite extends object, Daten extends object>(
  aufruf: { seite: Seite; daten: Daten },
  hilfen: { warteFassungen: (seite: Seite, daten: Daten, passt: (fassungen: readonly (Lesefassung | null)[]) => boolean,
    grund: string) => Promise<readonly (Lesefassung | null)[]> },
): Promise<{ id: string; anmarsch: Fangfahrt; rueck: Fangfahrt }[]>;
