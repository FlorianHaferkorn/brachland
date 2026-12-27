import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { ausschnitt, kamerafahrt } from '../src/ui/buehnenkamera.js';
import { groesse } from '../content/figurenwahl.json';

const blick = { winkel: 0, zoom: 1 };

test('Ganzkörper bei beiden Grenzgrößen und Halbbreite 1280 × 720', () => {
  for (const cm of [groesse.min, groesse.max]) {
    const ziel = ausschnitt('Kleidung', cm / 100, cm / groesse.w, 640 / 720);
    const k = kamerafahrt()(ziel, blick, 0);
    // Perspektivische Projektion, vorderste Stiefelspitze 25 cm vor der Achse (Setzung).
    const halb = (k.abstand - .25) * Math.tan(k.fov * Math.PI / 360);
    assert.ok(k.ziel - halb < 0 && k.ziel + halb > cm / 100);
  }
});

test('Drehung, Zoom und Gruppenwechsel sind stetig und unabhängig von der Bildteilung', () => {
  const ganz = ausschnitt('Vorlage', 1.73, 1, .9), nah = ausschnitt('Haar', 1.73, 1, .9);
  const a = kamerafahrt(), b = kamerafahrt(), start = a(ganz, blick, 0);
  b(ganz, blick, 0);
  const zoom = { winkel: Math.PI * 2, zoom: 1.4 };
  assert.deepEqual(a(nah, zoom, 0), start);
  const kurz = a(nah, zoom, .05);
  b(nah, zoom, .025);
  const geteilt = b(nah, zoom, .025);
  assert.ok(kurz.y > start.y && kurz.y < nah.mitte + nah.anstieg);
  assert.ok(kurz.x > 0 && kurz.z < 0);
  for (const k of Object.keys(kurz) as (keyof typeof kurz)[]) assert.ok(Math.abs(kurz[k] - geteilt[k]) < 1e-10);
  const ende = a(nah, zoom, 5);
  assert.ok(Math.abs(2 * ende.abstand * Math.tan(ende.fov * Math.PI / 360) - nah.feld / zoom.zoom) < 1e-9);
});
