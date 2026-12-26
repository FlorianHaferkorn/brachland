/** D1450: Ein Netz, ein gemeinsamer Atlas. Lage und Lebensdauer wandern nur beim Aufsetzen zur Grafikkarte. */
import * as THREE from 'three';
import type { Fussspuren } from '../data/schema.js';
import { spurplaetze, type Spurmass } from '../spiel/fussspuren.js';
import { profil } from './trittboden.js';

const FORMEN = ['schuh', 'pfote', 'schale', 'faecher', 'zehen'] as const;
const RAND = 1.4;

function spurkarte(w: Fussspuren) {
  const n = 64, breite = n * FORMEN.length, daten = new Uint8Array(breite * n * 4);
  FORMEN.forEach((form, i) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const d = profil(w, form, ((x + .5)/n - .5) * RAND, ((y + .5)/n - .5) * RAND);
      const k = 4 * (y * breite + i * n + x);
      // Dunkle Sohle und der hellere, aufgeworfene Rand von D1436.
      daten[k] = d < 0 ? 85 : 2; daten[k+1] = d < 0 ? 65 : 1; daten[k+2] = d < 0 ? 40 : 0;
      daten[k+3] = Math.round(255 * Math.abs(d));
    }
  });
  const karte = new THREE.DataTexture(daten, breite, n);
  karte.magFilter = THREE.LinearFilter; karte.minFilter = THREE.LinearMipmapLinearFilter;
  karte.generateMipmaps = true; karte.needsUpdate = true;
  return karte;
}

export function baueSpurnetz(w: Fussspuren) {
  const plaetze = spurplaetze(w.grenze), zeit = { value: 0 }, karte = spurkarte(w);
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const daten = new THREE.InstancedBufferAttribute(new Float32Array(w.grenze * 4), 4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('spur', daten);
  const m = new THREE.MeshBasicMaterial({ map: karte, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  m.customProgramCacheKey = () => 'fussspuren-1450';
  m.onBeforeCompile = s => {
    s.uniforms.uSpurzeit = zeit;
    s.vertexShader = 'attribute vec4 spur; uniform float uSpurzeit; varying float vSpurtiefe;\n' + s.vertexShader
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        vMapUv.x = (abs(spur.x) - 1. + (spur.x < 0. ? 1. - uv.x : uv.x)) / ${FORMEN.length}.;
        vSpurtiefe = spur.y * (1. - smoothstep(0., spur.w, uSpurzeit - spur.z));`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nif (vSpurtiefe <= 0.) gl_Position = vec4(2.,2.,2.,1.);');
    s.fragmentShader = 'varying float vSpurtiefe;\n' + s.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vSpurtiefe;');
  };
  const netz = new THREE.InstancedMesh(g, m, w.grenze), lage = new THREE.Object3D();
  netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  netz.name = 'Fußspuren'; netz.count = 0; netz.frustumCulled = false; netz.renderOrder = 3;
  const oben = new THREE.Vector3(0, 1, 0), lot = new THREE.Vector3();
  return {
    netz,
    setze(x: number, y: number, z: number, dx: number, dz: number, kurs: number, seite: number,
      form: Spurmass['form'], lang: number, tiefe: number, dauer: number) {
      const i = plaetze.belege(dauer);
      lot.set(-dx, 1, -dz).normalize();
      lage.position.set(x, y, z).addScaledVector(lot, .004);
      lage.quaternion.setFromUnitVectors(oben, lot);
      lage.rotateY(kurs); lage.scale.setScalar(lang * RAND); lage.updateMatrix();
      netz.setMatrixAt(i, lage.matrix);
      daten.setXYZW(i, (FORMEN.indexOf(form) + 1) * (seite < 0 ? -1 : 1), .88 * tiefe / (tiefe + .5 * w.tiefeM), plaetze.zeit, dauer);
      daten.needsUpdate = netz.instanceMatrix.needsUpdate = true;
      netz.count = plaetze.zahl;
    },
    weiter(dt: number) { plaetze.weiter(dt); zeit.value = plaetze.zeit; netz.count = plaetze.zahl; },
    entsorge() { netz.dispose(); karte.dispose(); m.dispose(); g.dispose(); },
  };
}
