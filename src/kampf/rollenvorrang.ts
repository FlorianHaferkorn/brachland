/** Eine bereits verwendete Landeeingabe hat Vorrang vor der Bodenrolle. */
export type Rollenzustand = {
  landung: boolean;
  druck: () => number;
  verbrauche: (zeit: number) => void;
};

/** Eine neuere Eingabe in der Luft bleibt für die nächste Landung verfügbar. */
export function restlicherRollendruck(aktuell: number, verwendet: number): number {
  return aktuell === verwendet ? -Infinity : aktuell;
}
