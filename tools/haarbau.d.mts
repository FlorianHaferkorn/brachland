export const FELDER: number;
export const VOLL: number;
export function hebeKnoten(pos: number[]): void;
export function baueHaar(kopf: number[], grund: number[], knoten: number[], wahl?: { saat?: number }): {
  n: { pos: number[]; nor: number[]; uv: number[]; far: number[]; idx: number[] };
  zahl: Record<string, number>;
};
/** `b` ist die Breite aller acht Felder zusammen, `d` RGBA. */
export function haarbild(kb?: number, h?: number): Promise<{ d: Uint8Array; b: number; h: number }>;
