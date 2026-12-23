/** D893: Die Kantenbilanz findet umgedrehte Flächen und meldet keine sich berührenden Körper; die Lochprobe sieht fehlende Dächer. */
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { kantenbilanz, lochprobe } from '../tools/hausmessung.js';

const kasten = (x = 0) => new THREE.BoxGeometry(8, 6, 8).toNonIndexed().translate(x, 3, 0);
/** Seite 0 bis 5 mit je zwei Dreiecken: umdrehen oder weglassen. */
function aendere(geo: THREE.BufferGeometry, seite: number, art: 'umgedreht' | 'weg') {
  const p = [...geo.getAttribute('position').array], stueck = p.splice(seite * 18, 18);
  if (art === 'umgedreht') for (let t = 0; t < 2; t++) p.push(...stueck.slice(t * 9, t * 9 + 3), ...stueck.slice(t * 9 + 6, t * 9 + 9), ...stueck.slice(t * 9 + 3, t * 9 + 6));
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
}
const grundriss: [number, number][] = [[-4, -4], [4, -4], [4, 4], [-4, 4], [-4, -4]];

test('ein geschlossener Kasten ist sauber', () => {
  const b = kantenbilanz(kasten());
  assert.deepEqual([b.rand, b.gleichlauf, b.vielfach], [0, 0, 0]);
});
test('jede umgedrehte Seite fällt auf, auch neben einem berührenden Körper', () => {
  for (let seite = 0; seite < 6; seite++) {
    const falsch = aendere(kasten(), seite, 'umgedreht');
    assert(kantenbilanz(falsch).gleichlauf > 0, 'Seite ' + seite);
    const zwei = mergeGeometries([falsch, new THREE.BufferGeometry().setAttribute('position', kasten(8).getAttribute('position'))]);
    assert(kantenbilanz(zwei).gleichlauf > 0, 'Seite ' + seite + ' mit Nachbar');
  }
});
test('zwei Körper mit gemeinsamer Kante sind nicht umgedreht', () => {
  assert.equal(kantenbilanz(mergeGeometries([kasten(), kasten(8)])).gleichlauf, 0);
});
test('Lochprobe: dicht, ohne Wand offen, ohne Dach nicht prüfbar', () => {
  const boden = () => 0;
  assert.deepEqual(lochprobe(kasten(), grundriss, boden), { offen: 0 });
  const ohneWand = lochprobe(aendere(kasten(), 0, 'weg'), grundriss, boden);
  assert('offen' in ohneWand && ohneWand.offen > .1);
  assert.deepEqual(lochprobe(aendere(kasten(), 2, 'weg'), grundriss, boden), { nichtPruefbar: 'freistehend' });
});
