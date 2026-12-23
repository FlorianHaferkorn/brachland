/** D746: Die Sonne von `klartag` muss es am Ort geben (47,7° Nord), und seit D754 ist sie ohne Schalter die des Tages. */
import assert from 'node:assert/strict';
import { STIMMUNG } from '../src/world/stimmung.js';

const BREITE = 47.7 * Math.PI / 180, SCHIEFE = 23.44;
/** Deklination, die zu Azimut und Höhe gehört; möglich sind −23,44° bis +23,44°. */
function deklination([x, y, z]: readonly [number, number, number]) {
  const h = Math.asin(y / Math.hypot(x, y, z)), azimut = Math.atan2(x, -z);
  return Math.asin(Math.sin(BREITE) * Math.sin(h) + Math.cos(BREITE) * Math.cos(h) * Math.cos(azimut)) * 180 / Math.PI;
}
assert(Math.abs(deklination(STIMMUNG.klartag.sonnenstand)) < SCHIEFE);
assert(Math.abs(deklination(STIMMUNG.klartaghof.sonnenstand)) < SCHIEFE);
// Gegenprobe: Die bisherige Tagessonne ist dort unmöglich.
assert(deklination(STIMMUNG.zielbild.sonnenstand) > SCHIEFE);
assert.equal(STIMMUNG.tag, STIMMUNG.klartag);
console.log('Sonnenstände geprüft, Deklination klartag', deklination(STIMMUNG.klartag.sonnenstand).toFixed(1));
