/** D1806. Die Fehlerprüfung der Shader fällt nur im ausgelieferten Bau mit `?shaderpruefung=0` weg, und dann an jeder Leinwand. */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyProps } from '@react-three/fiber';
import { glPruefung, pruefungAn, SHADERPRUEFUNG_AN } from '../src/world/shaderpruefung.js';

test('Aus nur ausgeliefert und nur mit dem Schalter', () => {
  assert.equal(SHADERPRUEFUNG_AN, true, 'In Tests immer an');
  for (const adresse of ['', '?shaderpruefung=1', '?region=oental']) assert.equal(pruefungAn(true, adresse), true, adresse);
  assert.equal(pruefungAn(true, '?region=oental&shaderpruefung=0'), false);
  assert.equal(pruefungAn(false, '?shaderpruefung=0'), true, 'In der Entwicklung bleibt sie an');
});

test('fiber stellt damit genau den einen Wert um', () => {
  const zeichner = () => ({ debug: { checkShaderErrors: true, onShaderError: null }, toneMappingExposure: 1 });
  const aus = zeichner(), an = zeichner();
  applyProps(aus as never, glPruefung(false) as never); applyProps(an as never, glPruefung(true) as never);
  assert.deepEqual(an, zeichner()); assert.deepEqual(aus, { ...zeichner(), debug: { checkShaderErrors: false, onShaderError: null } });
});

test('Jede Leinwand und jeder eigene Zeichner hängt an dieser Stelle', () => {
  let leinwaende = 0, zeichner = 0;
  for (const name of readdirSync('src', { recursive: true, encoding: 'utf8' })) {
    if (!/\.tsx?$/.test(name)) continue;
    const text = readFileSync('src/' + name.replaceAll('\\', '/'), 'utf8'), oeffnen = [...text.matchAll(/<Canvas\b/g)].length, eigene = [...text.matchAll(/new (?:THREE\.)?WebGLRenderer\(/g)].length;
    assert.equal([...text.matchAll(/gl=\{\{ \.\.\.glPruefung\(\),/g)].length, oeffnen, `${name}: jede <Canvas> beginnt ihr gl mit ...glPruefung()`);
    assert.equal([...text.matchAll(/\.debug\.checkShaderErrors = SHADERPRUEFUNG_AN;/g)].length, eigene, `${name}: eigener Zeichner ohne Schalter`);
    leinwaende += oeffnen; zeichner += eigene;
  }
  assert.ok(leinwaende >= 8 && zeichner >= 1, `${leinwaende} Leinwände, ${zeichner} eigene Zeichner`);
});
