/**
 * Playwright laden — bewusst keine Abhaengigkeit im Manifest (wie `tools/bildtor.mjs`, `zaehlen.mjs`).
 * Reihenfolge: `node_modules/playwright` (Symlink oder npx), sonst `.cache/mess/node_modules/playwright`,
 * wo die Messlaeufe seit D152 ihr eigenes Playwright halten. Fehlt beides, sagt der Fehler, was zu tun ist.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Akkustand und Netzteil. Mit schwachem Netzteil und leerem Akku drosselt der Mac; Bildzeiten folgen dann nicht mehr der Arbeit (docs/MESSLAUF.md). */
export function strom() {
  if (process.platform !== 'darwin') return null;
  const lies = was => { try { return execFileSync('pmset', ['-g', was], { encoding: 'utf8', timeout: 3000 }); } catch { return ''; } };
  return deuteStrom(lies('batt'), lies('adapter'));
}
/** Getrennt vom Aufruf, damit `tests/strom.test.mjs` feste Ausgaben prüfen kann. */
export function deuteStrom(batt, adapter) {
  const akku = /(\d+)%/.exec(batt)?.[1], watt = /Wattage = (\d+)/.exec(adapter)?.[1], netz = /AC Power/.test(batt);
  const e = { akku: akku === undefined ? null : Number(akku), watt: netz && watt !== undefined ? Number(watt) : null, netz };
  // Ohne Akku (Tischgerät) gibt es nichts zu bemängeln.
  return { ...e, gedrosselt: e.akku !== null && (!netz || e.akku < 50 || (e.watt !== null && e.watt < 60)) };
}
export const stromText = s => !s || s.akku === null ? '–' : `${s.akku} % / ${s.netz ? (s.watt ?? '?') + ' W' : 'Akku'}`;

let gemeldet = false;
export async function playwright() {
  if (!gemeldet) {
    gemeldet = true;
    const s = strom(); // auf die Fehlerausgabe, damit Werkzeuge mit JSON-Ausgabe lesbar bleiben
    if (s && s.akku !== null) console.error(`Strom: Akku ${s.akku} %, ${s.netz ? `Netzteil ${s.watt ?? '?'} W` : 'kein Netzteil'}${s.gedrosselt ? ' – Bildzeiten nicht belastbar, der Rechner kann drosseln' : ''}`);
  }
  try { return await import('playwright'); } catch { /* weiter */ }
  const eigen = path.resolve(process.cwd(), '.cache/mess/node_modules/playwright/index.mjs');
  if (existsSync(eigen)) return import(pathToFileURL(eigen).href);
  throw new Error('Playwright fehlt: `cd .cache/mess && npm init -y && npm i playwright && npx playwright install chromium` (docs/MESSLAUF.md)');
}

/** Eigener, reproduzierbarer Spielstand nur im flüchtigen Messbrowser.
 * Bereits gelesene Fundstücke unterbrechen die Kamerafahrt und die Zeitmessung nicht. */
export async function messSpeicher(port, gelesen) {
  if (!gelesen?.length) return undefined;
  if (!Array.isArray(gelesen) || gelesen.some(id => typeof id !== 'string' || !id)) throw Error('Fundstück-IDs prüfen.');
  const { tsImport } = await import('tsx/esm/api');
  const { LEERER_STAND } = await tsImport('../../src/spiel/spielstand.ts', import.meta.url);
  const { verpacke, schluessel } = await tsImport('../../src/spiel/speicherformat.ts', import.meta.url);
  const stand = verpacke({ ...LEERER_STAND, fragmente: gelesen }, new Date(0));
  return { cookies: [], origins: [{ origin: 'http://127.0.0.1:' + port, localStorage: [],
    indexedDB: [{ name: 'brachland', version: 1, stores: [{ name: 'spielstand', autoIncrement: false,
      indexes: [], records: [{ key: schluessel(1, 'aktuell'), value: stand }] }] }] }] };
}
