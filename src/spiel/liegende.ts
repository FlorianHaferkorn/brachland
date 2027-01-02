/**
 * BRACHLAND — Erlöste, die etwas tragen, bleiben liegen (D1802, D1803)
 *
 * Wer erlöst wird, ist tot und verschwindet aus der Welt. Trägt das Tier etwas (den Gleiter am Quelltopf, das Bündel der
 * Spielfigur), bleibt es liegen, bis alles genommen ist. Der Eintrag steht im Spielstand: Weggehen, Rasten und Laden
 * ändern nichts daran. Getötete und Gereinigte geben ihren Lohn wie bisher sofort.
 *
 * Erlöst wird, solange nicht `?erloesen=0` gilt. Lesen gilt immer: Wer den Schalter abstellt, findet das Tier noch dort.
 * Gezeichnet wird es in `kampf/Liegende.tsx`. Ohne three.js und React.
 */
import { schalterAn } from './schalter.js';
import erloesen from '../../content/erloesen.json';
import OEKONOMIE_ROH from '../../content/oekonomie.json';
import { anzahl, packe, traegtBuendel, type Bestand } from './buendel.js';
import type { Spielstand } from './spielstand.js';

export interface Liegender {
  id: string; region: string; kreatur: string;
  x: number; z: number; blick: number;
  /** Was es noch trägt, nie leer. */
  inhalt: Record<string, number>;
}
type Stand = Partial<Pick<Spielstand, 'liegende'>>;
type Ort = { region: string; x: number; z: number };

/** Legt den Erlösten hin, wenn er etwas trägt. `lohn` ist, was er ohnehin gibt; ein Bündel nimmt er vom Rücken dazu. */
export function legeHin<S extends Pick<Spielstand, 'buendel' | 'reviere' | 'liegende'>>(
  s: S, tier: Omit<Liegender, 'inhalt'>, zeit: number, lohn: Record<string, number> = {}): S {
  const n = traegtBuendel(s, tier, zeit), inhalt = { ...lohn };
  for (const [g, m] of Object.entries(s.buendel?.[n]?.inhalt ?? {})) inhalt[g] = (inhalt[g] ?? 0) + m;
  if (!anzahl(inhalt)) return s;
  const { id, region, kreatur, x, z, blick } = tier;
  return { ...s, ...(n >= 0 && { buendel: s.buendel!.filter((_, i) => i !== n) }),
    liegende: [...s.liegende ?? [], { id, region, kreatur, x, z, blick, inhalt }] };
}

/** Der nächste Erlöste, bei dem noch etwas zu nehmen ist. */
export function naechsterLiegender(s: Stand, ort: Ort, bis: number = OEKONOMIE_ROH.tod.aufhebenM): Liegender | null {
  let beste: Liegender | null = null;
  for (const l of s.liegende ?? []) {
    const d = Math.hypot(l.x - ort.x, l.z - ort.z);
    if (l.region === ort.region && d <= bis) { bis = d; beste = l; }
  }
  return beste;
}

/** Nimmt, was in den Beutel passt. Der Rest bleibt am Tier. `null`, wenn nichts da ist oder nichts passt. */
export function nimmVomLiegenden(s: Pick<Spielstand, 'beutel' | 'liegende'>, ort: Ort, gegenstaende: Bestand):
  { stand: Pick<Spielstand, 'beutel' | 'liegende'>; genommen: Record<string, number> } | null {
  const l = naechsterLiegender(s, ort);
  if (!l) return null;
  const { beutel, rest, genommen } = packe(l.inhalt, s.beutel, gegenstaende);
  if (!anzahl(genommen)) return null;
  return { genommen, stand: { beutel, liegende: s.liegende!.flatMap(x => x !== l ? [x] : anzahl(rest) ? [{ ...x, inhalt: rest }] : []) } };
}

/** Trägt noch ein Erlöster diesen Gegenstand? Dann hat ihn die Spielfigur nicht. */
export const liegtNoch = (s: Stand, gegenstand: string): boolean => !!s.liegende?.some(l => (l.inhalt[gegenstand] ?? 0) > 0);

/** D1848. Grundriss der gezeichneten Haut in Blickrichtung, Maße in m.
 * Hang als Höhenänderung je Meter in X und Z. */
export interface Liegestelle {
  x: number; z: number; blick: number; halbLaenge: number; halbBreite: number;
  hangX: number; hangZ: number; druck: number;
}
export const LIEGEGRAS_AN = schalterAn('liegegras');
export const LIEGEPLATZ = 8;
type Spur = { stelle: Liegestelle; freiSeit: number | null; abstand2: number };

/** Eine Spur pro Tier. Der Platz im Puffer wird erst nach der Entfernung
 * zur Spielfigur vergeben. Freie Stellen weichen den noch belegten. */
export class Liegegras {
  private readonly spuren = new Map<string, Spur>();
  private readonly nah: Spur[] = [];
  readonly zahl = { value: 0 };
  readonly ort = { value: new Float32Array(4 * LIEGEPLATZ) };
  readonly mass = { value: new Float32Array(4 * LIEGEPLATZ) };
  readonly hang = { value: new Float32Array(2 * LIEGEPLATZ) };

  belege(id: string, stelle: Liegestelle) {
    this.spuren.set(id, { stelle, freiSeit: null, abstand2: 0 });
  }
  gibFrei(id: string, stelle: Liegestelle) {
    const spur = this.spuren.get(id);
    // Beim Wechsel vom Kampf zum Spielstand kann schon die neue Zeichnung da sein.
    if (spur?.stelle === stelle) spur.freiSeit = 0;
  }
  leere() {
    this.spuren.clear();
    this.nah.length = this.zahl.value = 0;
    this.ort.value.fill(0); this.mass.value.fill(0); this.hang.value.fill(0);
  }
  schritt(x: number, z: number, dt: number) {
    if (!this.spuren.size) return;
    const dauer = erloesen.liegegras.aufrichtenS, nah = this.nah;
    nah.length = 0;
    for (const [id, spur] of this.spuren) {
      if (spur.freiSeit !== null && (spur.freiSeit += dt) >= dauer) {
        this.spuren.delete(id);
        continue;
      }
      const s = spur.stelle;
      spur.abstand2 = (s.x - x) ** 2 + (s.z - z) ** 2;
      nah.push(spur);
    }
    if (!nah.length) return this.leere();
    nah.sort((a, b) => Number(a.freiSeit !== null) - Number(b.freiSeit !== null) || a.abstand2 - b.abstand2);
    this.zahl.value = Math.min(LIEGEPLATZ, nah.length);
    for (let i = 0; i < this.zahl.value; i++) {
      const { stelle: s, freiSeit } = nah[i], t = (freiSeit ?? 0) / dauer, k = 4 * i;
      const o = this.ort.value, m = this.mass.value;
      o[k] = s.x; o[k + 1] = s.z; o[k + 2] = Math.sin(s.blick); o[k + 3] = Math.cos(s.blick);
      m[k] = s.halbLaenge; m[k + 1] = s.halbBreite;
      m[k + 2] = s.druck * (1 - t * t * (3 - 2 * t));
      m[k + 3] = freiSeit === null ? s.druck : 0; // Schatten nur solange der Leib da ist
      this.hang.value[2 * i] = s.hangX; this.hang.value[2 * i + 1] = s.hangZ;
    }
  }
}
