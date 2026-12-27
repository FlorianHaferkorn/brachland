import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import * as THREE from 'three';
import { ausschnitt, kamerafahrt } from '../src/ui/buehnenkamera.js';
import { BALLEN, heustapel, milchkanne, strohstreu } from '../src/ui/buehnengeraet.js';
import { torwand, wagenrad } from '../src/ui/Figurenbuehne.js';
import { ladeVorschau } from '../src/ui/Figurenbilder.js';
import { nurAufDerKarte } from '../src/world/bildspeicher.js';
import { baueStube, RAUM } from '../src/world/stube.js';
import { groesse } from '../content/figurenwahl.json';

const blick = { winkel: 0, zoom: 1 };

test('Das Tor bleibt zwischen Schwelle und Sturz frei, der Sturz sitzt auf 2,94 m', () => {
  const wand = new THREE.Mesh(torwand(), new THREE.MeshBasicMaterial());
  const strahl = new THREE.Raycaster();
  for (const x of [.78, 1.19, 1.6]) {
    for (const y of [.05, 2.18, 2.55, 2.93]) {
      strahl.set(new THREE.Vector3(x, y, 0), new THREE.Vector3(0, 0, 1));
      assert.equal(strahl.intersectObject(wand).length, 0);
    }
    strahl.set(new THREE.Vector3(x, 1, RAUM.stadel.t / 2 - .1), new THREE.Vector3(0, 1, 0));
    assert.ok(Math.abs(strahl.intersectObject(wand)[0].point.y - 2.94) < 1e-6);
  }
  wand.geometry.dispose();
  wand.material.dispose();
});

test('Stroh liegt auf dem Lehm und lässt die Standfläche frei', () => {
  const streu = strohstreu();
  const matrix = new THREE.Matrix4(), punkt = new THREE.Vector3();
  const p = streu.geometry.getAttribute('position');
  assert.ok(streu.count > 0);
  for (let i = 0; i < streu.count; i++) {
    streu.getMatrixAt(i, matrix);
    let unten = Infinity;
    for (let j = 0; j < p.count; j++) {
      punkt.fromBufferAttribute(p, j).applyMatrix4(matrix);
      assert.ok(Math.abs(punkt.x) > .35);
      unten = Math.min(unten, punkt.y);
    }
    assert.ok(Math.abs(unten) < 1e-7);
  }
  streu.dispose();
  streu.geometry.dispose();
  streu.material.dispose();
});

test('Milchkanne steht auf dem ganzen Fußring und der Bügel übergreift den Deckel', () => {
  const { korpus, buegel } = milchkanne();
  korpus.computeBoundingBox();
  buegel.computeBoundingBox();
  assert.equal(korpus.boundingBox!.min.y, 0);
  const p = korpus.getAttribute('position');
  const grund = new Set<number>();
  const radien: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (y === 0) grund.add(2 * Number(x >= 0) + Number(z >= 0));
    if (Math.abs(y - .19) < .005) radien.push(Math.hypot(x, z));
  }
  assert.equal(grund.size, 4);
  assert.ok(Math.max(...radien) - Math.min(...radien) > .015);
  assert.ok(buegel.boundingBox!.max.y > korpus.boundingBox!.max.y + .08);
  assert.ok(buegel.boundingBox!.min.y < korpus.boundingBox!.max.y);
  korpus.dispose();
  buegel.dispose();
});

test('Beide unteren Ballen tragen den oberen, Boden und Torwand bleiben frei von Durchstichen', () => {
  const { kern, garn, halme } = heustapel();
  kern.computeBoundingBox();
  garn.computeBoundingBox();
  halme.computeBoundingBox();
  const hoehe = kern.boundingBox!.max.y;
  assert.ok(garn.boundingBox!.min.y >= -hoehe && garn.boundingBox!.max.y <= hoehe);
  assert.ok(halme.boundingBox!.min.y >= 0 && halme.boundingBox!.max.z < RAUM.stadel.t / 2 - .023);
  const [vorn, hinten, oben] = BALLEN;
  // Schwerpunkt bei gleichmäßiger Pressung. Unter seiner Lotlinie liegen
  // beiderseits ebene Kontaktflächen, auch bei verdrehter oberer Lage.
  assert.ok(vorn.z < oben.z && oben.z < hinten.z);
  for (const unten of [vorn, hinten]) {
    assert.ok(Math.abs(unten.y - hoehe) < 1e-6);
    assert.ok(Math.abs(oben.y - unten.y - 2 * hoehe) < 1e-6);
    const kontakt = new THREE.Vector3(oben.x, 0, oben.z + Math.sign(unten.z - oben.z) * .12);
    for (const lage of [unten, oben]) {
      const ort = kontakt.clone().sub(lage).applyAxisAngle(new THREE.Vector3(0, 1, 0), -lage.winkel);
      assert.ok(Math.abs(ort.x) < .4 && Math.abs(ort.z) < .18);
    }
  }
  kern.dispose();
  garn.dispose();
  halme.dispose();
  halme.geometry.dispose();
  halme.material.dispose();
});

test('Bei der Startkamera ragt keine Einrichtung aus der vorderen Raumhälfte in den Ausschnitt', () => {
  const { geometrie } = baueStube('stadel', 'figureneditor');
  const aspekt = .53 * 16 / 9;
  const k = kamerafahrt()(ausschnitt('Vorlage', 1.73, 1, aspekt), blick, 0);
  const p = geometrie.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const d = p.getZ(i) - k.z;
    if (d < k.abstand * .54 || p.getZ(i) >= 0 || p.getY(i) <= .031) continue;
    const halb = d * Math.tan(k.fov * Math.PI / 360);
    assert.ok(Math.abs(p.getX(i)) > halb * aspekt || Math.abs(p.getY(i) - .031 - k.y) > halb);
  }
  geometrie.dispose();
});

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
