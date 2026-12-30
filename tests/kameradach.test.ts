import './ohne-dorf.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Kameradach } from '../src/spieler/kameradach.js';
import type { Weltdaten } from '../src/world/osm.js';
import { mitOeffnungen } from '../tools/laibungen.js';

// Prüfmaße in m. Die geneigte Ebene hat die Gleichung 4y - 3x = 0.
function dreieck(rolle: number, y = 0) {
  const lage = [0,y,0, 4,y+3,0, 0,y,4];
  return {
    getAttribute: (name: string) => ({ array: name === 'position' ? lage : [rolle,rolle,rolle] }),
    index: { array: [2,1,0] },
  };
}

test('Geneigtes Dach, Lot von beiden Seiten, Kante und Ecke im Nachbarfeld', () => {
  const dach = new Kameradach();
  dach.erfasse(dreieck(2), 0, 0);
  for (const s of [-1, 1]) {
    // Aus dem rechtwinkligen 3-4-5-Dreieck folgt der Normalabstand 4/5 × 0,25 m.
    assert.ok(dach.trifft(1, .75 + s * .25, 1, .201));
    assert.ok(!dach.trifft(1, .75 + s * .25, 1, .199));
  }
  assert.ok(dach.trifft(1, .75, -.25, .25));
  assert.ok(!dach.trifft(1, .75, -.25, .249));
  assert.ok(dach.trifft(-.15, 0, -.2, .25));
  assert.ok(!dach.trifft(-.15, 0, -.2, .249));
  assert.ok(!dach.trifft(3, 2.25, 3, .25), 'in der Ebene, aber außerhalb des Dreiecks');
});

test('Ein Kachelwechsel entfernt nur die eigenen Überstände, Blattkarten bleiben durchlässig', () => {
  const dach = new Kameradach();
  dach.erfasse(dreieck(2), 0, 0);
  dach.erfasse(dreieck(1, 3), 1, 0);
  dach.erfasse(dreieck(7), 0, 0);
  assert.ok(!dach.trifft(1, .75, 1, .2));
  assert.ok(dach.trifft(1, 3.75, 1, .2));
  dach.erfasse(null, 1, 0);
  assert.ok(!dach.trifft(1, 3.75, 1, .2));
});

test('Vordach aus dem Hausgenerator, freie Tür und feste hölzerne Untersicht', async () => {
  const { baueGebaeude } = await import('../src/world/terrain.js');
  const boden = { breiteMeter: 1000, tiefeMeter: 1000, hoeheAn: () => 0, tiefsteFlaeche: () => 0 };
  const welt: Weltdaten = {
    bbox: [0,0,1,1], aufloesung: 2, hoehen: [[0,0],[0,0]], hoeheMin: 0, hoeheMax: 0,
    biome: [['wiese','wiese'],['wiese','wiese']], flaechen: [], linien: [], gebaeude: [], wege: [], marker: [], attribution: 'Prüfhaus',
  };
  const punkte: [number, number][] = [[-6,-4],[6,-4],[6,4],[-6,4],[-6,-4]].map(([x,z]) => [.3-z/1000,.7+x/1000]);
  const { geo, oeffnungen } = mitOeffnungen(() => baueGebaeude(welt, boden, [{ punkte, ebenen: 2, art: 'house' }], [[200,200]]));
  const tuer = oeffnungen.tueren[0];
  assert.ok(geo && tuer);
  const dach = new Kameradach();
  dach.erfasse(geo, 0, 0);
  geo.dispose();
  // terrain.ts: 95 cm Ausladung, 9 cm Rahmen, 22 cm Luft, 8 cm dick.
  const x = tuer.x + .95 * tuer.nx, z = tuer.z + .95 * tuer.nz;
  assert.ok(!dach.trifft(x, tuer.oben - .5, z, .2));
  assert.ok(dach.trifft(x, tuer.oben + .09 + .22 - .08, z, .01));
});
