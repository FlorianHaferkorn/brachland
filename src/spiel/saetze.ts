/**
 * BRACHLAND — Alte oder neue Sätze (D1802)
 *
 * Die eine Auswahl für alle Texte, die seit 01.01.2027 mit der Erlösen-Regel gelten. Die Liste steht in `content/erloesen-saetze.json`
 * (Datei, alter Satz, neuer Satz). Mit `?erloesen=0` kommt jede Datei unverändert zurück, dasselbe Objekt.
 *
 * - `satzfassung` nimmt eine geladene Inhaltsdatei und ersetzt die Sätze darin, auch in der `questsprache`-Fassung.
 *   Alle Lader rufen sie auf dem rohen JSON auf, vor Schema und Sprachfassung.
 * - `textfassung` umschließt einen festen Text im Code: Knöpfe und Hinweise.
 *
 * Fehlt ein alter Satz, wirft `satzfassung`. `npm run validate` prüft die ganze Liste (`tools/satzliste.ts`), auch dass jede
 * genannte Datei wirklich über diese Auswahl läuft. Ohne three.js und React.
 */
import SAETZE_ROH from '../../content/erloesen-saetze.json';
import { Satzliste } from '../data/schema.js';
import { ERLOESEN_AN } from './erloesung.js';

export const SAETZE = Satzliste.parse(SAETZE_ROH);

export function satzfassung<T>(datei: string, roh: T, an = ERLOESEN_AN, liste: Satzliste = SAETZE): T {
  if (!an) return roh;
  let stand: unknown = roh;
  for (const s of liste) {
    if (s.datei !== datei) continue;
    let treffer = 0;
    const ersetze = (x: unknown): unknown => {
      if (typeof x === 'string') {
        const teile = x.split(s.alt);
        treffer += teile.length - 1;
        return teile.join(s.neu);
      }
      if (Array.isArray(x)) return x.map(ersetze);
      return x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, ersetze(v)])) : x;
    };
    stand = ersetze(stand);
    if (!treffer) throw new Error(`erloesen-saetze.json: In '${datei}' fehlt der alte Satz „${s.alt}“.`);
  }
  return stand as T;
}

/** Fester Text im Code. Der alte Satz in der Liste muss genau der umschlossene sein. */
export function textfassung(text: string, an = ERLOESEN_AN, liste: Satzliste = SAETZE): string {
  return (an && liste.find(s => s.datei.startsWith('src/') && s.alt === text)?.neu) || text;
}
