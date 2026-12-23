/**
 * Playwright laden — bewusst keine Abhaengigkeit im Manifest (wie `tools/bildtor.mjs`, `zaehlen.mjs`).
 * Reihenfolge: `node_modules/playwright` (Symlink oder npx), sonst `.cache/mess/node_modules/playwright`,
 * wo die Messlaeufe seit D152 ihr eigenes Playwright halten. Fehlt beides, sagt der Fehler, was zu tun ist.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export async function playwright() {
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
