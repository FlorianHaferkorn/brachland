import type { Punkt } from './moorweg-probe.js';

export type Moorfangweg = { id: string; punkte: Punkt[] };
type Pose = { blick?: number; start?: Punkt };
type Fangtier = { id: string; stufe: number; name: string; kp: number };
type Spur = ReturnType<typeof import('./spielweg.mjs').spielwegAusAbschnitten>;
type Lauf = typeof import('./spielweg.mjs').fahreSpielweg;
type Lesefassung = { spiel: import('../../src/spiel/spielstand.js').Spielstand };

export const moorfangfolge: readonly Fangtier[];
export function ladeMoorfangwege(): Promise<Moorfangweg[]>;
export function moorfangSpur(wege: readonly Moorfangweg[], beobachtung?: Pose): Spur;
export function fahreMoorfangSpur(
  laufen: (spur: Spur, optionen: Parameters<Lauf>[2]) => ReturnType<Lauf>,
  wege: readonly Moorfangweg[], fangen: (tier: Fangtier) => void | Promise<void>, beobachtung?: Pose,
): ReturnType<Lauf>;
export function bereiteMoorfaengeVor<Seite extends object, Daten extends object>(
  aufruf: { seite: Seite; daten: Daten },
  hilfen: { warteFassungen: (seite: Seite, daten: Daten, passt: (fassungen: readonly (Lesefassung | null)[]) => boolean,
    grund: string) => Promise<readonly (Lesefassung | null)[]> },
): ReturnType<Lauf>;
