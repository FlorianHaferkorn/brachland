/**
 * BRACHLAND — Ein Bewohner geht seinen Tag (D864)
 *
 * Verbindet Uhr, Ablauf und Fußwege für die Szene. Der Ablauf wird um Mitternacht gewählt und gilt den ganzen Tag.
 * `LAGE` ist der schmale Kanal zwischen Szene und Oberfläche: Die Szene schreibt je Bild, wo jemand steht und ob eine
 * Waffe gezogen ist; gelesen wird beim Ansprechen und einmal je Sekunde für Bemerkungen. Ohne three.js und React.
 */
import type { Bewohner, Taetigkeit } from '../data/schema.js';
import { Regenweg } from '../spiel/wetterschutz.js';
import type { Platzwechsel } from './nachlauf.js';
import { zuTagesbeginn, type Augenblick } from './bedingungen.js';
import { ablaufVon, aufenthalt, baueFahrplan, gehtHeim, type Aufenthalt, type Fahrplan, type Punkt } from './tageslauf.js';
import { TAG_SEKUNDEN, type Spieluhr } from './uhr.js';

const suche = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
/** Vorgabe aus. Das Stück und die Questsprache brauchen die Gespräche und schalten die Bewohner mit ein. */
export const BEWOHNER_AN = suche.get('bewohner') === '1' || suche.get('questsprache') === '1' || suche.get('stueck') === '1';

export const LAGE = {
  /** Bestätigte Wartezeit in Spieltagen für Fahrplan und Abendweg. */
  wartezeit: null as { von: number; bis: number } | null,
  waffe: false,
  /** Im Gespräch läuft das Bild weiter, aber die Spielfigur bleibt stehen. */
  gespraech: null as string | null,
  /** D1748: offenes Ortsfenster bei einer Person im Freien. `wo` schreibt die Szene, auch ohne Tagesablauf. */
  ortsfenster: null as { id: string; wo: { x: number; z: number } | null } | null,
  /** Was das Gegenüber gerade sagt (D934), ohne Erzählzeile. Das Fenster setzt es je Replik neu, das Gesicht spricht dazu. */
  satz: null as { text: string } | null,
  figuren: new Map<string, { x: number; z: number; tut: Taetigkeit; platz?: string; zu?: boolean }>(),
  /** Tierischer Begleiter, auch wenn er steht: Das Gesprächsfenster soll ihn nicht verdecken (D825). */
  begleiter: new Map<string, { x: number; z: number }>(),
  /** Wer gerade geführt wird statt seinem Tag zu folgen: Übergabe, Geleit (D868–D870). `undefined` gibt ihn wieder frei. */
  fuehrung: new Map<string, (jetztMs: number) => Aufenthalt | undefined>(),
  /** Wo ein Tier gerade läuft, das jemand erwartet (D872). Die Szene schreibt es nur, solange es unterwegs ist. */
  tiere: new Map<string, { x: number; z: number }>(),
  /** Tier → wer ihm gerade am nächsten ist von denen, vor denen es zurückweicht, und ab wie vielen Metern (D868). */
  scheu: new Map<string, { wen: () => { x: number; z: number } | null; unter: number }>(),
};

/** Was die Szene von einem Bewohner braucht, der sich selbst bewegt. */
export interface Gang {
  jetzt(jetztMs: number): Aufenthalt;
  /** Geht er gerade ins Haus oder ist schon darin (D876)? */
  heim?(jetztMs: number): boolean;
  wechsel?: Platzwechsel;
}

export class Tagesgang implements Gang {
  private tag = NaN;
  private plan: Fahrplan | undefined;
  private readonly regenweg?: Regenweg;
  constructor(readonly bewohner: Bewohner, private readonly uhr: Spieluhr, private readonly meter: (ll: Punkt) => Punkt,
    private readonly augenblick: () => Augenblick, dach?: string, private readonly regen?: () => boolean) {
    if (dach) this.regenweg = new Regenweg(bewohner, meter, dach);
  }

  /** Der Ablauf von heute; für Anzeige und Prüfung. */
  get ablauf(): string | undefined { return this.plan?.ablauf; }
  heim(jetztMs: number): boolean {
    this.jetzt(jetztMs);
    return gehtHeim(this.plan!, (this.uhr.jetzt(jetztMs) - this.tag) * TAG_SEKUNDEN);
  }
  jetzt(jetztMs: number): Aufenthalt {
    const t = this.uhr.jetzt(jetztMs), heute = Math.floor(t);
    if (heute !== this.tag || !this.plan) {
      this.tag = heute;
      const a = zuTagesbeginn({ ...this.augenblick(), tag: t });
      this.plan = baueFahrplan(this.bewohner, ablaufVon(this.bewohner, a), this.meter);
    }
    const ort = aufenthalt(this.bewohner, this.plan, (t - heute) * TAG_SEKUNDEN, this.meter);
    return this.regenweg?.jetzt(ort, t * TAG_SEKUNDEN, !!this.regen?.()) ?? ort;
  }
}
