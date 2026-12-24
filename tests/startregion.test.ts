/** D827: Was `start.ts` vor dem Umstellen der Adresse lädt, darf die aktive Region noch nicht festlegen. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const START = resolve('src/start.ts');
const ZIEL = resolve('src/spiel/zielort.ts');

const datei = (von: string, pfad: string) => {
  const p = resolve(dirname(von), pfad).replace(/\.js$/, '.ts');
  return existsSync(p) ? p : p.replace(/\.ts$/, '.tsx');
};

/** Alles, was mit dieser Datei sofort geladen wird (ohne reine Typ-Importe). */
function laedtMit(wurzel: string): Set<string> {
  const offen = [wurzel], gesehen = new Set(offen);
  for (const f of offen) {
    for (const m of readFileSync(f, 'utf8').matchAll(/^(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"](\.[^'"]+)['"]/gm)) {
      const p = datei(f, m[1]);
      if (/\.tsx?$/.test(p) && existsSync(p) && !gesehen.has(p)) { gesehen.add(p); offen.push(p); }
    }
  }
  return gesehen;
}

// `main.js` kommt erst nach dem Umstellen der Adresse.
const frueh = [...readFileSync(START, 'utf8').matchAll(/import\('(\.[^']+)'\)/g)].map(m => m[1]).filter(p => p !== './main.js');
assert.ok(frueh.length > 0, 'keine frühen Importe gefunden – stimmt das Muster noch?');
for (const wurzel of [START, ...frueh.map(p => datei(START, p))]) {
  assert.ok(!laedtMit(wurzel).has(ZIEL), `${wurzel.split('/src/')[1]} legt die Region zu früh fest`);
}
console.log('✓ startregion');
