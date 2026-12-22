/** D568. Die Fußringe im gepackten GLB prüfen, unabhängig vom
 * Kollisionsregister. Dieses enthält auch überhängende Weidenäste. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

Object.defineProperty(globalThis, 'location', { value: new URL(process.argv.includes('--welt') ? 'http://localhost/?weltlook=1' : 'http://localhost/?ziel=stauwehr'), configurable: true });
const { pruefeWehr } = await import('../tools/wehrwald.js');
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueHoehenfeld } = await import('../src/world/lod.js');
const { baueTerrain } = await import('../src/world/terrain.js');
const { propsWieSzene } = await import('../src/world/szenenprops.js');
const { BAUWERKE } = await import('../src/world/bauwerke.js');

assert.deepEqual(await pruefeWehr(), { anzahl: 0, imWasser: 0, bestand: 208 });
const welt = entpackeWelt(JSON.parse(readFileSync('public/world/oental.json', 'utf8')).welt);
const feld = baueHoehenfeld(welt);
const wehr = BAUWERKE.find((o) => o.name === 'stauwehr')!.ursprung;
const baeume = propsWieSzene(welt, baueTerrain(welt), feld).filter((p) => p.art === 'laubbaum' || p.art === 'nadelbaum');
const umkreis = baeume.filter(({ position: [x, , z] }) => Math.hypot(x - wehr.x, z - wehr.z) < 250);
assert(umkreis.length > 0);
for (const {
  position: [x, , z],
} of baeume) {
  assert.equal(feld.wasserTiefe(x, z), 0);
  assert.equal(feld.nass(x, z), 0);
}
console.log('Trockene Baumstandorte aus der Aussaat im Œntal', baeume.length, 'davon im 250-m-Kreis', umkreis.length);
