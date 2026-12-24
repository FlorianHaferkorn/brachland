/** BRACHLAND — Selbstschatten des Kopfs (D1221): Eckwerte aus dem Bauskript und das Eckfeld in den fünf Modellen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-expect-error reines Bauskript ohne Typen
import { selbstschatten, verdecker } from '../tools/selbstschatten.mjs';

// Boden aus zwei Dreiecken, daneben eine 10 cm hohe Wand bei x = 0,05.
const pos = [-.1, 0, -.1, .1, 0, -.1, .1, 0, .1, -.1, 0, .1, .05, 0, -.1, .05, .1, -.1, .05, .1, .1, .05, 0, .1], idx = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7];
const zu = verdecker(pos, idx);
assert.equal(zu([0, .001, 0], [0, 1, 0]), false, 'nach oben ist frei');
assert.equal(zu([0, .001, 0], [1, 0, 0]), true, 'die Wand verdeckt');
assert.equal(zu([0, .001, 0], [-1, 0, 0]), false, 'zur anderen Seite ist frei');

const mitte = { pos: [...pos, .03, 0, 0], nor: [...Array.from({ length: 8 }, () => [0, 1, 0]).flat(), 0, 1, 0], idx };
const f = selbstschatten(mitte) as Float32Array, e = Array.from(f.slice(32, 36)) as [number, number, number, number];
assert.ok(e[0] < -.2, 'die freie Richtung zeigt von der Wand weg');
assert.ok(Math.abs(Math.hypot(e[0], e[1], e[2]) - 1) < 1e-4, 'Richtung ist normiert');
assert.ok(e[3] > .2 && e[3] < .95, `die Öffnung ist enger als eine Halbkugel (${e[3]})`);
const offen = selbstschatten({ pos: [0, 0, 0], nor: [0, 2, 0], idx: [] }) as Float32Array;
assert.ok(offen[1]! > .99 && offen[3]! < -.2, 'ohne Hindernis bleibt alles offen, auch streifendes Licht');
const hand = selbstschatten(mitte, () => false) as Float32Array;
assert.equal(hand[35], -1, 'ausgenommene Ecken sind ganz frei');

// Alle fünf Köpfe tragen das Eckfeld, mit vier Werten je Ecke.
for (const m of ['w-waldlaeufer', 'w-magd', 'w-alte', 'm-bursche', 'm-wirt']) {
  const roh = readFileSync(`public/figuren/held/${m}-fein.glb`), json = JSON.parse(roh.subarray(20, 20 + roh.readUInt32LE(12)).toString('utf8'));
  const k = json.meshes.find((n: { name: string }) => n.name === 'Kopf').primitives[0], a = json.accessors[k.attributes._FREI];
  assert.ok(a, `${m}: _FREI fehlt`); assert.equal(a.type, 'VEC4'); assert.equal(a.normalized, true); assert.equal(a.count, json.accessors[k.attributes.POSITION].count);
}
console.log('selbstschatten: gut');
