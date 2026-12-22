/** Prüft sichtbare Pfoten und alle Animationsspuren der getrennten Zerfallsprobe. */
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';

const [schwerPfad, zerfallPfad, bericht] = process.argv.slice(2);
assert(schwerPfad && zerfallPfad && bericht,
  'Aufruf: node zerfallanschluss_pruefen.mjs Schwer.glb Zerfall.glb Bericht.json');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const [schwer, zerfall] = (await Promise.all([io.read(schwerPfad), io.read(zerfallPfad)]))
  .map(dokument => dokument.getRoot());

function pfotenpunkte(wurzel) {
  const netze = wurzel.listNodes().filter(knoten => knoten.getMesh() &&
    /^(Körper|Afterkralle|Kralle)/u.test(knoten.getName()));
  const punkte = new Set();
  for (const netz of netze) {
    const haut = netz.getSkin();
    const gelenke = haut.listJoints();
    const matrizen = haut.getInverseBindMatrices();
    for (const teil of netz.getMesh().listPrimitives()) {
      const positionen = teil.getAttribute('POSITION');
      const gruppen = teil.getAttribute('JOINTS_0');
      const gewichte = teil.getAttribute('WEIGHTS_0');
      for (let i = 0; i < positionen.getCount(); i++) {
        const ort = positionen.getElement(i, []);
        if (ort[1] >= 0.095) continue;
        const bindung = gewichte.getElement(i, []).map((gewicht, slot) => {
          if (gewicht === 0) return null;
          const index = gruppen.getElement(i, [])[slot];
          return [gelenke[index].getName(), gewicht, matrizen.getElement(index, [])];
        }).filter(Boolean).sort((a, b) => a[0].localeCompare(b[0]));
        punkte.add(JSON.stringify([ort, netz.getWorldMatrix(), bindung]));
      }
    }
  }
  return punkte;
}

const p = pfotenpunkte(schwer);
assert(p.size > 0, 'Pfotenpunkte fehlen');
assert.deepEqual(pfotenpunkte(zerfall), p, 'Untere Pfoten- oder Krallenbindung geändert');

function spuren(clip) {
  return new Map(clip.listChannels().map(kanal => [
    kanal.getTargetNode().getName() + '/' + kanal.getTargetPath(),
    kanal.getSampler(),
  ]));
}

const vorher = schwer.listAnimations();
const nachher = zerfall.listAnimations();
assert.deepEqual(nachher.map(a => a.getName()).sort(), vorher.map(a => a.getName()).sort());
const identisch = {};
for (const clip of vorher) {
  const alt = spuren(clip);
  const neu = spuren(nachher.find(a => a.getName() === clip.getName()));
  assert.deepEqual([...neu.keys()].sort(), [...alt.keys()].sort());
  for (const [name, a] of alt) {
    const b = neu.get(name);
    assert.equal(b.getInterpolation(), a.getInterpolation(), name);
    assert.deepEqual(b.getInput().getArray(), a.getInput().getArray(), name);
    assert.deepEqual(b.getOutput().getArray(), a.getOutput().getArray(), name);
  }
  identisch[clip.getName()] = alt.size;
}
await writeFile(bericht, JSON.stringify({
  vergleich: [schwerPfad, zerfallPfad],
  identische_pfoten_und_krallenbindungen_unter_95mm: p.size,
  identische_animationsspuren_je_clip: identisch,
}, null, 2) + '\n');
