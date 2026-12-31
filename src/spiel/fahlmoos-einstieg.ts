import ankunftDatei from '../../content/orte/torfstadel/ankunft.json';
import { satzfassung } from './saetze.js';

const ankunft = satzfassung('content/orte/torfstadel/ankunft.json', ankunftDatei);

/** Der Hinweis gehört zur bestätigten Ankunft am Südrand, solange beide Orte unbekannt sind. */
export function fahlmoosAnkunftshinweis(
  von: string,
  nach: string,
  besuchteOrte: readonly string[],
): string | undefined {
  if (von === ankunft.von && nach === ankunft.nach
      && !ankunft.bekannteOrte.some(ort => besuchteOrte.includes(ort))) {
    return ankunft.text;
  }
  return undefined;
}
