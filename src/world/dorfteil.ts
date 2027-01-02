/** D1621. Mittelpunkte und drei vollständige Achsen in Weltmetern je Instanz. */
export type Achse = [number, number, number];
/** D1701 · Wandparalleles Polster, an den Laibungen zugeschnitten.
 * Der Ausschnitt in Kartenmetern erhält die Blattgröße beim Zuschnitt. */
export interface Efeupolster {
  ort: Achse;
  normal: readonly [number,number];
  breite: number;
  hoehe: number;
  kante: number;
  versatz: [number,number];
  winkel: number;
  kachel: number;
  /** Querachse in Wandmetern, normiert auf die halbe Zungenbreite. Null am Sockel. */
  quer: [number,number];
  /** Mit der Höhe steigende Schwelle für das Auslichten im Blattatlas. */
  lichtung: number;
}
export interface Giebelwuchs {
  karten: Efeupolster[];
  nah: Set<Dorfteil>;
  waende: {start: readonly [number,number]; normal: readonly [number,number]; laenge:number}[];
}
export interface Dorfteil {
  form: 'quader' | 'rohr' | 'fass' | 'blatt' | 'kugel';
  ort: Achse;
  x: Achse;
  y: Achse;
  z: Achse;
  farbe: string;
}

/** Wandmeter und Wassereintritt je Ecke. Die Ranken folgen ihren eigenen Instanzachsen. */
export interface Blockhaut {
  /** Innenflächen der Öffnungen mit abgewickelten Putzmetern und Fassadenebene. */
  laibungen?: {position:number[];uv:number[];ebene:number[]};
  /** Geschlossene Vierecke vor der Dreiecksteilung, ohne Dachfelder. */
  felder?: {start:number; sockel:boolean; traufe:number}[];
  boden?: (x:number,z:number)=>number;
  position:number[]; uv:number[]; nass:number[];
  /** Die Achsen beschreiben eine Spreite. Ein Büschel trägt fünf davon ab demselben Ansatz. */
  ranken:(Dorfteil & { dachNormal?: Achse; bueschel?: boolean })[];
  straeucher:{ ort:Achse; winkel:number; hoehe:number; art:'hasel'|'hartriegel' }[];
}

/** Eine Auswahlgrenze darf nie einen Stamm von seiner Krone trennen. */
export interface Dorfgruppe {
  x: number; z: number; radius?: number; block?: Blockhaut;
  teile: Dorfteil[];
  deckung?: import('./dorfdeckung.js').Deckfeld[];
  ranklaub?: boolean;
  efeu?: Giebelwuchs;
  putz?: import('./dorfkalk.js').Putzstelle[];
  hausfuss?: import('./hausfuss.js').Hausfuss;
  /** D1859: Grundflächen von Stufe und Podest, dort wächst kein Gras. */
  grasfrei?: (readonly (readonly [number, number])[])[];
}
export interface Dorfaufnahme {
  lichtAmDach?: (x: number, z: number) => number;
  eingang?: (tuer: import('./hausaufnahme.js').Oeffnung) => void;
  /** D1859: Spritzschutz am Wandfuß, für die Grassperre. */
  streifen?: (plan: import('./hausfuss.js').Hausfuss) => void;
  /** D1859: Oberseiten begehbarer Stufen und Podeste, vier Ecken je Fläche. */
  tritt?: (ecken: readonly (readonly [number, number, number])[]) => void;
  gruppen?: Dorfgruppe[];
  blockputz?: boolean;
  /** Für den Datenvergleich, einmal je gezeichnetem Hauptkörper. */
  kalk?: (stark:boolean) => void;
  zustand?: (stufe: number) => void;
  amWeg?: (x: number, z: number) => boolean;
}
