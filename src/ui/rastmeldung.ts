export const RASTMELDUNG_MS = 5000;

/** Der Timer kann nur seine eigene Bestätigung beenden, nie eine Warnung oder die folgende Meldung. */
export function planeMeldungsende<T extends symbol | object>(
  bestaetigung: T,
  setze: (update: (aktuell: T | null) => T | null) => void,
  uhr: Pick<Window, 'setTimeout' | 'clearTimeout'>,
): () => void {
  const timer = uhr.setTimeout(() => {
    setze(aktuell => aktuell === bestaetigung ? null : aktuell);
  }, RASTMELDUNG_MS);
  return () => uhr.clearTimeout(timer);
}

export const planeRastende = planeMeldungsende<symbol>;
