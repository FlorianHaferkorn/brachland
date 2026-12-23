/** D828: Jedes Bauwerksteil bekommt den Stand seiner Datei in die Adresse. */
import assert from 'node:assert/strict';
import { BAUWERKE, bauwerkPfad } from '../src/world/bauwerke.js';

const b = BAUWERKE[0], teil = b.dateien[0], datei = `${b.ordner}/${b.name}-${teil}.glb`;
assert.equal(bauwerkPfad(b, teil), '/' + datei);
Object.assign(globalThis, { __BAUWERKDATEIEN__: { [datei]: 'abc' } });
assert.equal(bauwerkPfad(b, teil), `/${datei}?v=abc`);
console.log('✓ Bauwerksteile tragen ihren Stand in der Adresse');
