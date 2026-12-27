/** D1609–D1620. Beim Start vor der Regionswahl lesbar, ohne Welt- oder DOM-Abhängigkeit. */
export const OBERFLAECHE = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('oberflaeche') === '1';

/** D1646–D1655. Nur die drei freigegebenen Räume samt Ortswahl. */
export function hatStubenbild(id: string | undefined): boolean {
  return OBERFLAECHE && (id === 'dorf-wirt' || id === 'dorf-schmied' || id === 'torfstadel');
}
