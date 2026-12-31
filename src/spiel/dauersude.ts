/**
 * BRACHLAND — Dauersude: Leben und Ausdauer wachsen (D908)
 *
 * Entschieden seit D400/D402: Die Figur hat keine Stufen. Stärker wird sie durch Sude, die die Alte kocht, aus drei
 * Wurzeln von weit oben und einem Teil von einem Verhärteten oder Regenten. Getötet gibt er Mark, das trägt nur Leben.
 * Gereinigt gibt er seinen Abwurf, der trägt Leben oder Ausdauer. Was ein erlöster Verhärteter gibt, steht in
 * `content/erloesen.json` (D1802). Gewöhnliche Tiere heben nie einen Wert.
 *
 * Mark und Abwurf liegen nicht im Beutel. Sie folgen aus dem Spielstand (wer besiegt, gereinigt, geheilt ist), so gehen
 * sie nicht verloren und zählen auch für Kämpfe von früher. Gespeichert wird nur, was gekocht ist.
 *
 * Abweichung von der Wirklichkeit (D398): Kein Sud macht dauerhaft zäher. Vorgabe seit D1363, `?flasche=0` schaltet ab.
 * Ohne three.js und React.
 */
import OEKONOMIE_ROH from '../../content/oekonomie.json';
import { reicht, ziehe } from './oekonomie.js';
import type { Spielstand } from './spielstand.js';
import type { Tauschzeile } from './tausch.js';
import { ERLOESEN } from './erloesung.js';
import { istVerhaertet } from './verhaertete.js';

const B = OEKONOMIE_ROH.brauen;
type Sud = typeof B.dauersude[number];
type Sudstand = Pick<Spielstand, 'beutel' | 'besiegt' | 'gereinigt' | 'regenten' | 'geheilt' | 'gebraut' | 'erloest'>;
export interface Bossteil { von: string; teil: string }

/** Alle Teile, auch die schon verkochten. Ein geheilter Regent gibt den Abwurf, auch wenn er vorher im Kampf fiel. */
export function bossteile(s: Sudstand): Bossteil[] {
  const { getoetet, gereinigt } = B.bossteil;
  const raus = new Map<string, string>();
  for (const id of s.besiegt) if (istVerhaertet(id)) raus.set(id, getoetet);
  for (const id of s.regenten) raus.set(id, getoetet);
  for (const id of [...s.gereinigt.filter(istVerhaertet), ...s.geheilt]) raus.set(id, gereinigt);
  for (const id of s.erloest ?? []) if (istVerhaertet(id)) raus.set(id, ERLOESEN.bossteil);
  return [...raus].map(([von, teil]) => ({ von, teil }));
}

/** Das Teil für diesen Sud, das sonst am wenigsten taugt: Mark vor Abwurf. */
function teilFuer(sud: Sud, s: Sudstand): Bossteil | undefined {
  const weg = new Set((s.gebraut ?? []).map(g => g.von));
  const frei = bossteile(s).filter(t => !weg.has(t.von) && sud.bossteile.includes(t.teil));
  return frei.find(t => t.teil === B.bossteil.getoetet) ?? frei[0];
}

const gekocht = (sud: Sud, s: Pick<Spielstand, 'gebraut'>): number => Math.min(sud.hoechstens, (s.gebraut ?? []).filter(g => g.sud === sud.id).length);

/** Zuschlag auf das volle Leben und die volle Ausdauer. */
export function vitalwerte(s: Pick<Spielstand, 'gebraut'>): { leben: number; ausdauer: number } {
  const raus = { leben: 0, ausdauer: 0 };
  for (const sud of B.dauersude) raus[sud.wert as keyof typeof raus] += gekocht(sud, s) * sud.plus;
  return raus;
}

const WERT = { leben: 'Leben', ausdauer: 'Ausdauer' } as Record<string, string>;
const TEIL = { [B.bossteil.getoetet]: 'Mark', [B.bossteil.gereinigt]: 'Abwurf' } as Record<string, string>;

/** Was die Alte kochen kann. Ohne passendes Teil steht der Sud da, geht aber nicht. */
export function sudeBei(ort: string, s: Sudstand): Tauschzeile[] {
  if (ort !== B.bei) return [];
  return B.dauersude.filter(sud => gekocht(sud, s) < sud.hoechstens).map(sud => {
    const teil = teilFuer(sud, s), preis = sud.preis as unknown as Record<string, number>;
    const braucht = teil ? TEIL[teil.teil] : sud.bossteile.map(t => TEIL[t]).join(' oder ') + ' fehlt';
    return { id: `${B.bei}:sud-${sud.id}`, bei: B.bei, gibt: {}, nimmt: { ...preis }, jeRast: false, ruht: false,
      kann: !!teil && reicht(preis, s.beutel), name: `${sud.name}: ${WERT[sud.wert]} +${sud.plus} (${braucht})` };
  });
}

/** Einmal kochen. `null`, wenn Wurzeln oder Teil fehlen oder die ID keinen Sud meint. */
export function koche(id: string, s: Sudstand): Pick<Spielstand, 'beutel' | 'gebraut'> | null {
  const z = sudeBei(id.split(':')[0], s).find(x => x.id === id), sud = B.dauersude.find(x => id === `${B.bei}:sud-${x.id}`);
  const teil = sud && teilFuer(sud, s);
  if (!z?.kann || !sud || !teil) return null;
  return { beutel: ziehe(z.nimmt, s.beutel), gebraut: [...s.gebraut ?? [], { sud: sud.id, von: teil.von }] };
}
