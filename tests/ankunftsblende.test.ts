/** D1084: Die Blende beim Aufwachen öffnet erst, wenn Boden und Aufsätze am neuen Ort stehen. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { Ankunftsblende, BLENDE_HOECHSTENS_MS, BLENDE_MINDESTENS_MS, BLENDE_RUHEBILDER } from '../src/scenes/ankunftsblende.js';

const bilder = (b: Ankunftsblende, ab: number, anzahl: number, boden: boolean, baender: boolean) => {
  for (let i = 0; i < anzahl; i++) { b.meldeTeil('boden', boden); b.meldeTeil('baender', baender); b.schritt(ab + i * 16); }
};

test('bleibt zu, solange Boden oder Aufsätze fehlen', () => {
  const b = new Ankunftsblende();
  b.schliesse(0);
  bilder(b, BLENDE_MINDESTENS_MS, 20, true, false);
  assert(b.zu, 'ohne Häuser noch zu');
  bilder(b, BLENDE_MINDESTENS_MS + 400, 20, false, true);
  assert(b.zu, 'ohne Boden noch zu');
  bilder(b, BLENDE_MINDESTENS_MS + 800, BLENDE_RUHEBILDER - 1, true, true);
  assert(b.zu, 'die Ruhebilder zählen');
  bilder(b, BLENDE_MINDESTENS_MS + 1000, 1, true, true);
  assert(!b.zu, 'jetzt offen');
});

test('hält die Mindestzeit und öffnet nach der Höchstzeit auch ohne Boden', () => {
  const b = new Ankunftsblende();
  b.schliesse(1000);
  bilder(b, 1000, 20, true, true);
  assert(b.zu, 'zu früh');
  bilder(b, 1000 + BLENDE_MINDESTENS_MS, 1, true, true);
  assert(!b.zu);
  b.schliesse(5000);
  bilder(b, 5000 + BLENDE_HOECHSTENS_MS - 20, 1, false, false);
  assert(b.zu);
  bilder(b, 5000 + BLENDE_HOECHSTENS_MS, 1, false, false);
  assert(!b.zu, 'nie dauerhaft schwarz');
});

test('wartet auf Programme, wenn jemand sie meldet (D1067)', () => {
  const b = new Ankunftsblende();
  b.schliesse(0);
  b.meldeTeil('programme', false);
  bilder(b, BLENDE_MINDESTENS_MS, 20, true, true);
  assert(b.zu, 'Programme fehlen noch');
  b.meldeTeil('programme', true);
  bilder(b, BLENDE_MINDESTENS_MS + 400, BLENDE_RUHEBILDER, true, true);
  assert(!b.zu);
});

test('ein zweiter Sprung beginnt von vorn, Hörer erfahren jeden Wechsel', () => {
  const b = new Ankunftsblende(), folge: boolean[] = [];
  const ab = b.abonniere(() => folge.push(b.zu));
  b.schliesse(0);
  b.meldeTeil('boden', true); b.meldeTeil('baender', true);
  b.schliesse(600);
  bilder(b, 600 + BLENDE_MINDESTENS_MS, 1, false, true);
  assert(b.zu, 'alte Meldungen gelten nicht weiter');
  bilder(b, 700 + BLENDE_MINDESTENS_MS, BLENDE_RUHEBILDER, true, true);
  ab(); b.schliesse(9000);
  assert.deepEqual(folge, [true, true, false]);
});
