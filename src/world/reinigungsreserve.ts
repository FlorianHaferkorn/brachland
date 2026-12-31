import type { Vorkommen } from './vorkommen.js';
import { lokaleVorkommenVermerke, vorkommenSaatId } from './vorkommen-id.js';

type Erreichbarkeit = 'erreichbar' | 'gesperrt' | 'ungeprueft';

/** Nur reale individuelle Vorkommen einplanen. Unbekannte Wege zählen nicht als belegt. */
export function reinigungsreserve(
  vorkommen: readonly Vorkommen[],
  kreatur: string,
  fortschritt: { ist: number; soll: number },
  stand: { gefangen: readonly string[]; besiegt: readonly string[]; gereinigt: readonly string[]; erloest?: readonly string[] },
  region: string,
  befallen: (saatId: string) => boolean,
  erreichbarkeit: (v: Vorkommen) => Erreichbarkeit,
) {
  const fehlt = Math.max(0, fortschritt.soll - fortschritt.ist);
  const verbraucht = lokaleVorkommenVermerke([...stand.gefangen, ...stand.besiegt, ...stand.gereinigt, ...stand.erloest ?? []], region);
  const erreichbar: string[] = [], ungeprueft: string[] = [];
  for (const v of vorkommen) {
    if (v.kreatur !== kreatur || verbraucht.has(v.id) || !befallen(vorkommenSaatId(v.id))) continue;
    const lage = erreichbarkeit(v);
    if (lage === 'erreichbar') erreichbar.push(v.id);
    if (lage === 'ungeprueft') ungeprueft.push(v.id);
  }
  return { fehlt, erreichbar, ungeprueft, sackgasse: erreichbar.length + ungeprueft.length < fehlt };
}
