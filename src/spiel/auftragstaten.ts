/**
 * BRACHLAND — Taten für die Auftragswertung (D881)
 *
 * Die eine Stelle, an der aus dem Spielstand wird, was die Aufträge einer Region zählen: der Bestand selbst, die Brücke
 * für Tiere ohne Echtzeitkampf (D808) und die Altstände, in denen ein Regentensieg nur in `besiegt` steht. `main.tsx`
 * und der Durchspieler (`tools/durchspielen.ts`) benutzen dieselbe Rechnung. Nichts davon wird gespeichert.
 *
 * Reines Modul ohne three.js und React.
 */
import brutmutter from '../../content/regenten/brutmutter.json';
import flussvater from '../../content/regenten/flussvater.json';
import werksleib from '../../content/regenten/werksleib.json';
import { vorkommenSaatId } from '../world/vorkommen-id.js';
import type { Taten } from './auftraege.js';
import { mitAufnahmen } from './aufnahmebruecke.js';
import { fahlmoosAuftragstaten } from './fahlmoos-heilweg.js';
import { wildZustand } from './heilung.js';
import { oentalAuftragstaten } from './oental-wegtext.js';
import { satzfassung } from './saetze.js';

const REGENT_DER_REGION = new Map([satzfassung('content/regenten/brutmutter.json', brutmutter), satzfassung('content/regenten/flussvater.json', flussvater), satzfassung('content/regenten/werksleib.json', werksleib)].map(r => [r.region, r]));

/** Die Taten selbst, um Altstände ergänzt. Hieran hängen Fähigkeiten wie der Gleiter, nicht an der Auftragssicht darunter. */
export function tatenAus(region: string, stand: Partial<Taten>): Taten {
  const regent = REGENT_DER_REGION.get(region);
  return fahlmoosAuftragstaten(region, {
    besiegt: stand.besiegt ?? [], gefangen: stand.gefangen ?? [], gereinigt: stand.gereinigt ?? [],
    ...(stand.vertrieben?.length ? { vertrieben: stand.vertrieben } : {}),
    ...(stand.erloest?.length ? { erloest: stand.erloest } : {}),
    fragmente: stand.fragmente ?? [], regenten: stand.regenten ?? [], geheilt: stand.geheilt ?? [],
    ...(regent && stand.geheilt?.includes(regent.id) ? { alleRein: true as const } : {}),
  });
}

export function auftragstatenAus(region: string, stand: Partial<Taten>, bruecke = true): Taten {
  const befall = REGENT_DER_REGION.get(region)?.befall ?? 0, taten = tatenAus(region, stand);
  return oentalAuftragstaten(region, bruecke
    ? mitAufnahmen(taten, id => wildZustand(vorkommenSaatId(id), befall, false) === 'befallen') : taten);
}
