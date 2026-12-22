/**
 * BRACHLAND — Das Stück „Der Eimer“ (D809)
 *
 * Der Wolf der Felsmulde greift an, was nicht zum neuen Land gehört. Die Magd hat er vorbeigelassen. Der Ausgang wird
 * aus dem Spielstand abgeleitet, gespeichert wird nichts Eigenes. Hinter `?stueck=1`. Rein, ohne three.js und React.
 */
import type { Stueck } from '../data/schema.js';

export type Stueckausgang = 'getoetet' | 'gereinigt' | 'umgangen';
export interface Stueckstand {
  besiegt: readonly string[];
  gereinigt?: readonly string[];
  fragmente: readonly string[];
  auftraege?: Readonly<Record<string, string>>;
  /** Gedächtnis der Bewohner (D863); hier zählt nur, an welchem Tag etwas geschah. */
  bewohner?: { je: Readonly<Record<string, { merker: Readonly<Record<string, number>> }>> };
}

export const stueckAktiv = (suche: string): boolean => new URLSearchParams(suche).get('stueck') === '1';

/** `null`, solange weder über den Wolf entschieden noch der Eimer gefunden ist. */
export function stueckausgang(s: Stueck, stand: Stueckstand): Stueckausgang | null {
  if (stand.gereinigt?.includes(s.wolf.id)) return 'gereinigt';
  if (stand.besiegt.includes(s.wolf.id)) return 'getoetet';
  return s.auftrag.ziel.art === 'finde' && stand.fragmente.includes(s.auftrag.ziel.fragment) ? 'umgangen' : null;
}

/** Was ein Bewohner nach der Rückkehr sagt. Wer zum Ausgang nichts zu sagen hat, behält seinen Ortstext. */
export function stueckstimme(s: Stueck, stand: Stueckstand, ort: string, tag: number): string | undefined {
  const ausgang = stueckausgang(s, stand), stimme = s.rueckkehr[ort];
  if (!ausgang || !stimme) return undefined;
  const erst = ausgang === 'getoetet' ? stimme.getoetetErstNach : undefined;
  if (erst) {
    const t = stand.bewohner?.je[erst.bei]?.merker[erst.merker];
    if (t === undefined || Math.floor(t) >= Math.floor(tag)) return undefined;
  }
  return stimme[ausgang];
}

/** Hat der Spieler die Mulde nach der Entscheidung verlassen? Vor seinen Augen wechselt oder erscheint kein Tier. */
export function muldeVerlassen(s: Stueck, stand: Stueckstand, abstandZurMulde: number): boolean {
  const ausgang = stueckausgang(s, stand);
  return (ausgang === 'gereinigt' || ausgang === 'getoetet')
    && (stand.auftraege?.[s.auftrag.id] === 'abgeholt' || abstandZurMulde >= s.wolf.folgtAb);
}

export interface Stuecktier { id: string; kreatur: string; stufe: number; ort: [number, number]; blick: number; /** Am Bach bleibt er, wo er ist (D868). */ ruht?: true }

/**
 * Wer wo steht. Der Gereinigte folgt dem Träger der Klammer an den Bach. Ist der Wolf tot, hält niemand mehr auf, was von
 * oben kommt. Den Toten selbst nimmt die Szene über `besiegt` heraus.
 */
export function stuecktiere(s: Stueck, stand: Stueckstand, verlassen: boolean): Stuecktier[] {
  const { id, kreatur, stufe, mulde, bach } = s.wolf, ausgang = stueckausgang(s, stand);
  const wolf = { id, kreatur, stufe, ...(verlassen && ausgang === 'gereinigt' ? { ...bach, ruht: true as const } : mulde) };
  return verlassen && ausgang === 'getoetet' ? [wolf, ...s.nachTod] : [wolf];
}

// ---------------------------------------------------- D868: der Wolf am Bach

type Punkt = readonly [number, number];
const fern = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Näher tritt niemand an sein Gegenüber heran. */
const ARMLAENGE = 1.2;

/**
 * Wohin die Magd bei der Übergabe geht: zwei Schritte auf den Spieler zu. Steht er so, dass sie dabei knapp an der Grenze
 * des Wolfs vorbeikäme, hält sie sich etwas zu ihm hin, höchstens um `seitlich` Grad. Kommt der Spieler von der anderen
 * Seite, geht sie vom Wolf weg, und es geschieht nichts.
 */
export function uebergabeziel(s: Stueck, von: Punkt, spieler: Punkt, wolf: Punkt): [number, number] {
  const u = s.uebergabe, weit = Math.min(u.schritte * u.weite, Math.max(0, fern(von, spieler) - ARMLAENGE));
  const zu = (p: Punkt) => Math.atan2(p[1] - von[1], p[0] - von[0]), gerade = zu(spieler);
  const ab = Math.atan2(Math.sin(zu(wolf) - gerade), Math.cos(zu(wolf) - gerade));
  const ort = (grad: number): [number, number] => {
    const w = gerade + Math.sign(ab) * Math.min(Math.abs(ab), grad * Math.PI / 180);
    return [von[0] + Math.cos(w) * weit, von[1] + Math.sin(w) * weit];
  };
  for (let g = 0; g <= u.seitlich; g += 5) if (fern(ort(g), wolf) < s.wolf.weicht.unter - .2) return ort(g);
  return ort(0);
}

/**
 * Vor wem der Wolf gerade zurückgeht: der Nächste aus `scheut`, der unter die Grenze kommt. Alle anderen lässt er heran.
 * Die Szene fragt ohne Grenze: Wann er sich wieder aufrichtet, entscheidet `world/zurueckweichen.ts`.
 */
export function wolfWeichtVor(s: Stueck, scheut: readonly string[], wolf: Punkt, figuren: ReadonlyMap<string, { x: number; z: number }>,
  grenze = s.wolf.weicht.unter): { x: number; z: number } | null {
  let nah = grenze, wer: { x: number; z: number } | null = null;
  for (const id of scheut) {
    const f = figuren.get(id), d = f ? fern([f.x, f.z], wolf) : Infinity;
    if (f && d < nah) { nah = d; wer = { x: f.x, z: f.z }; }
  }
  return wer;
}

/** Zwischen Reinigung und Übergabe wartet die Magd an ihrem Platz am Bach (`uebergabe.platz`): Der Auslöser hängt an diesem Platz. */
export const erwartetSpieler = (s: Stueck, stand: Stueckstand, verlassen: boolean): boolean =>
  verlassen && stueckausgang(s, stand) === 'gereinigt' && stand.bewohner?.je[s.auftrag.geber]?.merker['wolf-rein'] === undefined;

/** Wer an dem Tag, an dem der Wolf nachgekommen ist, bei ihm steht. Vor wem er zurückgeht, der steht nicht dort. */
export function stehtBeimWolf(s: Stueck, stand: Stueckstand, verlassen: boolean, wer: string, scheut: readonly string[], tag: number): boolean {
  if (!s.plaetze[wer]?.beimWolf || !verlassen || stueckausgang(s, stand) !== 'gereinigt' || scheut.includes(wer)) return false;
  const t = stand.bewohner?.je[s.auftrag.geber]?.merker['wolf-rein'];
  return t === undefined || Math.floor(t) >= Math.floor(tag);
}
