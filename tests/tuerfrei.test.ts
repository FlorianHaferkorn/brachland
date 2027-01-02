/** D1856: Die Hauswiese hält den Antritt frei, wo die Haustür wirklich sitzt, aus derselben Quelle wie Dorfrasen und Hofkraut. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { baueTuersperre, baueWiesenbereich, TUERSPERRE_GLSL } from '../src/world/wiesenbereich.js';
import { rasenzugaenge, RASENRASTER } from '../src/world/dorfrasen.js';

const r = RASENRASTER, rahmen = new THREE.Vector4(1332, 380, 1414, 511), sperre = baueTuersperre(rahmen), zugaenge = rasenzugaenge(sperre);
const { width: breite, height: tiefe, data } = sperre.textur.image as unknown as { width: number; height: number; data: Uint8Array };
assert.ok(breite * tiefe < 120_000, 'höchstens 120 KB auf der Karte');
/** Wie im Shader: Weltort → Zelle → Bildpunkt. */
const gesperrt = (x: number, z: number) => data[(Math.floor(z / r) - sperre.ursprung.y) * breite + Math.floor(x / r) - sperre.ursprung.x] === 255;

// Haus 430 und eine Tür in Gegenrichtung.
const tueren = [{ x: 1339.15, z: 497.8, nx: -.426, nz: -.904, breite: 1, unten: 0, oben: 2 }, { x: 1369.02, z: 450, nx: .6, nz: .8, breite: .9, unten: 0, oben: 2 }];
assert.ok(!data.some(Boolean), 'vor dem Hausbau ist nichts gesperrt');
for (const t of tueren) zugaenge.eingang(t);
for (const t of tueren) {
  const ort = (vor: number, seite: number) => [t.x + t.nx * vor - t.nz * seite, t.z + t.nz * vor + t.nx * seite] as const;
  for (let vor = .05; vor <= 1.65; vor += .1) for (let seite = -.55; seite <= .55; seite += .1) assert.ok(gesperrt(...ort(vor, seite)), `Gang frei bei ${vor.toFixed(2)} / ${seite.toFixed(2)}`);
  for (const [vor, seite] of [[3, 0], [.8, 2], [.8, -2]]) assert.ok(!gesperrt(...ort(vor, seite)), 'daneben wächst die Wiese weiter');
}
for (let j = 0; j < tiefe; j++) for (let i = 0; i < breite; i++)
  assert.equal(data[j * breite + i] === 255, zugaenge.belegt(i + sperre.ursprung.x, j + sperre.ursprung.y), 'dieselben Zellen wie im Dorfrasen');

// Türen außerhalb und bekannte Türen laden nichts nach.
const fassung = sperre.textur.version;
zugaenge.eingang(tueren[0]); zugaenge.eingang({ ...tueren[0], x: 500, z: -900 });
assert.equal(sperre.textur.version, fassung, 'nur neue Türen im Bereich laden nach');

// Vorgabe aus: keine Karte, und der Teppich fragt sie nur ab, wenn es sie gibt.
assert.equal(baueWiesenbereich(rahmen).tuersperre, undefined);
const teppich = readFileSync('src/world/grasteppich.ts', 'utf8');
assert.match(teppich, /tuersperre \? TUERSPERRE_GLSL : ''/); assert.match(teppich, /tuersperre \? '-tuerfrei' : ''/); assert.match(TUERSPERRE_GLSL, new RegExp(`ort / ${r}`));
console.log(`Haustüren frei von der Hauswiese: ${tueren.length} Türen, Karte ${breite} × ${tiefe}`);
