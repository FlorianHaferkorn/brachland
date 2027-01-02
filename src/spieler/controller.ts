/** D1511–D1513. Die bestehende Standardbelegung bleibt ohne Schalter erhalten. */
export const CONTROLLER = typeof location !== 'undefined' && new URLSearchParams(location.search).get('controller') === '1';

/** Beim Neubeginn Bedienhilfen und Lernbogen behalten, keine Reise- oder Messadresse. */
export function spielstartAdresse(suche = typeof location === 'undefined' ? '' : location.search): string {
  const alt = new URLSearchParams(suche);
  const neu = new URLSearchParams();
  for (const name of ['controller', 'aktionsblick', 'lernbogen', 'ausruestung', 'waffenbau', 'geraete', 'kampffluss', 'liegegras']) if (alt.get(name) === '1') neu.set(name, '1');
  // Vorgabe an: Nur das bewusste Abschalten bleibt erhalten.
  for (const name of ['oberflaeche', 'figureneditor', 'wetter', 'regenbild', 'wildbach']) if (alt.get(name) === '0') neu.set(name, '0');
  return neu.size ? '/?' + neu : '/';
}

/** Auch mit Bedienhilfen und Lernbogen bleibt der Einstieg ein regulärer Spielstart. */
export function istStartsuche(suche: string): boolean {
  if (suche === '' || suche === '?held=editor') return true;
  const p = new URLSearchParams(suche);
  if (!p.size || '?' + p !== suche) return false;
  return [...p].every(([k, v]) => p.getAll(k).length === 1 &&
    (k === 'held' ? v === 'editor' : k === 'oberflaeche' || k === 'figureneditor' || k === 'wetter' || k === 'regenbild' || k === 'wildbach' ? v === '0' || v === '1' : (k === 'controller' || k === 'aktionsblick' || k === 'lernbogen' || k === 'ausruestung' || k === 'waffenbau' || k === 'geraete' || k === 'kampffluss' || k === 'liegegras') && v === '1'));
}
