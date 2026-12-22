import assert from 'node:assert/strict';
import { setTimeout as kurzWarten } from 'node:timers/promises';

// Playwright wartet bei einem Promise in waitForFunction nicht zuverlässig
// auf dessen boolesches Ergebnis. Jede Cache-Abfrage ausdrücklich auswerten.
export async function warteAufCache(seite, pruefe, argument, beschreibung, zeitlimit = 30_000) {
  const ende = performance.now() + zeitlimit;
  do {
    if (await seite.evaluate(pruefe, argument)) return;
    if (performance.now() >= ende) break;
    await kurzWarten(120);
  } while (performance.now() < ende);
  assert.fail('Offline-Cache unvollständig · ' + beschreibung);
}

export async function warteAufSpielszene(seite) {
  await seite.waitForFunction(() => !!window.__szene);
  await seite.waitForLoadState('networkidle');
}

export async function warteBisOfflineBereit(seite, pfade, zeitlimit) {
  await seite.waitForFunction(() => !!navigator.serviceWorker.controller);
  await warteAufSpielszene(seite);
  await warteAufCache(seite, async pfade => {
    const modelle = performance.getEntriesByType('resource').map(e => new URL(e.name, location.origin))
      .filter(url => url.origin === location.origin && /^\/(?:bauten|bauten-ziel|figuren\/held)\//.test(url.pathname));
    if (modelle.length === 0) return false;
    const anfragen = new Set([...pfade.map(pfad => new URL(pfad, location.origin).href), ...modelle.map(url => url.href)]);
    // Die gemeinsame Clipdatei trägt beim Installieren die interne Workbox-Revision.
    // Individuelle Gestalten, Häuser und Licht bleiben an die exakte URL gebunden.
    const antworten = await Promise.all([...anfragen].map(url =>
      new URL(url).pathname === '/figuren/held/held-clips.glb'
        ? caches.match(url, { ignoreSearch: true }) : caches.match(url)));
    return antworten.every(antwort => antwort?.ok);
  }, pfade, 'Modelle und ' + pfade.join(', '), zeitlimit);
}
