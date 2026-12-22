import { deepStrictEqual, equal, ok, throws } from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { baueWasserUmgebung, neuerWasserfilter } from '../src/scenes/WasserUmgebung.js';
import type { HimmelWerte } from '../src/world/himmel.js';

test('Wasserhimmel zeichnet jede Lichtlage vollständig in dieselben Puffer', () => {
  const alt = new THREE.WebGLRenderTarget();
  let ziel = alt, seite = 2, stufe = 1, abbruch = false;
  const seiten: number[] = [];
  const ziele = new Set<THREE.WebGLRenderTarget>();
  let aufrufe = 0;
  // Echte CubeCamera und PMREM, nur der Zeichner ist ein Beobachter ohne WebGL.
  const gl = {
    coordinateSystem: THREE.WebGLCoordinateSystem, xr: { enabled: true }, autoClear: false,
    getRenderTarget: () => ziel, getActiveCubeFace: () => seite, getActiveMipmapLevel: () => stufe,
    setRenderTarget(z: THREE.WebGLRenderTarget, s = 0, m = 0) { ziel = z; seite = s; stufe = m; },
    render(szene: THREE.Object3D) {
      if (abbruch) throw Error('Zeichenfehler');
      aufrufe++;
      ziele.add(ziel);
      if (szene instanceof THREE.Scene) seiten.push(seite);
    },
  } as unknown as THREE.WebGLRenderer;
  const puffer = neuerWasserfilter(gl);
  const morgen: HimmelWerte = {
    zenit: '#aabbcc', horizont: '#999999', dunst: '#ffdd99', sonne: '#ffffff',
    sonnenstand: [1, 0, 0], scheibe: 1, hof: 4, wolken: 0.1,
  };
  const bild = baueWasserUmgebung(gl, morgen, puffer);
  const kugel = puffer.himmel;
  ok(kugel);
  const abend: HimmelWerte = { ...morgen, sonnenstand: [-1, 0, 0], wolken: 0.9, zenit: '#102040' };
  equal(baueWasserUmgebung(gl, abend, puffer), bild);
  equal(puffer.himmel, kugel);
  equal(ziele.size, 3);
  equal(aufrufe, 96);
  deepStrictEqual(seiten, [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5]);
  const material = kugel.material as THREE.ShaderMaterial;
  equal(material.uniforms.zenit.value.getHexString(), '102040');
  equal(material.uniforms.wolken.value, 0.9);
  equal(material.uniforms.sonnenrichtung.value.x, -1);

  abbruch = true;
  throws(() => baueWasserUmgebung(gl, morgen, puffer), /Zeichenfehler/);
  equal(ziel, alt);
  deepStrictEqual([seite, stufe, gl.xr.enabled, gl.autoClear], [2, 1, true, false]);
  const freigaben = [...ziele, kugel.geometry, material].map(objekt => {
    let n = 0;
    objekt.addEventListener('dispose', () => n++);
    return () => n;
  });
  puffer.freigeben();
  for (const anzahl of freigaben) equal(anzahl(), 1);
  alt.dispose();
});
