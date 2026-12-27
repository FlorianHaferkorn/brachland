import { deepStrictEqual, equal, ok, throws } from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { bauePfuetzenprobe, baueWasserUmgebung, neuerWasserfilter } from '../src/scenes/WasserUmgebung.js';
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

test('D1666 · Pfützenprobe zeigt erst vollständige Würfel, ohne den Empfänger mitzuzeichnen', () => {
  const alt = new THREE.WebGLRenderTarget();
  let ziel = alt, seite = 2, stufe = 1, schere = true;
  const seiten: number[] = [];
  const szene = new THREE.Scene(), haus = new THREE.Mesh(), weg = new THREE.Mesh();
  szene.add(haus,weg);
  const probe = { karte: {value: null as THREE.CubeTexture | null}, bereit: {value:0}, mitte: {value:new THREE.Vector3()} };
  const spiegel = bauePfuetzenprobe(probe,new WeakSet([haus.material as THREE.Material]));
  const gl = {
    coordinateSystem: THREE.WebGLCoordinateSystem, xr: {enabled:true}, autoClear:false,
    shadowMap: {autoUpdate:true,needsUpdate:true}, info:{autoReset:true},
    getRenderTarget: () => ziel, getActiveCubeFace: () => seite, getActiveMipmapLevel: () => stufe,
    getScissorTest: () => schere, setScissorTest: (an:boolean) => { schere=an; },
    getViewport() {}, getScissor() {}, setViewport() {}, setScissor() {},
    setRenderTarget(z: THREE.WebGLRenderTarget, s = 0, m = 0) { ziel = z; seite = s; stufe = m; },
    render(_szene: THREE.Scene, kamera: THREE.Camera) {
      ok((haus.material as THREE.Material).visible && !(weg.material as THREE.Material).visible);
      ok(kamera instanceof THREE.PerspectiveCamera);
      equal(kamera.position.length(),0);
      equal(kamera.matrixWorld.elements[13],3.3);
      ok(ziel.texture!==probe.karte.value);
      seiten.push(seite);
    },
  } as unknown as THREE.WebGLRenderer;
  const ort = new THREE.Vector3(1,6,2);
  const schritt = (t: number) => spiegel.schritt(gl,szene,t,ort,()=>3);
  for (let i=0; i<5; i++) schritt(0);
  equal(probe.bereit.value,0);
  equal(probe.karte.value,null);
  schritt(0);
  const erste = probe.karte.value;
  equal(probe.bereit.value,1);
  deepStrictEqual(probe.mitte.value.toArray(),[1,3.3,2]);
  schritt(.1);
  deepStrictEqual(seiten,[0,1,2,3,4,5]);
  for (let i=0; i<5; i++) schritt(2);
  equal(probe.karte.value,erste);
  schritt(2);
  ok(probe.karte.value!==erste);
  deepStrictEqual([ziel,seite,stufe],[alt,2,1]);
  ok((weg.material as THREE.Material).visible && gl.xr.enabled && gl.shadowMap.autoUpdate
    && gl.shadowMap.needsUpdate && gl.info.autoReset && !gl.autoClear && schere);
  spiegel.dispose();
  equal(probe.bereit.value,0);
  equal(probe.karte.value,null);
  for (const m of [haus,weg]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); }
  alt.dispose();
});
