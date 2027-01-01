/** D715: Gegenprobe zum Qualitätstor. Ausnahmen gelten nur für geführte Dateien, alle anderen fallen weiter durch. */
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { HELD_NAH, LIEGEND, SKELETT, heldGrenze, kreaturVerstoesse, straehnenVerstoesse, type GlbKopf } from '../tools/figurentor.js';

const teil = (...k: string[]) => ({ primitives: [{ attributes: Object.fromEntries(k.map((n, i) => [n, i])) }] });
const GELENK = ['POSITION', 'NORMAL', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'];
const skelett = (bilder: boolean, ...mehr: string[]): GlbKopf => ({ skins: [{}], animations: [{}], ...(bilder ? { images: [{}] } : {}), meshes: [teil(...GELENK, ...mehr)] });

// Held: nur die geführte Datei darf über 1.300 KB, und nie über ihren Deckel.
assert.equal(heldGrenze('w-waldlaeufer-fein.glb'), 2550); assert.equal(heldGrenze('m-waldlaeufer-fein.glb'), 2500, 'D1343: eigener Deckel des Brachgängers');
for (const f of ['w-waldlaeufer.glb', 'm-waldlaeufer-fein2.glb', 'w-bauer-fein.glb', 'w-waldlaeufer-fein2.glb']) assert.equal(heldGrenze(f), 1300, f);
assert.equal(heldGrenze('m-bauer-leicht.glb'), 650); assert.equal(heldGrenze('held-clips.glb'), 1400); assert.equal(heldGrenze('w-magd-fern.glb'), 250); assert.equal(heldGrenze('w-bauer-fein.glb'), 1300, 'D920: Der eigene Deckel gilt nur für die Datei der Magd');
// D929: je ein eigener Deckel für genau drei Dateien, keine allgemeine Anhebung.
for (const f of ['m-bursche-fein.glb', 'm-wirt-fein.glb', 'w-alte-fein.glb', 'm-foerster-fein.glb', 'w-schmiedin-fein.glb']) assert(heldGrenze(f) <= 2700 && heldGrenze(f) > 1300, f);
assert.equal(heldGrenze('m-foerster-schneider.glb'), 4640, 'D1690: eigener Deckel'); assert.equal(heldGrenze('m-wirt-schneider.glb'), 4100, 'D1735: eigener Deckel'); assert.equal(heldGrenze('m-bursche-schneider.glb'), 1300); assert.equal(heldGrenze('w-foerster-schneider.glb'), 1300);
for (const f of ['w-bursche-fein.glb', 'w-foerster-fein.glb', 'm-bauer-fein.glb']) assert.equal(heldGrenze(f), 1300, f);
for (const f of ['m-bursche-fern.glb', 'm-wirt-fern.glb', 'w-alte-fern.glb']) assert.equal(heldGrenze(f), 250, f);
// Die Nahstufe steht nicht im Installationsbestand: Das Ausschlussmuster in vite.config.ts erfasst sie.
const muster = readFileSync('vite.config.ts', 'utf8').match(/globIgnores: \[[^\]]*?'\*\*\/figuren\/held\/\[mw\]-\*\.glb'/);
assert(muster, 'vite.config.ts schliesst die Gestalten nicht mehr aus');
// D1818: Eine Fassung im Unterordner braucht dort ihr eigenes Muster, das erste erfasst sie nicht.
const ausschluss = readFileSync('vite.config.ts', 'utf8').split('globIgnores: [')[1]!, erfasst = (f: string) => /^[mw]-[^/]*\.glb$/.test(f) || /^\w+\/[mw]-[^/]*\.glb$/.test(f) && ausschluss.includes(`'**/figuren/held/${f.split('/')[0]}/*.glb'`);
for (const f of HELD_NAH.keys()) assert(erfasst(f), f + ' läge im Installationsbestand');
assert(!erfasst('fremd/w-bauer-fein.glb') && !erfasst('held-clips.glb'), 'Gegenprobe');

// Kreaturen: Dieselbe Datei besteht unter geführtem Namen und fällt unter fremdem durch.
assert.deepEqual(kreaturVerstoesse('flussvater-wehr.glb', skelett(true, 'TEXCOORD_0'), 1000), []);
assert.equal(kreaturVerstoesse('fremd.glb', skelett(true, 'TEXCOORD_0'), 1000).length, 1);
assert.equal(kreaturVerstoesse('fremd.glb', { meshes: [teil('POSITION', 'COLOR_0', 'TEXCOORD_0')] }, 10).length, 1);
assert.deepEqual(kreaturVerstoesse('fremd.glb', { meshes: [teil('POSITION', 'COLOR_0')] }, 10), []);
// Geführt ohne Bilderlaubnis: UV und Bild sind je ein Verstoss.
assert.equal(kreaturVerstoesse('k7-wolf-gelenk.glb', skelett(true, 'TEXCOORD_0'), 1000).length, 2);
// Deckel, zweites UV-Feld, fehlendes Skelett.
assert.equal(kreaturVerstoesse('flussvater-wehr.glb', skelett(true, 'TEXCOORD_0'), 1431).length, 1);
assert.equal(kreaturVerstoesse('flussvater-wehr.glb', skelett(true, 'TEXCOORD_1'), 1000).length, 1);
assert.equal(kreaturVerstoesse('flussvater-wehr.glb', { meshes: [teil('POSITION', 'COLOR_0')] }, 1000).length, 2);

// Haarwurzeln (D859): nur in der geführten Datei, nur vollständig und nur mit Gelenken.
const wurzel = ['COLOR_0', 'JOINTS_0', 'POSITION', 'WEIGHTS_0', '_HAAR', '_MASS'];
const mitHaar = (...a: string[]): GlbKopf => ({ skins: [{}], animations: [{}], meshes: [teil(...a)] });
assert.deepEqual(kreaturVerstoesse('k7-wolf-fein.glb', mitHaar(...wurzel), 1000), []);
assert.equal(kreaturVerstoesse('spuerfuchs-marionette.glb', mitHaar(...wurzel), 1000).length, 1);
for (const fehlt of ['JOINTS_0', 'WEIGHTS_0', '_HAAR', '_MASS'])
  assert.equal(kreaturVerstoesse('k7-wolf-fein.glb', mitHaar(...wurzel.filter(k => k !== fehlt)), 1000).length, 1, fehlt);
assert.equal(kreaturVerstoesse('k7-wolf-fein.glb', mitHaar(...wurzel, '_FREMD'), 1000).length, 1);

// Echte Dateien: bestehen, und der Deckel liegt höchstens 8 % über dem Messwert.
const kopf = (p: string): GlbKopf => { const b = readFileSync(p); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); };
for (const [f, { kb: deckel }] of SKELETT) {
  const p = 'public/creatures/' + f, kb = statSync(p).size / 1024;
  assert.deepEqual(kreaturVerstoesse(f, kopf(p), kb), []); assert(deckel <= kb * 1.08, `${f}: Deckel ${deckel} bei ${kb.toFixed(0)} KB`);
  assert(kreaturVerstoesse('fremd-' + f, kopf(p), kb).length > 0, f + ' unter fremdem Namen');
}
for (const [f, deckel] of HELD_NAH) { const kb = statSync('public/figuren/held/' + f).size / 1024; assert(kb <= deckel && deckel <= kb * 1.08, `${f}: ${kb.toFixed(0)} KB`); }
// D1789: Unbewegte Einzeltiere mit Karten nur namentlich, mit Deckel und ohne Skin.
const liegt = { meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, COLOR_0: 2, TEXCOORD_0: 3 } }] }] } as GlbKopf;
for (const [f, { kb: deckel }] of LIEGEND) {
  if (kreaturVerstoesse(f, liegt, deckel - 1).length) throw new Error(`${f} fällt zu Unrecht durch`);
  if (!kreaturVerstoesse(f, liegt, deckel + 1).length || !kreaturVerstoesse(f, { ...liegt, skins: [{}] }, 1).length || !kreaturVerstoesse('fremd.glb', liegt, 1).length) throw new Error(`${f}: Tor lässt zu viel durch`);
}
console.log(`✓ Figurentor: ${HELD_NAH.size} Nahstufe, ${SKELETT.size} Skelett-Dateien, fremde Dateien fallen durch`);

// D1711: Bewegungsaufnahmen haben einen eigenen Deckel, Unbekanntes fällt weiter durch.
assert.deepEqual(straehnenVerstoesse('lebendig.bin', 1250, 0), []);
assert.equal(straehnenVerstoesse('lebendig.bin', 1251, 0).length, 1);
assert.equal(straehnenVerstoesse('fremd.bin', 1, 0).length, 1);
