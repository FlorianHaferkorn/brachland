import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { baueBlickregel, lidkurve, sprungdauer, sprungweg, traegheit, type Blickart, type Winkel } from '../src/spieler/blickregel.js';
import * as T from 'three';
import { baueLidschlag } from '../src/spieler/lidschlag.js';
import { BlickDaten } from '../src/data/schema.js';

const DATEN = BlickDaten.parse(JSON.parse(readFileSync('content/blick.json', 'utf8')));
const wuerfel = (a: number) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// 1. Sprung: 30 ms + 2,4 ms je Grad, höchstens 80 ms, schnell los und weich an.
assert.equal(sprungdauer(10), .054); assert.equal(sprungdauer(40), .08); assert.equal(sprungweg(0), 0); assert.equal(sprungweg(1), 1); assert(sprungweg(.5) > .55);
for (let s = .02; s <= 1; s += .02) assert(sprungweg(s) >= sprungweg(s - .02), 'Sprung läuft nicht zurück');
// 2. Lid: nach 134 ms zu, nach 434 ms offen, stetig.
assert(Math.abs(lidkurve(.134) - 1) < 1e-6); assert.equal(lidkurve(.434), 0); assert(lidkurve(.134 + .19) < .3); assert(lidkurve(.45, traegheit(80)) > 0, 'Alte langsamer');
for (let t = .002; t < .5; t += .002) assert(Math.abs(lidkurve(t) - lidkurve(t - .002)) < .03, 'Lid springt bei ' + t);

function laufe(art: Blickart, ziel: (t: number) => Winkel | null, sekunden = 1800, seed = 7, hz = 60) {
  const b = baueBlickregel(art, wuerfel(seed)); let schlaege = 0, weg = 0, zu = false, summe = 0, rest = 0; const abstaende: number[] = []; let seit = 0;
  for (let i = 0; i < sekunden * hz; i++) {
    const t = i / hz, z = ziel(t), a = b.schritt(1 / hz, z); assert(Number.isFinite(a.seite + a.hoch + a.lid) && a.lid >= 0 && a.lid <= 1 + 1e-9); assert(Math.abs(a.seite) <= 17 && Math.abs(a.hoch) <= 17);
    seit += 1 / hz; if (a.lid > .4 && !zu) { schlaege++; abstaende.push(seit); seit = 0; zu = true; } if (a.lid < .1) zu = false;
    if (a.weg) weg++; else if (z && a.sieht) { summe += Math.hypot(a.seite - z[0], a.hoch - z[1]); rest++; }
  }
  return { jeSchlag: sekunden / schlaege, weg: weg / sekunden / hz, daneben: summe / rest, abstaende };
}
const vorn = (): Winkel => [2, 1], wirt = laufe(DATEN.figuren['dorf-wirt']!, vorn), kuester = laufe(DATEN.figuren['kirche-kuester']!, vorn), schmiedin = laufe(DATEN.figuren['dorf-schmied']!, vorn);
// 3. Lidschlag im Mittel alle 7 s, unregelmässig.
assert(wirt.jeSchlag > 5.5 && wirt.jeSchlag < 8.5, 'Lidschlag alle ' + wirt.jeSchlag); { const l = wirt.abstaende.sort((a, b) => a - b); assert(l[Math.floor(l.length * .9)]! > 2.5 * l[Math.floor(l.length * .1)]!, 'zu regelmässig'); }
// 4. Ausweichen je Figur: Küster oft, Schmiedin fast nie. Wer hinsieht, trifft Augen oder Mund.
assert(kuester.weg > .3 && schmiedin.weg < .1 && wirt.weg > schmiedin.weg && wirt.weg < kuester.weg, `weg ${kuester.weg} ${wirt.weg} ${schmiedin.weg}`); assert(wirt.daneben < 2.6, 'neben dem Gesicht ' + wirt.daneben);
// 5. Dreht sich der Kopf, bleibt das Auge am Gegenüber; ausser Reichweite kehrt es zur Mitte zurück.
{ const d = laufe({ weicht: 0, alter: 50 }, t => [12 * Math.sin(t / 2), 0], 200); assert(d.daneben < 2.6, 'folgt nicht ' + d.daneben); const f = baueBlickregel({ weicht: .5, alter: 50 }, wuerfel(3)); let max = 0; for (let i = 0; i < 6000; i++) max = Math.max(max, Math.abs(f.schritt(1 / 60, [60, 0]).sieht ? 99 : 0)); assert.equal(max, 0); }
// 6. Gleicher Seed, gleicher Blick; ein langes Bild bricht nichts.
{ const a = baueBlickregel(DATEN.figuren['dorf-wirt']!, wuerfel(1)), b = baueBlickregel(DATEN.figuren['dorf-wirt']!, wuerfel(1)); for (let i = 0; i < 900; i++) assert.deepEqual({ ...a.schritt(.02, [1, 0]) }, { ...b.schritt(.02, [1, 0]) }); a.schritt(30, null); }
// 7. Richtung: Steht das Gegenüber bei +x, wandert die Pupille nach +x. Die Form `BlickSeite` selbst zeigt nach −x (gemessen an m-wirt-schneider).
{
  const kopf = new T.Bone(); kopf.name = 'Head'; kopf.position.y = 1.6; const g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute([0, 1.67, -.1, 0, 1.6, 0, .1, 1.6, 0], 3));
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(new Array(12).fill(0), 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
  g.morphAttributes.position = ['Lidschluss', 'BlickSeite', 'BlickHoch'].map((name, k) => { const a = new T.Float32BufferAttribute([k === 1 ? -.0028 : 0, k === 2 ? .0028 : 0, 0, 0, 0, 0, 0, 0, 0], 3); a.name = name; return a; }); g.morphTargetsRelative = true;
  const m = new T.SkinnedMesh(g), figur = new T.Group(); m.add(kopf); figur.add(m); figur.updateMatrixWorld(true); m.bind(new T.Skeleton([kopf])); m.updateMorphTargets();
  const lid = baueLidschlag(figur, wuerfel(5), { weicht: 0, alter: 40 })!, p = new T.Vector3(); let x = 0, y = 0;
  for (let i = 0; i < 600; i++) { lid.schritt(1 / 60, false, new T.Vector3(.4, 1.95, -2)); m.getVertexPosition(0, p); x += p.x / 600; y += (p.y - 1.67) / 600; }
  assert(x > .001 && y > .0008, `Pupille ${x} ${y}`);
}
console.log(`✓ Blickregel: Lidschlag alle ${wirt.jeSchlag.toFixed(1)} s · weg: Küster ${(100 * kuester.weg).toFixed(0)} %, Wirt ${(100 * wirt.weg).toFixed(0)} %, Schmiedin ${(100 * schmiedin.weg).toFixed(0)} %`);
