/**
 * BRACHLAND — Was bei den Fundstücken liegt (D915, `?funde=1`)
 *
 * Der Entwurf D393 zählt für das Œntal Dinge auf, die einmalig in der Welt liegen: Span, Federstahl, Eichsiegel,
 * Setzlinge, Reinproben (`content/oekonomie.json` `regionen.*.einmalig`). Gelegen haben sie nirgends. Jetzt liegen sie bei
 * den Fundstücken (`fund` in `content/fragmente/`): Wer die Stelle gelesen hat, nimmt es mit.
 *
 * Gemerkt wird, wessen Fund schon im Beutel war (`funde`). So bekommt auch ein alter Stand, was er längst gelesen hat.
 *
 * Abweichung von der Wirklichkeit (D398): Passt etwas nicht mehr in den Beutel, kommt es nach, sobald Platz ist, auch
 * fern vom Ort. Der Text einer Stelle lässt sich nur einmal lesen, sonst ginge es verloren.
 *
 * Reine Regeln, ohne three.js und React.
 */
import type { Fragment, Gegenstand } from '../data/schema.js';
import { AUSRUESTUNG_AN, schalterAn } from './region.js';
import type { Spielstand } from './spielstand.js';

export const FUNDE_AN = AUSRUESTUNG_AN || schalterAn('funde');
type Fundstand = Pick<Spielstand, 'beutel' | 'fragmente' | 'funde'>;

/** Zweiter Fund am selben Ort mit eigener Quittung. Auch alte Stände, die dort schon
 * Stahl mitgenommen haben, können das Stück noch bekommen. */
type Fund = Pick<Fragment, 'id' | 'fund'> & { quittung?: string };
export function kleiderfunde(fragmente: ReadonlyMap<string, Fragment>, waren: Iterable<Gegenstand>): Fund[] {
  const funde: Fund[] = [];
  for (const g of waren) {
    const id = g.wirkung.art === 'zeug' && g.wirkung.stoff?.fundort;
    if (!id) continue;
    if (!fragmente.has(id)) throw Error('Fundort fehlt für ' + g.id);
    funde.push({ id, quittung: 'zeug-' + g.id, fund: { gegenstand: g.id, menge: 1 } });
  }
  return funde;
}

/** Alles, was zu gelesenen Stellen gehört und noch nicht im Beutel war. `null`, wenn nichts ansteht oder nichts passt. */
export function nimmFunde(s: Fundstand, fragmente: Iterable<Fund>, waren: ReadonlyMap<string, Pick<Gegenstand, 'traglast' | 'einmalig'>>):
  { stand: Pick<Spielstand, 'beutel' | 'funde'>; genommen: Record<string, number> } | null {
  const beutel = { ...s.beutel }, genommen: Record<string, number> = {}, neu: string[] = [];
  for (const { id, fund, quittung = id } of fragmente) {
    if (!fund || !s.fragmente.includes(id) || s.funde?.includes(quittung)) continue;
    const ware = waren.get(fund.gegenstand), hat = beutel[fund.gegenstand] ?? 0;
    // Ein einmaliges Stück, das man schon hat, gilt als genommen.
    if (!(ware?.einmalig && hat > 0)) {
      if (hat + fund.menge > (ware?.traglast ?? Infinity)) continue;
      beutel[fund.gegenstand] = hat + fund.menge;
      genommen[fund.gegenstand] = (genommen[fund.gegenstand] ?? 0) + fund.menge;
    }
    neu.push(quittung);
  }
  return neu.length ? { stand: { beutel, funde: [...s.funde ?? [], ...neu] }, genommen } : null;
}
