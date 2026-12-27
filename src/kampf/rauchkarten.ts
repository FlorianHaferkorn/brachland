/** D1586/87. Ein gemeinsames Feld kamerazugewandter Karten für beide Geräte. */
import * as THREE from 'three';
import { BETRIEB, type Gurt } from './geraeteeinsatz.js';
import { KARTEN, kartenpuffer, verteileSchwaden } from './schwaden.js';

/** Vier kachelnde Oktaven Wertrauschen, feste Saat. Einmal je Gerätebild. */
function rauschkarte() {
  const seite = 128, bild = new Float32Array(seite ** 2);
  let saat = 1586;
  for (const raster of [4, 8, 16, 32]) {
    const feld = Float32Array.from({ length: raster ** 2 }, () => {
      saat = (Math.imul(saat, 1664525) + 1013904223) >>> 0;
      return saat / 2 ** 32;
    });
    const wert = (x: number, y: number) => feld[(y % raster) * raster + x % raster];
    const misch = (a: number, b: number, t: number) => a + (b - a) * t * t * (3 - 2 * t);
    for (let i = 0; i < bild.length; i++) {
      const x = (i % seite) * raster / seite, y = Math.floor(i / seite) * raster / seite;
      const u = Math.floor(x), v = Math.floor(y);
      bild[i] += 4 / raster * misch(misch(wert(u, v), wert(u + 1, v), x - u),
        misch(wert(u, v + 1), wert(u + 1, v + 1), x - u), y - v);
    }
  }
  const karte = new THREE.DataTexture(Uint8Array.from(bild, v => Math.round(v * 255 / 1.875)), seite, seite, THREE.RedFormat);
  karte.wrapS = karte.wrapT = THREE.RepeatWrapping;
  karte.minFilter = karte.magFilter = THREE.LinearFilter;
  karte.needsUpdate = true;
  return karte;
}

const SCHEITEL = /* glsl */`
  attribute vec4 mitte, stoff;
  attribute vec3 grund;
  varying vec2 vAbstand, vRauschen;
  varying vec3 vBlick;
  varying float vTau, vKalt, vHoehe;
  void main() {
    vAbstand = position.xy * 6.0;
    vec2 versatz = vAbstand * mitte.w;
    vec3 welt = mitte.xyz + vec3(versatz, 0.) * mat3(viewMatrix);
    vec3 delta = welt - mitte.xyz;
    vHoehe = welt.y - grund.x - dot(grund.yz, delta.xz);
    vTau = stoff.x;
    vKalt = stoff.y;
    vRauschen = position.xy * .83 + stoff.zw;
    vec4 sicht = viewMatrix * vec4(welt, 1.);
    vBlick = sicht.xyz;
    gl_Position = projectionMatrix * sicht;
  }`;

const FARBE = /* glsl */`
  #include <common>
  #include <lights_pars_begin>
  uniform sampler2D rauschen;
  uniform float saum;
  varying vec2 vAbstand, vRauschen;
  varying vec3 vBlick;
  varying float vTau, vKalt, vHoehe;
  void main() {
    float r2 = dot(vAbstand, vAbstand);
    float struktur = smoothstep(.16, .84, texture2D(rauschen, vRauschen).r);
    float dichte = exp(-.5 * r2) * (1. - smoothstep(5., 9., r2)) * (0.12 + 1.76 * struktur);
    float alpha = (1. - exp(-vTau * dichte)) * smoothstep(0., saum, vHoehe);
    vec3 licht = ambientLightColor * RECIPROCAL_PI;
    #if NUM_HEMI_LIGHTS > 0
      licht += mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, .72) * RECIPROCAL_PI;
    #endif
    #if NUM_DIR_LIGHTS > 0
      // Henyey-Greenstein, Vorwärtsstreuung zum Gegenlicht hin.
      float g = .45, mu = dot(normalize(vBlick), directionalLights[0].direction);
      licht += directionalLights[0].color * (.25 * RECIPROCAL_PI * (1. - g*g) / pow(1. + g*g - 2.*g*mu, 1.5));
    #endif
    gl_FragColor = vec4(licht * mix(vec3(.83,.78,.70), vec3(.91,.97,1.), vKalt), alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export function baueRauchkarten() {
  const karten = kartenpuffer(), textur = rauschkarte();
  const geo = new THREE.InstancedBufferGeometry(), ebene = new THREE.PlaneGeometry();
  geo.setAttribute('position', ebene.attributes.position);
  geo.setIndex(ebene.index);
  function feld(name: string, breite: number) {
    const attr = new THREE.InstancedBufferAttribute(new Float32Array(KARTEN * breite), breite);
    geo.setAttribute(name, attr.setUsage(THREE.DynamicDrawUsage));
    return attr;
  }
  const mitte = feld('mitte', 4), stoff = feld('stoff', 4), grund = feld('grund', 3);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
      rauschen: { value: textur }, saum: { value: BETRIEB.schwaden.bodenSaumM } },
    vertexShader: SCHEITEL, fragmentShader: FARBE, lights: true, transparent: true, depthWrite: false,
  });
  const feldbild = new THREE.Mesh(geo, material);
  feldbild.frustumCulled = false;
  feldbild.visible = false;
  geo.instanceCount = 0;
  function stelle(g: Gurt | undefined) {
    const n = geo.instanceCount = g ? verteileSchwaden(g, karten) : 0;
    feldbild.visible = n > 0;
    if (!n || !g) return;
    for (let i = 0; i < n; i++) {
      const k = karten[i], d = k.sigma;
      mitte.setXYZW(i, k.x, k.y, k.z, d);
      stoff.setXYZW(i, k.tau, Number(k.kalt), k.saat * .618, k.saat * .37 - g.zeit * (k.kalt ? -.55 : .13));
      // Kontur bindet die Tiefe gerade als Schreibziel. Lokale Tangentialebene
      // aus der Spielhöhe statt Rückkopplung oder eines zweiten Szenenbilds.
      const h = g.boden?.(k.x, k.z) ?? 0;
      const boden = k.y - h <= 3 * d ? g.boden : undefined;
      grund.setXYZ(i, h, boden ? (boden(k.x + d, k.z) - h) / d : 0, boden ? (boden(k.x, k.z + d) - h) / d : 0);
    }
    mitte.needsUpdate = stoff.needsUpdate = grund.needsUpdate = true;
  }
  return { feldbild, stelle, entsorge() { geo.dispose(); material.dispose(); textur.dispose(); } };
}
