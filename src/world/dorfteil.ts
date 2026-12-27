/** D1621. Mittelpunkte und drei vollständige Achsen in Weltmetern je Instanz. */
export type Achse = [number, number, number];
export interface Dorfteil {
  form: 'quader' | 'rohr' | 'fass' | 'blatt' | 'kugel';
  ort: Achse;
  x: Achse;
  y: Achse;
  z: Achse;
  farbe: string;
}

/** Wandmeter und Wassereintritt je Ecke. Die Polster teilen sich den gebackenen Efeuatlas. */
export interface Blockhaut {
  position:number[]; uv:number[]; nass:number[];
  polster:{ ort:Achse; normal:Achse; winkel:number; kante:number; kachel:number; herbst:number }[];
}

/** Eine Auswahlgrenze darf nie einen Stamm von seiner Krone trennen. */
export interface Dorfgruppe { x: number; z: number; radius?: number; block?: Blockhaut; teile: Dorfteil[]; deckung?: import('./dorfdeckung.js').Deckfeld[] }
export interface Dorfaufnahme {
  gruppen?: Dorfgruppe[];
  blockputz?: boolean;
  /** Für den Datenvergleich, einmal je gezeichnetem Hauptkörper. */
  zustand?: (stufe: number) => void;
  amWeg?: (x: number, z: number) => boolean;
}
