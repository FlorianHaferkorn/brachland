/** D1450: Ein Netz, je Trittform eine Lage im gemeinsamen Relief. Keine eigene Bodenfarbe. */
import * as THREE from 'three';
import type { Fussspuren } from '../data/schema.js';
import { spurplaetze, type Spurmass } from '../spiel/fussspuren.js';
import { profil } from './trittboden.js';

const FORMEN = ['schuh', 'pfote', 'schale', 'faecher', 'zehen'] as const;
const RAND = 1.4;

/** Ableitungen der Tiefe quer und längs in Fußlängen, dazu die positive Innentiefe.
 * Jede Form hat ihre eigenen Verkleinerungsstufen. Außerhalb bleibt die Neigung exakt null. */
function spurkarte(w: Fussspuren) {
  const n = 128, schritt = RAND / n, h = new Float32Array(n*n);
  const daten = new Uint16Array(n*n * FORMEN.length * 4), halb = THREE.DataUtils.toHalfFloat;
  FORMEN.forEach((form, i) => {
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++)
      h[y*n + x] = profil(w, form, (x + .5 - n/2) * schritt, (y + .5 - n/2) * schritt);
    for (let y = 1; y < n-1; y++) for (let x = 1; x < n-1; x++) {
      const j = y*n + x, k = 4 * (i*n*n + j);
      daten[k] = halb((h[j+1] - h[j-1]) / (2 * schritt));
      daten[k+1] = halb((h[j+n] - h[j-n]) / (2 * schritt));
      daten[k+2] = halb(Math.max(0, h[j]));
    }
  });
  const karte = new THREE.DataArrayTexture(daten, n, n, FORMEN.length);
  karte.type = THREE.HalfFloatType;
  karte.magFilter = THREE.LinearFilter; karte.minFilter = THREE.LinearMipmapLinearFilter;
  karte.generateMipmaps = true; karte.needsUpdate = true;
  return karte;
}

export function baueSpurnetz(w: Fussspuren) {
  const plaetze = spurplaetze(w.grenze), zeit = { value: 0 }, karte = spurkarte(w);
  const sonne = new THREE.Vector3(), anteil = { value: 0 };
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const daten = new THREE.InstancedBufferAttribute(new Float32Array(w.grenze * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const innen = new THREE.InstancedBufferAttribute(new Float32Array(w.grenze), 1).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('spur', daten); g.setAttribute('innen', innen);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    // Nur die vorhandene Bodenfarbe multiplizieren. Die Lichtkante darf höchstens
    // bis zum unberührten Pixel aufhellen, selbst bei übereinanderliegenden Tritten.
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { uZeit: zeit, uRelief: { value: karte }, uSonne: { value: sonne }, uAnteil: anteil },
    vertexShader: /* glsl */`
      attribute vec4 spur;
      attribute float innen;
      uniform float uZeit;
      uniform vec3 uSonne;
      varying vec3 vOrt, vLicht;
      varying vec2 vDruck;
      void main() {
        float rest = 1. - smoothstep(0., spur.w, uZeit - spur.z);
        float seite = sign(spur.x);
        vOrt = vec3(seite < 0. ? 1. - uv.x : uv.x, uv.y, abs(spur.x) - 1.);
        // Die Normale des Hangs ist lokal +Y, die Zehen zeigen nach -Z.
        // Mit dem linken Schuh auch die Querkomponente der Sonne spiegeln.
        mat3 achsen = mat3(instanceMatrix);
        float mass = length(achsen[0]);
        vLicht = (uSonne * achsen) * vec3(seite, 1., -1.) / mass;
        vDruck = vec2(spur.y, innen) * rest;
        gl_Position = rest > 0. ? projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.)
                               : vec4(2.,2.,2.,1.);
      }`,
    fragmentShader: /* glsl */`
      uniform highp sampler2DArray uRelief;
      uniform float uAnteil;
      varying vec3 vOrt, vLicht;
      varying vec2 vDruck;
      void main() {
        vec3 r = texture(uRelief, vOrt).rgb;
        // Höhe = -Tiefe, daher zeigt die Normale zum positiven Tiefengefälle.
        vec3 lot = normalize(vec3(r.x * vDruck.x, 1., r.y * vDruck.x));
        float aenderung = max(0., dot(lot, vLicht)) - max(0., vLicht.y);
        float faktor = clamp(1. - r.z * vDruck.y + uAnteil * aenderung, 0., 1.);
        gl_FragColor = vec4(vec3(faktor), 1.);
      }`,
  });
  const netz = new THREE.InstancedMesh(g, m, w.grenze), lage = new THREE.Object3D();
  netz.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  netz.name = 'Fußspuren'; netz.count = 0; netz.frustumCulled = false; netz.renderOrder = 3;
  const oben = new THREE.Vector3(0, 1, 0), lot = new THREE.Vector3();
  return {
    netz,
    licht(l: THREE.DirectionalLight, fuellung: number, sichtbar: number) {
      sonne.subVectors(l.position, l.target.position).normalize();
      anteil.value = sonne.y > 0 && l.intensity > 0 ? sichtbar * l.intensity / (l.intensity + fuellung) : 0;
    },
    setze(x: number, y: number, z: number, dx: number, dz: number, kurs: number, seite: number,
      form: Spurmass['form'], lang: number, tiefe: number, dauer: number, nass: number) {
      const i = plaetze.belege(dauer);
      lot.set(-dx, 1, -dz).normalize();
      lage.position.set(x, y, z).addScaledVector(lot, .004);
      lage.quaternion.setFromUnitVectors(oben, lot);
      lage.rotateY(kurs); lage.scale.setScalar(lang * RAND); lage.updateMatrix();
      netz.setMatrixAt(i, lage.matrix);
      daten.setXYZW(i, (FORMEN.indexOf(form) + 1) * (seite < 0 ? -1 : 1), tiefe / lang, plaetze.zeit, dauer);
      innen.setX(i, Math.min(1, tiefe / w.tiefeM) * (w.relief.verdeckung + nass * w.relief.feuchteanteil));
      innen.needsUpdate = daten.needsUpdate = netz.instanceMatrix.needsUpdate = true;
      netz.count = plaetze.zahl;
    },
    weiter(dt: number) { plaetze.weiter(dt); zeit.value = plaetze.zeit; netz.count = plaetze.zahl; },
    entsorge() { netz.dispose(); karte.dispose(); m.dispose(); g.dispose(); },
  };
}
