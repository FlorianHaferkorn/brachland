import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { ausschnitt, kamerafahrt } from '../src/ui/buehnenkamera.js';
import { wagenrad } from '../src/ui/Figurenbuehne.js';
import { ladeVorschau } from '../src/ui/Figurenbilder.js';
import { nurAufDerKarte } from '../src/world/bildspeicher.js';
import { RAUM } from '../src/world/stube.js';
import { groesse } from '../content/figurenwahl.json';

const blick = { winkel: 0, zoom: 1 };

test('Das Rad stützt sich am Boden und am 18 cm vorstehenden Torpfosten ab', () => {
  const rad = wagenrad();
  const p = rad.getAttribute('position');
  const kontakte = Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i));
  const fuss = kontakte.reduce((a, b) => a.y < b.y ? a : b);
  const lehne = kontakte.reduce((a, b) => a.z > b.z ? a : b);
  assert.ok(Math.abs(fuss.y) < 1e-6);
  assert.ok(Math.abs(lehne.z - (RAUM.stadel.t / 2 - .18)) < 1e-6);
  assert.ok(lehne.x >= 1.61 && lehne.x <= 1.77 && lehne.y > .85);
  // Momentengleichgewicht um die Auflage, glatter Pfosten, gleichmäßiges Rad.
  // Haftreibungszahl auf trockenem Lehm als Setzung 0,3.
  const mitte = rad.boundingBox!.getCenter(new THREE.Vector3());
  assert.ok(mitte.z > fuss.z && (mitte.z - fuss.z) / lehne.y < .3);
  rad.dispose();
});

test('Bühne und Porträt warten auf die Haut, auch wenn der erste Upload sie wieder freigibt', async () => {
  const bild = new THREE.DataTexture(new Uint8Array(4096), 32, 32);
  bild.needsUpdate = true;
  const figur = new THREE.Group();
  figur.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: bild })));
  const pixel = bild.image;
  let oeffnen!: () => void;
  const laden = new Promise<void>(ok => { oeffnen = ok; });
  nurAufDerKarte(bild, async () => { await laden; bild.image = pixel; bild.needsUpdate = true; });
  bild.onUpdate!(bild);
  let zahl = 0;
  const gl = { initTexture(t: THREE.Texture) { assert.equal(t.image, pixel); zahl++; t.onUpdate!(t); } };
  const buehne = ladeVorschau(figur, gl, () => true);
  const reihe = ladeVorschau(figur, gl, () => true);
  const abbruch = ladeVorschau(figur, gl, () => false);
  assert.equal(zahl, 0);
  oeffnen();
  assert.deepEqual(await Promise.all([buehne, reihe, abbruch]), [true, true, false]);
  assert.equal(zahl, 2);
});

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
