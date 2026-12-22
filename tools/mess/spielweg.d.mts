type Punkt = readonly [x: number, z: number];
type Dialog = { art: string; name: string };
type Probe = { x: number; z: number; zeitMs: number; dialog?: Dialog | null };
type Halt = { id?: string; radius?: number; anker?: Punkt; aktionsradius?: number };
type Spur = { punkte: readonly Punkt[]; blick: number; halte?: Record<number, Halt> };
type Wegpunkt = Omit<Probe, 'dialog'> & { nr: number; halt?: Halt };
type Lauf = {
  fertig: boolean;
  fehler: { art: string; text: string; ziel: number; position: Punkt | null } | null;
  startMs: number | null;
  endeMs: number | null;
  gegangenM: number;
  abweichungMaxM: number;
  steuerMs: number;
  gehMs: number;
  fortschrittsMs: number;
  wegpunkte: Wegpunkt[];
  pausen: { abMs: number; bisMs: number | null; ziel: number; dialoge: (Dialog & { zeitMs?: number })[] }[];
  spur: (Omit<Probe, 'dialog'> & { ziel: number; phase: string })[];
};
type Steuerung = {
  lies: () => Probe | Promise<Probe>;
  vorwaerts: (aktiv: boolean) => void | Promise<void>;
  drehen: (px: number) => number | Promise<number>;
  warten: (ms: number) => void | Promise<void>;
};
type Optionen = {
  abtastMs?: number;
  abweichungM?: number;
  stillstandMs?: number;
  fortschrittM?: number;
  zeitlimitMs?: number;
  pausenlimitMs?: number;
  empfindlichkeit?: number;
  signal?: AbortSignal;
  beiPause?: (dialog: Dialog & { zeitMs: number; punkt: Punkt }) => void | Promise<void>;
  beiWegpunkt?: (punkt: Wegpunkt & { halt: Halt }) => void | Promise<void>;
};

export function spielwegAusAbschnitten(route: {
  start: Punkt; blick: number; punkte?: readonly Punkt[]; halte?: Record<number, Halt>;
  abschnitte: readonly { id: string; art: string; anker: Punkt; von?: number; bis?: number;
    ausloeserRadius?: number; radius?: number; punkte?: readonly Punkt[] }[];
}): Spur;
export function fahreSpielweg(steuerung: Steuerung, weg: Spur, optionen?: Optionen): Promise<Lauf>;
export function laufeBrowserSpielweg(seite: object, weg: Spur, optionen?: Optionen & { kampfpausen?: boolean }): Promise<Lauf>;
