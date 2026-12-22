/**
 * BRACHLAND — Ein Bewohner geht seinen Tag (D864)
 *
 * Verbindet Uhr, Ablauf und Fußwege für die Szene. Der Ablauf wird um Mitternacht gewählt und gilt den ganzen Tag.
 * `LAGE` ist der schmale Kanal zwischen Szene und Oberfläche: Die Szene schreibt je Bild, wo jemand steht und ob eine
 * Waffe gezogen ist; gelesen wird beim Ansprechen und einmal je Sekunde für Bemerkungen. Ohne three.js und React.
 */
import type { Bewohner, Taetigkeit } from '../data/schema.js';
import { zuTagesbeginn, type Augenblick } from './bedingungen.js';
import { ablaufVon, aufenthalt, baueFahrplan, type Aufenthalt, type Fahrplan, type Punkt } from './tageslauf.js';
import { TAG_SEKUNDEN, type Spieluhr } from './uhr.js';

const suche = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
/** Vorgabe aus. `?stueck=1` (story) schaltet die Bewohner mit ein, `bewohner=0` nimmt sie dort heraus. */
export const BEWOHNER_AN = suche.get('bewohner') === '1' || (suche.get('stueck') === '1' && suche.get('bewohner') !== '0');

export const LAGE = {
  waffe: false,
  /** Im Gespräch läuft das Bild weiter, aber die Spielfigur bleibt stehen. */
  gespraech: null as string | null,
  figuren: new Map<string, { x: number; z: number; tut: Taetigkeit; platz?: string }>(),
};

export class Tagesgang {
  private tag = NaN;
  private plan: Fahrplan | undefined;
  constructor(readonly bewohner: Bewohner, private readonly uhr: Spieluhr, private readonly meter: (ll: Punkt) => Punkt,
    private readonly augenblick: () => Augenblick) {}

  /** Der Ablauf von heute; für Anzeige und Prüfung. */
  get ablauf(): string | undefined { return this.plan?.ablauf; }
  jetzt(jetztMs: number): Aufenthalt {
    const t = this.uhr.jetzt(jetztMs), heute = Math.floor(t);
    if (heute !== this.tag || !this.plan) {
      this.tag = heute;
      const a = zuTagesbeginn({ ...this.augenblick(), tag: t });
      this.plan = baueFahrplan(this.bewohner, ablaufVon(this.bewohner, a), this.meter);
    }
    return aufenthalt(this.bewohner, this.plan, (t - heute) * TAG_SEKUNDEN, this.meter);
  }
}
