/** D1609–D1620. Beim Start vor der Regionswahl lesbar, ohne Welt- oder DOM-Abhängigkeit. */
export const OBERFLAECHE = typeof location !== 'undefined'
  && new URLSearchParams(location.search).get('oberflaeche') === '1';
