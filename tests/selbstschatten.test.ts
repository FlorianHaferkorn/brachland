/** BRACHLAND — Selbstschatten des Kopfs (D1221): Eckwerte aus dem Bauskript und das Eckfeld in den fünf Modellen. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-expect-error reines Bauskript ohne Typen
import { haarschatten, selbstschatten, verdecker } from '../tools/selbstschatten.mjs';
// @ts-expect-error reines Bauskript ohne Typen
import { strichfeld } from '../tools/haarbau.mjs';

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

// D1239: Neben dem Haar fällt streifendes Licht weg, umso flacher, je weiter das Haar weg ist; ab 6 cm bleibt alles, wie es war.
const haut = [0, 0, 0, .04, 0, 0, .09, 0, 0], kappe = Float32Array.from([0, 1, 0, -.3, 0, 1, 0, -.3, 0, 1, 0, -.3]), saum = haarschatten(haut, [-.002, .001, 0], kappe) as { frei: Float32Array; zahl: number };
assert.ok(Math.abs(saum.frei[3]! - .2) < 1e-6, 'am Haar ist die Kappe zu'); assert.ok(Math.abs(saum.frei[7]! - .006 / Math.hypot(.006, .042)) < 1e-3, 'in 4 cm fehlt nur Licht unter 8 Grad'); assert.equal(saum.frei[11], kappe[11], 'freie Haut bleibt'); assert.equal(saum.zahl, 2); assert.ok(kappe[3]! < 0, 'die Eingabe bleibt unverändert');

// Alle fünf Köpfe tragen das Eckfeld, mit vier Werten je Ecke.
for (const m of ['w-waldlaeufer', 'w-magd', 'w-alte', 'm-bursche', 'm-wirt']) {
  const roh = readFileSync(`public/figuren/held/${m}-fein.glb`), json = JSON.parse(roh.subarray(20, 20 + roh.readUInt32LE(12)).toString('utf8'));
  const k = json.meshes.find((n: { name: string }) => n.name === 'Kopf').primitives[0], a = json.accessors[k.attributes._FREI];
  assert.ok(a, `${m}: _FREI fehlt`); assert.equal(a.type, 'VEC4'); assert.equal(a.normalized, true); assert.equal(a.count, json.accessors[k.attributes.POSITION].count);
}

// D1229: Strähnenrichtung je Ecke. Eine Karte läuft nach +x, ihre Nachbarin 3 mm daneben ist um 20 Grad verdreht und gekippt: Geglättet zeigen beide fast gleich, sonst springt das Glanzband an der Kartenkante.
const karte = (z: number, w: number, kipp: number) => { const c = Math.cos(w), s = Math.sin(w); return { pos: [[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([l, q]) => [.01 * l! * c - .002 * q! * s, kipp * q!, z + .01 * l! * s + .002 * q! * c]), uv: [0, 0, 0, 1, 1, 0, 1, 1] }; };
const k1 = karte(0, 0, 0), k2 = karte(.003, Math.PI / 9, .001), netz = { pos: [...k1.pos, ...k2.pos], nor: Array.from({ length: 8 }, () => [0, 1, 0]).flat(), uv: [...k1.uv, ...k2.uv], idx: [0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7] };
const winkel = (o: object) => { const r = strichfeld(netz, o) as Float32Array; for (let i = 0; i < 8; i++) assert.ok(Math.abs(Math.hypot(r[4 * i]!, r[4 * i + 1]!, r[4 * i + 2]!) - 1) < 1e-4, 'Richtung ist normiert'); assert.ok(r[0]! > .9, 'zeigt von der Wurzel zur Spitze'); return Math.acos(Math.min(1, r[0]! * r[16]! + r[1]! * r[17]! + r[2]! * r[18]!)) * 180 / Math.PI; };
assert.ok(winkel({ anteil: 0 }) > 18, 'ungeglättet springt die Richtung'); assert.ok(winkel({}) < 8, 'geglättet laufen Nachbarn zusammen');
for (const m of ['w-waldlaeufer', 'w-magd', 'w-alte', 'm-bursche', 'm-wirt']) {
  const roh = readFileSync(`public/figuren/held/${m}-fein.glb`), json = JSON.parse(roh.subarray(20, 20 + roh.readUInt32LE(12)).toString('utf8'));
  const h = json.meshes.find((n: { name: string }) => n.name === 'Haar_Long').primitives[0], a = json.accessors[h.attributes._STRICH];
  assert.ok(a, `${m}: _STRICH fehlt, das Haar glänzte dann gar nicht`); assert.equal(a.type, 'VEC4'); assert.equal(a.normalized, true); assert.equal(a.count, json.accessors[h.attributes.POSITION].count);
}
console.log('selbstschatten: gut');
