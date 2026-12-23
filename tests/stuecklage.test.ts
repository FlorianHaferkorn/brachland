import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HECHEL_PAUSE, MULDE, muldenNaehe, wolfEreignisse, wolfPegel, type WolfBild, type WolfMerker } from '../src/ton/stuecklage.js';
import { klanglage, type Raster } from '../src/ton/klanglage.js';
import ORT from '../tools/ort/felsmulde.json' with { type: 'json' };

const bild = (o: Partial<WolfBild> = {}): WolfBild => ({ phase: 'bereit', leben: 100, lebenMax: 100, reinigung: 0, abstand: 8, griff: false, ...o });

test('Die Mulde liegt, wo die Ortsakte sie hat, und nur im Œntal', () => {
  assert.equal(MULDE.x, ORT.ursprung.x);
  assert.equal(MULDE.z, ORT.ursprung.z);
  assert.equal(muldenNaehe('oental', -800, 600), 1);
  assert.equal(muldenNaehe('oental', -800 + 100, 600), 0);
  assert.equal(muldenNaehe('fahlmoos', -800, 600), 0);
});

test('Der Wolf heult beim Auftauchen und knurrt beim Ausholen, je einmal', () => {
  let m: WolfMerker | undefined;
  const hoere = (b: WolfBild, t: number) => { const e = wolfEreignisse(m, b, t); m = e.merker; return e.klaenge; };
  assert.deepEqual(hoere(bild(), 0), ['heulen']);
  assert.deepEqual(hoere(bild({ phase: 'vorlauf' }), 1), ['knurren']);
  assert.deepEqual(hoere(bild({ phase: 'vorlauf' }), 1.1), []);
  assert.deepEqual(hoere(bild({ leben: 30 }), 2), ['hecheln']);
  assert.deepEqual(hoere(bild({ leben: 30 }), 2.5), []);
  assert.deepEqual(hoere(bild({ leben: 30 }), 2 + HECHEL_PAUSE), ['hecheln']);
});

test('Gereinigt und getötet klingen verschieden', () => {
  const da = wolfEreignisse(undefined, bild(), 0).merker;
  assert.deepEqual(wolfEreignisse(da, bild({ phase: 'gefallen', ausgang: 'gereinigt' }), 1).klaenge, ['befreit']);
  assert.deepEqual(wolfEreignisse(da, bild({ phase: 'gefallen', leben: 0 }), 1).klaenge, ['verstummt']);
  // Ein schon liegender Wolf beim Laden macht keinen Laut.
  assert.deepEqual(wolfEreignisse(undefined, bild({ phase: 'gefallen' }), 1).klaenge, []);
});

test('Nähe ist lauter, Ferne nie stumm', () => {
  assert.equal(wolfPegel(2), 1);
  assert.equal(wolfPegel(200), 0.25);
});

test('Häuser ringsum ergeben Dorfklang, Wiese keinen', () => {
  const raster = (biom: 'siedlung' | 'wiese'): Raster => ({ breite: 400, tiefe: 400,
    biome: Array.from({ length: 41 }, () => Array.from({ length: 41 }, () => biom)) });
  assert.equal(klanglage(raster('siedlung'), 0, 0, 0.4).dorf, 1);
  assert.equal(klanglage(raster('wiese'), 0, 0, 0.4).dorf, 0);
});
