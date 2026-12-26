import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SICHT, schlankeSicht } from '../src/ui/schlankeSicht.js';

const voll = { leben: 1, ausdauer: 1, kampf: false, ruhe: 60 };

test('Unverletzt und ausgeruht verschwindet die Anzeige, nach einer Änderung erst mit Nachklang', () => {
  assert.equal(schlankeSicht(voll), 0);
  assert.equal(schlankeSicht({ ...voll, ruhe: SICHT.nachklang - 0.1 }), 1);
  assert.equal(schlankeSicht({ ...voll, ruhe: SICHT.nachklang }), 0);
});

test('Im Kampf und bei gezehrter Ausdauer steht sie voll da', () => {
  assert.equal(schlankeSicht({ ...voll, kampf: true }), 1);
  assert.equal(schlankeSicht({ ...voll, ausdauer: 0.5 }), 1);
});

test('Eine Wunde bleibt gedämpft sichtbar, fehlende Werte zeigen nichts', () => {
  assert.equal(schlankeSicht({ ...voll, leben: 0.7 }), SICHT.wunde);
  assert.equal(schlankeSicht({ kampf: false, ruhe: 60 }), 0);
});
