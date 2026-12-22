import { regentAbgeschlossen, type Regentenstand } from './heilung.js';

/** G-146. Persistierter Zustand des künstlichen Œntaler Staus. */
export interface TalwandelStand extends Pick<Regentenstand, 'regenten' | 'geheilt' | 'besiegt'> {
  readonly talwandel?: boolean;
}

/** Fehlender Marker im Altstand bedeutet, dass der Wandel noch aussteht. */
export function talIstTrockengefallen(stand: Pick<TalwandelStand, 'talwandel'>): boolean {
  return stand.talwandel === true;
}

/** Nur für eine reguläre Rast auswerten. Die Änderung gehört in denselben Raststand. */
export function talwandelBeiRast(
  stand: TalwandelStand,
): { readonly talwandel: true } | null {
  if (talIstTrockengefallen(stand) || !regentAbgeschlossen('flussvater', stand)) {
    return null;
  }
  return { talwandel: true };
}
