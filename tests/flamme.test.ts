/** D1381 — Flamme und Gerät: Farbe weit weg vom Befall, Glut kühlt ab, Massstab des Geräts stimmt. Lauf: `npx tsx tests/flamme.test.ts`. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { PALETTE } from '../src/world/palette.js';
import { baueFlamme, FLAMMENFARBE } from '../src/kampf/flamme.js';
import { FLAMMENLICHT } from '../src/kampf/flammenlicht.js';
import { baueAbflammgeraet, FLAMMENLAENGE, GRIFFMASS, MASS, ROHR } from '../src/kampf/abflammgeraet.js';

let gut = 0, schlecht = 0;
const pruefe = (name: string, ok: boolean, mehr = '') => { if (ok) gut++; else { schlecht++; console.error(`FEHLER ${name} ${mehr}`); } };
const ton = (f: readonly number[]) => { const h = { h: 0, s: 0, l: 0 }; new THREE.Color(f[0], f[1], f[2]).getHSL(h, THREE.SRGBColorSpace); return h.h * 360; };
/** Beide Farben des Befalls: das blasse Signal und das Türkis der befallenen Tiere. */
const befall = [PALETTE.befall.signal, '#3fd9a0'].map(f => ton(new THREE.Color(f).toArray())), fern = (f: readonly number[]) => Math.min(...befall.map(b => Math.abs(((ton(f) - b + 540) % 360) - 180)));
for (const [n, f] of Object.entries({ duese: FLAMMENFARBE.duese, rand: FLAMMENFARBE.rand, mitte: FLAMMENFARBE.mitte, kern: FLAMMENFARBE.kern, licht: FLAMMENLICHT.farbe.toArray(), ...Object.fromEntries(FLAMMENFARBE.glut.map((g, i) => [`glut ${i}`, g])) })) {
  const d = fern(f); pruefe(`${n}: Farbton weit weg vom Befall`, d > 36, `${d.toFixed(0)}°`);
}
// Zwischen Blau und Gelb blendet der Strahl; kein Zwischenton darf ins Türkis laufen.
for (let i = 0; i <= 20; i++) { const m = FLAMMENFARBE.duese.map((v, k) => v * 3 * (1 - i / 20) + FLAMMENFARBE.mitte[k] * 5 * i / 20), d = fern(m); pruefe(`Übergang ${i}`, d > 36, `${d.toFixed(0)}°`); }
const hell = (f: readonly number[]) => 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
pruefe('Glut wird dunkler und röter', FLAMMENFARBE.glut.every((g, i, a) => !i || (hell(g) < hell(a[i - 1]) && g[1] / g[0] < a[i - 1][1] / a[i - 1][0])));
pruefe('ohne Flamme kein Licht', FLAMMENLICHT.staerke === 0);
pruefe('Griff so dick wie der Stiel, für den die Finger gerechnet sind', /einsatzaxt: \{ rechts: \[\.0165, \.0135\], links: \[\.0165/.test(readFileSync('tools/griffe.ts', 'utf8')) && GRIFFMASS.radius === 0.0165);
{ // Der Wolf springt 1,5 m hoch: Es brennt an seinem Körper, nicht dort, wo die Kapsel steht.
  const f = baueFlamme(), hoch = [new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(0, 1.6, 0.4)]; f.schritt(1 / 60, new THREE.Vector3(), new THREE.Vector3(0, 0, -1), 0, 1.6, Infinity, 0, [{ x: 0, y: 0, z: 0, hoehe: 0.9, radius: 0.35, halbLaenge: 0.5, blick: 0, staerke: 1, stellen: hoch }], 1);
  const a = (f.gruppe.children[1] as THREE.Mesh).geometry.getAttribute('aOrt'), y = Array.from({ length: 8 }, (_, i) => a.getY(i)); pruefe('Nachbrennen am springenden Körper', Math.min(...y) > 1.45 && Math.max(...y) < 1.75, y.map(v => v.toFixed(2)).join(' ')); f.weg();
}
const g = baueAbflammgeraet(); g.gruppe.updateMatrixWorld(true);
const dose = new THREE.Box3().setFromObject(g.kartusche, true), ganz = new THREE.Box3().setFromObject(g.gruppe, true).getSize(new THREE.Vector3()), m = g.muendung.getWorldPosition(new THREE.Vector3());
// Finger um den Griff: 16,5 mm Griff und gut 20 mm Finger.
pruefe('Kartusche frei von den Fingern', dose.min.x > GRIFFMASS.radius + 0.022, `${(dose.min.x * 1000).toFixed(0)} mm`);
pruefe('Kartusche hängt nach unten', dose.max.y > 0.05 && dose.getCenter(new THREE.Vector3()).y > MASS.kopf + 0.05);
pruefe('Gerät handgross', ganz.x > 0.35 && ganz.x < 0.6 && ganz.y < 0.4 && ganz.z < 0.1, ganz.toArray().map(v => v.toFixed(2)).join(' '));
pruefe('Mündung vorn auf der Rohrachse', m.dot(ROHR) > 0.35);
pruefe('Flamme reicht so weit wie die Regel', Math.abs(0.3 + m.dot(ROHR) + FLAMMENLAENGE - 2.2) < 0.2);
let ecken = 0; g.gruppe.traverse(o => { if (o instanceof THREE.Mesh) ecken += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; });
pruefe('Gerät unter 12.000 Dreiecken', ecken < 12000, String(ecken));
console.log(`  Dreiecke ${ecken}, Mass ${ganz.toArray().map(v => v.toFixed(2)).join(' × ')} m, Kartusche ab ${(dose.min.x * 1000).toFixed(0)} mm`);
console.log(`${gut} bestanden, ${schlecht} fehlgeschlagen`);
if (schlecht) process.exit(1);
