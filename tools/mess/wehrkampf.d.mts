import type { Spielstand } from '../../src/spiel/spielstand.js';

type Punkt = [x: number, z: number];
type Wehrtier = { name: string; kp: number };
type Kampfbild = { gegner: string; kp: number; max: number; ende: string | null };
type Kampfsteuerung = {
  lies: () => Kampfbild | Promise<Kampfbild>;
  druecke: (aktion: string) => unknown | Promise<unknown>;
};
type Halt = { id: string; anker: Punkt; aktionsradius: number; radius?: number };

export const wehrteam: readonly {
  kreatur: string;
  stufe: number;
  kp: number;
  id?: string;
  name?: string;
  punkt?: Punkt;
}[];
export function liesKampfbild(root: Element): Kampfbild;
export function fangeWehrtier(steuerung: Kampfsteuerung, tier: Wehrtier): Promise<void>;
export function fuehreWehrkampf(steuerung: Kampfsteuerung):
  Promise<{ aktion: string; vorher: number; danach: number; ergebnis: string | null }[]>;
export function pruefeSiegstand(vorher: Spielstand, danach: Spielstand): void;
export function istErsteWehrrast(stand: Spielstand | undefined, nachSieg: Spielstand): boolean;
export function pruefeSpaetheilung(vorher: Spielstand, danach: Spielstand, kulturen: readonly string[]): void;
export function wehrweg(start: { zurZuflucht: boolean; position: Punkt; blick: number }):
  Promise<{ blick: number; punkte: Punkt[]; halte: Record<number, Halt> }>;

type Wehrroutenbericht = { fertig: boolean; gegangenM: number; abweichungMaxM: number };
type Speicherfassungen = [import('../../src/spiel/speicherformat.js').Huelle | null,
  import('../../src/spiel/speicherformat.js').Huelle | null];
type Wehrdaten = { saal: { name: string }; flussvater: { reinkulturen: readonly string[] }; schluessel: readonly string[] };

export function fangeWehrtierImBrowser(seite: object, tier: Wehrtier): Promise<void>;
export function pruefeWehrfolge<Seite extends object, Daten extends Wehrdaten>(
  aufruf: { seite: Seite; daten: Daten },
  hilfen: {
    warteFassungen: (seite: Seite, daten: Daten, passt: (fassungen: Speicherfassungen) => boolean, beschreibung: string) =>
      Promise<Speicherfassungen>;
    beschaffeReinkulturen?: (aufgabe: { seite: Seite; fehlende: string[] }) => Promise<void>;
  },
): Promise<{
  zuege: Awaited<ReturnType<typeof fuehreWehrkampf>>;
  zurZuflucht: Wehrroutenbericht;
  zumWehr: Wehrroutenbericht;
  sieg: Spielstand;
  rast: Spielstand;
  heilung: Spielstand;
}>;
export function wehrkampfImBrowser(seite: object): ReturnType<typeof fuehreWehrkampf>;
