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

const uebergeben = (s: Stueck, stand: Stueckstand): boolean => stand.auftraege?.[s.auftrag.id] === 'abgeholt'
  || stand.bewohner?.je[s.auftrag.geber]?.merker['wolf-rein'] !== undefined;

/** Was ein Bewohner nach der Rückkehr sagt. Wer zum Ausgang nichts zu sagen hat, behält seinen Ortstext. */
export function stueckstimme(s: Stueck, stand: Stueckstand, ort: string, tag: number): string | undefined {
  const ausgang = stueckausgang(s, stand), stimme = s.rueckkehr[ort];
  if (!ausgang || !stimme) return undefined;
  // Vom Wolf am Bach redet erst jemand, wenn die Magd dort war: Vorher ist er noch unterwegs, und sein Aufstehen fehlt (D871).
  if (ausgang === 'gereinigt' && !uebergeben(s, stand)) return undefined;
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
 * D871: Zwei Zeitpunkte. `verlassen`: Der Spieler ist von der Mulde weg, dann stellen sich die Leute am Bach um, außer
 * Sicht. `wolfDa`: Der Gereinigte ist ihm nachgegangen und sitzt an seinem Platz. Dazwischen wartet die Übergabe.
 */
export interface Muldenstand { verlassen: boolean; wolfDa: boolean }
export const MULDE_ANFANG: Muldenstand = { verlassen: false, wolfDa: false };

/**
 * Ein Takt. `folgt`: Der Wolf ist gerade unterwegs. `geladen`: der erste Blick auf einen geladenen Stand. Wer den Spieler
 * fern der Mulde absetzt, setzt auch den Wolf an seinen Platz; gesehen hat es niemand.
 */
export function muldenschritt(s: Stueck, stand: Stueckstand, m: Muldenstand, abstandZurMulde: number,
  { folgt, geladen }: { folgt: boolean; geladen: boolean }): Muldenstand {
  const verlassen = m.verlassen || muldeVerlassen(s, stand, abstandZurMulde);
  const wolfDa = m.wolfDa || (verlassen && (geladen || !folgt));
  return verlassen === m.verlassen && wolfDa === m.wolfDa ? m : { verlassen, wolfDa };
}

/** Gereinigt, aber noch auf dem Weg, und die Magd hat ihn noch nicht gesehen: So lange beginnt die Übergabe nicht. */
export const wolfUnterwegs = (s: Stueck, stand: Stueckstand, wolfDa: boolean): boolean =>
  !wolfDa && stueckausgang(s, stand) === 'gereinigt' && !uebergeben(s, stand);

/**
 * Wer wo steht. Der Gereinigte folgt dem Träger der Klammer an den Bach. Ist der Wolf tot, hält niemand mehr auf, was von
 * oben kommt. Den Toten selbst nimmt die Szene über `besiegt` heraus.
 */
export function stuecktiere(s: Stueck, stand: Stueckstand, { verlassen, wolfDa }: Muldenstand): Stuecktier[] {
  const { id, kreatur, stufe, mulde, bach } = s.wolf, ausgang = stueckausgang(s, stand);
  const wolf = { id, kreatur, stufe, ...(wolfDa && ausgang === 'gereinigt' ? { ...bach, ruht: true as const } : mulde) };
  return verlassen && ausgang === 'getoetet' ? [wolf, ...s.nachTod] : [wolf];
}

// ---------------------------------------------------- D868: der Wolf am Bach

type Punkt = readonly [number, number];
const fern = (a: Punkt, b: Punkt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Näher tritt niemand an sein Gegenüber heran; seitlich vorbei reicht eine Schulterbreite. */
const ARMLAENGE = 1.2, SCHULTER = .9;

/**
 * Wohin die Magd bei der Übergabe geht: zwei Schritte auf den Spieler zu. Käme sie dabei knapp an der Grenze des Wolfs
 * vorbei oder steht der Spieler zu dicht für zwei Schritte, geht sie schräg an ihm vorbei, höchstens um `seitlich` Grad.
 * Kommt der Spieler von der anderen Seite, geht sie vom Wolf weg, und es geschieht nichts.
 */
export function uebergabeziel(s: Stueck, von: Punkt, spieler: Punkt, wolf: Punkt): [number, number] {
  const u = s.uebergabe, gerade = Math.atan2(spieler[1] - von[1], spieler[0] - von[0]);
  const ort = (grad: number): [number, number] => {
    const w = gerade + grad * Math.PI / 180, bei = (r: number): [number, number] => [von[0] + Math.cos(w) * r, von[1] + Math.sin(w) * r];
    let weit = 0;
    for (let r = .1; r <= u.schritte * u.weite + 1e-9 && fern(bei(r), spieler) >= (grad ? SCHULTER : ARMLAENGE); r += .1) weit = r;
    return bei(weit);
  };
  for (let g = 0; g <= u.seitlich; g += 5) {
    const nah = [ort(g), ort(-g)].sort((a, b) => fern(a, wolf) - fern(b, wolf))[0];
    if (fern(nah, wolf) < s.wolf.weicht.unter - .2) return nah;
  }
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
