/**
 * BRACHLAND — Jemand wird geführt (D868–D870)
 *
 * Drei Fälle, in denen ein Bewohner nicht seinem Tag folgt: Er steht an einem festen Platz und tritt ab und zu heran, er
 * geht bei der Übergabe zwei Schritte, oder er begleitet den Spieler. Jeder liefert je Bild einen Aufenthalt, die Szene
 * (`tagesfigur.ts`) geht dorthin. Ohne three.js und React; Orte in Metern.
 */
import type { Bewohner, Geleit } from '../data/schema.js';
import { fortschritt, GELEIT_ANFANG, geleitschritt, nebenher, wegseite, aufWeg, type Geleitlauf } from './geleit.js';
import type { Gang } from './gang.js';
import { aufenthalt, baueFahrplan, gehtHeim, type Aufenthalt, type Fahrplan } from './tageslauf.js';
import { TAG_SEKUNDEN, type Spieluhr } from './uhr.js';

type Punkt = readonly [number, number];
export interface Standplatz { ort: Punkt; /** Bogenmaß wie `Aufenthalt.drehung`. */ drehung: number; platz: string; /** So weit tritt er in Blickrichtung heran. */ tritt: number }

/** Sekunden je Runde: abwarten, herantreten, dort bleiben, zurück. */
const RUNDE = 26, HERAN = [6, 20] as const;
const steht = (x: number, z: number, p: Standplatz): Aufenthalt =>
  ({ x, z, drehung: p.drehung, tut: 'stehen', last: 'keine', platz: p.platz, tempo: 0 });

/** Fester Platz ohne Tageslauf. Wechselt der Platz, geht er hinüber. */
export class Standgang implements Gang {
  constructor(private readonly platz: () => Standplatz, private readonly versatz = 0) {}
  jetzt(jetztMs: number): Aufenthalt {
    const p = this.platz(), t = (jetztMs / 1000 + this.versatz) % RUNDE;
    const vor = t >= HERAN[0] && t < HERAN[1] ? p.tritt : 0;
    return steht(p.ort[0] - Math.sin(p.drehung) * vor, p.ort[1] - Math.cos(p.drehung) * vor, p);
  }
}

/**
 * Tagsüber ein `Standgang`, abends zu Fuß ins Haus, morgens zurück (D878). Der Weg beginnt dort, wo er an diesem Tag
 * steht. Wechselt der Platz über Nacht, merkt es niemand: Da ist er im Haus.
 */
export class Abendgang implements Gang {
  private readonly plaene = new Map<string, Fahrplan>();
  constructor(private readonly b: Bewohner, private readonly abend: { platz: string; ab: number; bis: number },
    private readonly uhr: Spieluhr, private readonly meter: (ll: Punkt) => Punkt, private readonly platz: () => string, private readonly stand: Gang) {}

  private plan(): Fahrplan {
    const von = this.platz();
    let f = this.plaene.get(von);
    if (!f) {
      const eine = (platz: string, tut: 'stehen' | 'drinnen') => [{ platz, tut, last: 'keine' as const }];
      f = baueFahrplan(this.b, { id: 'abend', bloecke: [{ ab: this.abend.bis, stationen: eine(von, 'stehen') },
        { ab: this.abend.ab, stationen: eine(this.abend.platz, 'drinnen') }] }, this.meter);
      this.plaene.set(von, f);
    }
    return f;
  }
  private sekunde(ms: number): number { return (this.uhr.jetzt(ms) % 1) * TAG_SEKUNDEN; }
  heim(ms: number): boolean { return gehtHeim(this.plan(), this.sekunde(ms)); }
  jetzt(ms: number): Aufenthalt {
    const a = aufenthalt(this.b, this.plan(), this.sekunde(ms), this.meter);
    // Drinnen spricht ihn niemand an: Er hat dafür keine Worte.
    return a.tut === 'stehen' ? this.stand.jetzt(ms) : a.tut === 'drinnen' ? { ...a, zu: true } : a;
  }
}

