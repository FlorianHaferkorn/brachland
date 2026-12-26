/** D1480 und D1490–D1492: Rangfolge und echte Netze ohne WebGL oder Zeitmessung. */
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ladeSpielwelt } from '../tools/spielwelt.js';

const alle = 'horizontende=1&grasringe=1&hausspaet=1';
const w = await ladeSpielwelt('oental', alle);
const { ZEICHENFOLGE, zeichenfolge } = await import('../src/world/echt.js');
const folge = (adresse = '', wehr = false) => zeichenfolge(new URLSearchParams(adresse), wehr);
const vorgabe = folge();
assert.deepEqual(vorgabe, {
  boden: 500, zwischenland: -499, fernland: -500, himmel: -1000,
  fernkraut: 0, teppich: 0, ferngras: 0, haus: 0,
});
assert.deepEqual(folge('bodenende=0'), { ...vorgabe, boden: 0 });
assert.deepEqual(folge('bodenende=1&horizontende=0&grasringe=0&hausspaet=0'), vorgabe);
assert.deepEqual(folge('', true), { ...vorgabe, himmel: 1000 });
assert.deepEqual(folge('himmelspaet=0', true), vorgabe);

const { haus, fernkraut, teppich, ferngras, boden, zwischenland, fernland, himmel } = ZEICHENFOLGE;
assert.deepEqual(folge('horizontende=1'), { ...vorgabe, zwischenland, fernland, himmel });
assert.deepEqual(folge('grasringe=1'), { ...vorgabe, fernkraut, teppich, ferngras });
assert.deepEqual(folge('hausspaet=1'), { ...vorgabe, haus });
assert.equal(boden, vorgabe.boden);
assert(2 < haus && haus < fernkraut && fernkraut < teppich && teppich < ferngras && ferngras < boden);
assert(boden + 1 < zwischenland && zwischenland < fernland && fernland < himmel);

const { baueGrasteppich, NAH_HALB, TEPPICH_HALB } = await import('../src/world/grasteppich.js');
for (const [halb, innen, rang] of [
  [NAH_HALB, 0, 0], [TEPPICH_HALB, 0, teppich], [2 * TEPPICH_HALB, TEPPICH_HALB, ferngras],
]) {
  const ring = baueGrasteppich(w.feld, () => false, 1, halb, undefined, innen);
  let kacheln = 0;
  ring.mesh.traverse(netz => {
    if (netz instanceof THREE.Group) assert.equal(netz.renderOrder, 0);
    if (!(netz instanceof THREE.Mesh)) return;
    assert.equal(netz.renderOrder, rang);
    assert(netz.material.depthWrite && !netz.material.transparent);
    assert(netz.material.alphaTest > 0 && netz.material.alphaToCoverage);
    kacheln++;
  });
  assert(kacheln > 0);
  ring.dispose();
}

const { baueStrassenkulissen } = await import('../src/world/strassenkulisse.js');
let saeume = 0;
for (const k of baueStrassenkulissen(w.welt, w.feld, w.region.strassenkulisse!)) {
  assert.equal(k.gruppe.renderOrder, 0);
  for (const netz of k.gruppe.children) {
    if (!(netz instanceof THREE.Mesh) || netz.material.blending !== THREE.CustomBlending) continue;
    assert(!netz.material.transparent && netz.material.depthWrite);
    assert.equal(netz.renderOrder, boden + 1);
    // Kern und auslaufender Rand teilen sich den Zeichenaufruf.
    const auslauf = netz.geometry.getAttribute('auslauf').array;
    assert(auslauf.includes(0) && auslauf.some((a: number) => a > 0));
    saeume++;
  }
  k.entsorge();
}
assert(saeume > 0, 'Der mischende Straßenrand fehlt in der Probe');
console.log('Bildpunkte: Vorgabe, Einzelversuche, Grasringe und Milbinger Straßenkörper bestanden.');
