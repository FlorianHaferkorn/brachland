/** D568. Die Standorte der Bäume und die Fußringe der Weiden prüfen, unabhängig vom
 * Kollisionsregister. Dieses enthält auch überhängende Weidenäste. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

Object.defineProperty(globalThis, 'location', { value: new URL(process.argv.includes('--welt') ? 'http://localhost/?weltlook=1&staubecken=0' : 'http://localhost/?ziel=stauwehr&staubecken=0'), configurable: true });
const { pruefeWehr } = await import('../tools/wehrwald.js');
const { entpackeWelt } = await import('../src/world/osm.js');
const { baueHoehenfeld } = await import('../src/world/lod.js');
const { baueTerrain } = await import('../src/world/terrain.js');
const { propsWieSzene } = await import('../src/world/szenenprops.js');
const { BAUWERKE } = await import('../src/world/bauwerke.js');

const { baeume: alt, ...befund } = await pruefeWehr();
assert.deepEqual(befund, { anzahl: 0, imWasser: 0, bestand: 208 });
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
  // Das Uferband gilt der Aussaat; die Füße des alten Walds prüft `pruefeWehr` einzeln.
  if (!alt.some(a => Math.hypot(a.x - x, a.z - z) < 1)) assert.equal(feld.nass(x, z), 0);
}
// D745: Alte Stämme tragen einen Weltbaum oder sind gelichtet, dann steht der nächste höchstens 9,5 m entfernt. Kein Kollisionskreis bleibt zurück.
const { wehrBaeume } = await import('../src/world/szenenprops.js');
const { staemmeVon } = await import('../src/world/bauwerke.js');
const neu = wehrBaeume(feld);
assert(neu.length > 80 && neu.length < alt.length);
for (const a of alt) {
  const nah = baeume.filter(p => Math.hypot(p.position[0] - a.x, p.position[2] - a.z) < 1);
  assert(!staemmeVon('stauwehr').some(([x, z]) => Math.hypot(x - a.x, z - a.z) < 1.1));
  if (!nah.length) { assert(neu.some(p => Math.hypot(p.position[0] - a.x, p.position[2] - a.z) < 9.52)); continue; }
  assert.equal(nah.length, 1, `Standort ${a.x.toFixed(1)}/${a.z.toFixed(1)}`);
  assert(a.nadel !== undefined, 'Auf einem gelichteten Standort steht kein Baum.');
  assert.equal(nah[0].art, a.nadel ? 'nadelbaum' : 'laubbaum');
  assert(nah[0].skalierung > .72 && nah[0].skalierung < 1.32);
}
console.log('Trockene Baumstandorte aus der Aussaat im Œntal', baeume.length, 'davon im 250-m-Kreis', umkreis.length);