export interface Geleitumfeld {
  spieler: () => Punkt | undefined;
  figur: (id: string) => Punkt | undefined;
  imKampf: () => boolean;
  /** Im Gespräch, im Menü: Er wartet, die Zeit steht. */
  ruht: () => boolean;
  bereit: () => boolean;
  sagt: (text: string) => void;
  /** Einmal, wenn das gemeinsame Stück vorbei ist, gleich wie. */
  vorbei: () => void;
}
/** Wer vorausläuft, läuft so weit neben der Wegmitte: Hinter ihm sieht man den Weg, und der Spieler verdeckt ihn nicht. */
const VERSATZ = .9;
/** Meter je Sekunde, mit denen sie die Seite wechselt. */
const SEITENWECHSEL = 1.2;

/** Baut die Führung für ein Geleit. Sie wird nur aus der Szene gerufen, einmal je Bild. */
export function baueGeleitgang(g: Geleit, weg: readonly Punkt[], u: Geleitumfeld): (jetztMs: number) => Aufenthalt | undefined {
  let lauf: Geleitlauf = GELEIT_ANFANG, vorher = NaN, seite = 0;
  return ms => {
    const dt = Math.min(.1, Math.max(0, (ms - vorher) / 1000 || 0)), s = u.spieler(), hier = u.figur(g.wer);
    vorher = ms;
    if (!s || !hier || lauf.phase === 'fertig') return undefined;
    if (lauf.phase === 'wartet') {
      if (u.ruht() || !u.bereit()) return undefined;
      // Er beginnt dort, wo er gerade ist, nicht am Anfang des Wegs.
      lauf = { ...lauf, s: fortschritt(weg, hier, 0, Infinity) };
    }
    if (!u.ruht()) {
      const alt = lauf.phase, x = geleitschritt(g, weg, lauf, { spieler: s, dt, imKampf: u.imKampf(), bereit: true });
      lauf = x.lauf;
      if (x.sagt) u.sagt(x.sagt);
      if (alt === 'geht' && lauf.phase !== 'geht') u.vorbei();
    }
    if (lauf.phase === 'wartet' || lauf.phase === 'fertig') return undefined;
    const heim = lauf.phase === 'heim', { ort, richtung } = aufWeg(weg, lauf.s);
    let [x, z] = ort;
    if (g.neben && lauf.phase === 'geht') {
      const m = u.figur(g.neben.meidet), zu = m ? wegseite(weg, lauf.s, m) : 1;
      const soll = lauf.s < g.neben.beiMeter ? zu : -zu;
      seite = seite === 0 ? soll : seite + Math.sign(soll - seite) * Math.min(Math.abs(soll - seite), SEITENWECHSEL / g.neben.abstand * dt);
      // Genau null hiesse „noch nicht gewählt“.
      if (seite === 0) seite = soll * 1e-3;
      [x, z] = nebenher(weg, lauf.s, s, seite, g.neben.abstand);
    } else if (g.neben && !heim) [x, z] = hier;
    else if (lauf.phase === 'geht') {
      // Erst hinter den Bohlen wieder zur Seite treten, mit derselben Quergeschwindigkeit wie neben dem Spieler.
      const seitlich = g.einspurigBis === undefined ? VERSATZ
        : Math.min(VERSATZ, Math.max(0, lauf.s - g.einspurigBis) * SEITENWECHSEL / g.tempo);
      [x, z] = nebenher(weg, lauf.s, ort, 1, seitlich);
    }
    const v = heim ? -1 : 1;
    return { x, z, drehung: Math.atan2(-richtung[0] * v, -richtung[1] * v), tut: 'gehen', last: 'keine', platz: 'geleit',
      tempo: heim ? g.tempoHeim : g.tempo, gefuehrt: true };
  };
}
